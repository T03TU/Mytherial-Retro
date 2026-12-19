/**
 * boss.ts — "The Ashen Warden" (boss fight theme)
 * 147 BPM, 4/4, D minor / D Phrygian with a D-Ab tritone motif, 32 bars = 52.245 s seamless loop.
 *
 * Heavier and darker than combat: low brass + distorted bass ostinato saturated
 * with tritones, dark organ, choir "ah"/"oo" clusters, big taiko/timpani/anvil
 * hits, double-kick drives, horn section doubling a fast square-wave lead.
 *
 * Form:
 *   Intro   bars  1-4   taiko/anvil + tritone drone, ostinato & drums enter, tom fill
 *   A       bars  5-12  Dm Dm Eb Dm | F Ab Gm A   (tritone lead theme + brass stabs)
 *   B       bars 13-20  Dm Dm Eb Eb | F F Ab A    (Phrygian storm, 16th lead)
 *   Bridge  bars 21-24  Dm - Dm - Eb - A half-time breakdown -> massive roll
 *   A'      bars 25-32  A theme full force: horns double lead, double-kick, tremolo strings
 */
import { Track, noteToMidi } from "../lib/seq.ts";
import {
  DRUM_KEYS,
  bassVoice,
  bellVoice,
  brassVoice,
  choirVoice,
  drumKitVoice,
  leadVoice,
  organVoice,
  powerChordVoice,
  stringVoice,
  timpaniVoice,
} from "../lib/synth.ts";

interface TrackResult {
  samples: Float32Array;
  stats: {
    seconds: number;
    samples: number;
    peakDb: number;
    rmsDb: number;
    prePeakDb: number;
    crest: number;
    loopEdgeJump: number;
    perChannelRms: Record<string, number>;
  };
  info?: string[];
}

const DK = DRUM_KEYS as unknown as Record<string, number>;

