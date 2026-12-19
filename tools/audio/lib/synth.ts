/**
 * synth.ts — in-house retro instruments (MIDI-inspired voices + drum kit).
 * Every voice is a pure factory returning a VoiceFn that renders one note to
 * a Float32Array. All randomness comes from the supplied seeded rng.
 */
import {
  SVF,
  adsr,
  clamp,
  expLerp,
  hardDrive,
  midiToFreq,
  percEnv,
  pulseAt,
  sawAt,
  sineAt,
  softClip,
  tailFade,
  triAt,
} from "./dsp.ts";

export type VoiceFn = (midi: number, gateSec: number, vel: number, sr: number, rng: () => number) => Float32Array;

// ---------------------------------------------------------------------------
// Brass — noble saw/pulse hybrid with filter envelope and delayed vibrato
// ---------------------------------------------------------------------------

export interface BrassOpts {
  attack?: number;
  release?: number;
  bright?: number;
  sus?: number;
  vib?: number;
  drive?: number;
  fifth?: number;
}

export function brassVoice(o: BrassOpts = {}): VoiceFn {
  const attack = o.attack ?? 0.04;
  const release = o.release ?? 0.16;
  const bright = o.bright ?? 1;
  const sus = o.sus ?? 0.82;
  const vibDepth = o.vib ?? 0.006;
  const drive = o.drive ?? 1.3;
  const fifth = o.fifth ?? 0;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = gate + release;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const det = [-0.004, 0.0045, 0.0];
    const ph = [rng(), rng(), rng()];
    const f0b = f0 * 1.4983; // optional fifth (horn-like)
    const svf = new SVF(sr, 800, 1.1);
    const base = 200 + f0 * 1.0;
    const range = (700 + 2800 * vel) * bright;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let vib = 0;
      if (gate > 0.4) vib = vibDepth * Math.min(1, Math.max(0, (t - 0.18) / 0.25)) * Math.sin(2 * Math.PI * 5.2 * t);
      const bend = 1 + vib;
      const a = sawAt(ph[0], (f0 * (1 + det[0]) * bend) / sr);
      const b = sawAt(ph[1], (f0 * (1 + det[1]) * bend) / sr);
      const p = pulseAt(ph[2], (f0 * (1 + det[2]) * bend) / sr, 0.4);
      ph[0] += (f0 * (1 + det[0]) * bend) / sr;
      if (ph[0] >= 1) ph[0] -= 1;
      ph[1] += (f0 * (1 + det[1]) * bend) / sr;
      if (ph[1] >= 1) ph[1] -= 1;
      ph[2] += (f0 * (1 + det[2]) * bend) / sr;
      if (ph[2] >= 1) ph[2] -= 1;
      let src = a * 0.42 + b * 0.42 + p * 0.5;
      if (fifth > 0) src += sawAt((ph[0] * 1.4983) % 1, (f0b * bend) / sr) * fifth;
      if ((i & 15) === 0) {
        const fenv = adsr(t, gate, 0.045, 0.32, 0.58, 0.1);
        const cut = clamp(base + range * fenv * (0.5 + 0.5 * vel), 160, 5600);
        svf.set(cut, 1.15);
      }
      svf.process(src);
      const amp = adsr(t, gate, Math.min(attack, gate * 0.5 + 0.002), 0.14, sus, release);
      out[i] = softClip(svf.lp * 0.8, drive) * amp * (0.45 + 0.55 * vel) * 0.62;
    }
    return out;
  };
}

// ---------------------------------------------------------------------------
// Reed / horn — nasal pulse+saw through a formant for intro calls & solos
// ---------------------------------------------------------------------------

export function reedVoice(o: { attack?: number; release?: number; vib?: number; formant?: number } = {}): VoiceFn {
  const attack = o.attack ?? 0.055;
  const release = o.release ?? 0.13;
  const vibDepth = o.vib ?? 0.008;
  const formant = o.formant ?? 1150;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = gate + release;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const svfLp = new SVF(sr, 2600, 0.8);
    const svfBp = new SVF(sr, formant, 2.4);
    let p1 = rng();
    let p2 = rng();
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let vib = 0;
      if (gate > 0.35) vib = vibDepth * Math.min(1, Math.max(0, (t - 0.15) / 0.25)) * Math.sin(2 * Math.PI * 5.4 * t);
      const f = f0 * (1 + vib);
      const x = sawAt(p1, f / sr) * 0.55 + pulseAt(p2, f / sr, 0.3) * 0.6 + (rng() * 2 - 1) * 0.03;
      p1 += f / sr;
      if (p1 >= 1) p1 -= 1;
      p2 += f / sr;
      if (p2 >= 1) p2 -= 1;
      svfLp.process(x);
      svfBp.process(svfLp.lp);
      const amp = adsr(t, gate, attack, 0.12, 0.86, release);
      out[i] = (svfLp.lp * 0.45 + svfBp.bp * 0.85) * amp * (0.5 + 0.5 * vel) * 0.55;
    }
    return out;
  };
}

// ---------------------------------------------------------------------------
// Pipe organ — additive drawbars with tremulant and a hint of chiff
// ---------------------------------------------------------------------------

export interface OrganOpts {
  bars?: number[];
  attack?: number;
  release?: number;
  vib?: number;
  chiff?: number;
}

