/**
 * gen-sfx.ts — renders every SFX listed in assets/audio/manifest.json.
 *
 *   node tools/audio/gen-sfx.ts              # render all
 *   node tools/audio/gen-sfx.ts sword_hit    # render selected keys only
 *   node tools/audio/gen-sfx.ts --list       # list keys without rendering
 *
 * Deterministic: each SFX uses its own seeded PRNG (seed = hash(key) ^ 0x5f3a).
 */
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { SR, finalizeSfx, hashString, linToDb, mulberry32, peakOf, rmsOf } from "./lib/dsp.ts";
import { writeWavFile } from "./lib/wav.ts";
import type { SfxDef } from "./lib/sfxkit.ts";
import { SFX_COMBAT } from "./recipes/sfx-combat.ts";
import { SFX_CREATURES } from "./recipes/sfx-creatures.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const AUDIO_DIR = join(ROOT, "assets", "audio");
const MANIFEST = JSON.parse(readFileSync(join(AUDIO_DIR, "manifest.json"), "utf8")) as {
  sfx: Record<string, { file: string; volume?: number }>;
  music: Record<string, { file: string; volume?: number; loop?: boolean }>;
};

const RECIPES: Record<string, SfxDef> = { ...SFX_COMBAT, ...SFX_CREATURES };

const args = process.argv.slice(2);
const listOnly = args.includes("--list");
const only = args.filter((a) => !a.startsWith("--"));

const manifestKeys = Object.keys(MANIFEST.sfx);
const missingRecipes = manifestKeys.filter((k) => !RECIPES[k]);
const extraRecipes = Object.keys(RECIPES).filter((k) => !manifestKeys.includes(k));
if (missingRecipes.length) {
  console.error("ERROR: manifest SFX without recipe:", missingRecipes.join(", "));
  process.exit(1);
}
if (extraRecipes.length) {
  console.warn("WARN: recipes not in manifest (ignored):", extraRecipes.join(", "));
}
if (listOnly) {
  console.log(manifestKeys.join("\n"));
  process.exit(0);
}

let totalBytes = 0;
let count = 0;
const tStart = Date.now();
for (const key of manifestKeys) {
  if (only.length && !only.includes(key)) continue;
  const rec = RECIPES[key];
  const entry = MANIFEST.sfx[key];
  const rng = mulberry32((hashString(key) ^ 0x5f3a7c1d) >>> 0);
  const raw = rec.make(rng, SR);
  // enforce declared duration exactly
  const want = Math.round(rec.dur * SR);
  const buf = raw.length === want ? raw : raw.subarray(0, want);
  finalizeSfx(buf, rec.peak, SR);
  const path = join(AUDIO_DIR, entry.file);
  mkdirSync(join(AUDIO_DIR, "sfx"), { recursive: true });
  const bytes = writeWavFile(path, buf, SR);
  totalBytes += bytes;
  count++;
  const pk = peakOf(buf);
  const rms = rmsOf(buf);
  console.log(
    `${key.padEnd(18)} ${(buf.length / SR).toFixed(2)}s  peak ${(pk * 100).toFixed(0)}% (${linToDb(pk).toFixed(1)} dB)  rms ${linToDb(rms).toFixed(1)} dB  ${(bytes / 1024).toFixed(1)} KB`,
  );
}
const totalDir = statSync(join(AUDIO_DIR)).isDirectory() ? totalBytes : totalBytes;
console.log(`\nrendered ${count} SFX in ${Date.now() - tStart} ms, ${(totalDir / 1024 / 1024).toFixed(2)} MB`);
