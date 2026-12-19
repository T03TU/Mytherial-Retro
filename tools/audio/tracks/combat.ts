/**
 * combat.ts — "Steel and Ash" (fast combat theme)
 * 157.5 BPM, 4/4, E minor / E Phrygian, 32 bars = 48.762 s seamless loop.
 *
 * Synth-metal / orchestra hybrid in the spirit of E1M1:
 *   distorted pick bass riff + palm-muted power chords, pounding kick/snare/hats,
 *   rock organ pad, aggressive brass stabs, urgent saw lead.
 *
 * Form:
 *   Intro   bars  1-4   riff + drums building, organ enters
 *   A       bars  5-12  Em Em G F | Em Em C D   (lead theme 1)
 *   B       bars 13-20  C C D D | Em Em F D     (soaring lead theme 2)
 *   Bridge  bars 21-24  Em Em C D               (half-time breakdown -> roll)
 *   A'      bars 25-32  A theme reprise with brass doubling + double-kick drives
 */
import { Track } from "../lib/seq.ts";
import {
  DRUM_KEYS,
  bassVoice,
  brassVoice,
  drumKitVoice,
  leadVoice,
  organVoice,
  powerChordVoice,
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

export function render(): TrackResult {
  const t = new Track({ bpm: 157.5, bars: 32, seed: 0xc0ba7 });
  const beat = (bar: number, b = 1): number => (bar - 1) * 4 + (b - 1);
  const rep = (pat: string, n: number): string => Array(n).fill(pat).join(" ");

  // -------------------------------------------------------------------------
  // Channels
  // -------------------------------------------------------------------------
  const kitProfile = { kickTune: 1.0, kickTau: 0.125, kickDrive: 2.0, kickClick: 0.55, snareTau: 0.115, snareTone: 192, snareBright: 1.05, hatTau: 0.028, crashTau: 0.5, taikoFreq: 70 };
  const names = (keys: string[]): Record<string, number> => {
    const m: Record<string, number> = {};
    for (const k of keys) m[k] = (DRUM_KEYS as unknown as Record<string, number>)[k];
    return m;
  };
  t.addChannel({ name: "kick", voice: drumKitVoice(kitProfile), gain: 0.46, reverb: 0.03, names: names(["k"]) });
  t.addChannel({ name: "snare", voice: drumKitVoice(kitProfile), gain: 1.55, reverb: 0.12, names: names(["s", "r"]) });
  t.addChannel({ name: "hats", voice: drumKitVoice(kitProfile), gain: 1.6, reverb: 0.06, names: names(["h", "o", "sh"]) });
  t.addChannel({ name: "cymbals", voice: drumKitVoice(kitProfile), gain: 2.0, reverb: 0.24, names: names(["c", "rd"]) });
  t.addChannel({ name: "toms", voice: drumKitVoice(kitProfile), gain: 1.15, reverb: 0.12, names: names(["t1", "t2", "t3", "tf"]) });
  t.addChannel({ name: "bass", voice: bassVoice({ style: "metal", bright: 1.1, drive: 2.6, sub: 0.4 }), gain: 0.5, reverb: 0.04 });
  t.addChannel({ name: "gtr", voice: powerChordVoice({ drive: 4.6, bright: 1.08, sus: 0.8 }), gain: 0.68, reverb: 0.1 });
  t.addChannel({ name: "organ", voice: organVoice({ bars: [1, 0.7, 0.45, 0.5, 0.18, 0.22], vib: 0.035, attack: 0.012 }), gain: 0.46, reverb: 0.18 });
  t.addChannel({ name: "brass", voice: brassVoice({ attack: 0.018, release: 0.1, bright: 1.3, drive: 1.55, sus: 0.78, vib: 0.005 }), gain: 0.6, reverb: 0.2 });
  t.addChannel({ name: "lead", voice: leadVoice({ wave: "saw", bright: 1.15, drive: 2.0, vib: 0.006, scoop: 0.02 }), gain: 0.72, reverb: 0.16, echo: 0.16 });

  // -------------------------------------------------------------------------
  // Riff / chord vocabulary
  // -------------------------------------------------------------------------
  const RIFF = {
    e1: "e2:0.5 e2:0.5 e2:0.5 f2:0.25 e2:0.25 g2:0.5 e2:0.5 f2:0.5 e2:0.5",
    e2: "e2:0.5 e2:0.5 e2:0.5 e2:0.25 e2:0.25 g2:0.5 a2:0.5 bb2:0.5 a2:0.5",
    e3: "e2:0.25 e2:0.25 e2:0.5 e2:0.25 e2:0.25 e2:0.5 f2:0.5 g2:0.5 e2:0.5 a2:0.5",
    g: "g2:0.5 g2:0.5 g2:0.5 g2:0.25 g2:0.25 bb2:0.5 g2:0.5 a2:0.5 g2:0.5",
    f: "f2:0.5 f2:0.5 f2:0.5 f2:0.25 f2:0.25 a2:0.5 f2:0.5 g2:0.5 f2:0.5",
    c1: "c2:0.5 c2:0.5 c2:0.5 c2:0.25 c2:0.25 e2:0.5 c2:0.5 d2:0.5 c2:0.5",
    c2: "c2:0.5 c2:0.5 c2:0.5 c2:0.5 e2:0.5 g2:0.5 c3:0.5 g2:0.5",
    d: "d2:0.5 d2:0.5 d2:0.5 d2:0.25 d2:0.25 f#2:0.5 d2:0.5 e2:0.5 d2:0.5",
    // bridge 16th chug riffs
    be: "e2:0.25 e2:0.25 e2:0.25 e2:0.25 e2:0.5 e2:0.5 e2:0.25 e2:0.25 e2:0.25 e2:0.25 f2:0.25 e2:0.25 g2:0.25 e2:0.25",
    be2: "e2:0.25 e2:0.25 e2:0.25 e2:0.25 e2:0.5 e2:0.5 e2:0.25 e2:0.25 g2:0.25 a2:0.25 bb2:0.25 a2:0.25",
    bc: "c2:0.25 c2:0.25 c2:0.25 c2:0.25 c2:0.5 c2:0.5 c2:0.25 c2:0.25 e2:0.25 g2:0.25 e2:0.25 c2:0.25",
    bd: "d2:0.25 d2:0.25 d2:0.25 d2:0.25 d2:0.5 d2:0.5 d2:0.25 d2:0.25 f#2:0.25 a2:0.25 b2:0.25 a2:0.25",
  };
  // guitar roots (powerChordVoice adds fifth + octave itself)
  const GTR_ROOT: Record<keyof typeof RIFF, string> = {
    e1: "e2",
    e2: "e2",
    e3: "e2",
    g: "g2",
    f: "f2",
    c1: "c2",
    c2: "c2",
    d: "d2",
    be: "e2",
    be2: "e2",
    bc: "c2",
    bd: "d2",
  };
  const ORG: Record<string, string> = {
    e: "[e3,b3,e4]:4",
    g: "[g3,d4,g4]:4",
    f: "[f3,c4,f4]:4",
    c: "[c3,g3,c4]:4",
    d: "[d3,a3,d4]:4",
  };
  const STAB: Record<string, string> = {
    e: "[e3,b3,e4,g4]",
    g: "[g3,d4,g4,b4]",
    f: "[f3,c4,f4,a4]",
    c: "[c3,g3,c4,e4]",
    d: "[d3,a3,d4,f#4]",
  };

  const chug = (ch: string, bar: number, riff: keyof typeof RIFF, vel = 0.82): void => {
    t.seq(ch, beat(bar), RIFF[riff]);
    if (ch === "bass") {
      const root = GTR_ROOT[riff];
      // rhythm guitar chugs in unison with the bass riff
      const parts = RIFF[riff].split(/\s+/);
      let b = beat(bar);
      for (const p of parts) {
        const [n, d] = p.split(":");
        // same rhythm, root note regardless of passing tone
        const dur = parseFloat(d);
        if (n !== "r") t.note("gtr", b, dur, noteRoot(root), vel * 0.95);
        b += dur;
      }
    }
  };
  const NOTE_ROOT: Record<string, number> = { e2: 40, g2: 43, f2: 41, c2: 36, d2: 38 };
  function noteRoot(root: string): number {
    const v = NOTE_ROOT[root];
    if (v === undefined) throw new Error(`bad root ${root}`);
    return v;
  }
  const organ = (bar: number, key: string, vel = 0.8): void => {
    t.seqVel("organ", beat(bar), ORG[key], vel / 0.8);
  };
  const stab = (bar: number, key: string, rhythm: "a" | "b", vel = 0.86, atBeat = 1): void => {
    const c = STAB[key];
    const pat =
      rhythm === "a"
        ? `${c}:0.5:${vel} r:1 ${c}:0.25:${vel * 0.9} r:0.25 ${c}:0.5:${vel} r:1.5`
        : `r:0.5 ${c}:0.5:${vel * 0.92} r:0.5 ${c}:0.5:${vel} r:0.5 ${c}:0.5:${vel * 0.9} r:1`;
    t.seq("brass", beat(bar, atBeat), pat);
  };

  // drum building blocks
  const H_8 = rep("h:0.5", 8);
  const H_16 = rep("h:0.25", 16);
  const RD_8 = rep("rd:0.5", 8);
  const K_ROCK = "k:1.5 k:0.5 k:1.5 k:0.5";
  const K_GALLOP = "k:0.5 k:0.25 k:0.25 k:0.5 k:0.5 k:0.5 k:0.25 k:0.25 k:0.5 k:0.5";
  const K_DRIVE = "k:0.5 k:0.5 k:0.5 k:0.5 k:0.5 k:0.5 k:0.5 k:0.5";
  const S_BACK = "r:1 s:1 r:1 s:1";
  const TOM_FILL_4 = "t3:0.25 t2:0.25 t1:0.25 tf:0.25";
  const TOM_FILL_8 = "t3:0.25 t3:0.25 t2:0.25 t2:0.25 t1:0.25 t1:0.25 tf:0.25 tf:0.25";
  const roll = (ch: string, bar: number, atBeat: number, n: number, step: number, v0: number, v1: number): void => {
    for (let i = 0; i < n; i++) {
      const v = v0 + ((v1 - v0) * i) / Math.max(1, n - 1);
      t.note(ch, beat(bar, atBeat) + i * step, 0.2, (DRUM_KEYS as unknown as Record<string, number>).s, v);
    }
  };

  // -------------------------------------------------------------------------
  // Intro (bars 1-4)
  // -------------------------------------------------------------------------
  chug("bass", 1, "e1", 0.8);
  chug("bass", 2, "e1", 0.82);
  chug("bass", 3, "e2", 0.84);
  chug("bass", 4, "e3", 0.86);
  t.seq("cymbals", beat(1), "c:4:0.9");
  t.seq("kick", beat(1), K_DRIVE);
  t.seq("kick", beat(2), K_ROCK);
  t.seq("kick", beat(3), K_GALLOP);
  t.seq("kick", beat(4), K_GALLOP);
  t.seq("snare", beat(2), S_BACK);
  t.seq("snare", beat(3), S_BACK);
  t.seq("snare", beat(4), S_BACK);
  t.seq("hats", beat(1), H_8);
  t.seq("hats", beat(2), H_8);
  t.seq("hats", beat(3), H_16);
  t.seq("hats", beat(4), H_16);
  t.seq("toms", beat(4, 3), "t3:0.25:0.6 t3:0.25:0.68 t2:0.25:0.76 t2:0.25:0.84 t1:0.25:0.9 t1:0.25:0.94 tf:0.25:0.97 tf:0.25:1");
  organ(3, "e", 0.7);
  organ(4, "e", 0.78);

  // -------------------------------------------------------------------------
  // A section (bars 5-12): Em Em G F | Em Em C D
  // -------------------------------------------------------------------------
  const A_RIFF: (keyof typeof RIFF)[] = ["e1", "e2", "g", "f", "e1", "e3", "c1", "d"];
  const A_ORG = ["e", "e", "g", "f", "e", "e", "c", "d"];
  const A_LEAD = [
    "b4:0.5:0.86 b4:0.5:0.8 d5:0.5:0.84 e5:1:0.9 g5:0.5:0.86 e5:0.5:0.82 d5:0.5:0.82",
    "e5:0.5:0.86 d5:0.5:0.82 b4:0.5:0.82 d5:0.5:0.84 e5:1.5:0.92 r:0.5",
    "d5:0.5:0.86 g5:0.5:0.86 a5:1:0.94 g5:0.5:0.88 f#5:0.5:0.82 g5:0.5:0.86 b4:0.5:0.8",
    "f5:1:0.92 e5:0.5:0.84 c5:0.5:0.82 a4:0.5:0.84 c5:0.5:0.84 e5:0.5:0.86 c5:0.5:0.82",
    "b4:0.5:0.86 b4:0.5:0.8 d5:0.5:0.84 e5:1:0.9 g5:0.5:0.86 e5:0.5:0.82 d5:0.5:0.82",
    "e5:0.5:0.86 d5:0.5:0.82 b4:0.5:0.82 d5:0.5:0.84 e5:1:0.9 a4:0.5:0.82 b4:0.5:0.84",
    "c5:0.5:0.86 e5:0.5:0.86 g5:1:0.92 e5:0.5:0.86 c5:0.5:0.82 d5:0.5:0.84 e5:0.5:0.86",
    "d5:0.5:0.88 f#5:0.5:0.88 a5:1:0.95 f#5:0.5:0.9 e5:0.5:0.86 d5:0.5:0.84 e5:0.5:0.86",
  ];
  for (let i = 0; i < 8; i++) {
    const bar = 5 + i;
    chug("bass", bar, A_RIFF[i]);
    organ(bar, A_ORG[i]);
    t.seq("lead", beat(bar), A_LEAD[i]);
  }
  // brass in A: sustained Em swells on bars 5 & 9, stabs on chord bars
  t.seq("brass", beat(5), "[e3,b3,e4]:4:0.72");
  t.seq("brass", beat(9), "[e3,b3,e4]:4:0.72");
  stab(7, "g", "a", 0.86);
  stab(8, "f", "a", 0.86);
  stab(11, "c", "a", 0.86);
  stab(12, "d", "a", 0.88);
  // drums A
  t.seq("cymbals", beat(5), "c:4:0.95");
  t.seq("cymbals", beat(9), "c:4:0.9");
  const A_KICK = [K_ROCK, K_GALLOP, K_ROCK, K_GALLOP, K_ROCK, K_GALLOP, K_ROCK, K_GALLOP];
  for (let i = 0; i < 8; i++) {
    const bar = 5 + i;
    t.seq("kick", beat(bar), A_KICK[i]);
    t.seq("snare", beat(bar), S_BACK);
    t.seq("hats", beat(bar), i % 2 === 0 ? H_8 : H_16);
  }
  // fill into B (bar 12 beats 3-4)
  t.seq("toms", beat(12, 3), TOM_FILL_4);
  roll("snare", 12, 3.5, 4, 0.125, 0.62, 0.92);
  // hats: open-hat lift on bar 8 & 12 last 8th
  t.seq("hats", beat(8, 4.5), "o:0.5:0.7");
  t.seq("hats", beat(12, 4.5), "o:0.5:0.75");

  // -------------------------------------------------------------------------
  // B section (bars 13-20): C C D D | Em Em F D
  // -------------------------------------------------------------------------
  const B_RIFF: (keyof typeof RIFF)[] = ["c1", "c2", "d", "d", "e1", "e2", "f", "d"];
  const B_ORG = ["c", "c", "d", "d", "e", "e", "f", "d"];
  const B_LEAD = [
    "e5:0.5:0.88 g5:0.5:0.86 a5:0.5:0.9 g5:0.5:0.86 e5:0.5:0.86 g5:0.5:0.88 c5:0.5:0.82 e5:0.5:0.84",
    "g5:0.5:0.88 e5:0.5:0.84 c5:0.5:0.82 d5:0.5:0.84 e5:1:0.9 g5:0.5:0.86 e5:0.5:0.84",
    "f#5:0.5:0.88 a5:0.5:0.9 b5:0.5:0.95 a5:0.5:0.9 f#5:0.5:0.88 a5:0.5:0.9 d5:0.5:0.84 f#5:0.5:0.86",
    "a5:0.5:0.92 f#5:0.5:0.86 d5:0.5:0.84 e5:0.5:0.86 f#5:1:0.9 a5:0.5:0.88 f#5:0.5:0.86",
    "b5:0.5:0.96 a5:0.5:0.9 g5:0.5:0.88 a5:0.5:0.9 b5:1:0.96 g5:0.5:0.88 e5:0.5:0.86",
    "g5:0.5:0.88 e5:0.5:0.84 b4:0.5:0.82 d5:0.5:0.84 e5:1:0.9 g5:0.5:0.88 a5:0.5:0.9",
    "f5:0.5:0.88 a5:0.5:0.9 g5:0.5:0.86 a5:0.5:0.9 f5:0.5:0.86 c5:0.5:0.84 f5:0.5:0.86 a5:0.5:0.9",
    "d5:0.5:0.86 f#5:0.5:0.88 a5:0.5:0.92 f#5:0.5:0.88 e5:0.5:0.86 f#5:0.5:0.88 a5:0.5:0.92 b5:0.5:0.95",
  ];
  for (let i = 0; i < 8; i++) {
    const bar = 13 + i;
    chug("bass", bar, B_RIFF[i]);
    organ(bar, B_ORG[i]);
    t.seq("lead", beat(bar), B_LEAD[i]);
  }
  stab(13, "c", "a");
  stab(14, "c", "b", 0.84);
  stab(15, "d", "a");
  stab(16, "d", "b", 0.84);
  stab(17, "e", "a", 0.88);
  stab(18, "e", "b", 0.84);
  stab(19, "f", "a");
  stab(20, "d", "a", 0.9);
  // drums B
  t.seq("cymbals", beat(13), "c:4:0.98");
  t.seq("cymbals", beat(15), "c:4:0.82");
  t.seq("cymbals", beat(17), "c:4:0.95");
  const B_KICK = [K_GALLOP, K_GALLOP, K_ROCK, K_GALLOP, K_GALLOP, K_GALLOP, K_ROCK, K_GALLOP];
  for (let i = 0; i < 8; i++) {
    const bar = 13 + i;
    t.seq("kick", beat(bar), B_KICK[i]);
    t.seq("snare", beat(bar), S_BACK);
    if (bar <= 16) t.seq("cymbals", beat(bar), RD_8);
    else t.seq("hats", beat(bar), H_16);
  }
  // fill into bridge (bar 20)
  t.seq("toms", beat(20, 3), TOM_FILL_4);
  t.seq("toms", beat(20, 3.5), "t2:0.25:0.8 t1:0.25:0.86 tf:0.25:0.92 tf:0.25:0.97");
  roll("snare", 20, 3.75, 2, 0.125, 0.75, 0.95);

  // -------------------------------------------------------------------------
  // Bridge (bars 21-24): Em Em C D (half-time breakdown -> 16th roll)
  // -------------------------------------------------------------------------
  const BR_RIFF: (keyof typeof RIFF)[] = ["be", "be2", "bc", "bd"];
  for (let i = 0; i < 4; i++) {
    const bar = 21 + i;
    chug("bass", bar, BR_RIFF[i], 0.86);
    organ(bar, ["e", "e", "c", "d"][i], 0.85);
  }
  t.seq("lead", beat(21), "e5:1.5:0.9 d5:0.5:0.84 e5:1:0.88 g5:1:0.9");
  t.seq("lead", beat(22), "a5:1.5:0.94 g5:0.5:0.86 e5:1:0.88 b4:1:0.86");
  t.seq("lead", beat(23), "c5:1:0.88 e5:1:0.9 g5:1.5:0.94 a5:0.5:0.88");
  t.seq("lead", beat(24), "a5:0.5:0.92 b5:0.5:0.95 a5:0.5:0.9 f#5:0.5:0.86 e5:0.5:0.86 f#5:1.5:0.92");
  stab(21, "e", "a", 0.9);
  stab(22, "e", "b", 0.86);
  stab(23, "c", "a", 0.9);
  t.seq("brass", beat(24), `[d3,a3,d4,f#4]:1.5:0.88 r:1 [d3,a3,d4,f#4]:0.5:0.9 r:1`);
  // drums bridge
  t.seq("kick", beat(21), "k:1.5:0.85 k:1.25:0.8 k:1.25:0.82");
  t.seq("snare", beat(21), "r:2 s:2:0.9");
  t.seq("hats", beat(21), H_8);
  t.seq("kick", beat(22), "k:0.75:0.85 k:0.75:0.8 k:0.5:0.78 k:1.25:0.82 k:0.75:0.82");
  t.seq("snare", beat(22), "r:2 s:1.5:0.88 s:0.5:0.7");
  t.seq("hats", beat(22), H_8);
  t.seq("cymbals", beat(23), "c:4:0.85");
  t.seq("kick", beat(23), K_GALLOP);
  t.seq("snare", beat(23), S_BACK);
  t.seq("hats", beat(23), H_16);
  t.seq("kick", beat(24), K_GALLOP);
  t.seq("snare", beat(24), "r:1 s:1:0.9 r:2");
  t.seq("hats", beat(24), H_16);
  t.seq("toms", beat(24, 2), TOM_FILL_8);
  roll("snare", 24, 3, 4, 0.25, 0.62, 0.97);
  t.seq("toms", beat(24, 3.5), "tf:0.125:0.85 tf:0.125:0.9 tf:0.125:0.95 tf:0.125:1");

  // -------------------------------------------------------------------------
  // A' reprise (bars 25-32): full band + brass doubling + ride/16th drive
  // -------------------------------------------------------------------------
  t.seq("cymbals", beat(25), "c:4:1");
  t.seq("cymbals", beat(27), "c:4:0.8");
  t.seq("cymbals", beat(29), "c:4:0.95");
  t.seq("cymbals", beat(31), "c:4:0.8");
  for (let i = 0; i < 8; i++) {
    const bar = 25 + i;
    chug("bass", bar, A_RIFF[i], 0.86);
    organ(bar, A_ORG[i], 0.86);
    t.seq("lead", beat(25 + i), A_LEAD[i]);
    // brass doubles the lead theme an octave lower in places? keep unison, softer
    t.seqVel("brass", beat(bar), A_LEAD[i].replace(/(:[0-9.]+):[0-9.]+/g, "$1"), 0.66);
    t.seq("kick", beat(bar), i === 3 ? K_ROCK : K_GALLOP);
    if (bar !== 32) t.seq("snare", beat(bar), S_BACK);
    if (bar <= 28) t.seq("cymbals", beat(bar), RD_8);
    else t.seq("hats", beat(bar), H_16);
  }
  // brass accents on the chord bars
  stab(27, "g", "b", 0.82);
  stab(28, "f", "b", 0.82);
  stab(31, "c", "b", 0.82);
  stab(32, "d", "b", 0.86);
  // fills: bar 28, bar 32 (into loop start)
  t.seq("toms", beat(28, 3), TOM_FILL_4);
  t.seq("snare", beat(32), "r:1 s:1:0.92 r:2");
  t.seq("toms", beat(32, 2), "t3:0.25:0.82 t3:0.25:0.84 t2:0.25:0.86 t2:0.25:0.88");
  t.seq("toms", beat(32, 3), TOM_FILL_4);
  roll("snare", 32, 3, 4, 0.25, 0.68, 0.97);

  const res = t.render({
    peak: 0.88,
    limit: 1.65,
    reverb: { roomSize: 0.82, damp: 0.3, stretch: 1.6, predelay: 0.012 },
    echo: { beats: 0.5, feedback: 0.3, dampHz: 2800 },
  });
  res.info = ["form: Intro(1-4) A(5-12) B(13-20) Bridge(21-24) A'(25-32) | E minor/Phrygian, 157.5 BPM, 32 bars = 48.76 s"];
  return res;
}
