/**
 * sfx-creatures.ts — monster vocalisations & boss SFX.
 * Formant-synthesised voices, bone/spider textures, and the Ashen Warden's roars.
 */
import { SVF, clamp, expLerp, softClip } from "../lib/dsp.ts";
import { addClick, addNoise, addPartial, addSweep, addVoice, makeBuf, type SfxDef } from "../lib/sfxkit.ts";

export const SFX_CREATURES: Record<string, SfxDef> = {
  // -------------------------------------------------------------------------
  // Ghoul
  // -------------------------------------------------------------------------
  ghoul_alert: {
    dur: 0.6,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.6, sr);
      // rising snarl/wail: main nasal voice rising in pitch & opening formants
      addVoice(b, sr, rng, {
        dur: 0.58,
        f0: 155,
        f1: 330,
        curve: 1.15,
        jitter: 0.045,
        vibHz: 6.5,
        vibDepth: 0.03,
        formants: [
          { f: 500, fEnd: 760, bw: 95, g: 1.0 },
          { f: 1350, fEnd: 1950, bw: 140, g: 0.72 },
          { f: 2600, fEnd: 2850, bw: 200, g: 0.3 },
        ],
        source: "pulse",
        width: 0.3,
        breath: 0.16,
        body: 0.2,
        bodyHz: 500,
        gain: 1.25,
        swell: true,
        amHz: 23,
        amDepth: 0.38,
        drive: 1.7,
      });
      // lower growl harmony a fifth below, entering mid-way
      addVoice(b, sr, rng, {
        start: 0.1,
        dur: 0.48,
        f0: 108,
        f1: 206,
        curve: 1.1,
        jitter: 0.05,
        formants: [
          { f: 430, fEnd: 620, bw: 90, g: 1.0 },
          { f: 1100, fEnd: 1500, bw: 130, g: 0.5 },
        ],
        source: "saw",
        breath: 0.2,
        body: 0.25,
        bodyHz: 380,
        gain: 0.6,
        swell: true,
        drive: 1.4,
      });
      // raspy breath swell
      addNoise(b, sr, rng, { dur: 0.58, f0: 1700, f1: 2400, q: 1.8, mode: "bp", gain: 0.22, swell: true, amHz: 27, amDepth: 0.5 });
      return b;
    },
  },

  ghoul_pain: {
    dur: 0.3,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.3, sr);
      // short choked shriek: high, fast downward drop, abruptly cut
      addVoice(b, sr, rng, {
        dur: 0.24,
        f0: 520,
        f1: 300,
        curve: 0.7,
        jitter: 0.06,
        formants: [
          { f: 900, fEnd: 760, bw: 120, g: 1.0 },
          { f: 1750, fEnd: 1500, bw: 170, g: 0.75 },
          { f: 2950, bw: 220, g: 0.3 },
        ],
        source: "pulse",
        width: 0.25,
        breath: 0.28,
        body: 0.1,
        gain: 1.2,
        attack: 0.006,
        hold: 0.035,
        tau: 0.06,
        drive: 2.0,
      });
      // choke: noise burst with fast LP closing
      addNoise(b, sr, rng, { start: 0.02, dur: 0.22, f0: 2600, f1: 500, q: 1.2, mode: "lp", gain: 0.5, attack: 0.01, tau: 0.06 });
      addClick(b, sr, rng, 0.0, 1600, 2.0, 0.4, 0.006);
      addClick(b, sr, rng, 0.21, 900, 1.5, 0.3, 0.01);
      return b;
    },
  },

  ghoul_die: {
    dur: 0.6,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.6, sr);
      // gurgling dying wail: falling pitch, heavy bubbling AM + subharmonic
      addVoice(b, sr, rng, {
        dur: 0.56,
        f0: 330,
        f1: 115,
        curve: 0.9,
        jitter: 0.07,
        formants: [
          { f: 960, fEnd: 480, bw: 130, g: 1.0 },
          { f: 1520, fEnd: 860, bw: 170, g: 0.62 },
          { f: 2700, fEnd: 2200, bw: 220, g: 0.2 },
        ],
        source: "mixed",
        width: 0.3,
        breath: 0.3,
        body: 0.2,
        bodyHz: 360,
        gain: 1.25,
        attack: 0.01,
        hold: 0.08,
        tau: 0.2,
        amHz: 27,
        amDepth: 0.62,
        subHz: 14,
        subDepth: 0.45,
        drive: 1.8,
      });
      // wet gurgle noise bubbles
      addNoise(b, sr, rng, { start: 0.05, dur: 0.3, f0: 620, f1: 280, q: 3.5, mode: "bp", gain: 0.4, attack: 0.02, tau: 0.11, amHz: 21, amDepth: 0.8, amRandom: true });
      // final wet cough
      addNoise(b, sr, rng, { start: 0.42, dur: 0.1, f0: 900, f1: 350, q: 2.0, mode: "bp", gain: 0.55, attack: 0.004, tau: 0.03 });
      addSweep(b, sr, { start: 0.42, dur: 0.1, f0: 180, f1: 80, wave: "sine", gain: 0.35, attack: 0.004, tau: 0.035 });
      return b;
    },
  },

  // -------------------------------------------------------------------------
  // Skeleton
  // -------------------------------------------------------------------------
  skeleton_alert: {
    dur: 0.6,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.6, sr);
      // bone rattle: rapid dry clicks in little clusters
      const times = [0.0, 0.028, 0.062, 0.084, 0.128, 0.15, 0.19, 0.212, 0.252];
      for (let i = 0; i < times.length; i++) {
        const f = 950 + rng() * 1900;
        const g = 0.55 + (i % 3 === 0 ? 0.3 : 0.08) - i * 0.03;
        addClick(b, sr, rng, times[i], f, 3.2, g, 0.007);
        addPartial(b, sr, { start: times[i], freq: f * 0.8, tau: 0.014, gain: g * 0.32 });
      }
      // hollow moan: narrow formants, slow vibrato
      addVoice(b, sr, rng, {
        start: 0.13,
        dur: 0.46,
        f0: 168,
        f1: 146,
        jitter: 0.015,
        vibHz: 6,
        vibDepth: 0.025,
        formants: [
          { f: 360, bw: 65, g: 1.0 },
          { f: 760, bw: 85, g: 0.5 },
          { f: 1250, bw: 130, g: 0.22 },
        ],
        source: "pulse",
        width: 0.2,
        breath: 0.12,
        body: 0.12,
        bodyHz: 300,
        gain: 0.95,
        attack: 0.07,
        hold: 0.12,
        tau: 0.15,
        drive: 1.1,
      });
      addNoise(b, sr, rng, { start: 0.2, dur: 0.36, f0: 420, f1: 330, q: 4.0, mode: "bp", gain: 0.2, swell: true });
      return b;
    },
  },

  skeleton_pain: {
    dur: 0.3,
    peak: 0.86,
    make: (rng, sr) => {
      const b = makeBuf(0.3, sr);
      // sharp dry crack
      addNoise(b, sr, rng, { dur: 0.02, f0: 3200, q: 0.8, mode: "hp", gain: 1.3, attack: 0.0008, tau: 0.007 });
      addPartial(b, sr, { freq: 1850, freqEnd: 1620, tau: 0.018, gain: 0.5 });
      addPartial(b, sr, { freq: 890, tau: 0.024, gain: 0.42 });
      // dry rattling tail
      const times = [0.045, 0.082, 0.112, 0.15, 0.192, 0.228];
      for (let i = 0; i < times.length; i++) {
        const f = 1100 + rng() * 1800;
        addClick(b, sr, rng, times[i], f, 3.5, 0.6 - i * 0.08, 0.006);
        addPartial(b, sr, { start: times[i], freq: f * 0.72, tau: 0.012, gain: 0.2 * (1 - i * 0.1) });
      }
      return b;
    },
  },

  skeleton_die: {
    dur: 0.7,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.7, sr);
      // cascade of bones clattering: accelerating then thinning out
      let t = 0.0;
      let gap = 0.07;
      let i = 0;
      const times: number[] = [];
      while (t < 0.42) {
        times.push(t);
        gap = Math.max(0.024, gap * 0.86);
        t += gap;
        i++;
      }
      const tailTimes = [0.5, 0.555, 0.61, 0.645];
      for (const tt of [...times, ...tailTimes]) {
        const f = 620 + rng() * 1900;
        const g = tt > 0.45 ? 0.5 - (tt - 0.45) * 0.8 : 0.55 + rng() * 0.35;
        addClick(b, sr, rng, tt, f, 3.0, g, 0.007 + rng() * 0.006);
        addPartial(b, sr, { start: tt, freq: f * 0.78, tau: 0.012 + rng() * 0.012, gain: g * 0.34 });
        addPartial(b, sr, { start: tt, freq: f * 1.6, tau: 0.009, gain: g * 0.16 });
      }
      // collapsing heap thud
      addSweep(b, sr, { start: 0.4, dur: 0.16, f0: 100, f1: 50, wave: "sine", gain: 0.7, attack: 0.004, tau: 0.05, drive: 1.3 });
      addNoise(b, sr, rng, { start: 0.4, dur: 0.16, f0: 560, f1: 200, q: 0.9, mode: "lp", gain: 0.7, attack: 0.004, tau: 0.045 });
      return b;
    },
  },

  // -------------------------------------------------------------------------
  // Spider
  // -------------------------------------------------------------------------
  spider_hiss: {
    dur: 0.5,
    peak: 0.82,
    make: (rng, sr) => {
      const b = makeBuf(0.5, sr);
      // sibilant hiss swelling
      addNoise(b, sr, rng, { dur: 0.5, f0: 5200, f1: 4400, q: 1.5, mode: "bp", gain: 1.2, swell: true, amHz: 42, amDepth: 0.28 });
      addNoise(b, sr, rng, { start: 0.04, dur: 0.42, f0: 7600, q: 1.0, mode: "hp", gain: 0.35, swell: true });
      addNoise(b, sr, rng, { start: 0.06, dur: 0.36, f0: 2600, f1: 3000, q: 2.5, mode: "bp", gain: 0.3, swell: true, amHz: 55, amDepth: 0.6, amRandom: true });
      // skittering clicks, speeding up then stopping
      let t = 0.02;
      let gap = 0.046;
      while (t < 0.44) {
        const f = 2600 + rng() * 2100;
        addClick(b, sr, rng, t, f, 3.5, 0.32 + rng() * 0.3, 0.0045);
        addPartial(b, sr, { start: t, freq: f * 0.9, tau: 0.006, gain: 0.1 });
        gap = Math.max(0.016, gap * 0.9);
        t += gap;
      }
      return b;
    },
  },

  spider_die: {
    dur: 0.45,
    peak: 0.86,
    make: (rng, sr) => {
      const b = makeBuf(0.45, sr);
      // chittering squeal: rising then falling high pulses with fast AM
      addVoice(b, sr, rng, {
        dur: 0.2,
        f0: 760,
        f1: 1320,
        curve: 1.2,
        jitter: 0.05,
        formants: [
          { f: 1750, bw: 150, g: 1.0 },
          { f: 3100, bw: 240, g: 0.6 },
        ],
        source: "pulse",
        width: 0.2,
        breath: 0.1,
        body: 0.08,
        gain: 0.95,
        attack: 0.008,
        hold: 0.06,
        tau: 0.07,
        amHz: 36,
        amDepth: 0.72,
        drive: 1.8,
      });
      addVoice(b, sr, rng, {
        start: 0.17,
        dur: 0.16,
        f0: 1280,
        f1: 620,
        curve: 0.8,
        jitter: 0.06,
        formants: [
          { f: 1600, fEnd: 1300, bw: 150, g: 1.0 },
          { f: 2900, fEnd: 2500, bw: 240, g: 0.5 },
        ],
        source: "pulse",
        width: 0.2,
        breath: 0.14,
        body: 0.08,
        gain: 0.85,
        attack: 0.006,
        hold: 0.03,
        tau: 0.045,
        amHz: 31,
        amDepth: 0.65,
        drive: 1.8,
      });
      // pop
      addSweep(b, sr, { start: 0.29, dur: 0.07, f0: 520, f1: 140, curve: 0.6, wave: "sine", gain: 0.9, attack: 0.002, tau: 0.02, drive: 1.5 });
      addNoise(b, sr, rng, { start: 0.29, dur: 0.05, f0: 1500, q: 1.0, mode: "lp", gain: 0.9, attack: 0.002, tau: 0.014 });
      // wet splat tail
      addNoise(b, sr, rng, { start: 0.31, dur: 0.13, f0: 760, f1: 300, q: 2.4, mode: "bp", gain: 0.42, attack: 0.004, tau: 0.04, amHz: 44, amDepth: 0.5 });
      addClick(b, sr, rng, 0.35, 2100, 2.0, 0.2, 0.006);
      return b;
    },
  },

  // -------------------------------------------------------------------------
  // Cultist
  // -------------------------------------------------------------------------
  cultist_alert: {
    dur: 0.55,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.55, sr);
      // two-syllable dark chant: "dor - KHUL"
      addVoice(b, sr, rng, {
        dur: 0.14,
        f0: 110,
        f1: 102,
        jitter: 0.02,
        formants: [
          { f: 440, bw: 80, g: 1.0 },
          { f: 780, bw: 100, g: 0.55 },
          { f: 2300, bw: 170, g: 0.12 },
        ],
        source: "mixed",
        breath: 0.1,
        body: 0.25,
        bodyHz: 320,
        gain: 1.0,
        attack: 0.012,
        hold: 0.06,
        tau: 0.045,
        drive: 1.5,
      });
      // breathy consonant
      addNoise(b, sr, rng, { start: 0.145, dur: 0.04, f0: 1900, q: 1.6, mode: "bp", gain: 0.5, swell: true });
      addVoice(b, sr, rng, {
        start: 0.165,
        dur: 0.38,
        f0: 106,
        f1: 76,
        curve: 0.85,
        jitter: 0.03,
        vibHz: 5,
        vibDepth: 0.015,
        formants: [
          { f: 690, fEnd: 600, bw: 95, g: 1.0 },
          { f: 1120, fEnd: 980, bw: 120, g: 0.72 },
          { f: 2480, bw: 180, g: 0.28 },
        ],
        source: "mixed",
        breath: 0.15,
        body: 0.26,
        bodyHz: 340,
        gain: 1.3,
        attack: 0.014,
        hold: 0.1,
        tau: 0.12,
        drive: 2.0,
      });
      addNoise(b, sr, rng, { start: 0.17, dur: 0.36, f0: 520, f1: 380, q: 2.4, mode: "bp", gain: 0.22, swell: true });
      return b;
    },
  },

  cultist_cast: {
    dur: 0.4,
    peak: 0.86,
    make: (rng, sr) => {
      const b = makeBuf(0.4, sr);
      // eerie rising dark-magic whoosh
      addNoise(b, sr, rng, { dur: 0.4, f0: 280, f1: 3100, curve: 1.3, q: 2.6, mode: "bp", gain: 0.95, swell: true });
      addNoise(b, sr, rng, { start: 0.08, dur: 0.32, f0: 1800, f1: 5200, q: 3.0, mode: "bp", gain: 0.4, swell: true });
      // tritone theremin sweeps (A4-ish -> D6-ish and its tritone)
      addSweep(b, sr, { dur: 0.38, f0: 293, f1: 880, curve: 1.2, wave: "sine", gain: 0.42, swell: true });
      addSweep(b, sr, { dur: 0.38, f0: 415, f1: 1245, curve: 1.2, wave: "sine", gain: 0.33, swell: true });
      addSweep(b, sr, { dur: 0.38, f0: 587, f1: 1760, curve: 1.2, wave: "sine", gain: 0.16, swell: true, fmRatio: 3.5, fmIndex: 1.2, fmTau: 0.2 });
      // dark pulse rumble at the base
      addSweep(b, sr, { dur: 0.36, f0: 62, f1: 92, curve: 1.0, wave: "saw", gain: 0.2, swell: true, amHz: 19, amDepth: 0.7 });
      addSlapEchoInside(b, sr);
      return b;
    },
  },

  cultist_pain: {
    dur: 0.3,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.3, sr);
      // sharp human-like cry "aah!"
      addVoice(b, sr, rng, {
        dur: 0.28,
        f0: 278,
        f1: 200,
        curve: 0.8,
        jitter: 0.028,
        formants: [
          { f: 830, fEnd: 740, bw: 100, g: 1.0 },
          { f: 1280, fEnd: 1140, bw: 130, g: 0.78 },
          { f: 2780, bw: 190, g: 0.3 },
        ],
        source: "mixed",
        breath: 0.14,
        body: 0.12,
        gain: 1.25,
        attack: 0.008,
        hold: 0.05,
        tau: 0.075,
        drive: 1.6,
      });
      addClick(b, sr, rng, 0.0, 2100, 1.8, 0.3, 0.006);
      addNoise(b, sr, rng, { dur: 0.2, f0: 2600, f1: 1800, q: 1.8, mode: "bp", gain: 0.2, attack: 0.008, tau: 0.06 });
      return b;
    },
  },

  cultist_die: {
    dur: 0.6,
    peak: 0.86,
    make: (rng, sr) => {
      const b = makeBuf(0.6, sr);
      // falling dark sigh "haaaah"
      addVoice(b, sr, rng, {
        dur: 0.5,
        f0: 196,
        f1: 94,
        curve: 0.85,
        jitter: 0.03,
        formants: [
          { f: 700, fEnd: 420, bw: 110, g: 1.0 },
          { f: 1150, fEnd: 760, bw: 150, g: 0.52 },
          { f: 2400, fEnd: 2050, bw: 200, g: 0.14 },
        ],
        source: "saw",
        breath: 0.55,
        body: 0.18,
        bodyHz: 360,
        gain: 1.0,
        attack: 0.02,
        hold: 0.08,
        tau: 0.17,
        drive: 1.35,
      });
      // magical fizz: granular high-frequency sparkle
      const start = Math.floor(0.1 * sr);
      const n = Math.floor(0.46 * sr);
      const hp = new SVF(sr, 5400, 0.8);
      let amp = 1;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const w = rng() * 2 - 1;
        hp.process(w);
        // granular gate: random crackle spikes
        if (rng() < 0.22) amp = 0.4 + rng() * 0.9;
        amp *= 0.994;
        const env = Math.sin(Math.PI * clamp(t / 0.46, 0, 1)) ** 0.8;
        const idx = start + i;
        if (idx < b.length) b[idx] += hp.hp * amp * env * 0.26 * (rng() < 0.5 ? 1 : -1);
      }
      // sparse descending sparkle pings
      for (let i = 0; i < 7; i++) {
        const t = 0.14 + rng() * 0.38;
        addPartial(b, sr, { start: t, freq: 3600 + rng() * 3200, freqEnd: 2800 + rng() * 1800, tau: 0.02 + rng() * 0.02, gain: 0.08 + rng() * 0.06 });
      }
      // soft body thump at the end
      addSweep(b, sr, { start: 0.42, dur: 0.16, f0: 84, f1: 44, wave: "sine", gain: 0.5, attack: 0.005, tau: 0.05 });
      return b;
    },
  },

  // -------------------------------------------------------------------------
  // The Ashen Warden (boss)
  // -------------------------------------------------------------------------
  warden_pain: {
    dur: 0.5,
    peak: 0.92,
    make: (rng, sr) => {
      const b = makeBuf(0.5, sr);
      // deep metallic groan
      addVoice(b, sr, rng, {
        dur: 0.48,
        f0: 70,
        f1: 45,
        curve: 0.85,
        jitter: 0.045,
        formants: [
          { f: 330, fEnd: 270, bw: 70, g: 1.0 },
          { f: 640, fEnd: 520, bw: 95, g: 0.68 },
          { f: 1320, fEnd: 1080, bw: 150, g: 0.3 },
        ],
        source: "mixed",
        breath: 0.15,
        body: 0.38,
        bodyHz: 260,
        gain: 1.4,
        attack: 0.018,
        hold: 0.08,
        tau: 0.13,
        subHz: 26,
        subDepth: 0.5,
        drive: 2.4,
      });
      // armor plate resonances
      for (const [f, tau, g] of [
        [312, 0.16, 0.2],
        [468, 0.13, 0.16],
        [692, 0.1, 0.12],
        [1015, 0.07, 0.09],
      ] as [number, number, number][]) {
        addPartial(b, sr, { start: 0.015, freq: f, freqEnd: f * 0.97, tau, gain: g, beatHz: 4 });
      }
      addNoise(b, sr, rng, { start: 0.02, dur: 0.3, f0: 1200, f1: 620, q: 2.2, mode: "bp", gain: 0.22, swell: true, amHz: 17, amDepth: 0.5 });
      // low chest drop
      addSweep(b, sr, { start: 0.02, dur: 0.3, f0: 74, f1: 46, wave: "sine", gain: 0.5, swell: true, drive: 1.6 });
      return b;
    },
  },

  warden_roar: {
    dur: 1.2,
    peak: 0.99,
    make: (rng, sr) => {
      const b = makeBuf(1.2, sr);
      // Layer A: massive deep demonic voice
      addVoice(b, sr, rng, {
        dur: 1.12,
        f0: 66,
        f1: 42,
        curve: 0.85,
        jitter: 0.055,
        formants: [
          { f: 520, fEnd: 390, bw: 120, g: 1.0 },
          { f: 980, fEnd: 760, bw: 150, g: 0.72 },
          { f: 2250, fEnd: 1950, bw: 230, g: 0.3 },
          { f: 3350, fEnd: 3000, bw: 300, g: 0.12 },
        ],
        source: "mixed",
        width: 0.32,
        breath: 0.22,
        body: 0.32,
        bodyHz: 240,
        gain: 1.6,
        attack: 0.07,
        hold: 0.42,
        tau: 0.27,
        subHz: 27,
        subDepth: 0.5,
        drive: 2.7,
      });
      // Layer B: mid growl / throat distortion
      addVoice(b, sr, rng, {
        start: 0.03,
        dur: 1.0,
        f0: 136,
        f1: 82,
        curve: 0.85,
        jitter: 0.065,
        formants: [
          { f: 700, fEnd: 560, bw: 100, g: 1.0 },
          { f: 1320, fEnd: 1080, bw: 140, g: 0.7 },
          { f: 2500, fEnd: 2200, bw: 220, g: 0.25 },
        ],
        source: "saw",
        breath: 0.2,
        body: 0.18,
        gain: 0.8,
        attack: 0.05,
        hold: 0.34,
        tau: 0.22,
        subHz: 33,
        subDepth: 0.42,
        drive: 2.3,
      });
      // Layer C: metallic armor resonance / helmet ring
      for (const [f, tau, g] of [
        [238, 0.42, 0.2],
        [391, 0.34, 0.17],
        [612, 0.26, 0.13],
        [877, 0.2, 0.1],
        [1260, 0.14, 0.07],
      ] as [number, number, number][]) {
        addPartial(b, sr, { start: 0.05, freq: f, freqEnd: f * 0.985, tau, gain: g, beatHz: 3.5, attack: 0.04 });
      }
      addNoise(b, sr, rng, { start: 0.02, dur: 0.9, f0: 1700, f1: 900, q: 1.9, mode: "bp", gain: 0.32, swell: true, amHz: 19, amDepth: 0.45, drive: 1.4 });
      // Low rumble + sub
      addNoise(b, sr, rng, { dur: 1.15, f0: 95, f1: 60, q: 1.0, mode: "lp", poles: 2, gain: 1.6, swell: true });
      addSweep(b, sr, { dur: 1.1, f0: 52, f1: 40, wave: "sine", gain: 0.75, attack: 0.12, hold: 0.35, tau: 0.25, drive: 1.5 });
      // breath blast at onset
      addNoise(b, sr, rng, { start: 0.0, dur: 0.3, f0: 1100, f1: 600, q: 1.3, mode: "bp", gain: 0.45, attack: 0.03, tau: 0.1 });
      return b;
    },
  },

  warden_slam: {
    dur: 1.0,
    peak: 0.99,
    make: (rng, sr) => {
      const b = makeBuf(1.0, sr);
      // crack transient
      addNoise(b, sr, rng, { dur: 0.05, f0: 4200, q: 0.8, mode: "hp", gain: 1.25, attack: 0.001, tau: 0.014 });
      // sub drop: ground-shaking
      addSweep(b, sr, { dur: 0.65, f0: 96, f1: 26, curve: 0.65, wave: "sine", gain: 1.45, attack: 0.003, tau: 0.2, drive: 2.0 });
      // huge noise boom
      addNoise(b, sr, rng, { dur: 0.7, f0: 1900, f1: 95, curve: 0.5, q: 0.8, mode: "lp", gain: 3.0, attack: 0.003, tau: 0.15, drive: 1.8 });
      addNoise(b, sr, rng, { dur: 0.3, f0: 700, f1: 180, q: 1.2, mode: "bp", gain: 1.2, attack: 0.003, tau: 0.08 });
      // second seismic bounce
      addSweep(b, sr, { start: 0.26, dur: 0.35, f0: 66, f1: 32, wave: "sine", gain: 0.7, attack: 0.01, tau: 0.12, drive: 1.6 });
      // rumbling aftershock
      addNoise(b, sr, rng, { start: 0.05, dur: 0.92, f0: 88, f1: 55, q: 1.0, mode: "lp", poles: 2, gain: 1.7, attack: 0.02, swell: true });
      // debris: stone chips & gravel falling
      for (let i = 0; i < 18; i++) {
        const t = 0.1 + Math.pow(rng(), 0.9) * 0.74;
        const f = 650 + rng() * 2300;
        const g = (0.5 - (t - 0.1) * 0.45) * (0.5 + rng() * 0.6);
        addClick(b, sr, rng, t, f, 2.2 + rng() * 2, Math.max(0.08, g), 0.006 + rng() * 0.012);
        if (rng() < 0.5) addPartial(b, sr, { start: t, freq: f * 0.7, tau: 0.02 + rng() * 0.025, gain: Math.max(0.06, g * 0.5) });
      }
      // low grit scrape
      addNoise(b, sr, rng, { start: 0.15, dur: 0.5, f0: 420, f1: 220, q: 1.6, mode: "bp", gain: 0.35, swell: true, amHz: 31, amDepth: 0.5, amRandom: true });
      return b;
    },
  },

  warden_cast: {
    dur: 0.6,
    peak: 0.94,
    make: (rng, sr) => {
      const b = makeBuf(0.6, sr);
      // deep crackling fire-whoosh: low ignition -> roaring flame
      addNoise(b, sr, rng, { dur: 0.26, f0: 160, f1: 1500, curve: 0.75, q: 1.5, mode: "bp", gain: 1.15, attack: 0.04, swell: true });
      addNoise(b, sr, rng, { start: 0.16, dur: 0.42, f0: 1500, f1: 260, curve: 0.8, q: 1.3, mode: "bp", gain: 1.1, swell: true, drive: 1.3 });
      // flame body
      addNoise(b, sr, rng, { start: 0.05, dur: 0.52, f0: 420, f1: 190, q: 0.8, mode: "lp", poles: 2, gain: 1.5, attack: 0.05, swell: true, drive: 1.4 });
      // low demonic swell
      addSweep(b, sr, { start: 0.0, dur: 0.54, f0: 70, f1: 44, curve: 0.9, wave: "saw", gain: 0.5, attack: 0.06, hold: 0.16, tau: 0.16, drive: 2.0 });
      addSweep(b, sr, { start: 0.0, dur: 0.54, f0: 52, f1: 40, wave: "sine", gain: 0.55, swell: true });
      // dense crackling
      for (let i = 0; i < 34; i++) {
        const t = 0.04 + rng() * 0.52;
        const f = 1600 + rng() * 4600;
        addClick(b, sr, rng, t, f, 1.3 + rng(), 0.2 + rng() * 0.5, 0.004 + rng() * 0.008, "hp");
      }
      return b;
    },
  },

  warden_die: {
    dur: 1.8,
    peak: 0.99,
    make: (rng, sr) => {
      const b = makeBuf(1.8, sr);
      // 1) collapsing roar (0 .. ~0.75s)
      addVoice(b, sr, rng, {
        dur: 0.72,
        f0: 78,
        f1: 34,
        curve: 0.8,
        jitter: 0.065,
        formants: [
          { f: 500, fEnd: 300, bw: 120, g: 1.0 },
          { f: 950, fEnd: 620, bw: 150, g: 0.68 },
          { f: 2200, fEnd: 1750, bw: 230, g: 0.26 },
        ],
        source: "mixed",
        breath: 0.24,
        body: 0.32,
        bodyHz: 230,
        gain: 1.4,
        attack: 0.04,
        hold: 0.14,
        tau: 0.24,
        subHz: 24,
        subDepth: 0.52,
        drive: 2.6,
      });
      addVoice(b, sr, rng, {
        start: 0.02,
        dur: 0.66,
        f0: 124,
        f1: 56,
        curve: 0.8,
        jitter: 0.06,
        formants: [
          { f: 690, fEnd: 460, bw: 110, g: 1.0 },
          { f: 1300, fEnd: 900, bw: 150, g: 0.6 },
        ],
        source: "saw",
        breath: 0.2,
        body: 0.2,
        gain: 0.7,
        attack: 0.035,
        hold: 0.12,
        tau: 0.2,
        subHz: 29,
        subDepth: 0.45,
        drive: 2.2,
      });
      // 2) metallic armor crash at 0.5s: big inharmonic cluster + crash noise
      const crashT = 0.5;
      const metal: [number, number, number][] = [
        [178, 0.62, 0.5],
        [263, 0.55, 0.38],
        [421, 0.48, 0.3],
        [588, 0.4, 0.24],
        [742, 0.34, 0.2],
        [1010, 0.26, 0.15],
        [1380, 0.2, 0.11],
        [1910, 0.14, 0.07],
      ];
      for (const [f, tau, g] of metal) addPartial(b, sr, { start: crashT, freq: f, freqEnd: f * 0.97, tau, gain: g, beatHz: 4 + (f % 5), attack: 0.004 });
      addNoise(b, sr, rng, { start: crashT, dur: 0.9, f0: 3000, f1: 1800, q: 0.7, mode: "hp", gain: 1.15, attack: 0.004, tau: 0.3, drive: 1.4 });
      addNoise(b, sr, rng, { start: crashT, dur: 0.4, f0: 1400, f1: 500, q: 1.1, mode: "bp", gain: 0.7, attack: 0.004, tau: 0.12 });
      // 3) massive body hits the ground
      addSweep(b, sr, { start: 0.74, dur: 0.8, f0: 84, f1: 28, curve: 0.65, wave: "sine", gain: 1.35, attack: 0.004, tau: 0.19, drive: 1.9 });
      addNoise(b, sr, rng, { start: 0.74, dur: 0.6, f0: 1500, f1: 100, curve: 0.55, q: 0.8, mode: "lp", gain: 2.2, attack: 0.004, tau: 0.13, drive: 1.6 });
      // 4) secondary clanks & debris
      const clanks: [number, number, number][] = [
        [0.9, 1.0, 0.55],
        [1.04, 1.18, 0.42],
        [1.17, 0.86, 0.34],
        [1.3, 1.3, 0.24],
        [1.4, 0.75, 0.16],
      ];
      for (const [t, mul, g] of clanks) {
        for (const [f, tau, pg] of [
          [310, 0.16, 0.3],
          [520, 0.13, 0.24],
          [830, 0.1, 0.18],
          [1240, 0.07, 0.12],
        ] as [number, number, number][]) {
          addPartial(b, sr, { start: t, freq: f * mul, freqEnd: f * mul * 0.97, tau, gain: pg * g, beatHz: 5 });
        }
        addClick(b, sr, rng, t, 1600 * mul, 1.4, 0.5 * g, 0.012);
        addNoise(b, sr, rng, { start: t, dur: 0.12, f0: 900 * mul, f1: 420, q: 1.4, mode: "bp", gain: 0.4 * g, attack: 0.003, tau: 0.04 });
      }
      for (let i = 0; i < 14; i++) {
        const t = 0.82 + rng() * 0.86;
        const g = 0.3 * (1 - (t - 0.82) / 1.0) + 0.06;
        addClick(b, sr, rng, t, 900 + rng() * 2600, 2.5 + rng() * 1.5, g * (0.5 + rng() * 0.5), 0.005 + rng() * 0.008);
      }
      // 5) long dust/rumble tail
      addNoise(b, sr, rng, { start: 0.68, dur: 1.1, f0: 82, f1: 50, q: 1.0, mode: "lp", poles: 2, gain: 1.25, attack: 0.05, swell: true });
      // last ember/wisp of the roar
      addVoice(b, sr, rng, {
        start: 1.18,
        dur: 0.5,
        f0: 58,
        f1: 36,
        jitter: 0.05,
        formants: [
          { f: 380, bw: 110, g: 1.0 },
          { f: 720, bw: 150, g: 0.5 },
        ],
        source: "saw",
        breath: 0.4,
        body: 0.3,
        bodyHz: 220,
        gain: 0.42,
        attack: 0.06,
        hold: 0.05,
        tau: 0.14,
        drive: 1.6,
      });
      return b;
    },
  },
  // -------------------------------------------------------------------------
  // Human foes: bandits, soldiers, clan raiders
  // -------------------------------------------------------------------------
  bandit_alert: {
    dur: 0.5,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.5, sr);
      // gruff two-syllable shout: "oi! - you!"
      addVoice(b, sr, rng, {
        dur: 0.14,
        f0: 148,
        f1: 170,
        jitter: 0.03,
        formants: [
          { f: 620, bw: 90, g: 1.0 },
          { f: 1050, bw: 120, g: 0.6 },
          { f: 2450, bw: 190, g: 0.18 },
        ],
        source: "mixed",
        breath: 0.16,
        body: 0.18,
        bodyHz: 300,
        gain: 1.1,
        attack: 0.008,
        hold: 0.05,
        tau: 0.045,
        drive: 1.8,
      });
      addNoise(b, sr, rng, { start: 0.12, dur: 0.035, f0: 1700, q: 1.6, mode: "bp", gain: 0.35, swell: true });
      addVoice(b, sr, rng, {
        start: 0.16,
        dur: 0.3,
        f0: 162,
        f1: 122,
        curve: 0.9,
        jitter: 0.03,
        formants: [
          { f: 740, fEnd: 600, bw: 100, g: 1.0 },
          { f: 1180, fEnd: 960, bw: 130, g: 0.62 },
          { f: 2500, bw: 190, g: 0.16 },
        ],
        source: "mixed",
        breath: 0.14,
        body: 0.2,
        bodyHz: 320,
        gain: 1.25,
        attack: 0.01,
        hold: 0.07,
        tau: 0.1,
        drive: 2.0,
      });
      return b;
    },
  },
  bandit_pain: {
    dur: 0.28,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.28, sr);
      addVoice(b, sr, rng, {
        dur: 0.26,
        f0: 190,
        f1: 132,
        curve: 0.82,
        jitter: 0.035,
        formants: [
          { f: 660, fEnd: 520, bw: 100, g: 1.0 },
          { f: 1100, fEnd: 900, bw: 130, g: 0.7 },
          { f: 2380, bw: 190, g: 0.2 },
        ],
        source: "mixed",
        breath: 0.2,
        body: 0.16,
        bodyHz: 300,
        gain: 1.3,
        attack: 0.006,
        hold: 0.04,
        tau: 0.07,
        drive: 1.8,
      });
      addNoise(b, sr, rng, { dur: 0.12, f0: 2200, f1: 1500, q: 1.7, mode: "bp", gain: 0.22, attack: 0.004, tau: 0.05 });
      return b;
    },
  },
  bandit_die: {
    dur: 0.65,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.65, sr);
      addVoice(b, sr, rng, {
        dur: 0.48,
        f0: 168,
        f1: 74,
        curve: 0.8,
        jitter: 0.04,
        formants: [
          { f: 620, fEnd: 360, bw: 110, g: 1.0 },
          { f: 1020, fEnd: 680, bw: 140, g: 0.55 },
          { f: 2300, fEnd: 1900, bw: 200, g: 0.16 },
        ],
        source: "mixed",
        breath: 0.32,
        body: 0.2,
        bodyHz: 280,
        gain: 1.15,
        attack: 0.012,
        hold: 0.06,
        tau: 0.16,
        drive: 1.6,
      });
      // body hitting the ground
      addSweep(b, sr, { start: 0.42, dur: 0.18, f0: 96, f1: 44, wave: "sine", gain: 0.85, attack: 0.004, tau: 0.06, drive: 1.4 });
      addNoise(b, sr, rng, { start: 0.42, dur: 0.2, f0: 520, f1: 180, q: 0.9, mode: "lp", gain: 0.65, attack: 0.004, tau: 0.06 });
      return b;
    },
  },
};

/** Tiny internal echo tail for cultist_cast so the magic "rings out". */
function addSlapEchoInside(b: Float32Array, sr: number): void {
  const D = Math.round(0.09 * sr);
  const lp = new SVF(sr, 2600, 0.8);
  const line = new Float32Array(b.length);
  for (let i = 0; i < b.length; i++) {
    const d = i >= D ? line[i - D] : 0;
    lp.process(d);
    line[i] = b[i] + lp.lp * 0.38;
    b[i] += d * 0.26;
  }
  void expLerp;
  void softClip;
}