const ORGAN_HARMONICS = [1, 2, 3, 4, 6, 8];
const ORGAN_LEVELS = [1.0, 0.55, 0.3, 0.36, 0.12, 0.16];

export function organVoice(o: OrganOpts = {}): VoiceFn {
  const bars = o.bars ?? ORGAN_LEVELS;
  const attack = o.attack ?? 0.014;
  const release = o.release ?? 0.08;
  const trem = o.vib ?? 0.03;
  const chiff = o.chiff ?? 0.07;
  const norm = bars.reduce((a, b) => a + Math.abs(b), 0) || 1;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = gate + release;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const ph = ORGAN_HARMONICS.map(() => 0);
    const phDet = ORGAN_HARMONICS.map(() => 0);
    const inc = ORGAN_HARMONICS.map((h) => (h * f0) / sr);
    const incDet = ORGAN_HARMONICS.map((h) => (h * 1.0025 * f0) / sr);
    const active = ORGAN_HARMONICS.map((h) => h * f0 < sr * 0.46);
    const svfChiff = new SVF(sr, 3200, 1.2);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let x = 0;
      for (let k = 0; k < ORGAN_HARMONICS.length; k++) {
        if (!active[k]) continue;
        const g = bars[k] ?? 0;
        x += (Math.sin(2 * Math.PI * ph[k]) * 0.7 + Math.sin(2 * Math.PI * phDet[k]) * 0.3) * g;
        ph[k] += inc[k];
        if (ph[k] >= 1) ph[k] -= 1;
        phDet[k] += incDet[k];
        if (phDet[k] >= 1) phDet[k] -= 1;
      }
      x /= norm;
      // chiff transient
      let c = 0;
      if (chiff > 0 && t < 0.05) {
        svfChiff.process((rng() * 2 - 1) * percEnv(t, 0.002, 0.012));
        c = svfChiff.bp * chiff;
      }
      const amp = adsr(t, gate, attack, 0.05, 0.96, release) * (1 + trem * Math.sin(2 * Math.PI * 5.6 * t));
      out[i] = (x + c) * amp * (0.65 + 0.35 * vel) * 0.55;
    }
    return out;
  };
}

// ---------------------------------------------------------------------------
// Choir — detuned saw ensemble through parallel vowel formant bandpasses
// ---------------------------------------------------------------------------

export type Vowel = "ah" | "oh" | "oo" | "eh";

export interface ChoirOpts {
  vowel?: Vowel;
  attack?: number;
  release?: number;
  vib?: number;
  breath?: number;
  sus?: number;
  body?: number;
}

const VOWELS: Record<Vowel, { f: [number, number, number]; bw: [number, number, number]; g: [number, number, number] }> = {
  ah: { f: [730, 1090, 2440], bw: [95, 115, 170], g: [1.0, 0.55, 0.26] },
  oh: { f: [450, 800, 2830], bw: [75, 95, 140], g: [1.0, 0.5, 0.2] },
  oo: { f: [325, 700, 2530], bw: [65, 85, 130], g: [1.0, 0.34, 0.13] },
  eh: { f: [530, 1840, 2480], bw: [85, 120, 160], g: [1.0, 0.5, 0.25] },
};

export function choirVoice(o: ChoirOpts = {}): VoiceFn {
  const vow = VOWELS[o.vowel ?? "ah"];
  const attack = o.attack ?? 0.22;
  const release = o.release ?? 0.35;
  const vibDepth = o.vib ?? 0.007;
  const breath = o.breath ?? 0.05;
  const sus = o.sus ?? 0.9;
  const body = o.body ?? 0.14;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = gate + release;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const dets = [-0.008, 0.0, 0.007];
    const vratios = [4.4, 5.1, 4.8];
    const ph = [rng(), rng(), rng()];
    const f1 = new SVF(sr, vow.f[0], vow.f[0] / vow.bw[0]);
    const f2 = new SVF(sr, vow.f[1], vow.f[1] / vow.bw[1]);
    const f3 = new SVF(sr, vow.f[2], vow.f[2] / vow.bw[2]);
    const bodyLp = new SVF(sr, Math.max(400, f0 * 2.2), 0.7);
    const atk = Math.min(attack, gate * 0.6 + 0.02);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const vibEnv = gate > 0.5 ? Math.min(1, Math.max(0, (t - 0.25) / 0.3)) : 0;
      let src = 0;
      for (let v = 0; v < 3; v++) {
        const f = f0 * (1 + dets[v]) * (1 + vibDepth * vibEnv * Math.sin(2 * Math.PI * vratios[v] * t + v));
        src += sawAt(ph[v], f / sr);
        ph[v] += f / sr;
        if (ph[v] >= 1) ph[v] -= 1;
      }
      src = src / 3 + (rng() * 2 - 1) * breath;
      f1.process(src);
      f2.process(src);
      f3.process(src);
      bodyLp.process(src);
      let y = f1.bp * vow.g[0] + f2.bp * vow.g[1] + f3.bp * vow.g[2] + bodyLp.lp * body;
      y = softClip(y * 1.4, 1.2);
      const amp = adsr(t, gate, atk, 0.2, sus, release);
      out[i] = y * amp * (0.55 + 0.45 * vel) * 0.75;
    }
    return out;
  };
}

// ---------------------------------------------------------------------------
// Strings pad — slow detuned saws, dark lowpass
// ---------------------------------------------------------------------------

