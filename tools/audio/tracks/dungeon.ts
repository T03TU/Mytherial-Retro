/**
 * dungeon.ts — "Halls of the Forgotten" (dark ambient exploration)
 * 63 BPM, 4/4, D Phrygian (D Eb F G A Bb C), 20 bars = 76.190 s seamless loop.
 *
 * Layers: evolving low drone (D1/D2), Phrygian choir pads (oo/oh) drifting
 * through Dm - Eb - Dm - Gm - A - Dm/Bb/Eb/Dm, sparse harp + water-drip bell
 * motif with long echo, soft taiko/timpani pulses, cavern wind swells.
 */
import { SVF, clamp, midiToFreq, sawAt, softClip, triAt } from "../lib/dsp.ts";
import { Track, noteToMidi } from "../lib/seq.ts";
import {
  DRUM_KEYS,
  choirVoice,
  drumKitVoice,
  glassBellVoice,
  pluckVoice,
  timpaniVoice,
  type VoiceFn,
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

/** Slow evolving low drone; attackSec = releaseSec gives seamless wrapped sustains. */
function droneVoice(o: { attackSec: number; releaseSec: number; cutoff: number; lfoHz: number; sub: number; drive?: number }): VoiceFn {
  const drv = o.drive ?? 1.1;
  return (midi, gate, vel, sr, rng) => {
    void rng;
    const f0 = midiToFreq(midi);
    const total = gate + o.releaseSec;
    const n = Math.max(1, Math.ceil(total * sr));
    const out = new Float32Array(n);
    const lp = new SVF(sr, o.cutoff, 1.15);
    let p1 = 0;
    let p2 = 0.25;
    let p3 = 0;
    const dt = f0 / sr;
    const dtDet = (f0 * 1.004) / sr;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      if ((i & 63) === 0) {
        const cut = clamp(o.cutoff * (1 + 0.32 * Math.sin(2 * Math.PI * o.lfoHz * t + f0 * 0.05)), 90, 950);
        lp.set(cut, 1.2);
      }
      const saw = sawAt(p1, dt) * 0.45 + sawAt(p2, dtDet) * 0.22 + triAt(p3, f0, sr) * 0.4;
      p1 += dt;
      if (p1 >= 1) p1 -= 1;
      p2 += dtDet;
      if (p2 >= 1) p2 -= 1;
      p3 += dt;
      if (p3 >= 1) p3 -= 1;
      lp.process(saw);
      // sub oscillator at f0 / 2
      const subPh = (p3 * 0.5 + 0.5 * t * dt) % 1;
      const sub = Math.sin(2 * Math.PI * subPh) * o.sub;
      let env: number;
      if (t < o.attackSec) env = t / o.attackSec;
      else env = 1;
      const rt = t - gate;
      if (rt > 0) {
        const u = clamp(1 - rt / o.releaseSec, 0, 1);
        env *= u * u * (3 - 2 * u);
      }
      env *= 0.86 + 0.14 * Math.sin(2 * Math.PI * o.lfoHz * 0.7 * t + 1.3);
      out[i] = softClip((lp.lp * 0.95 + sub * 0.85) * 1.05, drv) * env * (0.55 + 0.45 * vel) * 0.62;
    }
    return out;
  };
}

/** Cavern wind: bandpass-filtered noise swell. */
function windVoice(o: { f0: number; f1: number; q?: number }): VoiceFn {
  return (_midi, gate, vel, sr, rng) => {
    const n = Math.max(1, Math.ceil(gate * sr));
    const out = new Float32Array(n);
    const bp = new SVF(sr, o.f0, o.q ?? 1.6);
    const lp = new SVF(sr, 420, 0.7);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const u = t / gate;
      if ((i & 63) === 0) bp.set(o.f0 * Math.pow(o.f1 / o.f0, Math.sin(Math.PI * u)), o.q ?? 1.6);
      const w = rng() * 2 - 1;
      bp.process(w);
      lp.process(w);
      const env = Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 2.2);
      out[i] = (bp.bp * 0.6 + lp.lp * 0.4) * env * (0.5 + 0.5 * vel) * 0.75;
    }
    return out;
  };
}

