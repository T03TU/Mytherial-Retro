/**
 * check-audio.ts — thorough validator for the M1 audio pack (assets/audio/**).
 *
 *   node tools/audio/check-audio.ts            # human-readable report + pass/fail
 *   node tools/audio/check-audio.ts --quiet    # only failures + summary
 *
 * Validates more than tools/check-assets.ts: container format (PCM 16-bit mono
 * 22050 Hz), existence, durations per class, peak/RMS windows, clipping, DC
 * offset, start/end fades for SFX, loop-seam smoothness for music, and total size.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseWav } from "./lib/wav.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const AUDIO_DIR = join(ROOT, "assets", "audio");
const quiet = process.argv.includes("--quiet");

interface ManifestEntry {
  file: string;
  volume?: number;
  loop?: boolean;
}
interface Manifest {
  sfx: Record<string, ManifestEntry>;
  music: Record<string, ManifestEntry>;
}

const SR = 22050;
const errs: string[] = [];
const warns: string[] = [];
const lines: string[] = [];
const err = (k: string, msg: string): void => {
  errs.push(`${k}: ${msg}`);
};
const warn = (k: string, msg: string): void => {
  warns.push(`${k}: ${msg}`);
};
const linToDb = (x: number): number => 20 * Math.log10(Math.max(x, 1e-12));

// --- small sample-domain helpers (float PCM from parseWav) ------------------
function stepStats(s: Float32Array): { max: number; p99: number } {
  const n = s.length - 1;
  if (n <= 0) return { max: 0, p99: 0 };
  const sample: number[] = [];
  let max = 0;
  const stride = Math.max(1, Math.floor(n / 20000));
  for (let i = 1; i < s.length; i += stride) {
    const d = Math.abs(s[i] - s[i - 1]);
    if (d > max) max = d;
    sample.push(d);
  }
  sample.sort((a, b) => a - b);
  const p99 = sample[Math.min(sample.length - 1, Math.floor(sample.length * 0.99))];
  return { max, p99 };
}

function dirBytes(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) total += dirBytes(p);
    else total += st.size;
  }
  return total;
}

// --- load manifest ------------------------------------------------------------
const manifestPath = join(AUDIO_DIR, "manifest.json");
if (!existsSync(manifestPath)) {
  console.error("FATAL: assets/audio/manifest.json not found");
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
const sfxKeys = Object.keys(manifest.sfx ?? {});
const musicKeys = Object.keys(manifest.music ?? {});
let checked = 0;
let missing = 0;
let sfxBytes = 0;
let musicBytes = 0;
const fingerprints = new Map<string, string>();
let lateOnsets = 0;

// --- SFX checks ----------------------------------------------------------------
lines.push("== SFX ==");
for (const key of sfxKeys) {
  const entry = manifest.sfx[key];
  const rel = `sfx.${key}`;
  const path = join(AUDIO_DIR, entry.file);
  checked++;
  if (!existsSync(path)) {
    missing++;
    err(rel, `missing file ${entry.file}`);
    continue;
  }
  const stat = statSync(path);
  sfxBytes += stat.size;
  let info;
  try {
    info = parseWav(readFileSync(path));
  } catch (e) {
    err(rel, `unparseable WAV: ${(e as Error).message}`);
    continue;
  }
  const before = errs.length;
  if (info.format !== 1) err(rel, `format ${info.format} is not PCM (1)`);
  if (info.bits !== 16) err(rel, `bit depth ${info.bits} != 16`);
  if (info.channels !== 1) err(rel, `channels ${info.channels} != 1`);
  if (info.sampleRate !== SR) err(rel, `sample rate ${info.sampleRate} != ${SR}`);
  // style guide: 0.08-2.5 s, except menu_move which the SFX table specifies as 0.07 s
  const minDur = key === "menu_move" ? 0.068 : 0.08;
  if (info.seconds < minDur - 1e-6) err(rel, `too short: ${info.seconds.toFixed(3)} s < ${minDur} s`);
  if (info.seconds > 2.5 + 1e-6) err(rel, `too long: ${info.seconds.toFixed(3)} s > 2.5 s`);
  if (info.clipped > 0) err(rel, `${info.clipped} clipped samples`);
  if (info.peak < 0.3) err(rel, `too quiet: peak ${(info.peak * 100).toFixed(0)}%`);
  if (info.rms < 0.02) err(rel, `near-silent: rms ${linToDb(info.rms).toFixed(1)} dB`);
  if (Math.abs(info.dc) > 0.01) err(rel, `DC offset ${info.dc.toFixed(4)}`);
  // click checks: waveform must start and end near zero with gentle slope
  const x = info.samples;
  const n = x.length;
  const startJump = Math.abs(x[1] - x[0]);
  const endJump = Math.abs(x[n - 1] - x[n - 2]);
  if (Math.abs(x[0]) > 0.03) err(rel, `starts off-zero (${x[0].toFixed(3)}) — click risk`);
  if (Math.abs(x[n - 1]) > 0.015) err(rel, `ends off-zero (${x[n - 1].toFixed(3)}) — click risk`);
  if (startJump > 0.12) err(rel, `harsh first-sample step (${startJump.toFixed(3)})`);
  if (endJump > 0.06) err(rel, `harsh final-sample step (${endJump.toFixed(3)})`);
  // onset: first sample reaching 5% of peak (flag late-starting sounds)
  let onset = n / SR;
  for (let i = 0; i < n; i++) {
    if (Math.abs(x[i]) >= info.peak * 0.05) {
      onset = i / SR;
      break;
    }
  }
  if (onset > 0.08) {
    lateOnsets++;
    warn(rel, `soft onset: reaches 5% of peak only at ${(onset * 1000).toFixed(0)} ms`);
  }
  // distinctness: fingerprint quantized samples (1/64 amplitude buckets)
  let fp = 2166136261 >>> 0;
  for (let i = 0; i < n; i++) {
    fp ^= (Math.round(x[i] * 64) + 128) & 0xff;
    fp = Math.imul(fp, 16777619) >>> 0;
  }
  const fpKey = `${n}:${fp}`;
  const prevKey = fingerprints.get(fpKey);
  if (prevKey) err(rel, `identical waveform to ${prevKey}`);
  else fingerprints.set(fpKey, rel);
  const ok = errs.length === before;
  if (!quiet) {
    lines.push(
      `  ${ok ? "ok  " : "FAIL"} ${rel.padEnd(22)} ${info.seconds.toFixed(2)}s  peak ${(info.peak * 100).toFixed(0).padStart(3)}% (${linToDb(info.peak).toFixed(1)} dB)  rms ${linToDb(info.rms).toFixed(1).padStart(6)} dB  dc ${info.dc >= 0 ? "+" : ""}${info.dc.toFixed(4)}  edge ${Math.abs(x[0]).toFixed(3)}/${Math.abs(x[n - 1]).toFixed(3)}`,
    );
  }
}

// --- Music checks ----------------------------------------------------------------
lines.push("== MUSIC ==");
for (const key of musicKeys) {
  const entry = manifest.music[key];
  const rel = `music.${key}`;
  const path = join(AUDIO_DIR, entry.file);
  checked++;
  if (!existsSync(path)) {
    missing++;
    err(rel, `missing file ${entry.file}`);
    continue;
  }
  const stat = statSync(path);
  musicBytes += stat.size;
  let info;
  try {
    info = parseWav(readFileSync(path));
  } catch (e) {
    err(rel, `unparseable WAV: ${(e as Error).message}`);
    continue;
  }
  const before = errs.length;
  if (info.format !== 1) err(rel, `format ${info.format} is not PCM (1)`);
  if (info.bits !== 16) err(rel, `bit depth ${info.bits} != 16`);
  if (info.channels !== 1) err(rel, `channels ${info.channels} != 1 (mono preferred)`);
  if (info.sampleRate !== SR) err(rel, `sample rate ${info.sampleRate} != ${SR}`);
  if (info.seconds < 30) err(rel, `too short: ${info.seconds.toFixed(2)} s < 30 s`);
  if (info.seconds > 100) err(rel, `too long: ${info.seconds.toFixed(2)} s > 100 s`);
  if (info.clipped > 0) err(rel, `${info.clipped} clipped samples`);
  const peakDb = linToDb(info.peak);
  const rmsDb = linToDb(info.rms);
  if (peakDb > -1.0 + 0.01) err(rel, `peak ${peakDb.toFixed(2)} dBFS exceeds -1 dBFS ceiling`);
  if (peakDb < -6.0) err(rel, `peak ${peakDb.toFixed(2)} dBFS is too quiet`);
  if (rmsDb < -26) err(rel, `RMS ${rmsDb.toFixed(1)} dBFS is too quiet`);
  if (rmsDb > -9) err(rel, `RMS ${rmsDb.toFixed(1)} dBFS is too hot (squashed)`);
  if (Math.abs(info.dc) > 0.005) err(rel, `DC offset ${info.dc.toFixed(4)}`);
  // loop seam: the jump across the wrap should look like an ordinary sample step
  const x = info.samples;
  const n = x.length;
  const seam = Math.abs(x[0] - x[n - 1]);
  const st = stepStats(x);
  const seamRatio = seam / Math.max(st.p99, 1e-6);
  if (seam > 0.25) err(rel, `loop seam jump ${seam.toFixed(3)} is large (click risk)`);
  else if (seam > 0.06 && seamRatio > 4) warn(rel, `loop seam jump ${seam.toFixed(3)} = ${seamRatio.toFixed(1)}x p99 step — check audibly`);
  // no dead air at the end (seamless loop must not fade to silence)
  const tailN = Math.floor(0.25 * SR);
  let tailSum = 0;
  for (let i = n - tailN; i < n; i++) tailSum += x[i] * x[i];
  const tailRms = Math.sqrt(tailSum / tailN);
  if (tailRms < info.rms * 0.05 && tailRms < 0.003) warn(rel, `last 250 ms is near-silent (rms ${linToDb(tailRms).toFixed(1)} dB) — loop may feel gappy`);
  const ok = errs.length === before;
  lines.push(
    `  ${ok ? "ok  " : "FAIL"} ${rel.padEnd(14)} ${info.seconds.toFixed(2).padStart(6)}s  peak ${peakDb.toFixed(2)} dBFS  rms ${rmsDb.toFixed(1)} dBFS  crest ${(info.peak / Math.max(info.rms, 1e-9)).toFixed(1)}  seam ${seam.toFixed(4)} (${seamRatio.toFixed(2)}x p99, max step ${st.max.toFixed(3)})  ${(stat.size / 1024 / 1024).toFixed(2)} MB`,
  );
}

// --- totals ------------------------------------------------------------------------
const totalBytes = dirBytes(AUDIO_DIR);
const totalMB = totalBytes / 1024 / 1024;
if (totalBytes > 30 * 1024 * 1024) err("total", `audio directory is ${totalMB.toFixed(2)} MB > 30 MB budget`);
// manifest volume sanity
for (const [k, v] of [...Object.entries(manifest.sfx ?? {}), ...Object.entries(manifest.music ?? {})]) {
  if (v.volume !== undefined && (v.volume <= 0 || v.volume > 2)) warn(`manifest.${k}`, `unusual volume ${v.volume}`);
}

console.log(lines.join("\n"));
console.log("\n== SUMMARY ==");
console.log(
  `  entries: ${checked} (${sfxKeys.length} sfx, ${musicKeys.length} music)  present: ${checked - missing}  missing: ${missing}`,
);
console.log(
  `  size: sfx ${(sfxBytes / 1024 / 1024).toFixed(2)} MB + music ${(musicBytes / 1024 / 1024).toFixed(2)} MB = ${((sfxBytes + musicBytes) / 1024 / 1024).toFixed(2)} MB (dir total ${totalMB.toFixed(2)} MB / 30 MB budget)`,
);
if (warns.length) {
  console.log(`  warnings (${warns.length}):`);
  for (const w of warns) console.log(`    WARN ${w}`);
}
if (errs.length) {
  console.log(`  errors (${errs.length}):`);
  for (const e of errs) console.log(`    ERROR ${e}`);
}
console.log(errs.length === 0 && missing === 0 ? "  RESULT: PASS" : "  RESULT: FAIL");
process.exit(errs.length === 0 && missing === 0 ? 0 : 1);