export function stringVoice(o: { attack?: number; release?: number; bright?: number; vib?: number } = {}): VoiceFn {
  const attack = o.attack ?? 0.1;
  const release = o.release ?? 0.28;
  const bright = o.bright ?? 1;
  const vibDepth = o.vib ?? 0.005;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = gate + release;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const dets = [-0.007, 0.005, 0.0];
    const vrat = [4.9, 5.4, 5.1];
    const ph = [rng(), rng(), rng()];
    const svf = new SVF(sr, 1800 * bright, 0.8);
    const atk = Math.min(attack, gate * 0.45 + 0.01);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const vibEnv = Math.min(1, Math.max(0, (t - 0.2) / 0.3));
      let src = 0;
      for (let v = 0; v < 3; v++) {
        const f = f0 * (1 + dets[v]) * (1 + vibDepth * vibEnv * Math.sin(2 * Math.PI * vrat[v] * t));
        src += sawAt(ph[v], f / sr);
        ph[v] += f / sr;
        if (ph[v] >= 1) ph[v] -= 1;
      }
      if ((i & 31) === 0) {
        const cut = clamp(700 + 1100 * bright + f0 * 1.6 + 900 * vel, 500, 5200);
        svf.set(cut, 0.8);
      }
      svf.process(src / 3);
      const amp = adsr(t, gate, atk, 0.25, 0.9, release);
      out[i] = svf.lp * amp * (0.55 + 0.45 * vel) * 0.8;
    }
    return out;
  };
}

// ---------------------------------------------------------------------------
// Bass — soft synth bass (title/dungeon) and distorted metal bass (combat/boss)
// ---------------------------------------------------------------------------

export function bassVoice(o: { style?: "soft" | "metal"; drive?: number; bright?: number; sub?: number } = {}): VoiceFn {
  const style = o.style ?? "soft";
  const bright = o.bright ?? 1;
  const drive = o.drive ?? 2.4;
  const subMix = o.sub ?? 0.35;
  if (style === "soft") {
    return (midi, gate, vel, sr, rng) => {
      const f0 = midiToFreq(midi);
      const release = 0.14;
      const total = gate + release;
      const n = Math.max(1, Math.ceil(total * sr));
      const out = new Float32Array(n);
      let pTri = 0;
      let pPls = 0.25;
      const svf = new SVF(sr, 600, 0.9);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const tri = triAt(pTri, f0, sr);
        const pls = pulseAt(pPls, f0 / sr, 0.5);
        pTri += f0 / sr;
        if (pTri >= 1) pTri -= 1;
        pPls += f0 / sr;
        if (pPls >= 1) pPls -= 1;
        if ((i & 31) === 0) {
          const fenv = adsr(t, gate, 0.008, 0.28, 0.45, 0.05);
          svf.set(clamp(140 + f0 * 2.2 + (350 + 700 * vel) * fenv * bright, 120, 2400), 1.1);
        }
        svf.process(tri * 0.62 + pls * 0.55);
        const amp = adsr(t, gate, 0.012, 0.22, 0.72, release);
        out[i] = softClip(svf.lp * 0.9, 1.1) * amp * (0.55 + 0.45 * vel) * 0.7;
      }
      return out;
    };
  }
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const release = 0.06;
    const total = gate + release;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    let pSaw = rng();
    let pSaw2 = rng();
    let pPls = rng();
    let pSub = 0;
    const svf = new SVF(sr, 500, 2.2);
    const svfPost = new SVF(sr, 1900, 0.8);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const dt = f0 / sr;
      const saw = sawAt(pSaw, dt) * 0.5 + sawAt(pSaw2, dt * 1.004) * 0.35;
      const pls = pulseAt(pPls, dt, 0.32) * 0.6;
      const sub = Math.sin(2 * Math.PI * pSub) * subMix;
      pSaw += dt;
      if (pSaw >= 1) pSaw -= 1;
      pSaw2 += dt * 1.004;
      if (pSaw2 >= 1) pSaw2 -= 1;
      pPls += dt;
      if (pPls >= 1) pPls -= 1;
      pSub += dt;
      if (pSub >= 1) pSub -= 1;
      if ((i & 15) === 0) {
        const fenv = adsr(t, gate, 0.005, 0.18, 0.35, 0.04);
        svf.set(clamp(110 + f0 * 2.5 + (500 + 1500 * vel) * fenv * bright, 100, 2600), 2.3);
      }
      svf.process(saw + pls + sub);
      const drv = hardDrive(svf.lp * 1.1, drive * (0.7 + 0.3 * vel));
      svfPost.process(drv);
      const amp = adsr(t, gate, 0.006, 0.2, 0.78, release);
      out[i] = svfPost.lp * amp * (0.55 + 0.45 * vel) * 0.62;
    }
    return out;
  };
}

// ---------------------------------------------------------------------------
// Power chord — distorted detuned saws (root + fifth + octave)
// ---------------------------------------------------------------------------