export function render(): TrackResult {
  const t = new Track({ bpm: 63, bars: 20, seed: 0xd0d0e });
  const drums = DRUM_KEYS as unknown as Record<string, number>;
  const BEAT = 0.952380952; // seconds per beat at 63 BPM

  t.addChannel({ name: "drone", voice: droneVoice({ attackSec: 4 * BEAT, releaseSec: 4 * BEAT, cutoff: 250, lfoHz: 0.075, sub: 0.55 }), gain: 0.36, reverb: 0.14 });
  t.addChannel({ name: "drone2", voice: droneVoice({ attackSec: 2 * BEAT, releaseSec: 2 * BEAT, cutoff: 340, lfoHz: 0.11, sub: 0.35 }), gain: 0.36, reverb: 0.25 });
  t.addChannel({ name: "choirOo", voice: choirVoice({ vowel: "oo", attack: 2.2, release: 3.0, breath: 0.05, vib: 0.006, body: 0.1 }), gain: 0.46, reverb: 0.58 });
  t.addChannel({ name: "choirOh", voice: choirVoice({ vowel: "oh", attack: 2.0, release: 2.8, breath: 0.06, vib: 0.007, body: 0.12 }), gain: 0.48, reverb: 0.58 });
  t.addChannel({ name: "harp", voice: pluckVoice({ tau: 1.25, tail: 2.4, pick: 0.12, bright: 0.42, damp: 0.5 }), gain: 1.75, reverb: 0.48, echo: 0.3 });
  t.addChannel({ name: "drip", voice: glassBellVoice({ ratio: 3.11, index: 1.7, decay: 0.85, drop: -0.06, glass: 0.42, tail: 0.2 }), gain: 1.6, reverb: 0.55, echo: 0.34 });
  t.addChannel({ name: "boom", voice: timpaniVoice({ decay: 1.05, noise: 0.3, tune: 0.92, drive: 1.0 }), gain: 0.78, reverb: 0.45 });
  t.addChannel({ name: "taiko", voice: drumKitVoice({ taikoFreq: 52, taikoTau: 0.4 }), gain: 0.6, reverb: 0.38, names: drums });
  t.addChannel({ name: "wind", voice: windVoice({ f0: 300, f1: 640, q: 1.5 }), gain: 1.05, reverb: 0.4 });

  const play = (ch: string, beat: number, note: string, vel: number, durBeats = 1): void => {
    const midi = ch === "taiko" ? drums[note] : noteToMidi(note);
    if (midi === undefined) throw new Error(`Unknown note/token "${note}" on ${ch}`);
    t.note(ch, beat, durBeats, midi, vel);
  };

  // -------------------------------------------------------------------------
  // Continuous main drone: D2 with sub D1, wraps across the loop boundary.
  // Gate = 80 beats, voice attack = release = 4 beats -> total 84 beats = L + 4,
  // so the wrapped release crossfades perfectly with the attack.
  // -------------------------------------------------------------------------
  t.note("drone", 0, 80, noteToMidi("d2"), 0.85);

  // -------------------------------------------------------------------------
  // Moving bass drones (2-beat crossfades) following the harmonic plan
  // -------------------------------------------------------------------------
  const dr2: [number, number, string, number][] = [
    [-2, 18, "d2", 0.8], // bars 1-5 (sustain until beat 16)
    [16, 12, "eb2", 0.85], // bars 5-7  Eb (bII)
    [28, 6, "d2", 0.8], // bar 8     Dm
    [32, 8, "g2", 0.85], // bars 9-10 Gm (iv)
    [40, 8, "a2", 0.85], // bars 11-12 A (V)
    [48, 4, "d2", 0.8], // bar 13    Dm
    [52, 4, "bb2", 0.8], // bar 14    Bb (VI)
    [56, 4, "eb2", 0.85], // bar 15    Eb (bII)
    [60, 4, "d2", 0.8], // bar 16    Dm
    [64, 14, "d2", 0.7], // bars 17-19 Dm pedal fading
  ];
  for (const [b, dur, note, vel] of dr2) play("drone2", b, note, vel, dur);

  // -------------------------------------------------------------------------
  // Distant choir pads
  // -------------------------------------------------------------------------
  // oo pads: bars 1-4 (Dm), bar 8 (Dm), bars 17-19 (Dm with Eb cluster)
  play("choirOo", 1, "d3", 0.6, 15);
  play("choirOo", 1, "a3", 0.58, 15);
  play("choirOo", 1, "d4", 0.55, 15);
  play("choirOo", 1, "f4", 0.5, 15);
  play("choirOo", 29, "d3", 0.55, 3);
  play("choirOo", 29, "a3", 0.55, 3);
  play("choirOo", 29, "d4", 0.5, 3);
  play("choirOo", 64, "d3", 0.55, 13);
  play("choirOo", 64, "a3", 0.52, 13);
  play("choirOo", 64, "d4", 0.5, 13);
  play("choirOo", 64, "eb4", 0.42, 13);

  // oh pads: bars 5-7 (Eb), bars 9-10 (Gm), bars 11-12 (A), bars 13-16 (Dm Bb Eb Dm)
  const ohChords: [number, number, string[], number][] = [
    [17, 11, ["eb3", "bb3", "eb4", "g4"], 0.78],
    [33, 7, ["g2", "d3", "g3", "bb3"], 0.78],
    [41, 7, ["a2", "e3", "a3", "c#4"], 0.85],
    [49, 3.5, ["d3", "a3", "d4", "f4"], 0.7],
    [53, 3.5, ["bb2", "f3", "bb3", "d4"], 0.7],
    [57, 3.5, ["eb3", "bb3", "eb4", "g4"], 0.72],
    [61, 2.5, ["d3", "a3", "d4", "f4"], 0.65],
  ];
  for (const [b, dur, notes, vel] of ohChords) {
    for (const nn of notes) play("choirOh", b, nn, vel, dur);
  }

  // -------------------------------------------------------------------------
  // Sparse dripping-bell & harp motif (D Phrygian)
  // -------------------------------------------------------------------------
  const harpNotes: [number, string, number][] = [
    // opening call (bars 1-2) so the loop breathes in with a motif
    [1.5, "d3", 0.72],
    [4.0, "a3", 0.64],
    // phrase 1 (bars 3-6)
    [8.0, "d4", 0.85],
    [9.5, "f4", 0.68],
    [11.0, "eb4", 0.74],
    [13.0, "d4", 0.68],
    [14.5, "a3", 0.8],
    [18.5, "f4", 0.6],
    [20.0, "eb4", 0.64],
    [21.5, "d4", 0.58],
    [23.0, "c4", 0.54],
    // phrase 2 (bars 9-12, over Gm -> A)
    [32.5, "g3", 0.8],
    [34.0, "bb3", 0.68],
    [35.5, "d4", 0.74],
    [37.0, "c4", 0.62],
    [40.5, "a3", 0.74],
    [42.0, "c#4", 0.7],
    [43.5, "e4", 0.74],
    [45.0, "c#4", 0.58],
    [46.5, "a3", 0.54],
    // phrase 3 (bars 13-16, one chord per bar)
    [48.5, "d4", 0.8],
    [50.0, "a4", 0.66],
    [52.5, "f4", 0.68],
    [54.0, "d4", 0.62],
    [56.5, "eb4", 0.74],
    [58.0, "bb3", 0.62],
    [60.5, "d4", 0.72],
    [62.0, "a3", 0.6],
    // phrase 4 (bars 17-20, dissolving)
    [65.0, "d4", 0.62],
    [67.5, "eb4", 0.58],
    [70.0, "d4", 0.58],
    [73.5, "a3", 0.5],
  ];
  for (const [b, n, v] of harpNotes) play("harp", b, n, v, 1.5);

  const dripNotes: [number, string, number][] = [
    [2.75, "d5", 0.38],
    [9.5, "f5", 0.42],
    [14.5, "a4", 0.38],
    [20.0, "eb5", 0.36],
    [23.0, "c5", 0.3],
    [35.5, "d5", 0.42],
    [43.5, "e5", 0.42],
    [46.5, "a4", 0.36],
    [50.0, "a4", 0.42],
    [54.0, "d5", 0.38],
    [56.5, "eb5", 0.42],
    [62.0, "a4", 0.32],
    [67.5, "eb5", 0.38],
    [70.0, "d5", 0.34],
    [75.5, "a4", 0.3],
    [77.5, "d5", 0.26],
  ];
  for (const [b, n, v] of dripNotes) play("drip", b, n, v, 0.6);

  // -------------------------------------------------------------------------
  // Low pulses: big timpani booms + soft taiko heartbeat
  // -------------------------------------------------------------------------
  const booms: [number, string, number][] = [
    [0.0, "d2", 0.62],
    [16.0, "d2", 0.7],
    [28.0, "d2", 0.55],
    [32.0, "g2", 0.62],
    [40.0, "a2", 0.68],
    [48.0, "d2", 0.74],
    [56.0, "eb2", 0.62],
    [64.0, "d2", 0.7],
    [74.0, "d2", 0.42],
  ];
  for (const [b, n, v] of booms) play("boom", b, n, v, 1);

  const taikoHits: [number, string, number][] = [
    [16.0, "tb", 0.7],
    [19.5, "ta", 0.38],
    [24.0, "tb", 0.6],
    [26.5, "ta", 0.35],
    [30.0, "tb", 0.5],
    [34.0, "ta", 0.34],
    [36.0, "tb", 0.55],
    [38.0, "ta", 0.4],
    [42.0, "ta", 0.42],
    [44.0, "tb", 0.58],
    [46.0, "ta", 0.46],
    [50.0, "tb", 0.5],
    [54.0, "ta", 0.4],
    [58.0, "tb", 0.52],
    [62.0, "ta", 0.44],
    [63.0, "tb", 0.5],
    [66.0, "tb", 0.52],
    [68.5, "ta", 0.34],
    [72.0, "tb", 0.5],
    [76.0, "tb", 0.42],
    [78.5, "ta", 0.28],
  ];
  for (const [b, n, v] of taikoHits) play("taiko", b, n, v, 0.5);

  // Cavern wind swells
  const winds: [number, number, number][] = [
    [0.5, 15, 0.8],
    [24, 14, 0.7],
    [50, 13, 0.8],
    [68, 12, 0.6],
  ];
  for (const [b, dur, v] of winds) play("wind", b, "a3", v, dur);

  const res = t.render({
    peak: 0.86,
    reverb: { roomSize: 0.92, damp: 0.3, stretch: 2.9, predelay: 0.045 },
    echo: { beats: 1.5, feedback: 0.5, dampHz: 1900, tapGain: 0.9 },
  });
  res.info = ["form: drone + Phrygian choir pads + sparse harp/drip motif | D Phrygian, 63 BPM, 20 bars = 76.19 s"];
  return res;
}
