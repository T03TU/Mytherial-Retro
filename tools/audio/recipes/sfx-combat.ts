/**
 * sfx-combat.ts — weapons, spells, pickups, doors/mechanisms, movement & UI SFX.
 * Each recipe synthesises into a fixed-length mono buffer; gen-sfx.ts fades + normalises.
 */
import { expLerp, midiToFreq, softClip } from "../lib/dsp.ts";
import { noteToMidi } from "../lib/seq.ts";
import { addClick, addNoise, addPartial, addSlapEcho, addSweep, addVoice, makeBuf, type SfxDef } from "../lib/sfxkit.ts";

const hz = (n: string): number => midiToFreq(noteToMidi(n));

export const SFX_COMBAT: Record<string, SfxDef> = {
  // -------------------------------------------------------------------------
  // Weapons
  // -------------------------------------------------------------------------
  sword_swing: {
    dur: 0.25,
    peak: 0.86,
    make: (rng, sr) => {
      const b = makeBuf(0.25, sr);
      // two-part airy bandpass arc: rises then falls
      addNoise(b, sr, rng, { dur: 0.13, f0: 650, f1: 3400, curve: 0.7, q: 3.4, mode: "bp", gain: 0.75, swell: true });
      addNoise(b, sr, rng, { start: 0.1, dur: 0.14, f0: 3400, f1: 900, curve: 0.8, q: 3.2, mode: "bp", gain: 0.65, swell: true });
      // thin steel ring
      addPartial(b, sr, { start: 0.03, freq: 4300, freqEnd: 3900, tau: 0.045, gain: 0.07 });
      addPartial(b, sr, { start: 0.03, freq: 6150, freqEnd: 5600, tau: 0.03, gain: 0.045 });
      return b;
    },
  },

  sword_hit: {
    dur: 0.3,
    peak: 0.97,
    make: (rng, sr) => {
      const b = makeBuf(0.3, sr);
      // bright slash transient
      addNoise(b, sr, rng, { dur: 0.06, f0: 5200, f1: 1500, q: 1.4, mode: "bp", gain: 0.7, attack: 0.002, tau: 0.025 });
      // meaty thunk: low body + lowpassed noise
      addSweep(b, sr, { dur: 0.16, f0: 210, f1: 62, wave: "sine", gain: 0.95, attack: 0.003, tau: 0.055, drive: 1.4 });
      addNoise(b, sr, rng, { dur: 0.14, f0: 900, f1: 260, q: 0.9, mode: "lp", gain: 1.5, attack: 0.002, tau: 0.045 });
      // crunch / bone
      addNoise(b, sr, rng, { dur: 0.1, f0: 1800, f1: 700, q: 1.1, mode: "bp", gain: 0.45, attack: 0.004, tau: 0.03 });
      // blade ting
      addPartial(b, sr, { start: 0.008, freq: 2450, freqEnd: 2350, tau: 0.07, gain: 0.16 });
      addPartial(b, sr, { start: 0.008, freq: 3720, tau: 0.045, gain: 0.1 });
      return b;
    },
  },

  sword_wall: {
    dur: 0.25,
    peak: 0.86,
    make: (rng, sr) => {
      const b = makeBuf(0.25, sr);
      // bright clang: inharmonic partials with beating
      const parts: [number, number, number][] = [
        [1280, 0.11, 0.42],
        [1890, 0.085, 0.34],
        [2670, 0.07, 0.3],
        [3490, 0.06, 0.24],
        [4630, 0.045, 0.18],
        [5920, 0.03, 0.1],
      ];
      for (const [f, tau, g] of parts) addPartial(b, sr, { freq: f, freqEnd: f * 0.985, tau, gain: g, beatHz: 7 + (f % 5) });
      // scrape / impact noise
      addNoise(b, sr, rng, { dur: 0.03, f0: 4200, q: 0.8, mode: "hp", gain: 1.1, attack: 0.0008, tau: 0.012 });
      addNoise(b, sr, rng, { dur: 0.12, f0: 700, f1: 300, q: 1.0, mode: "bp", gain: 0.55, attack: 0.002, tau: 0.04 });
      // stone thud
      addSweep(b, sr, { dur: 0.12, f0: 130, f1: 68, wave: "sine", gain: 0.5, attack: 0.002, tau: 0.04 });
      return b;
    },
  },

  axe_swing: {
    dur: 0.35,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.35, sr);
      // heavier lower whoosh, slower swell
      addNoise(b, sr, rng, { dur: 0.2, f0: 210, f1: 1150, curve: 0.75, q: 2.4, mode: "bp", gain: 0.9, swell: true });
      addNoise(b, sr, rng, { start: 0.15, dur: 0.19, f0: 1150, f1: 240, curve: 0.85, q: 2.2, mode: "bp", gain: 0.8, swell: true });
      // air rush body
      addNoise(b, sr, rng, { dur: 0.33, f0: 180, f1: 380, q: 0.8, mode: "lp", gain: 0.7, swell: true });
      // low wood handle whoomp resonance
      addSweep(b, sr, { start: 0.04, dur: 0.24, f0: 140, f1: 95, wave: "sine", gain: 0.22, swell: true });
      return b;
    },
  },

  axe_hit: {
    dur: 0.35,
    peak: 0.98,
    make: (rng, sr) => {
      const b = makeBuf(0.35, sr);
      // heavy low thunk + sub boom
      addSweep(b, sr, { dur: 0.24, f0: 150, f1: 44, wave: "sine", gain: 1.15, attack: 0.002, tau: 0.075, drive: 1.8 });
      addSweep(b, sr, { dur: 0.2, f0: 78, f1: 48, wave: "sine", gain: 0.5, attack: 0.004, tau: 0.09 });
      // brutal crunch: wide noise sweep down
      addNoise(b, sr, rng, { dur: 0.22, f0: 2200, f1: 420, curve: 0.7, q: 0.9, mode: "lp", gain: 1.5, attack: 0.002, tau: 0.06, drive: 1.3 });
      addNoise(b, sr, rng, { dur: 0.09, f0: 4800, q: 0.9, mode: "hp", gain: 0.45, attack: 0.001, tau: 0.02 });
      // axe blade bite
      addNoise(b, sr, rng, { dur: 0.12, f0: 1300, f1: 800, q: 2.2, mode: "bp", gain: 0.55, attack: 0.002, tau: 0.04 });
      // brief metallic edge
      addPartial(b, sr, { start: 0.006, freq: 1720, freqEnd: 1610, tau: 0.05, gain: 0.14 });
      return b;
    },
  },

  axe_wall: {
    dur: 0.3,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.3, sr);
      // heavier, lower inharmonic clang
      const parts: [number, number, number][] = [
        [610, 0.14, 0.5],
        [930, 0.11, 0.4],
        [1340, 0.09, 0.34],
        [2010, 0.07, 0.26],
        [2890, 0.05, 0.16],
      ];
      for (const [f, tau, g] of parts) addPartial(b, sr, { freq: f, freqEnd: f * 0.98, tau, gain: g, beatHz: 5 });
      addNoise(b, sr, rng, { dur: 0.04, f0: 3000, q: 0.8, mode: "hp", gain: 0.9, attack: 0.001, tau: 0.015 });
      // stone chip debris ticks
      addClick(b, sr, rng, 0.05, 1900, 2.5, 0.5, 0.012);
      addClick(b, sr, rng, 0.1, 1300, 3.0, 0.36, 0.014);
      addClick(b, sr, rng, 0.15, 2500, 2.0, 0.22, 0.01);
      // low thud
      addSweep(b, sr, { dur: 0.18, f0: 105, f1: 46, wave: "sine", gain: 0.75, attack: 0.002, tau: 0.06, drive: 1.3 });
      addNoise(b, sr, rng, { dur: 0.12, f0: 500, f1: 200, q: 0.9, mode: "lp", gain: 0.8, attack: 0.002, tau: 0.04 });
      return b;
    },
  },

  bow_shoot: {
    dur: 0.25,
    peak: 0.85,
    make: (rng, sr) => {
      const b = makeBuf(0.25, sr);
      // bowstring twang: quick pitch bend buzz (pulse + saw) -> string snap
      addSweep(b, sr, { dur: 0.16, f0: 150, f1: 96, curve: 0.5, wave: "saw", gain: 0.42, attack: 0.002, tau: 0.045 });
      addSweep(b, sr, { dur: 0.16, f0: 300, f1: 192, curve: 0.5, wave: "pulse", width: 0.3, gain: 0.22, attack: 0.002, tau: 0.035 });
      // wood "tok"
      addClick(b, sr, rng, 0.0, 850, 2.2, 0.9, 0.009);
      addPartial(b, sr, { freq: 320, freqEnd: 250, tau: 0.03, gain: 0.3 });
      // airy arrow release "fft"
      addNoise(b, sr, rng, { start: 0.015, dur: 0.2, f0: 3400, f1: 1500, q: 1.8, mode: "bp", gain: 0.75, swell: true });
      addNoise(b, sr, rng, { start: 0.02, dur: 0.14, f0: 5200, f1: 3000, q: 0.9, mode: "hp", gain: 0.25, swell: true });
      return b;
    },
  },

  arrow_hit: {
    dur: 0.2,
    peak: 0.85,
    make: (rng, sr) => {
      const b = makeBuf(0.2, sr);
      // flesh thwack
      addNoise(b, sr, rng, { dur: 0.08, f0: 1100, f1: 420, q: 1.5, mode: "bp", gain: 1.2, attack: 0.002, tau: 0.025 });
      addNoise(b, sr, rng, { dur: 0.06, f0: 900, q: 0.8, mode: "lp", gain: 1.0, attack: 0.001, tau: 0.02 });
      addSweep(b, sr, { dur: 0.1, f0: 240, f1: 85, curve: 0.7, wave: "sine", gain: 0.8, attack: 0.002, tau: 0.035 });
      // shaft vibration "tock"
      addPartial(b, sr, { freq: 520, freqEnd: 470, tau: 0.03, gain: 0.2 });
      addClick(b, sr, rng, 0.002, 1800, 2.0, 0.35, 0.006);
      return b;
    },
  },

  arrow_wall: {
    dur: 0.15,
    peak: 0.78,
    make: (rng, sr) => {
      const b = makeBuf(0.15, sr);
      // crisp woody/stone tick
      addClick(b, sr, rng, 0.0, 2400, 1.6, 1.0, 0.007);
      addPartial(b, sr, { freq: 470, freqEnd: 430, tau: 0.028, gain: 0.55 });
      addPartial(b, sr, { freq: 1420, tau: 0.016, gain: 0.32 });
      // tiny bounce
      addClick(b, sr, rng, 0.055, 1700, 2.2, 0.35, 0.008);
      addPartial(b, sr, { start: 0.055, freq: 620, tau: 0.022, gain: 0.2 });
      return b;
    },
  },

  // -------------------------------------------------------------------------
  // Spells & combat feedback
  // -------------------------------------------------------------------------
  fire_cast: {
    dur: 0.4,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.4, sr);
      // ignition whoosh: rising then falling band noise
      addNoise(b, sr, rng, { dur: 0.18, f0: 320, f1: 2600, curve: 0.7, q: 1.6, mode: "bp", gain: 1.0, attack: 0.03, swell: true });
      addNoise(b, sr, rng, { start: 0.1, dur: 0.28, f0: 2400, f1: 420, curve: 0.8, q: 1.4, mode: "bp", gain: 0.9, swell: true });
      // low fwoom
      addSweep(b, sr, { dur: 0.3, f0: 120, f1: 62, wave: "sine", gain: 0.5, attack: 0.04, tau: 0.1 });
      // crackles
      for (let i = 0; i < 18; i++) {
        const t = 0.04 + rng() * 0.32;
        addClick(b, sr, rng, t, 2000 + rng() * 3500, 1.2, 0.25 + rng() * 0.45, 0.004 + rng() * 0.005, "hp");
      }
      return b;
    },
  },

  fire_explode: {
    dur: 0.7,
    peak: 0.98,
    make: (rng, sr) => {
      const b = makeBuf(0.7, sr);
      // initial snap
      addNoise(b, sr, rng, { dur: 0.05, f0: 3800, q: 0.8, mode: "hp", gain: 1.1, attack: 0.001, tau: 0.014 });
      // fiery boom: noise blast sweeping down
      addNoise(b, sr, rng, { dur: 0.55, f0: 3600, f1: 160, curve: 0.55, q: 0.8, mode: "lp", gain: 2.2, attack: 0.004, tau: 0.14, drive: 1.6 });
      addNoise(b, sr, rng, { dur: 0.35, f0: 1200, f1: 250, q: 1.2, mode: "bp", gain: 1.1, attack: 0.004, tau: 0.1 });
      // low sine drop
      addSweep(b, sr, { dur: 0.5, f0: 135, f1: 30, curve: 0.7, wave: "sine", gain: 1.25, attack: 0.004, tau: 0.16, drive: 1.5 });
      // crackling embers
      for (let i = 0; i < 26; i++) {
        const t = 0.08 + rng() * 0.55;
        addClick(b, sr, rng, t, 1500 + rng() * 4200, 1.3, 0.18 + rng() * 0.4, 0.005 + rng() * 0.008, "hp");
      }
      return b;
    },
  },

  heal_cast: {
    dur: 0.7,
    peak: 0.84,
    make: (rng, sr) => {
      const b = makeBuf(0.7, sr);
      // rising shimmering major arpeggio (D major: D5 F#5 A5 D6 F#6)
      const notes = ["d5", "f#5", "a5", "d6", "f#6"];
      for (let i = 0; i < notes.length; i++) {
        const t = 0.02 + i * 0.085;
        const f = hz(notes[i]);
        addSweep(b, sr, { start: t, dur: 0.55 - i * 0.02, f0: f, f1: f, wave: "sine", gain: 0.42 - i * 0.03, attack: 0.012, tau: 0.16 });
        addSweep(b, sr, { start: t, dur: 0.5, f0: f * 2.01, f1: f * 2.01, wave: "sine", gain: 0.14, attack: 0.015, tau: 0.1 });
        addSweep(b, sr, { start: t, dur: 0.45, f0: f * 3.0, f1: f * 3.0, wave: "sine", gain: 0.05, attack: 0.02, tau: 0.06 });
      }
      // angelic swell + shimmer noise
      const sheen = makeBuf(0.7, sr);
      addNoise(b, sr, rng, { start: 0.02, dur: 0.62, f0: 5200, f1: 7600, q: 2.2, mode: "bp", gain: 0.16, swell: true });
      addNoise(b, sr, rng, { start: 0.05, dur: 0.55, f0: 3800, f1: 4600, q: 3.0, mode: "bp", gain: 0.12, swell: true, amHz: 11, amDepth: 0.5 });
      void sheen;
      // soft tremolo shimmer on the whole chime tail
      for (let i = 0; i < b.length; i++) {
        const t = i / sr;
        const tr = 1 + 0.12 * Math.sin(2 * Math.PI * 9.5 * t) * Math.min(1, t / 0.15);
        b[i] *= tr;
      }
      return b;
    },
  },

  spell_fail: {
    dur: 0.2,
    peak: 0.74,
    make: (rng, sr) => {
      const b = makeBuf(0.2, sr);
      // two dull descending buzzy blips
      addSweep(b, sr, { start: 0.0, dur: 0.085, f0: 118, f1: 92, wave: "pulse", width: 0.3, gain: 0.75, attack: 0.004, tau: 0.03, drive: 1.2 });
      addSweep(b, sr, { start: 0.095, dur: 0.1, f0: 100, f1: 72, wave: "pulse", width: 0.3, gain: 0.7, attack: 0.004, tau: 0.035, drive: 1.2 });
      // lowpass the whole thing for dullness
      const svf = new (class {
        a: number;
        y = 0;
        constructor(f: number, s: number) {
          this.a = 1 - Math.exp((-2 * Math.PI * f) / s);
        }
        p(x: number): number {
          this.y += this.a * (x - this.y);
          return this.y;
        }
      })(520, sr);
      for (let i = 0; i < b.length; i++) b[i] = svf.p(b[i]);
      // dry noise tick for retro "denied"
      addClick(b, sr, rng, 0.0, 380, 1.2, 0.3, 0.008);
      return b;
    },
  },

  enemy_hit: {
    dur: 0.2,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.2, sr);
      // wet squelch: resonant bandpass moving down + grainy AM
      addNoise(b, sr, rng, { dur: 0.17, f0: 950, f1: 320, curve: 0.7, q: 4.5, mode: "bp", gain: 1.0, attack: 0.003, tau: 0.05, amHz: 47, amDepth: 0.35 });
      addSweep(b, sr, { dur: 0.16, f0: 250, f1: 128, curve: 0.8, wave: "pulse", width: 0.3, gain: 0.5, attack: 0.003, tau: 0.055, drive: 1.4 });
      addSweep(b, sr, { dur: 0.14, f0: 150, f1: 82, wave: "sine", gain: 0.55, attack: 0.003, tau: 0.05 });
      addClick(b, sr, rng, 0.0, 1700, 1.5, 0.45, 0.006);
      return b;
    },
  },

  player_hurt: {
    dur: 0.3,
    peak: 0.94,
    make: (rng, sr) => {
      const b = makeBuf(0.3, sr);
      // gruff male grunt "ugh"
      addVoice(b, sr, rng, {
        dur: 0.3,
        f0: 126,
        f1: 92,
        curve: 0.8,
        jitter: 0.035,
        formants: [
          { f: 620, fEnd: 520, bw: 95, g: 1.0 },
          { f: 1020, fEnd: 900, bw: 120, g: 0.62 },
          { f: 2380, bw: 170, g: 0.22 },
        ],
        breath: 0.14,
        body: 0.22,
        bodyHz: 360,
        gain: 1.25,
        attack: 0.008,
        hold: 0.06,
        tau: 0.085,
        drive: 1.6,
      });
      // chest thump of impact
      addSweep(b, sr, { dur: 0.1, f0: 130, f1: 70, wave: "sine", gain: 0.35, attack: 0.003, tau: 0.04 });
      addClick(b, sr, rng, 0.0, 900, 1.2, 0.3, 0.01);
      return b;
    },
  },

  player_die: {
    dur: 0.9,
    peak: 0.95,
    make: (rng, sr) => {
      const b = makeBuf(0.9, sr);
      // long falling groan "huoooh"
      addVoice(b, sr, rng, {
        dur: 0.78,
        f0: 138,
        f1: 62,
        curve: 0.85,
        jitter: 0.04,
        vibHz: 5,
        vibDepth: 0.02,
        formants: [
          { f: 640, fEnd: 360, bw: 110, g: 1.0 },
          { f: 1000, fEnd: 720, bw: 140, g: 0.55 },
          { f: 2350, fEnd: 2100, bw: 190, g: 0.16 },
        ],
        breath: 0.2,
        body: 0.28,
        bodyHz: 340,
        gain: 1.3,
        attack: 0.015,
        hold: 0.12,
        tau: 0.26,
        drive: 1.6,
      });
      // falling sigh breath
      addNoise(b, sr, rng, { start: 0.18, dur: 0.55, f0: 900, f1: 420, q: 2.2, mode: "bp", gain: 0.22, attack: 0.05, tau: 0.2 });
      // final body thud
      addSweep(b, sr, { start: 0.52, dur: 0.3, f0: 82, f1: 38, wave: "sine", gain: 0.95, attack: 0.004, tau: 0.085, drive: 1.6 });
      addNoise(b, sr, rng, { start: 0.52, dur: 0.16, f0: 420, f1: 140, q: 0.9, mode: "lp", gain: 1.1, attack: 0.003, tau: 0.05 });
      addClick(b, sr, rng, 0.52, 600, 1.1, 0.35, 0.014);
      return b;
    },
  },

  // -------------------------------------------------------------------------
  // Pickups
  // -------------------------------------------------------------------------
  pickup_health: {
    dur: 0.35,
    peak: 0.84,
    make: (rng, sr) => {
      const b = makeBuf(0.35, sr);
      // bubbly glug x3
      const glugs: [number, number, number][] = [
        [0.0, 190, 330],
        [0.065, 220, 400],
        [0.125, 250, 470],
      ];
      for (const [t, f0, f1] of glugs) {
        addSweep(b, sr, { start: t, dur: 0.06, f0, f1, curve: 0.6, wave: "sine", gain: 0.72, attack: 0.004, tau: 0.022 });
        addSweep(b, sr, { start: t, dur: 0.05, f0: f0 * 0.5, f1: f1 * 0.5, wave: "sine", gain: 0.25, attack: 0.004, tau: 0.02 });
      }
      // rising chime
      const chime = ["c6", "e6", "g6"];
      for (let i = 0; i < chime.length; i++) {
        const t = 0.165 + i * 0.05;
        const f = hz(chime[i]);
        addSweep(b, sr, { start: t, dur: 0.16, f0: f, f1: f, wave: "sine", gain: 0.5, attack: 0.004, tau: 0.05 });
        addSweep(b, sr, { start: t, dur: 0.12, f0: f * 2.76, f1: f * 2.76, wave: "sine", gain: 0.14, attack: 0.004, tau: 0.03 });
      }
      addNoise(b, sr, rng, { start: 0.15, dur: 0.18, f0: 4600, q: 1.5, mode: "bp", gain: 0.12, swell: true });
      return b;
    },
  },

  pickup_mana: {
    dur: 0.35,
    peak: 0.84,
    make: (rng, sr) => {
      const b = makeBuf(0.35, sr);
      // glassy rising sparkle: FM bells ascending E6 G#6 B6 E7
      const notes = ["e6", "g#6", "b6", "e7"];
      for (let i = 0; i < notes.length; i++) {
        const t = 0.005 + i * 0.052;
        const f = hz(notes[i]);
        addSweep(b, sr, { start: t, dur: 0.25, f0: f, f1: f, wave: "sine", fmRatio: 3.51, fmIndex: 2.0, fmTau: 0.035, gain: 0.5 - i * 0.05, attack: 0.003, tau: 0.07 });
        addSweep(b, sr, { start: t, dur: 0.2, f0: f * 1.007, f1: f * 1.007, wave: "sine", gain: 0.2, attack: 0.004, tau: 0.06 });
      }
      // airy sparkle grains
      for (let i = 0; i < 10; i++) {
        const t = 0.04 + rng() * 0.24;
        addPartial(b, sr, { start: t, freq: 4200 + rng() * 5000, tau: 0.015 + rng() * 0.02, gain: 0.07 + rng() * 0.05 });
      }
      addNoise(b, sr, rng, { dur: 0.3, f0: 6500, f1: 9000, q: 3.0, mode: "bp", gain: 0.1, swell: true });
      return b;
    },
  },

  pickup_gold: {
    dur: 0.3,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.3, sr);
      // bright coin clinks (inharmonic high partials, jittered pitch)
      const clinks: [number, number, number][] = [
        [0.0, 1.0, 0.9],
        [0.062, 1.07, 0.75],
        [0.108, 0.96, 0.85],
        [0.18, 1.12, 0.6],
      ];
      for (const [t, mul, g] of clinks) {
        const f = 3120 * mul;
        addPartial(b, sr, { start: t, freq: f, tau: 0.075 * g + 0.02, gain: 0.55 * g });
        addPartial(b, sr, { start: t, freq: f * 1.52, tau: 0.05 * g + 0.015, gain: 0.35 * g });
        addPartial(b, sr, { start: t, freq: f * 1.87, tau: 0.035, gain: 0.22 * g });
        addPartial(b, sr, { start: t, freq: f * 2.31, tau: 0.025, gain: 0.14 * g });
        addClick(b, sr, rng, t, 6500, 1.2, 0.4 * g, 0.003, "hp");
      }
      return b;
    },
  },

  pickup_key: {
    dur: 0.45,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.45, sr);
      // metallic jingle: 3 quick clinks
      for (const [t, mul, g] of [
        [0.0, 1.0, 0.9],
        [0.045, 1.19, 0.65],
        [0.085, 0.88, 0.75],
      ] as [number, number, number][]) {
        const f = 2650 * mul;
        addPartial(b, sr, { start: t, freq: f, tau: 0.05, gain: 0.36 * g });
        addPartial(b, sr, { start: t, freq: f * 1.64, tau: 0.04, gain: 0.26 * g });
        addPartial(b, sr, { start: t, freq: f * 2.2, tau: 0.03, gain: 0.16 * g });
        addClick(b, sr, rng, t, 5200, 1.6, 0.35 * g, 0.004, "hp");
      }
      // curious two-note motif (rising fourth B5 -> E6), bright reed/pulse
      addSweep(b, sr, { start: 0.18, dur: 0.1, f0: hz("b5"), f1: hz("b5"), wave: "pulse", width: 0.25, gain: 0.42, attack: 0.005, tau: 0.05 });
      addSweep(b, sr, { start: 0.275, dur: 0.16, f0: hz("e6"), f1: hz("e6"), wave: "pulse", width: 0.25, gain: 0.48, attack: 0.005, tau: 0.075 });
      addSweep(b, sr, { start: 0.275, dur: 0.16, f0: hz("e7"), f1: hz("e7"), wave: "sine", gain: 0.14, attack: 0.005, tau: 0.06 });
      return b;
    },
  },

  pickup_weapon: {
    dur: 0.5,
    peak: 0.92,
    make: (rng, sr) => {
      const b = makeBuf(0.5, sr);
      // metallic "shing": rising shimmering band noise + partials
      addNoise(b, sr, rng, { dur: 0.3, f0: 2400, f1: 6200, curve: 0.7, q: 3.5, mode: "bp", gain: 0.85, attack: 0.015, tau: 0.11 });
      addNoise(b, sr, rng, { start: 0.04, dur: 0.24, f0: 5000, f1: 3400, q: 4.5, mode: "bp", gain: 0.45, swell: true });
      const ring: [number, number][] = [
        [2960, 0.1],
        [4410, 0.085],
        [5930, 0.07],
        [7420, 0.05],
      ];
      for (const [f, tau] of ring) {
        addPartial(b, sr, { start: 0.015, freq: f * 0.96, freqEnd: f, tau, gain: 0.11, attack: 0.03 });
      }
      // low confirmation tone (D3+A3 fifth) from 0.14s
      addSweep(b, sr, { start: 0.14, dur: 0.34, f0: hz("d3"), f1: hz("d3"), wave: "tri", gain: 0.7, attack: 0.01, tau: 0.13 });
      addSweep(b, sr, { start: 0.14, dur: 0.32, f0: hz("a3"), f1: hz("a3"), wave: "tri", gain: 0.45, attack: 0.012, tau: 0.11 });
      addSweep(b, sr, { start: 0.14, dur: 0.3, f0: hz("d4"), f1: hz("d4"), wave: "sine", gain: 0.28, attack: 0.012, tau: 0.1 });
      addClick(b, sr, rng, 0.14, 500, 1.0, 0.25, 0.008, "lp");
      return b;
    },
  },

  pickup_armor: {
    dur: 0.4,
    peak: 0.88,
    make: (rng, sr) => {
      const b = makeBuf(0.4, sr);
      // chainmail rattle: many tiny metallic ticks
      for (let i = 0; i < 16; i++) {
        const t = 0.01 + rng() * 0.24;
        const f = 2900 + rng() * 3600;
        const g = 0.28 + rng() * 0.4;
        addPartial(b, sr, { start: t, freq: f, tau: 0.012 + rng() * 0.02, gain: g * 0.5 });
        addPartial(b, sr, { start: t, freq: f * 1.57, tau: 0.01 + rng() * 0.012, gain: g * 0.3 });
        addClick(b, sr, rng, t, f * 1.2, 2.0, g * 0.3, 0.004, "hp");
      }
      // leather / padding creak
      addNoise(b, sr, rng, { start: 0.02, dur: 0.22, f0: 480, f1: 360, q: 2.5, mode: "bp", gain: 0.35, swell: true });
      // thunk
      addSweep(b, sr, { start: 0.12, dur: 0.2, f0: 110, f1: 58, wave: "sine", gain: 0.95, attack: 0.004, tau: 0.06, drive: 1.3 });
      addNoise(b, sr, rng, { start: 0.12, dur: 0.14, f0: 520, f1: 200, q: 0.9, mode: "lp", gain: 1.0, attack: 0.003, tau: 0.045 });
      addClick(b, sr, rng, 0.12, 1200, 1.2, 0.4, 0.01);
      return b;
    },
  },

  pickup_tome: {
    dur: 0.6,
    peak: 0.86,
    make: (rng, sr) => {
      const b = makeBuf(0.6, sr);
      // mystic rising Dm9 arpeggio (D4 F4 A4 C5 E5 A5) with shimmer
      const notes = ["d4", "f4", "a4", "c5", "e5", "a5"];
      for (let i = 0; i < notes.length; i++) {
        const t = 0.005 + i * 0.062;
        const f = hz(notes[i]);
        addSweep(b, sr, { start: t, dur: 0.34, f0: f, f1: f, wave: "tri", gain: 0.42, attack: 0.006, tau: 0.14 });
        addSweep(b, sr, { start: t, dur: 0.3, f0: f * 2, f1: f * 2, wave: "sine", gain: 0.16, attack: 0.006, tau: 0.1 });
        addSweep(b, sr, { start: t, dur: 0.24, f0: f * 3.0, f1: f * 3.0, wave: "sine", gain: 0.07, attack: 0.01, tau: 0.07 });
      }
      // shimmer tail
      addNoise(b, sr, rng, { start: 0.1, dur: 0.48, f0: 4200, f1: 6800, q: 2.6, mode: "bp", gain: 0.14, swell: true, amHz: 13, amDepth: 0.5 });
      addSweep(b, sr, { start: 0.33, dur: 0.26, f0: hz("d6"), f1: hz("d6"), wave: "sine", gain: 0.2, attack: 0.02, tau: 0.1 });
      addSweep(b, sr, { start: 0.33, dur: 0.26, f0: hz("a5"), f1: hz("a5"), wave: "sine", gain: 0.14, attack: 0.02, tau: 0.1 });
      // subtle airy whoosh under the arpeggio
      addNoise(b, sr, rng, { dur: 0.5, f0: 500, f1: 1800, q: 1.4, mode: "bp", gain: 0.14, swell: true });
      return b;
    },
  },

  // -------------------------------------------------------------------------
  // Doors, mechanisms, fanfares
  // -------------------------------------------------------------------------
  door_open: {
    dur: 0.8,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.8, sr);
      // stone rumble: low LP noise with slow pulsing
      addNoise(b, sr, rng, { dur: 0.78, f0: 95, f1: 70, q: 1.1, mode: "lp", poles: 2, gain: 2.4, attack: 0.08, swell: true, amHz: 7, amDepth: 0.35 });
      addNoise(b, sr, rng, { start: 0.05, dur: 0.65, f0: 260, f1: 180, q: 1.4, mode: "bp", gain: 0.5, swell: true, amHz: 11, amDepth: 0.4 });
      // wooden creak: stick-slip resonant pulse with wobbling pitch
      addVoice(b, sr, rng, {
        start: 0.05,
        dur: 0.5,
        f0: 88,
        f1: 150,
        curve: 1.2,
        jitter: 0.05,
        vibHz: 16,
        vibDepth: 0.08,
        formants: [
          { f: 520, fEnd: 760, bw: 55, g: 1.0 },
          { f: 1180, fEnd: 1600, bw: 90, g: 0.5 },
          { f: 2300, bw: 160, g: 0.16 },
        ],
        source: "pulse",
        width: 0.18,
        breath: 0.06,
        body: 0.2,
        bodyHz: 600,
        gain: 0.75,
        swell: true,
        amHz: 19,
        amDepth: 0.55,
      });
      // heavy wooden groan
      addSweep(b, sr, { start: 0.08, dur: 0.45, f0: 62, f1: 98, curve: 1.2, wave: "saw", gain: 0.16, swell: true, amHz: 23, amDepth: 0.7 });
      // final settle thunk
      addSweep(b, sr, { start: 0.6, dur: 0.18, f0: 96, f1: 48, wave: "sine", gain: 0.7, attack: 0.004, tau: 0.055, drive: 1.3 });
      addNoise(b, sr, rng, { start: 0.6, dur: 0.14, f0: 420, f1: 150, q: 0.9, mode: "lp", gain: 0.8, attack: 0.003, tau: 0.04 });
      return b;
    },
  },

  door_close: {
    dur: 0.5,
    peak: 0.96,
    make: (rng, sr) => {
      const b = makeBuf(0.5, sr);
      // heavy slam: sub drop + LP noise thud + wooden knock resonances
      addSweep(b, sr, { dur: 0.32, f0: 105, f1: 40, wave: "sine", gain: 1.15, attack: 0.003, tau: 0.09, drive: 1.7 });
      addNoise(b, sr, rng, { dur: 0.26, f0: 900, f1: 170, curve: 0.6, q: 0.8, mode: "lp", poles: 2, gain: 2.0, attack: 0.002, tau: 0.055, drive: 1.3 });
      addPartial(b, sr, { freq: 185, freqEnd: 160, tau: 0.06, gain: 0.45 });
      addPartial(b, sr, { freq: 322, tau: 0.04, gain: 0.32 });
      addPartial(b, sr, { freq: 510, tau: 0.025, gain: 0.18 });
      addClick(b, sr, rng, 0.0, 2400, 1.0, 0.6, 0.008);
      // latch rattle
      addClick(b, sr, rng, 0.1, 1900, 2.5, 0.25, 0.01);
      addClick(b, sr, rng, 0.155, 2300, 2.5, 0.16, 0.008);
      // wood creak settle
      addNoise(b, sr, rng, { start: 0.08, dur: 0.3, f0: 240, f1: 160, q: 2.0, mode: "bp", gain: 0.16, swell: true, amHz: 13, amDepth: 0.6 });
      return b;
    },
  },

  door_locked: {
    dur: 0.35,
    peak: 0.86,
    make: (rng, sr) => {
      const b = makeBuf(0.35, sr);
      // rattling lock: 4 metallic clanks
      const clanks: [number, number, number][] = [
        [0.0, 1.0, 0.8],
        [0.065, 0.92, 0.62],
        [0.125, 1.08, 0.7],
        [0.185, 0.96, 0.55],
      ];
      for (const [t, mul, g] of clanks) {
        addPartial(b, sr, { start: t, freq: 1480 * mul, tau: 0.035, gain: 0.42 * g, beatHz: 9 });
        addPartial(b, sr, { start: t, freq: 2260 * mul, tau: 0.028, gain: 0.3 * g });
        addPartial(b, sr, { start: t, freq: 3380 * mul, tau: 0.02, gain: 0.18 * g });
        addClick(b, sr, rng, t, 2600, 1.8, 0.55 * g, 0.006);
      }
      // dull thunk as the door holds
      addSweep(b, sr, { start: 0.235, dur: 0.11, f0: 105, f1: 58, wave: "sine", gain: 0.85, attack: 0.003, tau: 0.04 });
      addNoise(b, sr, rng, { start: 0.235, dur: 0.09, f0: 420, f1: 160, q: 0.9, mode: "lp", gain: 0.7, attack: 0.002, tau: 0.03 });
      return b;
    },
  },

  switch_use: {
    dur: 0.35,
    peak: 0.9,
    make: (rng, sr) => {
      const b = makeBuf(0.35, sr);
      // heavy clunk
      addSweep(b, sr, { dur: 0.16, f0: 165, f1: 66, wave: "sine", gain: 0.95, attack: 0.002, tau: 0.05, drive: 1.4 });
      addClick(b, sr, rng, 0.0, 1300, 1.2, 0.8, 0.008);
      addPartial(b, sr, { freq: 420, tau: 0.03, gain: 0.3 });
      // ratchet: 4 quick ticks climbing slightly
      for (let i = 0; i < 4; i++) {
        const t = 0.115 + i * 0.045;
        addClick(b, sr, rng, t, 1500 + i * 140, 3.5, 0.75 - i * 0.06, 0.007);
        addPartial(b, sr, { start: t, freq: 1750 + i * 160, tau: 0.014, gain: 0.28 });
        addPartial(b, sr, { start: t, freq: 2600 + i * 180, tau: 0.01, gain: 0.15 });
      }
      // final latch clack
      addSweep(b, sr, { start: 0.3, dur: 0.05, f0: 230, f1: 140, wave: "pulse", width: 0.3, gain: 0.35, attack: 0.002, tau: 0.015 });
      addClick(b, sr, rng, 0.3, 900, 1.5, 0.5, 0.007);
      return b;
    },
  },

  secret_found: {
    dur: 0.9,
    peak: 0.92,
    make: (rng, sr) => {
      const b = makeBuf(0.9, sr);
      // distinctive rising 4-note chime fanfare (stacked fourths: D5 G5 C6 F6)
      const notes = ["d5", "g5", "c6", "f6"];
      const times = [0.02, 0.165, 0.31, 0.455];
      for (let i = 0; i < notes.length; i++) {
        const f = hz(notes[i]);
        const t = times[i];
        // FM chime
        addSweep(b, sr, { start: t, dur: 0.42, f0: f, f1: f, wave: "sine", fmRatio: 2.0, fmIndex: 1.6, fmTau: 0.06, gain: 0.5, attack: 0.004, tau: 0.14 + i * 0.03 });
        addSweep(b, sr, { start: t, dur: 0.4, f0: f * 1.004, f1: f * 1.004, wave: "sine", gain: 0.25, attack: 0.004, tau: 0.12 + i * 0.03 });
        addSweep(b, sr, { start: t, dur: 0.3, f0: f * 2.76, f1: f * 2.76, wave: "sine", gain: 0.09, attack: 0.004, tau: 0.07 });
        // bell-like fifth below on last note
        if (i === 3) {
          addSweep(b, sr, { start: t, dur: 0.42, f0: hz("c6"), f1: hz("c6"), wave: "sine", gain: 0.28, attack: 0.006, tau: 0.15 });
          addSweep(b, sr, { start: t, dur: 0.42, f0: hz("d6"), f1: hz("d6"), wave: "sine", gain: 0.2, attack: 0.006, tau: 0.15 });
        }
      }
      // mysterious shimmer pad underneath
      addNoise(b, sr, rng, { start: 0.05, dur: 0.8, f0: 3600, f1: 7200, q: 2.2, mode: "bp", gain: 0.16, swell: true, amHz: 10, amDepth: 0.5 });
      addSlapEcho(b, sr, 0.17, 0.42, 0.3, 4200);
      return b;
    },
  },

  level_exit: {
    dur: 1.5,
    peak: 0.95,
    make: (rng, sr) => {
      const b = makeBuf(1.5, sr);
      // short triumphant brass fanfare: pickup A4 D5 F#5, then held A5 + D major chord
      const brass = (start: number, dur: number, note: string, gain: number, hold: number, tau: number) => {
        const f = hz(note);
        addSweep(b, sr, { start, dur, f0: f, f1: f, wave: "saw", gain: gain * 0.6, attack: 0.02, hold, tau, vibHz: 5.4, vibDepth: 0.005, drive: 1.3 });
        addSweep(b, sr, { start, dur, f0: f * 1.004, f1: f * 1.004, wave: "saw", gain: gain * 0.5, attack: 0.022, hold, tau });
        addSweep(b, sr, { start, dur, f0: f * 0.5, f1: f * 0.5, wave: "pulse", width: 0.38, gain: gain * 0.32, attack: 0.02, hold, tau });
      };
      brass(0.0, 0.15, "a4", 0.7, 0.07, 0.04);
      brass(0.15, 0.15, "d5", 0.74, 0.07, 0.04);
      brass(0.3, 0.15, "f#5", 0.78, 0.07, 0.045);
      // final chord: D4 A4 D5 F#5 A5
      const chord: [string, number][] = [
        ["d4", 0.55],
        ["a4", 0.6],
        ["d5", 0.62],
        ["f#5", 0.66],
        ["a5", 0.52],
      ];
      for (const [n, g] of chord) brass(0.45, 1.0, n, g, 0.38, 0.3);
      // bright cymbal-ish sheen for triumph
      addNoise(b, sr, rng, { start: 0.45, dur: 0.9, f0: 5200, q: 0.8, mode: "hp", gain: 0.2, attack: 0.03, tau: 0.3 });
      addSweep(b, sr, { start: 0.45, dur: 0.9, f0: hz("d3"), f1: hz("d3"), wave: "tri", gain: 0.5, attack: 0.02, hold: 0.35, tau: 0.28 });
      addSlapEcho(b, sr, 0.12, 0.25, 0.16, 2600);
      return b;
    },
  },

  // -------------------------------------------------------------------------
  // Movement & UI
  // -------------------------------------------------------------------------
  footstep_stone: {
    dur: 0.1,
    peak: 0.62,
    make: (rng, sr) => {
      const b = makeBuf(0.1, sr);
      addNoise(b, sr, rng, { dur: 0.07, f0: 720, f1: 330, q: 1.0, mode: "lp", gain: 1.2, attack: 0.003, tau: 0.018 });
      addSweep(b, sr, { dur: 0.07, f0: 118, f1: 78, wave: "sine", gain: 0.85, attack: 0.004, tau: 0.022 });
      addClick(b, sr, rng, 0.0, 2100, 1.4, 0.2, 0.005);
      // tiny grit
      addClick(b, sr, rng, 0.022, 3200, 2.0, 0.1, 0.006);
      return b;
    },
  },

  footstep_water: {
    dur: 0.2,
    peak: 0.68,
    make: (rng, sr) => {
      const b = makeBuf(0.2, sr);
      // splash: rising bandpass noise with bubbly AM
      addNoise(b, sr, rng, { dur: 0.17, f0: 780, f1: 1900, curve: 0.7, q: 1.8, mode: "bp", gain: 0.95, attack: 0.01, tau: 0.055, amHz: 38, amDepth: 0.45, amRandom: true });
      addNoise(b, sr, rng, { start: 0.015, dur: 0.14, f0: 3600, f1: 5200, q: 1.2, mode: "bp", gain: 0.35, attack: 0.01, tau: 0.04 });
      // low entry thump
      addSweep(b, sr, { dur: 0.09, f0: 130, f1: 72, wave: "sine", gain: 0.55, attack: 0.004, tau: 0.03 });
      // droplets
      addSweep(b, sr, { start: 0.09, dur: 0.045, f0: 620, f1: 980, wave: "sine", gain: 0.22, attack: 0.003, tau: 0.012 });
      addSweep(b, sr, { start: 0.135, dur: 0.04, f0: 820, f1: 1320, wave: "sine", gain: 0.14, attack: 0.003, tau: 0.012 });
      return b;
    },
  },

  menu_move: {
    dur: 0.07,
    peak: 0.66,
    make: (rng, sr) => {
      const b = makeBuf(0.07, sr);
      addSweep(b, sr, { dur: 0.052, f0: 1380, f1: 1180, wave: "pulse", width: 0.35, gain: 0.8, attack: 0.0015, tau: 0.016 });
      addSweep(b, sr, { dur: 0.04, f0: 2760, f1: 2380, wave: "sine", gain: 0.22, attack: 0.0015, tau: 0.01 });
      addClick(b, sr, rng, 0.0, 3600, 1.4, 0.25, 0.003);
      return b;
    },
  },

  menu_select: {
    dur: 0.15,
    peak: 0.8,
    make: (rng, sr) => {
      const b = makeBuf(0.15, sr);
      // bright two-tone confirm blip: C6 -> G6
      addSweep(b, sr, { dur: 0.062, f0: hz("c6"), f1: hz("c6"), wave: "pulse", width: 0.3, gain: 0.75, attack: 0.0015, tau: 0.03 });
      addSweep(b, sr, { dur: 0.07, f0: hz("c7"), f1: hz("c7"), wave: "sine", gain: 0.28, attack: 0.0015, tau: 0.03 });
      addSweep(b, sr, { start: 0.062, dur: 0.082, f0: hz("g6"), f1: hz("g6"), wave: "pulse", width: 0.3, gain: 0.8, attack: 0.0015, tau: 0.038 });
      addSweep(b, sr, { start: 0.062, dur: 0.082, f0: hz("g7") * 0.5, f1: hz("g7") * 0.5, wave: "sine", gain: 0.3, attack: 0.0015, tau: 0.035 });
      addClick(b, sr, rng, 0.0, 5200, 1.2, 0.22, 0.003);
      return b;
    },
  },
};