export function powerChordVoice(o: { drive?: number; bright?: number; sus?: number; release?: number } = {}): VoiceFn {
  const drive = o.drive ?? 4.2;
  const bright = o.bright ?? 1;
  const sus = o.sus ?? 0.8;
  const release = o.release ?? 0.06;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = gate + release;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    // root, fifth, octave; each with two detuned saws
    const ratios = [1, 1.4983, 2, 2, 2.9966, 1.003];
    const amps = [0.5, 0.36, 0.28, 0.22, 0.14, 0.42];
    const ph = ratios.map(() => rng());
    const svfPre = new SVF(sr, 2400, 0.9);
    const svfPostLp = new SVF(sr, 2500 * bright, 0.75);
    const hp = new SVF(sr, 95, 0.8);
    // short palm-muted chugs sound darker and decay faster
    const chug = gate < 0.17;
    const decTau = chug ? 0.09 : 0.35;
    const cutMul = chug ? 0.52 : 1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let src = 0;
      for (let v = 0; v < ratios.length; v++) {
        const dt = (f0 * ratios[v]) / sr;
        src += sawAt(ph[v], dt) * amps[v];
        ph[v] += dt;
        if (ph[v] >= 1) ph[v] -= 1;
      }
      if ((i & 15) === 0) {
        const fenv = adsr(t, gate, 0.004, chug ? 0.08 : 0.4, chug ? 0.3 : 0.62, 0.05);
        svfPre.set(clamp(240 + (700 + 2100 * fenv) * cutMul * (0.6 + 0.4 * vel), 180, 3600), 0.95);
      }
      hp.process(src);
      svfPre.process(hp.hp);
      const d = hardDrive(svfPre.lp * 1.5, drive * (0.65 + 0.35 * vel));
      svfPostLp.process(d);
      // amp envelope: pick attack, fast initial decay (chug) or sustained crunch
      const amp = adsr(t, gate, 0.004, chug ? 0.1 : 0.3, chug ? 0.2 : sus, release);
      out[i] = svfPostLp.lp * amp * (0.55 + 0.45 * vel) * 0.42;
    }
    return out;
  };
}

// ---------------------------------------------------------------------------
// Lead — urgent saw or square lead with scoop + vibrato
// ---------------------------------------------------------------------------

export interface LeadOpts {
  wave?: "saw" | "square";
  attack?: number;
  release?: number;
  bright?: number;
  vib?: number;
  drive?: number;
  scoop?: number;
}

export function leadVoice(o: LeadOpts = {}): VoiceFn {
  const wave = o.wave ?? "saw";
  const attack = o.attack ?? 0.012;
  const release = o.release ?? 0.1;
  const bright = o.bright ?? 1;
  const vibDepth = o.vib ?? 0.007;
  const drive = o.drive ?? 1.8;
  const scoopCents = o.scoop ?? 0.025;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = gate + release;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const ph = [rng(), rng(), rng()];
    const svf = new SVF(sr, 2500, 1.6);
    const fMax = Math.min(f0 * 9, 5200);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const vibEnv = gate > 0.28 ? Math.min(1, Math.max(0, (t - 0.12) / 0.18)) : 0;
      const vib = 1 + vibDepth * vibEnv * Math.sin(2 * Math.PI * 5.8 * t);
      const bend = vib * (1 - scoopCents * Math.exp(-t / 0.018));
      const f = f0 * bend;
      const dt = f / sr;
      let src: number;
      if (wave === "square") {
        src = pulseAt(ph[0], dt, 0.5) * 0.7 + pulseAt(ph[1], dt * 1.004, 0.25) * 0.45 + sawAt(ph[2], dt * 0.995) * 0.25;
      } else {
        src = sawAt(ph[0], dt) * 0.5 + sawAt(ph[1], dt * 1.005) * 0.4 + pulseAt(ph[2], dt, 0.38) * 0.42;
      }
      ph[0] += dt;
      if (ph[0] >= 1) ph[0] -= 1;
      ph[1] += dt * 1.004;
      if (ph[1] >= 1) ph[1] -= 1;
      ph[2] += dt * 0.995;
      if (ph[2] >= 1) ph[2] -= 1;
      if ((i & 15) === 0) {
        const fenv = adsr(t, gate, 0.01, 0.22, 0.6, 0.06);
        const cut = clamp(380 + f0 * 1.8 + (1700 + 1900 * fenv) * bright * (0.55 + 0.45 * vel), 300, Math.max(1600, fMax));
        svf.set(cut, 1.7);
      }
      svf.process(src);
      const amp = adsr(t, gate, attack, 0.14, 0.82, release);
      out[i] = softClip(svf.lp * 1.1, drive) * amp * (0.55 + 0.45 * vel) * 0.5;
    }
    return out;
  };
}

// ---------------------------------------------------------------------------
// Pluck — Karplus-Strong harp / lute / pizzicato
// ---------------------------------------------------------------------------

export function pluckVoice(o: { tau?: number; tail?: number; pick?: number; damp?: number; bright?: number } = {}): VoiceFn {
  const tau = o.tau ?? 0.9;
  const tail = o.tail ?? 0.8;
  const pick = o.pick ?? 0.25;
  const bright = o.bright ?? 0.55;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = Math.min(4.5, gate + tail);
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const N = Math.max(2, Math.round(sr / f0 - 0.5));
    const line = new Float32Array(N);
    // excitation: lowpassed noise burst (brighter with velocity)
    let lp = 0;
    const lpC = clamp(bright + 0.3 * vel, 0.1, 0.95);
    for (let i = 0; i < N; i++) {
      const w = rng() * 2 - 1;
      lp += lpC * (w - lp);
      line[i] = lp;
    }
    const decay = Math.exp(-N / (tau * sr));
    const damp = 0.5; // averaging filter amount
    let idx = 0;
    const totalGain = 0.55;
    for (let i = 0; i < n; i++) {
      const cur = line[idx];
      const nxt = line[(idx + 1) % N];
      const avg = cur * (1 - damp) + nxt * damp;
      line[idx] = avg * decay;
      idx++;
      if (idx === N) idx = 0;
      let y = cur * totalGain;
      if (pick > 0 && i < 0.012 * sr) y += (rng() * 2 - 1) * pick * (1 - i / (0.012 * sr));
      out[i] = y;
    }
    // gentle amp smoothing at note-off/end to guarantee click-free end
    const fade = Math.min(n, Math.floor(0.03 * sr));
    for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
    return out;
  };
}

