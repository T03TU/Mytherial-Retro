/**
 * sfxkit.ts — building blocks for synthesised retro sound effects.
 * All helpers add into a mono Float32Array buffer at 22050 Hz.
 */
import { SVF, clamp, expLerp, hardDrive, pulseAt, sawAt, softClip, triAt } from "./dsp.ts";

/** Envelope: linear attack, optional hold, then exponential decay. */
export function envShape(t: number, attack: number, tau: number, hold?: number): number {
  if (t <= 0) return 0;
  if (t < attack) return t / attack;
  const t0 = hold !== undefined ? hold : attack;
  if (t < t0) return 1;
  return Math.exp(-(t - t0) / tau);
}

export function makeBuf(seconds: number, sr: number): Float32Array {
  return new Float32Array(Math.max(1, Math.round(seconds * sr)));
}

/** One SFX recipe: fixed duration, normalisation peak, synthesis function. */
export interface SfxDef {
  dur: number;
  peak: number;
  make: (rng: () => number, sr: number) => Float32Array;
}

// ---------------------------------------------------------------------------
// Pitch-swept oscillator
// ---------------------------------------------------------------------------

export interface SweepOpts {
  start?: number;
  dur: number;
  f0: number;
  f1: number;
  curve?: number;
  wave?: "sine" | "saw" | "pulse" | "tri";
  width?: number;
  gain: number;
  attack?: number;
  tau?: number;
  hold?: number;
  /** smooth rise-fall "whoosh" envelope instead of perc decay */
  swell?: boolean;
  drive?: number;
  vibHz?: number;
  vibDepth?: number; // fraction (0.02 = +-2%)
  fmRatio?: number;
  fmIndex?: number;
  fmTau?: number;
  amHz?: number;
  amDepth?: number;
}

export function addSweep(buf: Float32Array, sr: number, o: SweepOpts): void {
  const wave = o.wave ?? "sine";
  const start = Math.max(0, Math.floor((o.start ?? 0) * sr));
  const n = Math.min(buf.length - start, Math.ceil(o.dur * sr));
  const attack = o.attack ?? 0.004;
  const tau = o.tau ?? o.dur * 0.35;
  const curve = o.curve ?? 1;
  let ph = 0;
  let fmPh = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const u = Math.pow(clamp(t / o.dur, 0, 1), curve);
    let f = expLerp(Math.max(1, o.f0), Math.max(1, o.f1), u);
    if (o.vibHz) f *= 1 + (o.vibDepth ?? 0.02) * Math.sin(2 * Math.PI * o.vibHz * t);
    const dt = f / sr;
    let x: number;
    switch (wave) {
      case "saw":
        x = sawAt(ph, dt);
        break;
      case "pulse":
        x = pulseAt(ph, dt, o.width ?? 0.5) * 2;
        break;
      case "tri":
        x = triAt(ph, f, sr);
        break;
      default:
        x = Math.sin(2 * Math.PI * ph);
    }
    if (o.fmIndex) {
      const fe = (o.fmIndex ?? 0) * Math.exp(-t / (o.fmTau ?? 0.05));
      x = Math.sin(2 * Math.PI * ph + fe * Math.sin(2 * Math.PI * fmPh));
      fmPh += (f * (o.fmRatio ?? 2)) / sr;
      if (fmPh >= 1) fmPh -= 1;
    }
    ph += dt;
    if (ph >= 1) ph -= 1;
    let env: number;
    if (o.swell) {
      const u = clamp(t / o.dur, 0, 1);
      env = Math.pow(Math.sin(Math.PI * u), 1.4);
      if (attack > 0 && t < attack) env *= t / attack;
    } else {
      env = envShape(t, attack, tau, o.hold);
    }
    if (o.amHz) env *= 1 - (o.amDepth ?? 0.3) * (0.5 + 0.5 * Math.sin(2 * Math.PI * o.amHz * t));
    let y = x * env * o.gain;
    if (o.drive) y = softClip(y, o.drive);
    buf[start + i] += y;
  }
}

// ---------------------------------------------------------------------------
// Filtered noise burst / sweep
// ---------------------------------------------------------------------------

export interface NoiseOpts {
  start?: number;
  dur: number;
  f0: number;
  f1?: number;
  curve?: number;
  q?: number;
  mode?: "lp" | "bp" | "hp";
  gain: number;
  attack?: number;
  tau?: number;
  hold?: number;
  poles?: number; // 1 = 2-pole SVF, 2 = two cascaded SVFs
  drive?: number;
  amHz?: number;
  amDepth?: number;
  amRandom?: boolean;
  /** smooth rise-fall "whoosh" envelope instead of perc decay */
  swell?: boolean;
  /** extra make-up gain after bp */
  bpGain?: number;
}

