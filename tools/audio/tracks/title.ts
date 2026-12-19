/**
 * title.ts — "Mytherial Rising" (main theme)
 * 84 BPM, 4/4, D minor with Dorian/A-major colour, 24 bars = 68.571 s seamless loop.
 *
 * Form:
 *   Intro  bars  1-4   organ/choir "oo" pedal, tolling bell, timpani roll, horn pickup
 *   A      bars  5-12  noble brass theme over organ + choir + bass + timpani  (i VI III VII iv V)
 *   B      bars 13-20  grander restatement with strings + high brass (relative-major lift)
 *   Outro  bars 21-24  Bb - C - Dm - A half cadence, brass echo + timpani roll back into bar 1
 */
import { Track } from "../lib/seq.ts";
import {
  DRUM_KEYS,
  bassVoice,
  bellVoice,
  brassVoice,
  choirVoice,
  drumKitVoice,
  organVoice,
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

export function render(): TrackResult {
  const t = new Track({ bpm: 84, bars: 24, seed: 0x7171e });
  const drums = DRUM_KEYS as unknown as Record<string, number>;

  t.addChannel({ name: "organ", voice: organVoice({ bars: [1, 0.62, 0.34, 0.4, 0.14, 0.18], vib: 0.03 }), gain: 0.33, reverb: 0.32 });
  t.addChannel({ name: "choirOo", voice: choirVoice({ vowel: "oo", attack: 0.35, release: 0.45, breath: 0.04 }), gain: 0.62, reverb: 0.46 });
  t.addChannel({ name: "choir", voice: choirVoice({ vowel: "ah", attack: 0.22, release: 0.38, breath: 0.05 }), gain: 0.66, reverb: 0.42 });
  t.addChannel({ name: "strings", voice: stringVoice({ attack: 0.12, release: 0.32, bright: 0.95 }), gain: 0.42, reverb: 0.38 });
  t.addChannel({ name: "brass", voice: brassVoice({ attack: 0.045, release: 0.18, bright: 1.05, drive: 1.35 }), gain: 0.62, reverb: 0.3, echo: 0.12 });
  t.addChannel({ name: "horn", voice: brassVoice({ attack: 0.07, release: 0.2, bright: 0.85, drive: 1.0, sus: 0.85 }), gain: 0.82, reverb: 0.36 });
  t.addChannel({ name: "bass", voice: bassVoice({ style: "soft", bright: 1.05 }), gain: 0.52, reverb: 0.05 });
  t.addChannel({ name: "timpani", voice: timpaniVoice({ decay: 0.62, noise: 0.4, drive: 1.2 }), gain: 0.56, reverb: 0.3 });
  t.addChannel({ name: "bell", voice: bellVoice({ decay: 1.7, strike: 0.28, bright: 0.9 }), gain: 0.82, reverb: 0.46, echo: 0.1 });
  t.addChannel({ name: "kit", voice: drumKitVoice({ crashTau: 0.62 }), gain: 1.5, reverb: 0.36, names: drums });

  const beat = (bar: number, b = 1): number => (bar - 1) * 4 + (b - 1);

  // -------------------------------------------------------------------------
  // Intro (bars 1-4): Dm pedal -> A dominant, bell, timpani, horn pickup
  // -------------------------------------------------------------------------
  // Intro pad: Dm (bars 1-2) -> Dm (bar 3) -> A (bar 4), voiced lighter than the A theme
  t.seq("organ", beat(1), "[d3,a3,f4]:8:0.56 [d2,a3,d4,f4]:4:0.56 [a2,e3,a3,c#4]:4:0.52");
  t.seq("choirOo", beat(1), "[d3,a3,d4,f4]:8:0.52 [d3,a3,f4]:4:0.54 [a3,c#4,e4]:4:0.54");
  t.seq("horn", beat(4), "r:0.5 a3:0.5:0.48 c#4:0.5:0.52 d4:0.5:0.58 e4:1:0.64 r:1");

  t.seq("bell", beat(1), "d3:2:0.82 r:2 d3:2:0.6 r:2 d3:2:0.68 r:2 a3:2:0.6 r:2");

  t.seq("timpani", beat(1), "d2:4:0.72 r:4 d2:2:0.6 r:1 d2:0.5:0.5 r:0.5");
  t.seq("timpani", beat(4), "r:1 a2:0.5:0.4 a2:0.5:0.46 a2:0.5:0.52 a2:0.5:0.58 a2:0.5:0.64 a2:0.5:0.7");

  // -------------------------------------------------------------------------
  // A (bars 5-12): Dm | Dm | Bb | Bb | F | C | Gm | A
  // -------------------------------------------------------------------------
  const A_ORG = [
    "d2,d3,a3,d4,f4",
    "d2,d3,a3,d4,f4",
    "bb1,bb2,f3,bb3,d4",
    "bb1,bb2,f3,bb3,d4",
    "f2,c3,f3,a3,c4",
    "c2,c3,g3,c4,e4",
    "g2,d3,g3,bb3,d4",
    "a1,a2,e3,a3,c#4,e4",
  ];
  const A_CHOIR = [
    "d4,f4,a4",
    "d4,f4,a4",
    "d4,f4,bb4",
    "d4,f4,bb4",
    "c4,f4,a4",
    "c4,e4,g4",
    "d4,g4,bb4",
    "c#4,e4,a4",
  ];
  for (let i = 0; i < 8; i++) {
    t.seq("organ", beat(5 + i), `[${A_ORG[i]}]:4`);
    t.seq("choir", beat(5 + i), `[${A_CHOIR[i]}]:4`);
  }

  // Noble brass theme (8 bars)
  t.seq("brass", beat(5), "a4:1.5:0.85 c5:0.5:0.8 d5:2:0.9");
  t.seq("brass", beat(6), "e5:1:0.88 d5:0.5:0.8 c5:0.5:0.78 a4:2:0.85");
  t.seq("brass", beat(7), "bb4:1.5:0.85 d5:0.5:0.8 f5:2:0.9");
  t.seq("brass", beat(8), "e5:1:0.88 d5:0.5:0.8 c5:0.5:0.78 bb4:2:0.82");
  t.seq("brass", beat(9), "c5:1:0.85 f5:1:0.88 a5:1.5:0.95 g5:0.5:0.85");
  t.seq("brass", beat(10), "g5:1.5:0.9 e5:0.5:0.8 c5:1:0.82 e5:1:0.85");
  t.seq("brass", beat(11), "d5:1.5:0.85 bb4:0.5:0.78 g4:1:0.8 bb4:1:0.82");
  t.seq("brass", beat(12), "a4:1:0.84 c#5:1:0.86 e5:1.5:0.9 c#5:0.5:0.82");

  // Bass (soft synth bass, root-fifth bounce)
  t.seq("bass", beat(5), "d2:1.5:0.85 d2:0.5:0.75 a2:1:0.8 d2:1:0.78");
  t.seq("bass", beat(6), "d2:1.5:0.82 d2:0.5:0.74 a2:0.5:0.78 d3:0.5:0.8 a2:1:0.78");
  t.seq("bass", beat(7), "bb1:1.5:0.85 bb1:0.5:0.75 f2:1:0.8 bb1:1:0.78");
  t.seq("bass", beat(8), "bb1:1.5:0.82 bb1:0.5:0.74 f2:0.5:0.78 bb2:0.5:0.8 f2:1:0.78");
  t.seq("bass", beat(9), "f2:1.5:0.86 f2:0.5:0.76 c3:1:0.82 f2:1:0.8");
  t.seq("bass", beat(10), "c2:1.5:0.85 c2:0.5:0.75 g2:0.5:0.78 c3:0.5:0.8 g2:1:0.78");
  t.seq("bass", beat(11), "g2:1.5:0.85 g2:0.5:0.75 d3:1:0.82 g2:1:0.8");
  t.seq("bass", beat(12), "a1:1.5:0.86 a1:0.5:0.76 e2:0.5:0.8 c#2:0.5:0.8 e2:1:0.82");

  // Timpani (D / A pedal with pickups)
  t.seq("timpani", beat(5), "d2:2:0.95 r:1.5 d2:0.5:0.6");
  t.seq("timpani", beat(6), "d2:2:0.6 r:1 d2:0.5:0.65 r:0.5");
  t.seq("timpani", beat(7), "d2:2:0.85 r:1 d2:0.5:0.55 r:0.5");
  t.seq("timpani", beat(8), "d2:2:0.7 r:1 a2:0.5:0.6 r:0.5");
  t.seq("timpani", beat(9), "a2:2:0.92 r:1 d2:0.5:0.62 r:0.5");
  t.seq("timpani", beat(10), "a2:2:0.62 r:1 a2:0.5:0.66 r:0.5");
  t.seq("timpani", beat(11), "d2:2:0.9 r:1 d2:0.5:0.62 r:0.5");
  t.seq("timpani", beat(12), "a2:2:0.95 r:1 a2:0.5:0.6 a2:0.25:0.7 a2:0.25:0.82");

  // -------------------------------------------------------------------------
  // B (bars 13-20): Dm | F | C | Dm | Bb | F | Gm | A
  // -------------------------------------------------------------------------
  const B_ORG = [
    "d2,d3,a3,d4,f4",
    "f2,c3,f3,a3,c4",
    "c2,c3,g3,c4,e4",
    "d2,d3,a3,d4,f4",
    "bb1,bb2,f3,bb3,d4",
    "f2,c3,f3,a3,c4",
    "g2,d3,g3,bb3,d4",
    "a1,a2,e3,a3,c#4,e4",
  ];
  const B_CHOIR = [
    "d4,f4,a4",
    "c4,f4,a4",
    "c4,e4,g4",
    "d4,f4,a4",
    "d4,f4,bb4",
    "c4,f4,a4",
    "d4,g4,bb4",
    "c#4,e4,a4",
  ];
  const B_STR = [
    "d3,a3,f4",
    "f3,c4,a4",
    "c3,g3,e4",
    "d3,a3,f4",
    "bb2,f3,d4",
    "f3,c4,a4",
    "g3,d4,bb4",
    "a2,e3,c#4",
  ];
  for (let i = 0; i < 8; i++) {
    t.seq("organ", beat(13 + i), `[${B_ORG[i]}]:4`);
    t.seq("choir", beat(13 + i), `[${B_CHOIR[i]}]:4`);
    t.seqVel("strings", beat(13 + i), `[${B_STR[i]}]:4`, 0.9);
  }

  // Brass B melody: soaring relative-major lift, climax on A5
  t.seq("brass", beat(13), "d5:2:0.92 f5:1:0.9 a5:1:0.95");
  t.seq("brass", beat(14), "a5:1.5:0.95 g5:0.5:0.86 f5:1:0.9 c5:1:0.84");
  t.seq("brass", beat(15), "g5:1.5:0.9 f5:0.5:0.84 e5:1:0.86 g5:1:0.9");
  t.seq("brass", beat(16), "a5:2:0.97 f5:1:0.9 d5:1:0.86");
  t.seq("brass", beat(17), "bb4:1:0.86 d5:1:0.88 f5:1.5:0.92 d5:0.5:0.82");
  t.seq("brass", beat(18), "c5:1:0.86 f5:1:0.9 a5:1.5:0.95 g5:0.5:0.86");
  t.seq("brass", beat(19), "bb4:1:0.84 d5:1:0.88 g5:1.5:0.92 f5:0.5:0.84");
  t.seq("brass", beat(20), "e5:1:0.86 d5:0.5:0.8 c#5:0.5:0.8 a4:2:0.82");

  // Bass B: driving 8th pulse
  const B_BASS = [
    "d2:1:0.86 d2:0.5:0.76 a2:0.5:0.8 d2:1:0.82 a2:0.5:0.78 d2:0.5:0.8",
    "f2:1:0.86 f2:0.5:0.76 c3:0.5:0.8 f2:1:0.82 c3:0.5:0.78 f2:0.5:0.8",
    "c2:1:0.86 c2:0.5:0.76 g2:0.5:0.8 c2:1:0.82 g2:0.5:0.78 c2:0.5:0.8",
    "d2:1:0.86 d2:0.5:0.76 a2:0.5:0.8 d2:1:0.82 a2:0.5:0.78 d3:0.5:0.82",
    "bb1:1:0.86 bb1:0.5:0.76 f2:0.5:0.8 bb1:1:0.82 f2:0.5:0.78 bb1:0.5:0.8",
    "f2:1:0.86 f2:0.5:0.76 c3:0.5:0.8 f2:1:0.82 c3:0.5:0.78 f2:0.5:0.8",
    "g2:1:0.86 g2:0.5:0.76 d3:0.5:0.8 g2:1:0.82 d3:0.5:0.78 g2:0.5:0.8",
    "a1:1:0.86 a1:0.5:0.76 e2:0.5:0.8 a1:1:0.82 e2:0.5:0.78 c#2:0.5:0.8",
  ];
  for (let i = 0; i < 8; i++) t.seq("bass", beat(13 + i), B_BASS[i]);

  // Timpani B
  t.seq("timpani", beat(13), "d2:2:0.95 r:0.5 d2:0.5:0.65 r:1");
  t.seq("timpani", beat(14), "d2:2:0.6 r:1 d2:0.5:0.62 r:0.5");
  t.seq("timpani", beat(15), "a2:2:0.8 r:1 a2:0.5:0.6 r:0.5");
  t.seq("timpani", beat(16), "d2:2:0.92 r:0.5 d2:0.25:0.6 d2:0.25:0.7 r:1");
  t.seq("timpani", beat(17), "d2:2:0.85 r:1 d2:0.5:0.6 r:0.5");
  t.seq("timpani", beat(18), "a2:2:0.88 r:1 a2:0.5:0.62 r:0.5");
  t.seq("timpani", beat(19), "d2:2:0.85 r:1 d2:0.5:0.64 r:0.5");
  t.seq("timpani", beat(20), "a2:2:0.95 r:0.5 a2:0.5:0.66 a2:0.25:0.72 a2:0.25:0.82 r:0.5");

  // -------------------------------------------------------------------------
  // Outro (bars 21-24): Bb | C | Dm | A  (deceptive VI, then V turnaround)
  // -------------------------------------------------------------------------
  const O_ORG = ["bb1,bb2,f3,bb3,d4", "c2,c3,g3,c4,e4", "d2,d3,a3,d4,f4", "a1,a2,e3,a3,c#4,e4"];
  const O_CHOIR = ["d4,f4,bb4", "c4,e4,g4", "d4,f4,a4", "c#4,e4,a4"];
  const O_STR = ["bb2,f3,d4", "c3,g3,e4", "d3,a3,f4", "a2,e3,c#4"];
  for (let i = 0; i < 4; i++) {
    t.seq("organ", beat(21 + i), `[${O_ORG[i]}]:4`);
    t.seqVel("choir", beat(21 + i), `[${O_CHOIR[i]}]:4`, 0.82);
    t.seqVel("strings", beat(21 + i), `[${O_STR[i]}]:4`, 0.82);
  }
  t.seq("brass", beat(21), "d5:1.5:0.8 f5:0.5:0.74 d5:1:0.76 bb4:1:0.7");
  t.seq("brass", beat(22), "c5:1.5:0.8 e5:0.5:0.74 d5:1:0.76 c5:1:0.72");
  t.seq("brass", beat(23), "d5:2:0.82 a4:1:0.74 d5:1:0.76");
  t.seq("brass", beat(24), "e5:1:0.78 d5:0.5:0.72 c#5:0.5:0.72 a4:2:0.7");
  t.seq("horn", beat(23), "r:2 f3:1 a3:1");
  t.seq("horn", beat(24), "e3:2 a3:1 e4:1");

  t.seq("bass", beat(21), "bb1:1.5:0.82 bb1:0.5:0.72 f2:1:0.78 bb1:1:0.76");
  t.seq("bass", beat(22), "c2:1.5:0.82 c2:0.5:0.72 g2:1:0.78 c2:1:0.76");
  t.seq("bass", beat(23), "d2:1.5:0.84 d2:0.5:0.74 a2:1:0.8 d2:1:0.78");
  t.seq("bass", beat(24), "a1:2:0.82 e2:1:0.74 a1:1:0.72");

  t.seq("timpani", beat(21), "bb1:2:0.8 r:2");
  t.seq("timpani", beat(22), "c2:2:0.78 r:2");
  t.seq("timpani", beat(23), "d2:2:0.85 r:1 d2:0.5:0.6 r:0.5");
  t.seq("timpani", beat(24), "a2:1:0.82 r:1 a2:0.5:0.5 a2:0.5:0.6 a2:0.5:0.7 a2:0.5:0.8");

  // Bell & cymbal accents
  t.seq("bell", beat(13), "d3:2:0.92");
  t.seq("bell", beat(17), "d3:2:0.58");
  t.seq("bell", beat(21), "d3:2:0.8");
  t.seq("kit", beat(5), "c:2:0.8");
  t.seq("kit", beat(13), "c:2:0.95");
  t.seq("kit", beat(21), "c:2:0.65");
  t.seq("kit", beat(9), "c:2:0.45");

  const res = t.render({
    peak: 0.87,
    limit: 1.14,
    reverb: { roomSize: 0.88, damp: 0.22, stretch: 2.3, predelay: 0.02 },
    echo: { beats: 0.75, feedback: 0.32, dampHz: 2200 },
  });
  res.info = ["form: Intro(1-4) A(5-12) B(13-20) Outro(21-24) | D minor, 84 BPM, 24 bars = 68.57 s"];
  return res;
}