// ---------------------------------------------------------------------------
// Bell — tolling orchestral / tubular bell (inharmonic additive partials)
// ---------------------------------------------------------------------------

export function bellVoice(o: { decay?: number; strike?: number; bright?: number; sub?: number } = {}): VoiceFn {
  const decay = o.decay ?? 1.7;
  const strike = o.strike ?? 0.25;
  const bright = o.bright ?? 1;
  const subAmt = o.sub ?? 1;
  const ratios = [0.5, 1.0, 1.183, 1.506, 2.0, 2.514, 2.662, 3.011, 4.166, 5.433];
  const amps = [0.5 * subAmt, 1.0, 0.55, 0.3, 0.5, 0.22, 0.18, 0.26, 0.14 * bright, 0.08 * bright];
  const dmult = [0.75, 1.0, 0.78, 0.55, 0.65, 0.45, 0.4, 0.36, 0.28, 0.22];
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = Math.min(9, decay * 5.2 + 0.1);
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const active = ratios.map((r, k) => f0 * r < sr * 0.46 && amps[k] > 0.001);
    const ph = ratios.map(() => 0);
    const lpNoise = new SVF(sr, 2600, 0.7);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let y = 0;
      for (let k = 0; k < ratios.length; k++) {
        if (!active[k]) continue;
        const fk = f0 * ratios[k];
        const tk = Math.exp(-t / (decay * dmult[k]));
        y += Math.sin(2 * Math.PI * ph[k]) * amps[k] * tk;
        ph[k] += fk / sr;
        if (ph[k] >= 1) ph[k] -= 1;
      }
      // beating shimmer on the prime
      y += Math.sin(2 * Math.PI * (f0 * 1.0015) * t) * 0.35 * Math.exp(-t / (decay * 0.9));
      if (strike > 0 && t < 0.03) {
        lpNoise.process((rng() * 2 - 1) * Math.exp(-t / 0.006));
        y += lpNoise.bp * strike * 0.8;
      }
      const att = t < 0.004 ? t / 0.004 : 1;
      out[i] = y * att * 0.24 * (0.55 + 0.45 * vel);
    }
    tailFade(out, sr, 0.08, 0);
    return out;
  };
}

// ---------------------------------------------------------------------------
// Glass / FM bell — drips, sparkles, chimes
// ---------------------------------------------------------------------------

export interface GlassOpts {
  ratio?: number;
  index?: number;
  decay?: number;
  drop?: number;
  tail?: number;
  glass?: number;
  attack?: number;
}

export function glassBellVoice(o: GlassOpts = {}): VoiceFn {
  const ratio = o.ratio ?? 3.5;
  const index = o.index ?? 2.2;
  const decay = o.decay ?? 0.45;
  const drop = o.drop ?? 0;
  const glass = o.glass ?? 0.25;
  const attack = o.attack ?? 0.004;
  const tail = o.tail ?? 0.05;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi);
    const total = Math.min(6, Math.max(gate, decay * 5) + tail);
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    let pc = 0;
    let pm = 0;
    let pg = 0;
    const fm = f0 * ratio;
    const fg = f0 * 2.756;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const bend = drop !== 0 ? 1 + drop * Math.exp(-t / 0.035) : 1;
      const f = f0 * bend;
      const modEnv = Math.exp(-t / (decay * 0.35));
      const c = Math.sin(2 * Math.PI * pc + index * modEnv * Math.sin(2 * Math.PI * pm));
      pc += f / sr;
      if (pc >= 1) pc -= 1;
      pm += (fm * bend) / sr;
      if (pm >= 1) pm -= 1;
      let y = c * percEnv(t, attack, decay);
      if (glass > 0 && fg < sr * 0.46) {
        y += Math.sin(2 * Math.PI * pg) * glass * percEnv(t, attack * 0.5, decay * 0.5);
        pg += (fg * bend) / sr;
        if (pg >= 1) pg -= 1;
      }
      out[i] = y * 0.36 * (0.5 + 0.5 * vel);
    }
    tailFade(out, sr, 0.03, 0);
    return out;
  };
}

// ---------------------------------------------------------------------------
// Timpani & taiko & drum kit (unpitched drums addressed by GM-ish midi keys)
// ---------------------------------------------------------------------------

export interface TimpaniOpts {
  decay?: number;
  noise?: number;
  tune?: number;
  drive?: number;
}