export function render(): TrackResult {
  const t = new Track({ bpm: 147, bars: 32, seed: 0xb055 });
  const beat = (bar: number, b = 1): number => (bar - 1) * 4 + (b - 1);
  const rep = (pat: string, n: number): string => Array(n).fill(pat).join(" ");
  const stripVel = (s: string): string => s.replace(/(:[0-9.]+):[0-9.]+/g, "$1");

  // -------------------------------------------------------------------------
  // Channels
  // -------------------------------------------------------------------------
  const kit = {
    kickTune: 0.92,
    kickTau: 0.15,
    kickDrive: 2.3,
    kickClick: 0.6,
    snareTau: 0.13,
    snareTone: 168,
    snareBright: 0.95,
    hatTau: 0.026,
    crashTau: 0.56,
    taikoFreq: 58,
    taikoTau: 0.4,
  };
  const names = (keys: string[]): Record<string, number> => {
    const m: Record<string, number> = {};
    for (const k of keys) m[k] = DK[k];
    return m;
  };

  t.addChannel({ name: "kick", voice: drumKitVoice(kit), gain: 0.44, reverb: 0.03, names: names(["k"]) });
  t.addChannel({ name: "snare", voice: drumKitVoice(kit), gain: 1.4, reverb: 0.15, names: names(["s", "r"]) });
  t.addChannel({ name: "hats", voice: drumKitVoice(kit), gain: 2.2, reverb: 0.06, names: names(["h", "o", "sh"]) });
  t.addChannel({ name: "cymbals", voice: drumKitVoice(kit), gain: 2.2, reverb: 0.26, names: names(["c", "rd"]) });
  t.addChannel({ name: "toms", voice: drumKitVoice(kit), gain: 1.15, reverb: 0.16, names: names(["t1", "t2", "t3", "tf"]) });
  t.addChannel({ name: "taiko", voice: drumKitVoice(kit), gain: 0.55, reverb: 0.22, names: names(["ta", "tb"]) });
  t.addChannel({ name: "anvil", voice: drumKitVoice(kit), gain: 2.6, reverb: 0.3, names: names(["an"]) });
  t.addChannel({ name: "timp", voice: timpaniVoice({ decay: 0.72, noise: 0.45, drive: 1.4 }), gain: 0.48, reverb: 0.3 });
  t.addChannel({ name: "lowbrass", voice: brassVoice({ attack: 0.028, release: 0.12, bright: 0.92, drive: 1.6, sus: 0.86, vib: 0.004 }), gain: 0.56, reverb: 0.14 });
  t.addChannel({ name: "brass", voice: brassVoice({ attack: 0.02, release: 0.12, bright: 1.25, drive: 1.7, sus: 0.8, vib: 0.006 }), gain: 0.42, reverb: 0.22 });
  t.addChannel({ name: "horns", voice: brassVoice({ attack: 0.03, release: 0.14, bright: 1.0, drive: 1.5, sus: 0.84, vib: 0.006 }), gain: 0.68, reverb: 0.24, transpose: -12 });
  t.addChannel({ name: "choirAh", voice: choirVoice({ vowel: "ah", attack: 0.09, release: 0.26, breath: 0.05, vib: 0.008, body: 0.22 }), gain: 0.68, reverb: 0.42 });
  t.addChannel({ name: "choirOo", voice: choirVoice({ vowel: "oo", attack: 0.28, release: 0.4, breath: 0.05, vib: 0.006, body: 0.16 }), gain: 0.56, reverb: 0.46 });
  t.addChannel({ name: "strings", voice: stringVoice({ attack: 0.05, release: 0.2, bright: 0.9, vib: 0.006 }), gain: 0.36, reverb: 0.36 });
  t.addChannel({ name: "organ", voice: organVoice({ bars: [0.5, 0.9, 0.55, 0.32, 0.26, 0.12], vib: 0.04, attack: 0.012, chiff: 0.09 }), gain: 0.38, reverb: 0.2 });
  t.addChannel({ name: "bass", voice: bassVoice({ style: "metal", bright: 1.0, drive: 3.0, sub: 0.45 }), gain: 0.5, reverb: 0.03 });
  t.addChannel({ name: "gtr", voice: powerChordVoice({ drive: 5.2, bright: 1.0, sus: 0.84 }), gain: 1.08, reverb: 0.1, gate: 0.72 });
  t.addChannel({ name: "lead", voice: leadVoice({ wave: "square", bright: 1.08, drive: 2.2, vib: 0.006, scoop: 0.025 }), gain: 0.64, reverb: 0.16, echo: 0.14 });
  t.addChannel({ name: "bell", voice: bellVoice({ decay: 2.2, strike: 0.4, bright: 0.8 }), gain: 0.95, reverb: 0.5, echo: 0.12 });

  // -------------------------------------------------------------------------
  // Harmonic vocabulary (D minor / Phrygian, tritone-inflected voicings)
  // -------------------------------------------------------------------------
  const CH: Record<string, { choir: string; oo: string; org: string; str: string; stab: string }> = {
    d: { choir: "d3,a3,d4,f4", oo: "d3,a3,d4", org: "d2,d3,a3,d4,f4", str: "a3,d4,f4", stab: "d3,ab3,d4,f4" },
    eb: { choir: "eb3,bb3,eb4,g4", oo: "eb3,bb3,eb4", org: "eb2,eb3,bb3,eb4,g4", str: "bb3,eb4,g4", stab: "eb3,a3,eb4,g4" },
    f: { choir: "f3,c4,f4,a4", oo: "f3,c4,f4", org: "f2,f3,c4,f4,a4", str: "c4,f4,a4", stab: "f3,c4,f4,a4" },
    ab: { choir: "ab2,eb3,ab3,c4", oo: "ab2,eb3,ab3", org: "ab1,ab2,eb3,ab3,c4", str: "eb3,ab3,c4", stab: "ab2,d3,ab3,c4" },
    gm: { choir: "g2,d3,g3,bb3", oo: "g2,d3,g3", org: "g1,g2,d3,g3,bb3", str: "d4,g4,bb4", stab: "g3,d4,g4,bb4" },
    a: { choir: "a2,e3,a3,c#4", oo: "a2,e3,a3", org: "a1,a2,e3,a3,c#4", str: "e3,a3,c#4", stab: "a2,eb3,e3,c#4" },
    bb: { choir: "bb2,f3,bb3,d4", oo: "bb2,f3,bb3", org: "bb1,bb2,f3,bb3,d4", str: "f3,bb3,d4", stab: "bb2,e3,f3,bb3" },
    cm: { choir: "c3,g3,c4,eb4", oo: "c3,g3,c4", org: "c2,c3,g3,c4,eb4", str: "g3,c4,eb4", stab: "c3,f#3,g3,c4" },
  };

  // Low brass / bass ostinati: 10-token riff, sums to 4 beats, tritone passing tones.
  const OST: Record<string, string> = {
    d1: "d2:0.5 d2:0.25 d2:0.25 d2:0.5 d2:0.25 f2:0.25 d2:0.5 ab2:0.5 g2:0.5 f2:0.5",
    d2: "d2:0.5 d2:0.25 d2:0.25 d2:0.5 d2:0.25 f2:0.25 g2:0.5 ab2:0.5 a2:0.5 ab2:0.5",
    eb1: "eb2:0.5 eb2:0.25 eb2:0.25 eb2:0.5 eb2:0.25 g2:0.25 eb2:0.5 a2:0.5 bb2:0.5 g2:0.5",
    eb2: "eb2:0.5 eb2:0.25 eb2:0.25 eb2:0.5 eb2:0.25 g2:0.25 bb2:0.5 a2:0.5 g2:0.5 f2:0.5",
    f1: "f2:0.5 f2:0.25 f2:0.25 f2:0.5 f2:0.25 a2:0.25 f2:0.5 b2:0.5 c3:0.5 a2:0.5",
    f2: "f2:0.5 f2:0.25 f2:0.25 f2:0.5 f2:0.25 a2:0.25 c3:0.5 b2:0.5 a2:0.5 f2:0.5",
    ab1: "ab2:0.5 ab2:0.25 ab2:0.25 ab2:0.5 ab2:0.25 c3:0.25 ab2:0.5 d3:0.5 eb3:0.5 c3:0.5",
    gm1: "g2:0.5 g2:0.25 g2:0.25 g2:0.5 g2:0.25 bb2:0.25 g2:0.5 c#3:0.5 d3:0.5 bb2:0.5",
    a1: "a1:0.5 a1:0.25 a1:0.25 a1:0.5 a1:0.25 c#2:0.25 a1:0.5 eb2:0.5 e2:0.5 c#2:0.5",
  };
  const GTR_ROOT: Record<string, string> = {
    d1: "d2",
    d2: "d2",
    eb1: "eb2",
    eb2: "eb2",
    f1: "f2",
    f2: "f2",
    ab1: "ab2",
    gm1: "g2",
    a1: "a2",
  };

  /** Low brass + distorted bass play the ostinato; guitar chugs the root in the same rhythm. */
  const chug = (bar: number, ostKey: string, opts: { low?: boolean; bass?: boolean; gtr?: boolean; vel?: number } = {}): void => {
    const vel = opts.vel ?? 0.9;
    const pat = OST[ostKey];
    const scale = vel / 0.8;
    if (opts.low !== false) t.seqVel("lowbrass", beat(bar), pat, scale);
    if (opts.bass !== false) t.seqVel("bass", beat(bar), pat, scale);
    if (opts.gtr !== false) {
      const root = noteToMidi(GTR_ROOT[ostKey]);
      let b = beat(bar);
      for (const tok of pat.split(/\s+/)) {
        const [n, d] = tok.split(":");
        const dur = parseFloat(d);
        if (n !== "r") t.note("gtr", b, dur, root, vel * 0.95);
        b += dur;
      }
    }
  };

  const stab = (bar: number, key: string, rhythm: "a" | "b", vel = 0.88, atBeat = 1): void => {
    const c = `[${CH[key].stab}]`;
    const pat =
      rhythm === "a"
        ? `${c}:0.5:${vel} r:0.5 ${c}:0.25:${(vel * 0.92).toFixed(3)} r:0.25 ${c}:0.5:${vel} r:0.5 ${c}:0.25:${(vel * 0.9).toFixed(3)} r:1.25`
        : `r:0.5 ${c}:0.5:${(vel * 0.94).toFixed(3)} r:0.5 ${c}:0.5:${vel} r:0.5 ${c}:0.5:${(vel * 0.94).toFixed(3)} r:1`;
    t.seq("brass", beat(bar, atBeat), pat);
  };

  // Drum building blocks
  const H_8 = rep("h:0.5", 8);
  const H_16 = rep("h:0.25", 16);
  const RD_8 = rep("rd:0.5", 8);
  const K_HVY = "k:0.5 k:0.25 k:0.25 k:0.5 k:0.5 k:0.5 k:0.25 k:0.25 k:0.5 k:0.5";
  const K_DBL = "k:0.25 k:0.25 k:0.5 k:0.25 k:0.25 k:0.5 k:0.25 k:0.25 k:0.5 k:0.25 k:0.25 k:0.5";
  const S_BACK = "r:1 s:1:0.95 r:1 s:1:0.95";
  const S_GHOST = "r:1 s:1:0.95 r:0.75 s:0.25:0.7 r:0.5 s:0.5:0.92";
  const roll = (ch: string, bar: number, atBeat: number, n: number, step: number, v0: number, v1: number): void => {
    for (let i = 0; i < n; i++) {
      const v = v0 + ((v1 - v0) * i) / Math.max(1, n - 1);
      t.note(ch, beat(bar, atBeat) + i * step, 0.2, DK.s, v);
    }
  };
  const trem = (bar: number, key: string, vel: number): void => {
    t.seqVel("strings", beat(bar), rep(`[${CH[key].str}]:0.5`, 8), vel / 0.8);
  };

  // =========================================================================
  // INTRO (bars 1-4): tritone drone, taiko + anvil, ostinato and drums enter
  // =========================================================================
  t.seq("organ", beat(1), "[d2,d3,ab3,d4]:8:0.85");
  t.seq("organ", beat(3), "[eb2,eb3,a3,eb4]:4:0.88");
  t.seq("organ", beat(4), "[a1,a2,eb3,e3]:4:0.9");
  t.seq("choirOo", beat(1), "[d3,ab3,d4]:8:0.85");
  t.seq("choirOo", beat(3), "[eb3,a3,eb4]:4:0.88");
  t.seq("choirOo", beat(4), "[a2,e3,a3]:4:0.9");
  t.seq("bell", beat(1), "d3:2:0.95 r:2 ab3:2:0.72 r:2");
  t.seq("bell", beat(3), "eb3:2:0.9 a3:2:0.78");

  // Brass tritone proclamations
  t.seq("brass", beat(1), "[d3,ab3,d4]:3:0.9 r:1");
  t.seq("brass", beat(2), "[d3,a3,d4]:2:0.86 [f3,ab3,d4]:1:0.88 [d3,ab3]:1:0.9");
  t.seq("brass", beat(3), "[eb3,bb3,eb4]:2:0.9 [eb3,a3,eb4]:2:0.9");
  t.seq("brass", beat(4), "[d3,ab3,d4]:1:0.88 [a2,e3,a3,c#4]:2:0.92 r:1");

  chug(1, "d1", { bass: false, gtr: false, vel: 0.86 });
  chug(2, "d2", { bass: false, gtr: false, vel: 0.9 });
  chug(3, "eb1", { vel: 0.88 });
  chug(4, "a1", { vel: 0.92 });

  // Intro drums
  t.seq("taiko", beat(1), "tb:1:0.95 r:1 tb:0.5:0.78 tb:0.25:0.7 tb:0.25:0.76 tb:1:0.9");
  t.seq("anvil", beat(1), "an:1:0.92 r:3");
  t.seq("taiko", beat(2), "tb:1:0.9 r:0.5 tb:0.5:0.8 r:1 tb:1:0.92");
  t.seq("anvil", beat(2), "r:2 an:1:0.7 r:1");
  t.seq("taiko", beat(3), "tb:1:0.92 r:1 tb:0.5:0.82 tb:0.5:0.86 r:1");
  t.seq("anvil", beat(3), "an:1:0.92 r:3");
  t.seq("kick", beat(3), K_HVY);
  t.seq("hats", beat(3), H_8);
  t.seq("taiko", beat(4), "tb:1:0.95 r:1.5 tb:0.5:0.86 tb:0.5:0.9 tb:0.5:0.96");
  t.seq("anvil", beat(4), "an:1:0.95 r:3");
  t.seq("kick", beat(4), K_HVY);
  t.seq("hats", beat(4), H_16);
  t.seq("snare", beat(4), "r:1 s:1:0.95 r:1 s:0.5:0.9");
  roll("snare", 4, 3.5, 4, 0.125, 0.62, 0.95);
  t.seq("toms", beat(4), "r:2 t3:0.25:0.8 t3:0.25:0.84 t2:0.25:0.88 t2:0.25:0.9 t1:0.25:0.92 t1:0.25:0.95 tf:0.25:0.98 tf:0.25:1");
  t.seq("timp", beat(3), "eb2:2:0.85 r:2");
  t.seq("timp", beat(4), "a2:2:0.9 r:0.5 a2:0.25:0.7 a2:0.25:0.78 a2:0.25:0.86 a2:0.25:0.94 r:0.5");

  // =========================================================================
  // A (bars 5-12): Dm Dm Eb Dm | F Ab Gm A
  // =========================================================================
  const A_OST = ["d1", "d2", "eb1", "d1", "f1", "ab1", "gm1", "a1"];
  const A_KEY = ["d", "d", "eb", "d", "f", "ab", "gm", "a"];
  const A_LEAD = [
    "d5:0.75:0.9 ab5:0.5:0.92 d5:0.25:0.86 f5:0.5:0.9 e5:0.25:0.86 d5:0.5:0.88 a4:0.75:0.86 c5:0.5:0.86",
    "d5:0.5:0.9 d5:0.25:0.84 f5:0.25:0.86 ab5:0.5:0.94 g5:0.25:0.88 f5:0.25:0.86 e5:0.5:0.88 d5:0.5:0.88 a4:0.5:0.86 c5:0.5:0.86",
    "eb5:0.75:0.92 bb4:0.25:0.86 eb5:0.5:0.9 g5:0.5:0.92 f5:0.25:0.86 eb5:0.5:0.88 bb4:0.5:0.86 a4:0.25:0.86 bb4:0.5:0.88",
    "d5:1:0.92 ab5:0.5:0.94 g5:0.5:0.9 f5:0.5:0.88 eb5:0.5:0.86 d5:1:0.9",
    "f5:0.75:0.92 a5:0.5:0.94 g5:0.5:0.9 f5:0.25:0.86 g5:0.5:0.9 a5:0.5:0.92 f5:0.5:0.88 c5:0.5:0.86",
    "ab5:0.75:0.95 d5:0.25:0.88 ab4:0.5:0.86 c5:0.5:0.88 eb5:0.5:0.9 ab5:0.5:0.94 g5:0.5:0.9 eb5:0.5:0.88",
    "g5:0.5:0.9 bb5:0.5:0.92 d6:0.5:0.96 c6:0.25:0.92 bb5:0.25:0.9 a5:0.5:0.9 g5:0.5:0.88 f5:0.5:0.86 g5:0.25:0.88 a5:0.25:0.9",
    "a5:0.75:0.94 c#6:0.5:0.95 e6:0.25:0.96 d6:0.25:0.94 c#6:0.5:0.92 bb5:0.5:0.9 a5:0.5:0.88 e5:0.5:0.86 a5:0.25:0.9",
  ];
  const A_TIMP = [
    "d2:2:0.9 r:1 d2:0.5:0.65 r:0.5",
    "d2:2:0.66 r:1 d2:0.5:0.68 r:0.5",
    "eb2:2:0.86 r:1 eb2:0.5:0.6 r:0.5",
    "d2:2:0.9 r:0.5 d2:0.25:0.68 d2:0.25:0.76 r:1",
    "f2:2:0.86 r:1 f2:0.5:0.62 r:0.5",
    "ab2:2:0.88 r:1 ab2:0.5:0.62 r:0.5",
    "g2:2:0.88 r:1 g2:0.5:0.64 r:0.5",
    "a2:2:0.92 r:0.5 a2:0.5:0.68 a2:0.25:0.74 a2:0.25:0.84 r:0.5",
  ];
  for (let i = 0; i < 8; i++) {
    const bar = 5 + i;
    chug(bar, A_OST[i], { vel: 0.9 });
    t.seq("organ", beat(bar), `[${CH[A_KEY[i]].org}]:4`);
    t.seq("choirAh", beat(bar), `[${CH[A_KEY[i]].choir}]:4:0.88`);
    t.seqVel("strings", beat(bar), `[${CH[A_KEY[i]].str}]:4`, 0.86);
    t.seq("lead", beat(bar), A_LEAD[i]);
    t.seq("timp", beat(bar), A_TIMP[i]);
    // drums
    t.seq("kick", beat(bar), i % 2 === 1 ? K_DBL : K_HVY);
    t.seq("snare", beat(bar), S_BACK);
    if (i % 2 === 0) t.seq("hats", beat(bar), H_16);
    else t.seq("cymbals", beat(bar), RD_8);
  }
  t.seq("cymbals", beat(5), "c:4:0.95");
  t.seq("cymbals", beat(9), "c:4:0.9");
  t.seq("cymbals", beat(7), "c:4:0.78");
  t.seq("anvil", beat(5), "an:1:0.9 r:3");
  t.seq("anvil", beat(9), "an:1:0.88 r:3");
  t.seq("taiko", beat(5), "tb:2:0.9 r:2");
  t.seq("taiko", beat(9), "tb:2:0.9 r:2");
  t.seq("taiko", beat(7), "tb:1:0.86 r:1 tb:1:0.82 r:1");
  // Brass: stabs on chord changes + tritone interjections
  stab(5, "d", "a", 0.9);
  stab(7, "eb", "a", 0.9);
  stab(8, "d", "b", 0.86);
  stab(9, "f", "a", 0.88);
  stab(10, "ab", "a", 0.92);
  stab(11, "gm", "a", 0.88);
  stab(12, "a", "a", 0.92);
  // Horns double the lead softly (octave below)
  for (let i = 0; i < 8; i++) t.seqVel("horns", beat(5 + i), stripVel(A_LEAD[i]), 0.72);
  // Fill into B (bar 12)
  t.seq("toms", beat(12, 4), "t3:0.25:0.84 t2:0.25:0.9 t1:0.25:0.95 tf:0.25:1");
  roll("snare", 12, 3.25, 6, 0.125, 0.62, 0.95);

  // =========================================================================
  // B (bars 13-20): Dm Dm Eb Eb | F F Ab A  — Phrygian storm, 16th lead
  // =========================================================================
  const B_OST = ["d1", "d2", "eb1", "eb2", "f1", "f2", "ab1", "a1"];
  const B_KEY = ["d", "d", "eb", "eb", "f", "f", "ab", "a"];
  const B_LEAD = [
    "d5:0.25:0.9 d5:0.25:0.82 f5:0.25:0.86 ab5:0.25:0.9 g5:0.25:0.88 f5:0.25:0.86 e5:0.5:0.88 d5:0.25:0.86 e5:0.25:0.86 f5:0.25:0.88 g5:0.25:0.9 ab5:0.5:0.94 g5:0.25:0.88 f5:0.25:0.86",
    "a5:0.5:0.94 ab5:0.25:0.9 g5:0.25:0.88 f5:0.5:0.9 e5:0.25:0.86 d5:0.25:0.86 ab4:0.5:0.88 a4:0.25:0.86 d5:0.25:0.88 e5:0.5:0.9 f5:0.5:0.88",
    "eb5:0.25:0.9 eb5:0.25:0.82 g5:0.25:0.88 bb5:0.25:0.92 a5:0.25:0.9 bb5:0.25:0.9 g5:0.5:0.9 eb5:0.25:0.86 f5:0.25:0.86 g5:0.25:0.88 a5:0.25:0.9 bb5:0.5:0.94 a5:0.25:0.9 g5:0.25:0.88",
    "eb5:0.5:0.9 a5:0.5:0.94 bb5:0.5:0.94 a5:0.25:0.9 g5:0.25:0.88 f5:0.5:0.88 eb5:0.25:0.86 d5:0.25:0.86 eb5:0.5:0.88 bb4:0.5:0.86",
    "f5:0.25:0.9 f5:0.25:0.82 a5:0.25:0.9 c6:0.25:0.95 a5:0.25:0.9 g5:0.25:0.88 a5:0.5:0.92 f5:0.25:0.86 g5:0.25:0.88 a5:0.25:0.9 bb5:0.25:0.92 b5:0.5:0.94 c6:0.25:0.95 a5:0.25:0.9",
    "a5:0.5:0.94 g5:0.25:0.88 f5:0.25:0.86 c6:0.5:0.95 a5:0.25:0.9 f5:0.25:0.86 d5:0.5:0.88 f5:0.25:0.86 a5:0.25:0.9 c6:0.5:0.94 a5:0.25:0.9 g5:0.25:0.88",
    "ab5:0.5:0.96 d6:0.25:0.96 c6:0.25:0.92 ab5:0.5:0.92 g5:0.25:0.88 f5:0.25:0.86 eb5:0.5:0.88 c5:0.25:0.84 eb5:0.25:0.86 ab5:0.5:0.92 d6:0.25:0.95 ab5:0.25:0.9",
    "a5:0.25:0.92 a5:0.25:0.84 c#6:0.25:0.94 d6:0.25:0.95 e6:0.25:0.97 d6:0.25:0.94 c#6:0.5:0.92 bb5:0.25:0.88 a5:0.5:0.9 g5:0.25:0.88 e5:0.75:0.88 a5:0.25:0.9",
  ];
  for (let i = 0; i < 8; i++) {
    const bar = 13 + i;
    chug(bar, B_OST[i], { vel: 0.93 });
    t.seq("organ", beat(bar), `[${CH[B_KEY[i]].org}]:4`);
    t.seq("choirAh", beat(bar), `[${CH[B_KEY[i]].choir}]:4:0.92`);
    t.seq("choirOo", beat(bar), `[${CH[B_KEY[i]].oo}]:4:0.78`);
    trem(bar, B_KEY[i], 0.78);
    t.seq("lead", beat(bar), B_LEAD[i]);
    t.seqVel("horns", beat(bar), stripVel(B_LEAD[i]), 0.74);
    t.seq("kick", beat(bar), i % 2 === 0 ? K_DBL : K_HVY);
    t.seq("snare", beat(bar), i % 2 === 1 ? S_GHOST : S_BACK);
    if (i % 2 === 0) t.seq("cymbals", beat(bar), RD_8);
    else t.seq("hats", beat(bar), H_16);
  }
  // B brass swells (sustain + tritone answer)
  t.seq("brass", beat(13), "[d3,a3,d4,f4]:2.5:0.86 r:0.25 [d3,ab3,d4]:0.5:0.9 r:0.25 [d3,a3,d4]:0.5:0.84");
  t.seq("brass", beat(14), "[d3,a3,d4,f4]:2.5:0.86 r:0.25 [f3,ab3,d4]:0.5:0.9 r:0.25 [d3,a3,d4]:0.5:0.84");
  t.seq("brass", beat(15), "[eb3,bb3,eb4,g4]:2.5:0.88 r:0.25 [eb3,a3,eb4]:0.5:0.92 r:0.25 [eb3,bb3,eb4]:0.5:0.86");
  t.seq("brass", beat(16), "[eb3,bb3,eb4,g4]:2.5:0.88 r:0.25 [eb3,a3,eb4]:0.5:0.92 r:0.25 [eb3,bb3,eb4]:0.5:0.86");
  t.seq("brass", beat(17), "[f3,c4,f4,a4]:2.5:0.88 r:0.25 [f3,b3,f4]:0.5:0.92 r:0.25 [f3,c4,f4]:0.5:0.86");
  t.seq("brass", beat(18), "[f3,c4,f4,a4]:2.5:0.88 r:0.25 [f3,b3,f4]:0.5:0.92 r:0.25 [f3,c4,f4]:0.5:0.86");
  t.seq("brass", beat(19), "[ab2,eb3,ab3,c4,d4]:4:0.95");
  t.seq("brass", beat(20), "[a2,eb3,e3,c#4]:2:0.92 r:0.5 [a2,eb3,e3,c#4]:0.75:0.92 r:0.25 [a2,e3,a3,c#4]:0.5:0.95");
  // B cymbals / taiko / anvil / timpani
  t.seq("cymbals", beat(13), "c:4:0.98");
  t.seq("cymbals", beat(15), "c:4:0.84");
  t.seq("cymbals", beat(17), "c:4:0.95");
  t.seq("cymbals", beat(19), "c:4:0.92");
  t.seq("taiko", beat(13), "tb:1:0.95 r:1 tb:0.5:0.82 tb:0.5:0.86 r:1");
  t.seq("taiko", beat(15), "tb:2:0.9 r:2");
  t.seq("taiko", beat(17), "tb:1:0.95 r:1 tb:0.5:0.82 tb:0.5:0.86 r:1");
  t.seq("taiko", beat(19), "tb:2:0.92 r:2");
  t.seq("anvil", beat(13), "an:1:0.9 r:3");
  t.seq("anvil", beat(17), "an:1:0.85 r:3");
  t.seq("anvil", beat(19), "an:1:0.92 r:3");
  t.seq("timp", beat(13), "d2:2:0.92 r:2");
  t.seq("timp", beat(15), "eb2:2:0.9 r:2");
  t.seq("timp", beat(16), "eb2:1.5:0.85 r:0.5 eb2:0.5:0.7 eb2:0.5:0.78 eb2:0.5:0.86 r:0.5");
  t.seq("timp", beat(17), "f2:2:0.92 r:2");
  t.seq("timp", beat(19), "ab2:2:0.94 r:2");
  t.seq("timp", beat(20), "a2:1:0.9 r:0.5 a2:0.25:0.7 a2:0.25:0.78 a2:0.5:0.84 a2:0.5:0.9 a2:0.5:0.95 r:0.5");
  // Fill into bridge (bar 20)
  t.seq("toms", beat(20), "r:2 t3:0.25:0.82 t3:0.25:0.86 t2:0.25:0.88 t2:0.25:0.92 t1:0.25:0.94 t1:0.25:0.96 tf:0.25:0.98 tf:0.25:1");
  roll("snare", 20, 3.5, 4, 0.125, 0.64, 0.96);

  // =========================================================================
  // BRIDGE (bars 21-24): Dm - Dm - Eb - A, half-time breakdown -> roll
  // =========================================================================
  t.seq("organ", beat(21), "[d2,d3,ab3,d4]:4:0.9");
  t.seq("organ", beat(22), "[d2,d3,ab3,d4,f4]:4:0.86");
  t.seq("organ", beat(23), "[eb2,eb3,a3,eb4]:4:0.9");
  t.seq("organ", beat(24), "[a1,a2,eb3,e3]:4:0.92");
  t.seq("choirOo", beat(21), "[d3,ab3,d4]:8:0.85");
  t.seq("choirOo", beat(23), "[eb3,a3,eb4]:3.5:0.88");
  t.seq("choirOo", beat(24), "[a2,e3,a3]:3.5:0.9");
  t.seq("bell", beat(21), "d3:2:0.9 r:1 ab3:1:0.75");
  t.seq("bell", beat(22), "d3:2:0.8 r:2");
  t.seq("bell", beat(23), "eb3:2:0.85 r:1 a3:1:0.75");
  t.seq("bell", beat(24), "r:1 a3:2:0.9 r:1");

  t.seqVel("lowbrass", beat(21), "d2:3:0.88 r:0.5 d2:0.25:0.8 d2:0.25:0.84", 1.0);
  t.seqVel("lowbrass", beat(22), "d2:1.5:0.86 ab2:0.5:0.9 d2:1:0.84 r:1", 1.0);
  chug(23, "eb1", { bass: true, gtr: true, vel: 0.9 });
  chug(24, "a1", { bass: true, gtr: true, vel: 0.94 });

  t.seq("brass", beat(21), "[d3,ab3,d4]:3:0.9 r:1");
  t.seq("brass", beat(22), "[d3,ab3,d4]:1.5:0.88 [f3,ab3,d4]:0.5:0.9 [d3,a3,d4]:2:0.9");
  t.seq("brass", beat(23), "[eb3,bb3,eb4]:2:0.9 [eb3,a3,eb4]:2:0.9");
  t.seq("brass", beat(24), "[a2,eb3,e3,c#4]:2:0.92 r:0.5 [a2,eb3,e3,c#4]:0.5:0.92 r:0.5 [a2,e3,a3,c#4]:0.5:0.95");

  t.seq("lead", beat(21), "d5:1.5:0.92 ab5:0.5:0.94 d5:1:0.9 r:1");
  t.seq("lead", beat(22), "f5:1:0.92 e5:0.5:0.88 d5:0.5:0.88 ab4:1:0.88 a4:1:0.9");
  t.seq("lead", beat(23), "eb5:1:0.92 bb4:0.5:0.86 a4:0.5:0.88 bb4:1:0.9 eb5:1:0.92");
  t.seq("lead", beat(24), "e5:0.5:0.92 eb5:0.5:0.9 d5:0.5:0.92 c#5:0.5:0.9 a4:1:0.92 r:0.5 a4:0.25:0.9 a4:0.25:0.92");

  // Bridge drums (half-time, heavy)
  t.seq("cymbals", beat(21), "c:4:0.82");
  t.seq("kick", beat(21), "k:1.5:0.95 r:0.5 k:0.5:0.8 k:1:0.9 r:0.5");
  t.seq("snare", beat(21), "r:2 s:2:0.95");
  t.seq("hats", beat(21), H_8);
  t.seq("anvil", beat(21), "an:1:0.92 r:3");
  t.seq("taiko", beat(21), "tb:2:0.9 r:1 tb:0.5:0.82 tb:0.5:0.88");
  t.seq("kick", beat(22), "k:1.5:0.95 r:0.5 k:0.5:0.8 k:1:0.9 r:0.5");
  t.seq("snare", beat(22), "r:2 s:1.5:0.95 s:0.5:0.8");
  t.seq("hats", beat(22), H_8);
  t.seq("anvil", beat(22), "r:2 an:1:0.76 r:1");
  t.seq("taiko", beat(22), "tb:2:0.9 r:1 tb:0.5:0.84 tb:0.25:0.8 tb:0.25:0.86");
  t.seq("timp", beat(21), "d2:2:0.9 r:2");
  t.seq("timp", beat(22), "d2:1:0.86 r:1 d2:0.5:0.72 d2:0.5:0.8 d2:0.5:0.88 r:0.5");
  t.seq("cymbals", beat(23), "c:4:0.86");
  t.seq("kick", beat(23), K_HVY);
  t.seq("snare", beat(23), S_BACK);
  t.seq("hats", beat(23), H_16);
  t.seq("taiko", beat(23), "tb:2:0.9 r:2");
  t.seq("anvil", beat(23), "an:1:0.9 r:3");
  t.seq("timp", beat(23), "eb2:2:0.9 r:2");
  t.seq("strings", beat(23), rep("[bb3,eb4,g4]:0.5", 8));
  t.seq("choirAh", beat(23), "[eb3,bb3,eb4,g4]:4:0.9");
  t.seq("kick", beat(24), K_HVY);
  t.seq("snare", beat(24), "r:1 s:1:0.95 r:2");
  t.seq("hats", beat(24), H_16);
  t.seq("cymbals", beat(24), "c:4:0.9");
  t.seq("taiko", beat(24), "tb:1:0.95 r:1 tb:0.5:0.85 tb:0.25:0.82 tb:0.25:0.88 tb:0.5:0.92 tb:0.5:0.96");
  t.seq("anvil", beat(24), "an:1:0.92 r:3");
  t.seq("toms", beat(24), "r:1 t3:0.25:0.8 t3:0.25:0.84 t2:0.25:0.86 t2:0.25:0.9 t1:0.25:0.92 t1:0.25:0.94 tf:0.25:0.96 tf:0.25:0.98 t3:0.25:0.86 t2:0.25:0.9 t1:0.25:0.95 tf:0.25:1");
  roll("snare", 24, 3, 8, 0.125, 0.6, 0.97);
  t.seq("timp", beat(24), "a2:1:0.9 r:0.5 a2:0.5:0.8 a2:0.5:0.86 a2:0.5:0.9 a2:0.5:0.94 a2:0.5:0.97");
  t.seq("strings", beat(24), rep("[e3,a3,c#4]:0.5", 8));
  t.seq("choirAh", beat(24), "[a2,e3,a3,c#4]:4:0.94");

  // =========================================================================
  // A' (bars 25-32): full force reprise — horns, tremolo strings, double kick
  // =========================================================================
  const A2_OST = ["d1", "d2", "eb1", "d2", "f1", "ab1", "gm1", "a1"];
  const A2_LEAD = [
    "d5:0.75:0.92 ab5:0.5:0.94 d5:0.25:0.88 f5:0.5:0.92 e5:0.25:0.88 f5:0.25:0.9 ab5:0.5:0.94 a4:0.5:0.88 c5:0.25:0.86 d5:0.25:0.9",
    "d5:0.5:0.92 d5:0.25:0.86 f5:0.25:0.88 ab5:0.5:0.95 g5:0.25:0.9 f5:0.25:0.88 e5:0.25:0.86 f5:0.25:0.88 ab5:0.5:0.94 g5:0.25:0.88 a4:0.25:0.86 c5:0.25:0.88 d5:0.25:0.9",
    "eb5:0.75:0.94 bb4:0.25:0.88 eb5:0.5:0.92 g5:0.5:0.94 f5:0.25:0.88 eb5:0.25:0.86 f5:0.25:0.88 g5:0.25:0.9 a4:0.5:0.86 bb4:0.25:0.86 eb5:0.25:0.9",
    "d5:1:0.94 ab5:0.5:0.96 g5:0.25:0.9 f5:0.25:0.88 eb5:0.5:0.88 d5:0.5:0.9 ab4:0.25:0.86 a4:0.25:0.88 d5:0.5:0.92",
    "f5:0.75:0.94 a5:0.5:0.95 c6:0.25:0.96 a5:0.25:0.92 g5:0.5:0.92 f5:0.25:0.88 g5:0.25:0.9 a5:0.5:0.94 f5:0.25:0.88 c5:0.25:0.86 f5:0.25:0.9",
    "ab5:0.75:0.96 d6:0.25:0.96 ab5:0.25:0.9 c6:0.25:0.94 ab5:0.5:0.92 g5:0.25:0.9 f5:0.25:0.88 eb5:0.5:0.9 c5:0.25:0.86 eb5:0.25:0.88 ab5:0.5:0.94",
    "g5:0.5:0.92 bb5:0.5:0.94 d6:0.5:0.97 c6:0.25:0.93 bb5:0.25:0.9 a5:0.25:0.9 g5:0.25:0.88 bb5:0.5:0.94 a5:0.25:0.9 g5:0.25:0.88 f5:0.25:0.88 g5:0.25:0.9",
    "a5:0.75:0.95 c#6:0.5:0.96 e6:0.25:0.97 d6:0.25:0.95 c#6:0.5:0.94 bb5:0.5:0.92 a5:0.25:0.9 g5:0.25:0.9 e5:0.5:0.9 a5:0.25:0.95",
  ];
  const A2_TIMP = [
    "d2:2:0.94 r:1 d2:0.5:0.68 r:0.5",
    "d2:2:0.7 r:1 d2:0.5:0.7 r:0.5",
    "eb2:2:0.9 r:1 eb2:0.5:0.64 r:0.5",
    "d2:2:0.92 r:0.5 d2:0.25:0.7 d2:0.25:0.8 r:1",
    "f2:2:0.9 r:1 f2:0.5:0.66 r:0.5",
    "ab2:2:0.92 r:1 ab2:0.5:0.66 r:0.5",
    "g2:2:0.92 r:1 g2:0.5:0.68 r:0.5",
    "a2:2:0.95 r:0.5 a2:0.5:0.72 a2:0.25:0.8 a2:0.25:0.9 r:0.5",
  ];
  for (let i = 0; i < 8; i++) {
    const bar = 25 + i;
    chug(bar, A2_OST[i], { vel: 0.94 });
    t.seq("organ", beat(bar), `[${CH[A_KEY[i]].org}]:4:0.92`);
    t.seq("choirAh", beat(bar), `[${CH[A_KEY[i]].choir}]:4:0.94`);
    t.seq("choirOo", beat(bar), `[${CH[A_KEY[i]].oo}]:4:0.72`);
    trem(bar, A_KEY[i], 0.8);
    t.seq("lead", beat(bar), A2_LEAD[i]);
    t.seqVel("horns", beat(bar), stripVel(A2_LEAD[i]), 0.95);
    t.seq("timp", beat(bar), A2_TIMP[i]);
    if (bar !== 32) t.seq("snare", beat(bar), S_BACK);
    if (i % 2 === 0) t.seq("cymbals", beat(bar), RD_8);
    else t.seq("hats", beat(bar), H_16);
  }
  // A' kicks: double-kick drive, small breather on bar 28
  for (const bar of [25, 26, 27, 29, 30, 31]) t.seq("kick", beat(bar), K_DBL);
  t.seq("kick", beat(28), K_HVY);
  t.seq("kick", beat(32), K_HVY);
  t.seq("cymbals", beat(25), "c:4:1");
  t.seq("cymbals", beat(27), "c:4:0.82");
  t.seq("cymbals", beat(29), "c:4:0.96");
  t.seq("cymbals", beat(31), "c:4:0.82");
  t.seq("anvil", beat(25), "an:1:0.95 r:3");
  t.seq("anvil", beat(29), "an:1:0.92 r:3");
  t.seq("taiko", beat(25), "tb:2:0.95 r:2");
  t.seq("taiko", beat(29), "tb:2:0.92 r:2");
  t.seq("taiko", beat(31), "tb:1:0.88 r:1 tb:1:0.9 r:1");
  // Brass stabs in A'
  stab(25, "d", "a", 0.92);
  stab(27, "eb", "b", 0.88);
  stab(28, "d", "a", 0.9);
  stab(29, "f", "a", 0.9);
  stab(30, "ab", "b", 0.9);
  stab(31, "gm", "a", 0.9);
  stab(32, "a", "b", 0.94);
  // Small fill bar 28, massive fill bar 32 (back into loop start)
  t.seq("toms", beat(28, 4), "t3:0.25:0.84 t2:0.25:0.9 t1:0.25:0.95 tf:0.25:1");
  t.seq("snare", beat(32), "r:1 s:1:0.95 r:1.5 s:0.5:0.92");
  t.seq("toms", beat(32), "r:2 t3:0.25:0.82 t3:0.25:0.86 t2:0.25:0.9 t2:0.25:0.94 t1:0.25:0.96 tf:0.25:0.98 tf:0.25:0.99 tf:0.25:1");
  roll("snare", 32, 3.5, 4, 0.125, 0.64, 0.97);
  t.seq("taiko", beat(32), "tb:1:0.95 r:0.5 tb:0.5:0.86 tb:0.25:0.84 tb:0.25:0.9 tb:0.5:0.94 tb:0.5:0.98 tb:0.5:1");
  t.seq("anvil", beat(32), "r:3 an:1:0.95");

  const res = t.render({
    peak: 0.88,
    limit: 1.3,
    reverb: { roomSize: 0.86, damp: 0.26, stretch: 1.9, predelay: 0.015 },
    echo: { beats: 0.5, feedback: 0.3, dampHz: 2600 },
  });
  res.info = ["form: Intro(1-4) A(5-12) B(13-20) Bridge(21-24) A'(25-32) | D minor/Phrygian + tritone motif, 147 BPM, 32 bars = 52.24 s"];
  return res;
}
