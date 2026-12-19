/**
 * dsp.ts — compact in-house DSP toolkit for the Mytherial Retro audio tools.
 * Node built-ins only; deterministic; no external packages.
 */

export const SR = 22050;

// ---------------------------------------------------------------------------
// Deterministic PRNG + math helpers
// ---------------------------------------------------------------------------

/** Mulberry32 seeded PRNG. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 0..1 smoothstep */
export function smooth(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export function dbToLin(db: number): number {
  return Math.pow(10, db / 20);
}

export function linToDb(x: number): number {
  return 20 * Math.log10(Math.max(x, 1e-9));
}

/** Exponential interpolation between a and b (ratio) over t in [0,1]. */
export function expLerp(a: number, b: number, t: number): number {
  return a * Math.pow(b / a, clamp(t, 0, 1));
}

// ---------------------------------------------------------------------------
// Band-limited oscillators (polyBLEP saw / pulse, additive triangle, sine, FM)
// ---------------------------------------------------------------------------

export function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

/** Band-limited sawtooth, phase p in [0,1), dt = freq / sr. Output ~[-1,1]. */
export function sawAt(p: number, dt: number): number {
  return 2 * p - 1 - polyBlep(p, dt);
}

/** Band-limited pulse built from two saws. width in (0.05..0.95). Output +/-0.5. */
export function pulseAt(p: number, dt: number, width: number): number {
  const a = sawAt(p, dt);
  let p2 = p + 1 - width;
  if (p2 >= 1) p2 -= 1;
  const b = sawAt(p2, dt);
  return 0.5 * (a - b) - (width - 0.5);
}

/** Band-limited triangle via odd-harmonic additive synthesis. Output ~[-1,1]. */
export function triAt(p: number, freq: number, sr: number): number {
  const kmax = Math.min(9, Math.floor(sr / 2 / freq));
  let y = 0;
  let sign = 1;
  for (let k = 1; k <= kmax; k += 2) {
    y += (sign / (k * k)) * Math.sin(2 * Math.PI * k * p);
    sign = -sign;
  }
  return y * (8 / (Math.PI * Math.PI));
}

export function sineAt(p: number): number {
  return Math.sin(2 * Math.PI * p);
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

/** TPT state-variable filter (Zavalishin). bp output is scaled by k so peak gain = 1. */
export class SVF {
  sr: number;
  g = 0;
  k = 1;
  a1 = 0;
  a2 = 0;
  a3 = 0;
  ic1 = 0;
  ic2 = 0;
  lp = 0;
  bp = 0;
  hp = 0;

  constructor(sr: number, freq: number, q: number) {
    this.sr = sr;
    this.set(freq, q);
  }

  set(freq: number, q: number): void {
    const f = clamp(freq, 10, this.sr * 0.47);
    const g = Math.tan((Math.PI * f) / this.sr);
    const k = 1 / Math.max(0.2, q);
    this.g = g;
    this.k = k;
    this.a1 = 1 / (1 + g * (g + k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }

  /** Process one sample. Updates lp/bp/hp fields and returns lp. */
  process(x: number): number {
    const v3 = x - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.lp = v2;
    this.bp = v1 * this.k; // unity-peak bandpass
    this.hp = x - this.k * v1 - v2;
    return v2;
  }
}

/** One-pole lowpass coefficient for a given cutoff. */
export function onePoleCoef(freq: number, sr: number): number {
  return 1 - Math.exp((-2 * Math.PI * freq) / sr);
}

/** Simple one-pole lowpass state helper. */
export class OnePole {
  y = 0;
  a: number;
  constructor(freq: number, sr: number) {
    this.a = onePoleCoef(freq, sr);
  }
  set(freq: number, sr: number): void {
    this.a = onePoleCoef(freq, sr);
  }
  process(x: number): number {
    this.y += this.a * (x - this.y);
    return this.y;
  }
}

// ---------------------------------------------------------------------------
// Envelopes
// ---------------------------------------------------------------------------

/**
 * ADSR gain at time t (seconds). `gate` is note-on duration; total = gate + r.
 * Handles very short gates gracefully (back-loaded attack).
 */
export function adsr(t: number, gate: number, a: number, d: number, s: number, r: number): number {
  if (t <= 0) return 0;
  const susLevel = gate < a ? gate / a : gate < a + d ? 1 - (1 - s) * ((gate - a) / d) : s;
  if (t < gate) {
    if (t < a) return t / a;
    if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
    return s;
  }
  const rt = t - gate;
  if (rt >= r) return 0;
  const u = 1 - rt / r;
  return susLevel * u * u * (3 - 2 * u) * 0.5 + susLevel * u * 0.5; // mostly linear with soft knee
}

/** Percussive decay envelope: quick linear attack then exponential decay. */
export function percEnv(t: number, attack: number, tau: number): number {
  if (t <= 0) return 0;
  if (t < attack) return t / attack;
  return Math.exp(-(t - attack) / tau);
}

export function tailFade(buf: Float32Array, sr: number, fadeOutSec: number, fadeInSec = 0): void {
  const n = buf.length;
  const fo = Math.min(n, Math.floor(fadeOutSec * sr));
  for (let i = 0; i < fo; i++) {
    const u = i / fo;
    buf[n - 1 - i] *= u * u * (3 - 2 * u);
  }
  const fi = Math.min(n, Math.floor(fadeInSec * sr));
  for (let i = 0; i < fi; i++) {
    const u = i / fi;
    buf[i] *= u * u * (3 - 2 * u);
  }
}

// ---------------------------------------------------------------------------
// Saturation
// ---------------------------------------------------------------------------

export function softClip(x: number, drive = 1): number {
  return Math.tanh(x * drive) / Math.tanh(drive > 0 ? drive : 1);
}

export function hardDrive(x: number, drive: number): number {
  return Math.tanh(x * drive);
}

// ---------------------------------------------------------------------------
// Loop buffers, mixing & masters
// ---------------------------------------------------------------------------

/** Add src into dest circularly (dest is treated as a seamless loop). */
export function circularAdd(dest: Float32Array, src: Float32Array, start: number, gain = 1): void {
  const L = dest.length;
  if (L === 0) return;
  let idx = ((start % L) + L) % L;
  if (gain === 1) {
    for (let i = 0; i < src.length; i++) {
      dest[idx] += src[i];
      idx++;
      if (idx === L) idx = 0;
    }
  } else {
    for (let i = 0; i < src.length; i++) {
      dest[idx] += src[i] * gain;
      idx++;
      if (idx === L) idx = 0;
    }
  }
}

/** Add src into dest linearly, clamping at the end. */
export function linearAdd(dest: Float32Array, src: Float32Array, start: number, gain = 1): void {
  const s = Math.max(0, start);
  const off = s - start;
  const len = Math.min(src.length - off, dest.length - s);
  for (let i = 0; i < len; i++) dest[s + i] += src[off + i] * gain;
}

export function peakOf(buf: Float32Array): number {
  let p = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = buf[i] < 0 ? -buf[i] : buf[i];
    if (a > p) p = a;
  }
  return p;
}

export function rmsOf(buf: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / Math.max(1, buf.length));
}

export function dcOf(buf: Float32Array): number {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i];
  return s / Math.max(1, buf.length);
}

export function scaleBuf(buf: Float32Array, gain: number): void {
  for (let i = 0; i < buf.length; i++) buf[i] *= gain;
}

/** Scale buffer so its peak equals targetPeak. Returns applied gain. */
export function normalize(buf: Float32Array, targetPeak: number): number {
  const p = peakOf(buf);
  if (p < 1e-9) return 0;
  const g = targetPeak / p;
  for (let i = 0; i < buf.length; i++) buf[i] *= g;
  return g;
}

/** Remove DC, then normalize. */
export function finalizeSfx(buf: Float32Array, targetPeak: number, sr: number): Float32Array {
  // remove DC
  const dc = dcOf(buf);
  if (Math.abs(dc) > 1e-5) for (let i = 0; i < buf.length; i++) buf[i] -= dc;
  // tiny fades to guarantee click-free edges
  const dur = buf.length / sr;
  tailFade(buf, sr, clamp(dur * 0.08, 0.004, 0.03), Math.min(0.0015, dur * 0.05));
  normalize(buf, targetPeak);
  return buf;
}

// ---------------------------------------------------------------------------
// Periodic (steady-state) effects: reverb & echo for seamless loops
// ---------------------------------------------------------------------------

export interface ReverbOpts {
  /** comb feedback (0.7..0.93). */
  roomSize?: number;
  /** high-frequency damping (0..0.6). */
  damp?: number;
  /** delay-length stretch; 1 = small room, 2 = hall, 2.8 = cathedral. */
  stretch?: number;
  /** pre-delay in seconds. */
  predelay?: number;
}

const COMB_TUNINGS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASS_TUNINGS = [556, 441, 341, 225];

/**
 * Freeverb-style reverb processed in steady state over a periodic (looping)
 * buffer: the loop is fed twice and only the second pass is recorded, so the
 * reverb tail of the loop end folds naturally into the loop start.
 * Output is wet-only, RMS roughly comparable to the input at roomSize ~0.86.
 */
export function reverbLoop(input: Float32Array, sr: number, opts: ReverbOpts = {}): Float32Array {
  const L = input.length;
  const room = opts.roomSize ?? 0.86;
  const damp = opts.damp ?? 0.25;
  const stretch = opts.stretch ?? 2.0;
  const scale = (sr / 44100) * stretch;
  const preSamples = Math.max(0, Math.round((opts.predelay ?? 0) * sr));

  const combs = COMB_TUNINGS.map((t) => ({
    buf: new Float32Array(Math.max(16, Math.round(t * scale))),
    idx: 0,
    store: 0,
  }));
  const allpasses = ALLPASS_TUNINGS.map((t) => ({
    buf: new Float32Array(Math.max(8, Math.round(t * scale))),
    idx: 0,
  }));
  const pre = preSamples > 0 ? new Float32Array(preSamples) : null;
  let preIdx = 0;

  const out = new Float32Array(L);
  const inGain = 0.046; // calibrated: wet RMS ≈ dry RMS at roomSize 0.86
  const damp1 = damp;
  const damp2 = 1 - damp;

  for (let pass = 0; pass < 2; pass++) {
    const record = pass === 1;
    for (let i = 0; i < L; i++) {
      let x = input[i] * inGain;
      if (pre) {
        const d = pre[preIdx];
        pre[preIdx] = x;
        preIdx++;
        if (preIdx === preSamples) preIdx = 0;
        x = d;
      }
      let acc = 0;
      for (let c = 0; c < combs.length; c++) {
        const cb = combs[c];
        const y = cb.buf[cb.idx];
        cb.store = y * damp2 + cb.store * damp1;
        cb.buf[cb.idx] = x + cb.store * room;
        cb.idx++;
        if (cb.idx === cb.buf.length) cb.idx = 0;
        acc += y;
      }
      for (let a = 0; a < allpasses.length; a++) {
        const ap = allpasses[a];
        const bufout = ap.buf[ap.idx];
        const o = -acc + bufout;
        ap.buf[ap.idx] = acc + bufout * 0.5;
        ap.idx++;
        if (ap.idx === ap.buf.length) ap.idx = 0;
        acc = o;
      }
      if (record) out[i] = acc;
    }
  }
  return out;
}

export interface EchoOpts {
  /** delay in seconds */
  delay: number;
  /** feedback 0..0.9 */
  feedback?: number;
  /** damping cutoff in Hz */
  dampHz?: number;
  /** echo level of the first tap relative to input (default 1) */
  tapGain?: number;
}

/**
 * Feedback delay processed in steady state over a periodic buffer.
 * Output is wet-only (first repeat arrives after `delay` seconds, folded
 * across the loop boundary).
 */
export function echoLoop(input: Float32Array, sr: number, opts: EchoOpts): Float32Array {
  const L = input.length;
  const D = Math.max(1, Math.round(opts.delay * sr));
  const fb = opts.feedback ?? 0.45;
  const tapGain = opts.tapGain ?? 1;
  const coef = onePoleCoef(opts.dampHz ?? 2600, sr);
  const buf = new Float32Array(D);
  let idx = 0;
  let lp = 0;
  const out = new Float32Array(L);
  for (let pass = 0; pass < 2; pass++) {
    const record = pass === 1;
    for (let i = 0; i < L; i++) {
      const d = buf[idx];
      lp += coef * (d - lp);
      buf[idx] = input[i] + lp * fb;
      idx++;
      if (idx === D) idx = 0;
      if (record) out[i] = d * tapGain;
    }
  }
  return out;
}

/** Steady-state DC blocker / gentle high-pass over a periodic buffer (2 passes). */
export function highpassLoop(buf: Float32Array, sr: number, freq = 22): void {
  const a = onePoleCoef(freq, sr);
  let state = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < buf.length; i++) {
      const x = buf[i];
      state += a * (x - state);
      const y = x - state;
      if (pass === 1) buf[i] = y;
    }
  }
}

/**
 * Soft limiter + normalization for music masters. Target peak linear (e.g. 0.87 = -1.2 dBFS).
 * `limit` > 1 applies a memoryless tanh soft-knee saturator relative to the peak:
 * peaks stay at targetPeak while the body is lifted by up to limit/tanh(limit) (~+4 dB at 1.6).
 * Memoryless => steady-state loop seam is unaffected.
 */
export function masterLoop(buf: Float32Array, sr: number, targetPeak: number, limit = 1): { prePeak: number; appliedGain: number } {
  highpassLoop(buf, sr, 22);
  const prePeak = peakOf(buf);
  const gain = targetPeak / Math.max(prePeak, 1e-9);
  if (limit > 1.0001) {
    const k = limit;
    const norm = 1 / Math.tanh(k);
    for (let i = 0; i < buf.length; i++) {
      const x = (buf[i] * gain) / targetPeak;
      buf[i] = Math.tanh(x * k) * norm * targetPeak;
    }
  } else {
    for (let i = 0; i < buf.length; i++) buf[i] *= gain;
  }
  return { prePeak, appliedGain: gain };
}