export function timpaniVoice(o: TimpaniOpts = {}): VoiceFn {
  const decay = o.decay ?? 0.55;
  const noiseAmt = o.noise ?? 0.45;
  const tune = o.tune ?? 1;
  const drive = o.drive ?? 1.2;
  return (midi, gate, vel, sr, rng) => {
    const f0 = midiToFreq(midi) * tune;
    const total = Math.min(4, decay * 5.5 + 0.05);
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    let p1 = 0;
    let p2 = 0;
    let p3 = 0;
    const lpN = new SVF(sr, 300, 0.8);
    const bpClick = new SVF(sr, 1100, 1.4);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const bendT = 1 + 0.28 * Math.exp(-t / 0.022);
      const f = f0 * bendT;
      const y1 = Math.sin(2 * Math.PI * p1);
      const y2 = Math.sin(2 * Math.PI * p2) * 0.32 * Math.exp(-t / (decay * 0.35));
      const y3 = Math.sin(2 * Math.PI * p3) * 0.14 * Math.exp(-t / (decay * 0.22));
      p1 += f / sr;
      if (p1 >= 1) p1 -= 1;
      p2 += (f * 1.5) / sr;
      if (p2 >= 1) p2 -= 1;
      p3 += (f * 1.98) / sr;
      if (p3 >= 1) p3 -= 1;
      let body = (y1 + y2 + y3) * percEnv(t, 0.003, decay);
      let nz = 0;
      if (noiseAmt > 0) {
        lpN.process((rng() * 2 - 1) * Math.exp(-t / 0.028));
        nz += lpN.lp * noiseAmt * 1.6;
        bpClick.process((rng() * 2 - 1) * Math.exp(-t / 0.004));
        nz += bpClick.bp * 0.35;
      }
      out[i] = softClip((body + nz) * 1.2, drive) * 0.5 * (0.5 + 0.5 * vel);
    }
    tailFade(out, sr, 0.05, 0);
    return out;
  };
}

export interface KitProfile {
  kickTune?: number;
  kickTau?: number;
  kickDrive?: number;
  kickClick?: number;
  snareTau?: number;
  snareTone?: number;
  snareBright?: number;
  hatCut?: number;
  hatTau?: number;
  taikoFreq?: number;
  taikoTau?: number;
  tomBase?: number;
  crashTau?: number;
}

interface DrumHit {
  (vel: number, sr: number, rng: () => number): Float32Array;
}

export function makeKick(p: KitProfile = {}): DrumHit {
  const tune = p.kickTune ?? 1;
  const tau = p.kickTau ?? 0.14;
  const drv = p.kickDrive ?? 1.6;
  const click = p.kickClick ?? 0.45;
  return (vel, sr, rng) => {
    const total = tau * 5 + 0.04;
    const n = Math.ceil(total * sr);
    const out = new Float32Array(n);
    let ph = 0;
    const svf = new SVF(sr, 1800, 0.7);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = (46 + 150 * Math.exp(-t / 0.028)) * tune;
      ph += f / sr;
      const body = Math.sin(2 * Math.PI * ph) * percEnv(t, 0.0015, tau);
      let c = 0;
      if (click > 0) {
        svf.process((rng() * 2 - 1) * Math.exp(-t / 0.004));
        c = svf.bp * click * 0.9;
      }
      out[i] = softClip((body * 1.25 + c) * 1.3, drv * (0.7 + 0.3 * vel)) * (0.6 + 0.4 * vel) * 0.72;
    }
    tailFade(out, sr, 0.03, 0);
    return out;
  };
}

export function makeSnare(p: KitProfile = {}): DrumHit {
  const tau = p.snareTau ?? 0.115;
  const toneF = p.snareTone ?? 185;
  const bright = p.snareBright ?? 1;
  return (vel, sr, rng) => {
    const total = tau * 5 + 0.04;
    const n = Math.ceil(total * sr);
    const out = new Float32Array(n);
    const hp = new SVF(sr, 1100 * bright, 0.8);
    const lp = new SVF(sr, 6200, 0.7);
    let p1 = 0;
    let p2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      // noise through bandpass-ish: hp then lp
      const w = rng() * 2 - 1;
      hp.process(w);
      lp.process(hp.hp);
      const noise = lp.lp * percEnv(t, 0.001, tau) * 1.25;
      const t1 = Math.sin(2 * Math.PI * p1) * percEnv(t, 0.001, tau * 0.5) * 0.55;
      const t2 = (triAt(p2, toneF * 1.78, sr) * 0.35 + Math.sin(2 * Math.PI * p2) * 0.25) * percEnv(t, 0.001, tau * 0.32);
      p1 += (toneF * (1 + 0.25 * Math.exp(-t / 0.02))) / sr;
      if (p1 >= 1) p1 -= 1;
      p2 += (toneF * 1.78) / sr;
      if (p2 >= 1) p2 -= 1;
      out[i] = softClip((noise + t1 + t2) * 1.15, 1.25) * (0.6 + 0.4 * vel) * 0.62;
    }
    tailFade(out, sr, 0.035, 0);
    return out;
  };
}

