/**
 * wav.ts — 16-bit PCM mono WAV writer + parser (Node built-ins only).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface WavInfo {
  format: number;
  channels: number;
  sampleRate: number;
  bits: number;
  frames: number;
  seconds: number;
  peak: number;
  rms: number;
  dc: number;
  firstSample: number;
  lastSample: number;
  maxStep: number;
  clipped: number;
  /** decoded samples (first channel), normalized to [-1, 1) */
  samples: Float32Array;
}

/** Encode float samples ([-1,1]) as 16-bit signed LE mono PCM WAV. */
export function encodeWav(samples: Float32Array, sampleRate = 22050): Uint8Array {
  const n = samples.length;
  const dataBytes = n * 2;
  const out = new Uint8Array(44 + dataBytes);
  const dv = new DataView(out.buffer);
  const tag = (off: number, s: string): void => {
    for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i);
  };
  tag(0, "RIFF");
  dv.setUint32(4, 36 + dataBytes, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  dv.setUint32(16, 16, true); // fmt chunk size
  dv.setUint16(20, 1, true); // PCM
  dv.setUint16(22, 1, true); // mono
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * 2, true); // byte rate
  dv.setUint16(32, 2, true); // block align
  dv.setUint16(34, 16, true); // bits per sample
  tag(36, "data");
  dv.setUint32(40, dataBytes, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    let s = samples[i];
    if (s > 1) s = 1;
    else if (s < -1) s = -1;
    const v = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    dv.setInt16(o, v, true);
    o += 2;
  }
  return out;
}

/** Encode + write to disk (creates parent directories). */
export function writeWavFile(path: string, samples: Float32Array, sampleRate = 22050): number {
  const bytes = encodeWav(samples, sampleRate);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  return bytes.length;
}

/** Parse a PCM WAV and compute sanity statistics (for check-audio.ts). */
export function parseWav(bytes: Uint8Array): WavInfo {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number): string => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (bytes.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("not a RIFF/WAVE file");
  let pos = 12;
  let fmt: { format: number; channels: number; sampleRate: number; bits: number; blockAlign: number } | null = null;
  let dataOffset = -1;
  let dataLen = 0;
  while (pos + 8 <= bytes.length) {
    const id = tag(pos);
    const size = dv.getUint32(pos + 4, true);
    const body = pos + 8;
    if (id === "fmt ") {
      fmt = {
        format: dv.getUint16(body, true),
        channels: dv.getUint16(body + 2, true),
        sampleRate: dv.getUint32(body + 4, true),
        blockAlign: dv.getUint16(body + 12, true),
        bits: dv.getUint16(body + 14, true),
      };
    } else if (id === "data") {
      dataOffset = body;
      dataLen = Math.min(size, bytes.length - body);
      break;
    }
    pos = body + size + (size & 1);
  }
  if (!fmt) throw new Error("missing fmt chunk");
  if (dataOffset < 0) throw new Error("missing data chunk");
  if (fmt.format !== 1) throw new Error(`format tag ${fmt.format} is not PCM`);
  if (fmt.bits !== 16) throw new Error(`bit depth ${fmt.bits} is not 16`);
  const frames = Math.floor(dataLen / fmt.blockAlign);
  let peak = 0;
  let sumSq = 0;
  let sum = 0;
  let clipped = 0;
  let maxStep = 0;
  let prev = 0;
  let first = 0;
  const samples = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const s = dv.getInt16(dataOffset + i * fmt.blockAlign, true);
    samples[i] = s / 32768;
    if (i === 0) first = s;
    const a = Math.abs(s);
    if (a > peak) peak = a;
    if (a >= 32767) clipped++;
    sum += s;
    sumSq += s * s;
    if (i > 0) {
      const d = Math.abs(s - prev);
      if (d > maxStep) maxStep = d;
    }
    prev = s;
  }
  const last = frames > 0 ? prev : 0;
  return {
    format: fmt.format,
    channels: fmt.channels,
    sampleRate: fmt.sampleRate,
    bits: fmt.bits,
    frames,
    seconds: frames / fmt.sampleRate,
    peak: peak / 32768,
    rms: Math.sqrt(sumSq / Math.max(1, frames)) / 32768,
    dc: sum / Math.max(1, frames) / 32768,
    firstSample: first / 32768,
    lastSample: last / 32768,
    maxStep: maxStep / 32768,
    clipped,
    samples,
  };
}