export function addNoise(buf: Float32Array, sr: number, rng: () => number, o: NoiseOpts): void {
  const start = Math.max(0, Math.floor((o.start ?? 0) * sr));
  const n = Math.min(buf.length - start, Math.ceil(o.dur * sr));
  const mode = o.mode ?? "bp";
  const q = o.q ?? 1.2;
  const f0 = Math.max(20, o.f0);
  const f1 = o.f1 ?? o.f0;
  const curve = o.curve ?? 1;
  const poles = o.poles ?? 1;
  const attack = o.attack ?? 0.003;
  const tau = o.tau ?? o.dur * 0.35;
  const s1 = new SVF(sr, f0, q);
  const s2 = poles > 1 ? new SVF(sr, f0, q) : null;
  const bpG = o.bpGain ?? 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 15) === 0) {
      const f = expLerp(f0, f1, Math.pow(clamp(t / o.dur, 0, 1), curve));
      s1.set(f, q);
      s2?.set(f, q);
    }
    let x = rng() * 2 - 1;
    s1.process(x);
    if (mode === "lp") x = s1.lp;
    else if (mode === "hp") x = s1.hp;
    else x = s1.bp * bpG;
    if (s2) {
      s2.process(x);
      x = mode === "lp" ? s2.lp : mode === "hp" ? s2.hp : s2.bp * bpG;
    }
    let env: number;
    if (o.swell) {
      const u = t / o.dur;
      env = Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 1.4);
      if (attack > 0 && t < attack) env *= t / attack;
    } else {
      env = envShape(t, attack, tau, o.hold);
    }
    if (o.amHz) env *= 1 - (o.amDepth ?? 0.4) * (0.5 + 0.5 * Math.sin(2 * Math.PI * o.amHz * t + (o.amRandom ? rng() * 6.28 : 0)));
    let y = x * env * o.gain;
    if (o.drive) y = softClip(y, o.drive);
    buf[start + i] += y;
  }
}

// ---------------------------------------------------------------------------
// Decaying sine partial (metal, bells, debris)
// ---------------------------------------------------------------------------

export interface PartialOpts {
  start?: number;
  freq: number;
  freqEnd?: number;
  dur?: number;
  tau: number;
  gain: number;
  attack?: number;
  hold?: number;
  beatHz?: number;
}

export function addPartial(buf: Float32Array, sr: number, o: PartialOpts): void {
  const start = Math.max(0, Math.floor((o.start ?? 0) * sr));
  const dur = Math.min(o.dur ?? o.tau * 6, o.tau * 8);
  const n = Math.min(buf.length - start, Math.ceil(dur * sr));
  const attack = o.attack ?? 0.002;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = o.freqEnd ? expLerp(o.freq, o.freqEnd, clamp(t / dur, 0, 1)) : o.freq;
    ph += f / sr;
    if (ph >= 1) ph -= 1;
    let y = Math.sin(2 * Math.PI * ph);
    if (o.beatHz) y = (y + Math.sin(2 * Math.PI * (ph + o.beatHz * t))) * 0.5;
    buf[start + i] += y * envShape(t, attack, o.tau, o.hold) * o.gain;
  }
}

// ---------------------------------------------------------------------------
// Formant voice — growls, grunts, chants, roars
// ---------------------------------------------------------------------------

export interface FormantDef {
  f: number;
  bw: number;
  g: number;
  fEnd?: number;
}

export interface VoiceOpts {
  start?: number;
  dur: number;
  f0: number;
  f1?: number;
  curve?: number;
  jitter?: number; // random pitch wobble depth (fraction)
  vibHz?: number;
  vibDepth?: number;
  formants: FormantDef[];
  source?: "saw" | "pulse" | "mixed";
  width?: number;
  breath?: number;
  body?: number; // direct lowpassed source mix
  bodyHz?: number;
  gain: number;
  attack?: number;
  hold?: number;
  tau?: number;
  amHz?: number;
  amDepth?: number;
  subHz?: number;
  subDepth?: number; // subharmonic buzz (amplitude modulation at subHz, fractional frequency)
  drive?: number;
  swell?: boolean;
}