export function makeHat(open: boolean, p: KitProfile = {}): DrumHit {
  const cut = p.hatCut ?? 6200;
  const tau = open ? 0.2 : (p.hatTau ?? 0.032);
  return (vel, sr, rng) => {
    const total = tau * 5 + 0.02;
    const n = Math.ceil(total * sr);
    const out = new Float32Array(n);
    const hp = new SVF(sr, cut, 0.9);
    const hp2 = new SVF(sr, cut, 0.9);
    // metallic partial cluster
    const f1 = 7340;
    const f2 = 9120;
    const f3 = 10450;
    let p1 = 0;
    let p2 = 0.3;
    let p3 = 0.6;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let x = rng() * 2 - 1;
      hp.process(x);
      hp2.process(hp.hp);
      x = hp2.hp;
      const met = (Math.sin(2 * Math.PI * p1) + Math.sin(2 * Math.PI * p2) + Math.sin(2 * Math.PI * p3)) * 0.11;
      p1 += f1 / sr;
      if (p1 >= 1) p1 -= 1;
      p2 += f2 / sr;
      if (p2 >= 1) p2 -= 1;
      p3 += f3 / sr;
      if (p3 >= 1) p3 -= 1;
      out[i] = (x * 0.9 + met) * percEnv(t, 0.001, tau) * (0.5 + 0.5 * vel) * (open ? 0.34 : 0.3);
    }
    tailFade(out, sr, 0.025, 0);
    return out;
  };
}

export function makeCrash(p: KitProfile = {}): DrumHit {
  const tau = p.crashTau ?? 0.55;
  return (vel, sr, rng) => {
    const total = Math.min(3, tau * 4.5 + 0.05);
    const n = Math.ceil(total * sr);
    const out = new Float32Array(n);
    const hp = new SVF(sr, 3400, 0.7);
    const lp = new SVF(sr, 9000, 0.6);
    const freqs = [2810, 3670, 4430, 5290, 6410, 7730];
    const ph = freqs.map(() => rng());
    const taus = [0.7, 0.55, 0.5, 0.42, 0.35, 0.28];
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      hp.process(rng() * 2 - 1);
      lp.process(hp.hp);
      let y = lp.lp * percEnv(t, 0.003, tau) * 1.1;
      for (let k = 0; k < freqs.length; k++) {
        y += Math.sin(2 * Math.PI * ph[k]) * 0.09 * percEnv(t, 0.003, tau * taus[k]);
        ph[k] += freqs[k] / sr;
        if (ph[k] >= 1) ph[k] -= 1;
      }
      out[i] = y * (0.5 + 0.5 * vel) * 0.42;
    }
    tailFade(out, sr, 0.25, 0);
    return out;
  };
}

export function makeTom(freq: number, p: KitProfile = {}): DrumHit {
  return (vel, sr, rng) => {
    const tau = 0.15;
    const total = tau * 5 + 0.04;
    const n = Math.ceil(total * sr);
    const out = new Float32Array(n);
    let ph = 0;
    const lp = new SVF(sr, 700, 0.8);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = freq * (1 + 0.55 * Math.exp(-t / 0.03));
      ph += f / sr;
      if (ph >= 1) ph -= 1;
      const body = Math.sin(2 * Math.PI * ph) * percEnv(t, 0.002, tau);
      lp.process((rng() * 2 - 1) * Math.exp(-t / 0.02));
      const y = body + lp.lp * 0.5;
      out[i] = softClip(y * 1.15, 1.3) * (0.55 + 0.45 * vel) * 0.6;
    }
    tailFade(out, sr, 0.03, 0);
    return out;
  };
}

export function makeTaiko(p: KitProfile = {}): DrumHit {
  const freq = p.taikoFreq ?? 62;
  const tau = p.taikoTau ?? 0.32;
  return (vel, sr, rng) => {
    const total = tau * 5 + 0.05;
    const n = Math.ceil(total * sr);
    const out = new Float32Array(n);
    let ph = 0;
    const lp = new SVF(sr, 260, 0.9);
    const stick = new SVF(sr, 900, 1.2);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = freq * (1 + 0.45 * Math.exp(-t / 0.04));
      ph += f / sr;
      if (ph >= 1) ph -= 1;
      const body = Math.sin(2 * Math.PI * ph) * percEnv(t, 0.003, tau);
      const mode2 = Math.sin(2 * Math.PI * ph * 1.52) * 0.28 * percEnv(t, 0.003, tau * 0.4);
      lp.process((rng() * 2 - 1) * Math.exp(-t / 0.045));
      stick.process((rng() * 2 - 1) * Math.exp(-t / 0.007));
      const y = body * 1.2 + mode2 + lp.lp * 0.9 + stick.bp * 0.5;
      out[i] = softClip(y * 1.25, 1.7 * (0.75 + 0.25 * vel)) * (0.55 + 0.45 * vel) * 0.62;
    }
    tailFade(out, sr, 0.06, 0);
    return out;
  };
}

export function makeRide(vel: number, sr: number, rng: () => number): Float32Array {
  const tau = 0.28;
  const total = 1.4;
  const n = Math.ceil(total * sr);
  const out = new Float32Array(n);
  const hp = new SVF(sr, 5200, 0.9);
  const ping = 5120;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    hp.process(rng() * 2 - 1);
    const y = hp.hp * percEnv(t, 0.001, tau) * 0.5 + Math.sin(2 * Math.PI * ph) * 0.16 * percEnv(t, 0.001, tau * 0.35);
    ph += ping / sr;
    if (ph >= 1) ph -= 1;
    out[i] = y * (0.5 + 0.5 * vel) * 0.3;
  }
  tailFade(out, sr, 0.2, 0);
  return out;
}

