/**
 * seq.ts — tiny tracker/sequencer for Mytherial Retro music.
 * Notes are placed on a beat grid, rendered by VoiceFn instruments into
 * circular loop buffers, then mixed through steady-state echo/reverb buses
 * so loops are mathematically seamless (tails fold back into the start).
 */
import {
  SR,
  circularAdd,
  echoLoop,
  hashString,
  masterLoop,
  mulberry32,
  peakOf,
  reverbLoop,
  rmsOf,
  type EchoOpts,
  type ReverbOpts,
} from "./dsp.ts";
import type { VoiceFn } from "./synth.ts";

// ---------------------------------------------------------------------------
// Note names & sequence notation
// ---------------------------------------------------------------------------

const NOTE_BASE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** "d4" -> 62, "f#5" -> 78, "bb2" -> 46, "c-1" -> 0 (C4 = MIDI 60). */
export function noteToMidi(name: string): number {
  const m = /^([a-gA-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note name: "${name}"`);
  const base = NOTE_BASE[m[1].toLowerCase()];
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  const oct = parseInt(m[3], 10);
  return 12 * (oct + 1) + base + acc;
}

export type SeqEvent =
  | { kind: "rest"; beats: number }
  | { kind: "notes"; midis: number[]; beats: number; vel: number };

/**
 * Parse compact notation: whitespace-separated tokens, "|" is ignored.
 *   note   := c4 d5 f#4 bb3          (or a drum name from `names`)
 *   chord  := [d4,f4,a4]
 *   token  := thing:beats[:vel]      e.g. "d4:1.5", "r:0.5", "[d3,a3]:2:0.9"
 * Beats are measured in quarter-note beats (quarter = 1).
 */
export function parseSeq(str: string, names?: Record<string, number>): SeqEvent[] {
  const out: SeqEvent[] = [];
  for (const raw of str.split(/\s+/)) {
    const tok = raw.trim();
    if (!tok || tok === "|") continue;
    let heads: string[];
    let rest: string;
    if (tok.startsWith("[")) {
      const close = tok.indexOf("]");
      if (close < 0) throw new Error(`Bad chord token: "${tok}"`);
      heads = tok.slice(1, close).split(",").map((s) => s.trim());
      rest = tok.slice(close + 1).replace(/^:/, "");
    } else {
      const i = tok.indexOf(":");
      if (i < 0) throw new Error(`Bad token (missing :beats): "${tok}"`);
      heads = [tok.slice(0, i)];
      rest = tok.slice(i + 1);
    }
    const parts = rest.split(":");
    const beats = parseFloat(parts[0]);
    const vel = parts.length > 1 ? parseFloat(parts[1]) : 0.8;
    if (!(beats > 0)) throw new Error(`Bad duration in token: "${tok}"`);
    if (heads.length === 1 && (heads[0] === "r" || heads[0] === "R")) {
      out.push({ kind: "rest", beats });
      continue;
    }
    const midis = heads.map((h) => {
      if (names && Object.prototype.hasOwnProperty.call(names, h)) return names[h];
      return noteToMidi(h);
    });
    out.push({ kind: "notes", midis, beats, vel });
  }
  return out;
}

/** Sum of beats in a parsed sequence (or raw notation string). */
export function beatsIn(str: string, names?: Record<string, number>): number {
  return parseSeq(str, names).reduce((a, e) => a + e.beats, 0);
}

// ---------------------------------------------------------------------------
// Track
// ---------------------------------------------------------------------------

export interface ChannelDef {
  name: string;
  voice: VoiceFn;
  /** dry level in the mix */
  gain: number;
  /** reverb send (0..1, relative to channel gain) */
  reverb?: number;
  /** echo send (0..1, relative to channel gain) */
  echo?: number;
  /** drum / alias names usable in notation */
  names?: Record<string, number>;
  /** global transpose in semitones */
  transpose?: number;
  /** gate length multiplier applied to written durations */
  gate?: number;
  /** humanise timing by up to +/- this many beats (seeded) */
  humanize?: number;
}

export interface TrackOpts {
  bpm: number;
  bars: number;
  beatsPerBar?: number;
  sr?: number;
  seed?: number;
}

export interface RenderOpts {
  /** target peak linear (default 0.87 ≈ -1.2 dBFS) */
  peak?: number;
  reverb?: ReverbOpts;
  echo?: { beats: number; feedback?: number; dampHz?: number; tapGain?: number };
  /** master soft-limiter knob: 1 = plain normalize, >1 = tanh soft-knee (e.g. 1.5 lifts body ~+4 dB) */
  limit?: number;
}

export interface TrackStats {
  seconds: number;
  samples: number;
  peakDb: number;
  rmsDb: number;
  prePeakDb: number;
  crest: number;
  loopEdgeJump: number;
  perChannelRms: Record<string, number>;
}

interface Channel {
  def: ChannelDef;
  buf: Float32Array;
  rng: () => number;
  noteCount: number;
}

export class Track {
  bpm: number;
  bars: number;
  beatsPerBar: number;
  sr: number;
  seed: number;
  totalBeats: number;
  loopSamples: number;
  beatSamples: number;
  seconds: number;
  private channels: Map<string, Channel> = new Map();

  constructor(opts: TrackOpts) {
    this.bpm = opts.bpm;
    this.bars = opts.bars;
    this.beatsPerBar = opts.beatsPerBar ?? 4;
    this.sr = opts.sr ?? SR;
    this.seed = opts.seed ?? 1;
    this.totalBeats = this.bars * this.beatsPerBar;
    const exact = (this.totalBeats * this.sr * 60) / this.bpm;
    this.loopSamples = Math.round(exact);
    if (Math.abs(exact - this.loopSamples) > 1e-4) {
      throw new Error(`Tempo ${this.bpm} BPM does not land on an integer sample boundary for ${this.bars} bars`);
    }
    this.beatSamples = this.loopSamples / this.totalBeats;
    this.seconds = this.loopSamples / this.sr;
  }

  addChannel(def: ChannelDef): void {
    if (this.channels.has(def.name)) throw new Error(`Duplicate channel ${def.name}`);
    const rng = mulberry32((this.seed ^ hashString(def.name)) >>> 0);
    this.channels.set(def.name, { def, buf: new Float32Array(this.loopSamples), rng, noteCount: 0 });
  }

  private getChannel(name: string): Channel {
    const c = this.channels.get(name);
    if (!c) throw new Error(`Unknown channel "${name}"`);
    return c;
  }

  /** Add a single note at absolute beat position. */
  note(name: string, beat: number, durBeats: number, midi: number, vel = 0.8): void {
    const ch = this.getChannel(name);
    const def = ch.def;
    const gateSec = durBeats * (60 / this.bpm) * (def.gate ?? 1);
    let b = beat;
    if (def.humanize) b += (ch.rng() - 0.5) * 2 * def.humanize;
    const start = Math.round(b * this.beatSamples);
    const samples = def.voice(midi + (def.transpose ?? 0), gateSec, vel, this.sr, ch.rng);
    circularAdd(ch.buf, samples, start, 1);
    ch.noteCount++;
  }

  /** Add a sequence of notes parsed from compact notation, starting at startBeat. Returns the beat after the last token. */
  seq(name: string, startBeat: number, notation: string): number {
    const ch = this.getChannel(name);
    let b = startBeat;
    for (const ev of parseSeq(notation, ch.def.names)) {
      if (ev.kind === "notes") {
        for (const m of ev.midis) this.note(name, b, ev.beats, m, ev.vel);
      }
      b += ev.beats;
    }
    return b;
  }

  /** Repeat a notation block `times` times, separated by `blockBeats` beats. Returns the beat after the last block. */
  repeat(name: string, startBeat: number, notation: string, times: number, blockBeats: number): number {
    let b = startBeat;
    for (let i = 0; i < times; i++) {
      this.seq(name, b, notation);
      b += blockBeats;
    }
    return b;
  }

  /** MIDI-style pan not used (mono), but per-note velocity scaling helper. */
  seqVel(name: string, startBeat: number, notation: string, velScale: number): number {
    const ch = this.getChannel(name);
    let b = startBeat;
    for (const ev of parseSeq(notation, ch.def.names)) {
      if (ev.kind === "notes") {
        for (const m of ev.midis) this.note(name, b, ev.beats, m, ev.vel * velScale);
      }
      b += ev.beats;
    }
    return b;
  }

  channelPeak(name: string): number {
    return peakOf(this.getChannel(name).buf);
  }

  channelRms(name: string): number {
    return rmsOf(this.getChannel(name).buf);
  }

  /** Mix all channels through echo + reverb buses and master the loop. */
  render(opts: RenderOpts = {}): { samples: Float32Array; stats: TrackStats; info?: string[] } {
    const L = this.loopSamples;
    const mix = new Float32Array(L);
    const revSend = new Float32Array(L);
    const echoSend = new Float32Array(L);
    const perChannelRms: Record<string, number> = {};
    let anyRev = false;
    let anyEcho = false;

    for (const ch of this.channels.values()) {
      const { def, buf } = ch;
      if (ch.noteCount === 0) continue;
      perChannelRms[def.name] = rmsOf(buf) * def.gain;
      const g = def.gain;
      const rv = def.reverb ?? 0;
      const ec = def.echo ?? 0;
      if (rv > 0) anyRev = true;
      if (ec > 0) anyEcho = true;
      for (let i = 0; i < L; i++) {
        const v = buf[i] * g;
        mix[i] += v;
        if (rv > 0) revSend[i] += v * rv;
        if (ec > 0) echoSend[i] += v * ec;
      }
    }

    if (anyRev) {
      const wet = reverbLoop(revSend, this.sr, opts.reverb ?? {});
      for (let i = 0; i < L; i++) mix[i] += wet[i];
    }
    if (anyEcho) {
      const eo = opts.echo ?? { beats: 0.75 };
      const eOpts: EchoOpts = {
        delay: (eo.beats * 60) / this.bpm,
        feedback: eo.feedback ?? 0.45,
        dampHz: eo.dampHz ?? 2600,
        tapGain: eo.tapGain ?? 1,
      };
      // Guard: delay must be shorter than the loop for the 2-pass steady state to settle.
      const wet = echoLoop(echoSend, this.sr, eOpts);
      for (let i = 0; i < L; i++) mix[i] += wet[i];
    }

    const prePeak = peakOf(mix);
    masterLoop(mix, this.sr, opts.peak ?? 0.87, opts.limit ?? 1);

    let maxJump = 0;
    for (let i = 1; i < L; i++) {
      const d = Math.abs(mix[i] - mix[i - 1]);
      if (d > maxJump) maxJump = d;
    }
    const loopEdgeJump = Math.abs(mix[0] - mix[L - 1]);
    const pk = peakOf(mix);
    const rms = rmsOf(mix);
    return {
      samples: mix,
      stats: {
        seconds: L / this.sr,
        samples: L,
        peakDb: 20 * Math.log10(Math.max(pk, 1e-9)),
        rmsDb: 20 * Math.log10(Math.max(rms, 1e-9)),
        prePeakDb: 20 * Math.log10(Math.max(prePeak, 1e-9)),
        crest: pk / Math.max(rms, 1e-9),
        loopEdgeJump,
        perChannelRms,
      },
    };
  }
}