export function addVoice(buf: Float32Array, sr: number, rng: () => number, o: VoiceOpts): void {
  const start = Math.max(0, Math.floor((o.start ?? 0) * sr));
  const n = Math.min(buf.length - start, Math.ceil(o.dur * sr));
  const source = o.source ?? "mixed";
  const width = o.width ?? 0.35;
  const attack = o.attack ?? 0.012;
  const tau = o.tau ?? o.dur * 0.3;
  const breath = o.breath ?? 0.05;
  const body = o.body ?? 0.1;
  const svfs = o.formants.map((fm) => new SVF(sr, fm.f, fm.f / fm.bw));
  const bodySvf = new SVF(sr, o.bodyHz ?? 420, 0.8);
  let ph = 0;
  let ph2 = 0.37;
  let jit = 0;
  let subPh = 0;
  const jitK = o.jitter ?? 0.01;
  const f0 = Math.max(15, o.f0);
  const f1 = Math.max(15, o.f1 ?? o.f0);
  const curve = o.curve ?? 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const u = Math.pow(clamp(t / o.dur, 0, 1), curve);
    let f = expLerp(f0, f1, u);
    if (o.vibHz) f *= 1 + (o.vibDepth ?? 0.03) * Math.sin(2 * Math.PI * o.vibHz * t);
    if (jitK > 0) {
      jit += (rng() * 2 - 1) * jitK;
      jit *= 0.992;
      jit = clamp(jit, -0.25, 0.25);
      f *= 1 + jit;
    }
    let src: number;
    const dt = f / sr;
    if (source === "saw") src = sawAt(ph, dt);
    else if (source === "pulse") src = pulseAt(ph, dt, width) * 1.6;
    else src = sawAt(ph, dt) * 0.55 + pulseAt(ph2, dt, width) * 0.85;
    ph += dt;
    if (ph >= 1) ph -= 1;
    ph2 += dt * 1.003;
    if (ph2 >= 1) ph2 -= 1;
    src += (rng() * 2 - 1) * breath * 1.5;
    let y = 0;
    for (let k = 0; k < svfs.length; k++) {
      const fm = o.formants[k];
      if ((i & 15) === 0) {
        const ff = expLerp(fm.f, fm.fEnd ?? fm.f, u);
        svfs[k].set(ff, ff / fm.bw);
      }
      svfs[k].process(src);
      y += svfs[k].bp * fm.g;
    }
    bodySvf.process(src);
    y += bodySvf.lp * body;
    if (o.subHz) {
      subPh += o.subHz / sr;
      if (subPh >= 1) subPh -= 1;
      // sub-harmonic growl: add a pulse-like modulation synced to a half-rate oscillator
      const sub = Math.sin(2 * Math.PI * subPh);
      y *= 1 + (o.subDepth ?? 0.4) * sub * (0.6 + 0.4 * Math.sin(2 * Math.PI * 3 * t));
    }
    if (o.amHz) y *= 1 - (o.amDepth ?? 0.5) * (0.5 + 0.5 * Math.sin(2 * Math.PI * o.amHz * t));
    if (o.drive) y = hardDrive(y * 1.1, o.drive);
    let env: number;
    if (o.swell) {
      const uu = clamp(t / o.dur, 0, 1);
      env = Math.pow(Math.sin(Math.PI * uu), 0.8);
    } else {
      env = envShape(t, attack, tau, o.hold);
    }
    buf[start + i] += y * env * o.gain;
  }
}

/** Short noisy click used for tongues, teeth, locks, bones. */
export function addClick(buf: Float32Array, sr: number, rng: () => number, start: number, freq: number, q: number, gain: number, tau = 0.008, mode: "bp" | "hp" | "lp" = "bp"): void {
  addNoise(buf, sr, rng, { start, dur: tau * 6 + 0.005, f0: freq, q, mode, gain, attack: 0.0008, tau });
}

/** Soft final glue: optional tiny room/echo within the SFX itself (wet added back). */
export function addSlapEcho(buf: Float32Array, sr: number, delaySec: number, feedback: number, mix: number, dampHz = 2400): void {
  const D = Math.max(1, Math.round(delaySec * sr));
  const coef = 1 - Math.exp((-2 * Math.PI * dampHz) / sr);
  const line = new Float32Array(buf.length);
  let lp = 0;
  for (let i = 0; i < buf.length; i++) {
    const d = i >= D ? line[i - D] : 0;
    lp += coef * (d - lp);
    line[i] = buf[i] + lp * feedback;
    buf[i] += d * mix;
  }
}