/** GM-ish drum keys used in notation maps. */
export const DRUM_KEYS = {
  k: 36, // kick
  s: 38, // snare
  r: 37, // rim / side-stick
  h: 42, // closed hat
  o: 46, // open hat
  c: 49, // crash
  rd: 51, // ride
  t1: 45, // low tom
  t2: 47, // mid tom
  t3: 50, // high tom
  tf: 41, // floor tom
  ta: 64, // taiko (high)
  tb: 65, // taiko (low/big)
  an: 67, // anvil / metallic hit
  sh: 55, // shaker / splash
} as const;

export function makeAnvil(vel: number, sr: number, rng: () => number): Float32Array {
  const tau = 0.35;
  const total = 1.6;
  const n = Math.ceil(total * sr);
  const out = new Float32Array(n);
  const freqs = [523, 811, 1190, 1733, 2410, 3180];
  const amps = [1, 0.8, 0.6, 0.45, 0.3, 0.2];
  const ph = freqs.map(() => 0);
  const hp = new SVF(sr, 2500, 0.7);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let y = 0;
    for (let k = 0; k < freqs.length; k++) {
      y += Math.sin(2 * Math.PI * ph[k]) * amps[k] * percEnv(t, 0.001, tau / (1 + k * 0.35));
      ph[k] += (freqs[k] * (1 + 0.0008 * k)) / sr;
      if (ph[k] >= 1) ph[k] -= 1;
    }
    hp.process((rng() * 2 - 1) * Math.exp(-t / 0.012));
    y = y * 0.32 + hp.hp * 0.6;
    out[i] = softClip(y, 1.4) * (0.55 + 0.45 * vel) * 0.38;
  }
  tailFade(out, sr, 0.15, 0);
  return out;
}

export function makeRim(vel: number, sr: number, rng: () => number): Float32Array {
  const total = 0.12;
  const n = Math.ceil(total * sr);
  const out = new Float32Array(n);
  const bp = new SVF(sr, 1750, 2.2);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    bp.process((rng() * 2 - 1) * Math.exp(-t / 0.004));
    const y = bp.bp * 0.9 + Math.sin(2 * Math.PI * ph) * 0.5 * Math.exp(-t / 0.012) + Math.sin(2 * Math.PI * ph * 2.42) * 0.25 * Math.exp(-t / 0.008);
    ph += 440 / sr;
    out[i] = softClip(y * 1.3, 1.5) * (0.5 + 0.5 * vel) * 0.45;
  }
  tailFade(out, sr, 0.02, 0);
  return out;
}

export function makeShaker(vel: number, sr: number, rng: () => number): Float32Array {
  const total = 0.11;
  const n = Math.ceil(total * sr);
  const out = new Float32Array(n);
  const hp = new SVF(sr, 7200, 0.8);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    hp.process(rng() * 2 - 1);
    out[i] = hp.hp * percEnv(t, 0.012, 0.03) * (0.5 + 0.5 * vel) * 0.24;
  }
  tailFade(out, sr, 0.03, 0);
  return out;
}

/** Drum kit voice: midi selects drum key (see DRUM_KEYS), gate unused. */
export function drumKitVoice(profile: KitProfile = {}): VoiceFn {
  const kick = makeKick(profile);
  const snare = makeSnare(profile);
  const hatC = makeHat(false, profile);
  const hatO = makeHat(true, profile);
  const crash = makeCrash(profile);
  const tomLo = makeTom(105, profile);
  const tomMid = makeTom(142, profile);
  const tomHi = makeTom(190, profile);
  const floor = makeTom(78, profile);
  const taikoHi = makeTaiko({ taikoFreq: profile.taikoFreq ?? 78, taikoTau: (profile.taikoTau ?? 0.3) * 0.8 });
  const taikoLo = makeTaiko({ taikoFreq: profile.taikoFreq ?? 64, taikoTau: profile.taikoTau ?? 0.32 });
  const kickBig = makeKick({ ...profile, kickTune: (profile.kickTune ?? 1) * 0.82, kickTau: (profile.kickTau ?? 0.14) * 1.25 });
  return (midi, _gate, vel, sr, rng) => {
    switch (midi) {
      case DRUM_KEYS.k:
        return kick(vel, sr, rng);
      case DRUM_KEYS.s:
        return snare(vel, sr, rng);
      case DRUM_KEYS.r:
        return makeRim(vel, sr, rng);
      case DRUM_KEYS.h:
        return hatC(vel, sr, rng);
      case DRUM_KEYS.o:
        return hatO(vel, sr, rng);
      case DRUM_KEYS.c:
        return crash(vel, sr, rng);
      case DRUM_KEYS.rd:
        return makeRide(vel, sr, rng);
      case DRUM_KEYS.t1:
        return tomLo(vel, sr, rng);
      case DRUM_KEYS.t2:
        return tomMid(vel, sr, rng);
      case DRUM_KEYS.t3:
        return tomHi(vel, sr, rng);
      case DRUM_KEYS.tf:
        return floor(vel, sr, rng);
      case DRUM_KEYS.ta:
        return taikoHi(vel, sr, rng);
      case DRUM_KEYS.tb:
        return taikoLo(vel, sr, rng);
      case DRUM_KEYS.an:
        return makeAnvil(vel, sr, rng);
      case DRUM_KEYS.sh:
        return makeShaker(vel, sr, rng);
      default:
        return kick(vel, sr, rng);
    }
  };
}
