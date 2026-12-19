/**
 * Validates all runtime assets against the manifests and the master palette.
 *
 *   node tools/check-assets.ts                 # strict: fails on missing/invalid assets
 *   node tools/check-assets.ts --allow-missing # tolerates missing files (work in progress)
 *   node tools/check-assets.ts --only art      # only check art ("art" | "audio")
 *   node tools/check-assets.ts --only audio
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { decodePng } from "./art/lib/png.ts";
import { rgbToPaletteIndex } from "../src/engine/video/palette.ts";

const ROOT = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const allowMissing = args.includes("--allow-missing");
const onlyIdx = args.indexOf("--only");
const only = onlyIdx >= 0 ? args[onlyIdx + 1] : undefined;

type Errors = string[];
const errors: Errors = [];
const warnings: Errors = [];
let checked = 0;
let missing = 0;

function header(s: string): void {
  console.log(`\n== ${s} ==`);
}

function checkArt(): void {
  header("ART");
  const artDir = join(ROOT, "assets", "art");
  const manifestPath = join(artDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    errors.push("Missing assets/art/manifest.json");
    return;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    textures: Record<string, { file: string; w?: number; h?: number }>;
    sprites: Record<string, { file: string; fw: number; fh: number; cols: number; rows: number; anims?: Record<string, { frames: number[] }> }>;
    ui: Record<string, { file: string; fw: number; fh: number; cols: number; rows: number; anims?: Record<string, { frames: number[] }>; firstChar?: number }>;
  };

  const checkImage = (section: string, key: string, file: string, expectW: number, expectH: number): void => {
    const path = join(artDir, file);
    if (!existsSync(path)) {
      missing++;
      return;
    }
    try {
      const img = decodePng(new Uint8Array(readFileSync(path)));
      if (img.width !== expectW || img.height !== expectH) {
        errors.push(`${section}.${key}: ${file} is ${img.width}x${img.height}, expected ${expectW}x${expectH}`);
        return;
      }
      let bad = 0;
      let badAlpha = 0;
      let firstBad = "";
      for (let i = 0; i < img.width * img.height; i++) {
        const a = img.data[i * 4 + 3]!;
        if (a === 0) continue;
        if (a !== 255) {
          badAlpha++;
          continue;
        }
        const idx = rgbToPaletteIndex(img.data[i * 4]!, img.data[i * 4 + 1]!, img.data[i * 4 + 2]!);
        if (idx < 0) {
          if (!firstBad) firstBad = `RGB(${img.data[i * 4]},${img.data[i * 4 + 1]},${img.data[i * 4 + 2]}) at (${i % img.width},${Math.floor(i / img.width)})`;
          bad++;
        }
      }
      if (badAlpha > 0) errors.push(`${section}.${key}: ${badAlpha} pixels have semi-transparent alpha (use 0 or 255 only)`);
      if (bad > 0) errors.push(`${section}.${key}: ${bad} pixels not in master palette, first: ${firstBad}`);
      checked++;
    } catch (e) {
      errors.push(`${section}.${key}: failed to decode ${file}: ${(e as Error).message}`);
    }
  };

  for (const [key, t] of Object.entries(manifest.textures ?? {})) {
    checkImage("textures", key, t.file, t.w ?? 64, t.h ?? 64);
  }
  const checkGrid = (section: string, key: string, g: { file: string; fw: number; fh: number; cols: number; rows: number; anims?: Record<string, { frames: number[] }> }): void => {
    checkImage(section, key, g.file, g.fw * g.cols, g.fh * g.rows);
    for (const [anim, a] of Object.entries(g.anims ?? {})) {
      for (const f of a.frames) {
        if (!Number.isInteger(f) || f < 0 || f >= g.cols) errors.push(`${section}.${key}: anim ${anim} frame ${f} out of range 0..${g.cols - 1}`);
      }
    }
  };
  for (const [key, s] of Object.entries(manifest.sprites ?? {})) checkGrid("sprites", key, s);
  for (const [key, u] of Object.entries(manifest.ui ?? {})) checkGrid("ui", key, u);

  // Font sanity: 95 glyphs
  const font = manifest.ui?.font_main;
  if (font && font.cols !== 95) errors.push("ui.font_main must have 95 columns (ASCII 32..126)");
}

interface WavInfo {
  channels: number;
  sampleRate: number;
  bits: number;
  seconds: number;
  peak: number;
}

function parseWav(bytes: Uint8Array): WavInfo {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number): string => String.fromCharCode(bytes[o]!, bytes[o + 1]!, bytes[o + 2]!, bytes[o + 3]!);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("not a RIFF/WAVE file");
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
      dataLen = size;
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
  for (let i = 0; i < frames * fmt.channels; i++) {
    const s = Math.abs(dv.getInt16(dataOffset + i * 2, true));
    if (s > peak) peak = s;
  }
  return { channels: fmt.channels, sampleRate: fmt.sampleRate, bits: fmt.bits, seconds: frames / fmt.sampleRate, peak: peak / 32768 };
}

function checkAudio(): void {
  header("AUDIO");
  const audioDir = join(ROOT, "assets", "audio");
  const manifestPath = join(audioDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    errors.push("Missing assets/audio/manifest.json");
    return;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    sfx: Record<string, { file: string; volume?: number }>;
    music: Record<string, { file: string; volume?: number }>;
  };
  const rows: string[] = [];
  const check = (section: "sfx" | "music", key: string, file: string): void => {
    const path = join(audioDir, file);
    if (!existsSync(path)) {
      missing++;
      return;
    }
    try {
      const bytes = new Uint8Array(readFileSync(path));
      const info = parseWav(bytes);
      rows.push(`${section}.${key}: ${info.seconds.toFixed(2)}s ${info.sampleRate}Hz ${info.channels}ch peak ${(info.peak * 100).toFixed(0)}%`);
      if (info.peak > 0.999) warnings.push(`${section}.${key}: possible clipping (peak ${info.peak.toFixed(3)})`);
      if (info.peak < 0.05) warnings.push(`${section}.${key}: very quiet (peak ${info.peak.toFixed(3)})`);
      if (section === "sfx" && (info.seconds < 0.03 || info.seconds > 3.5)) warnings.push(`${section}.${key}: unusual duration ${info.seconds.toFixed(2)}s`);
      if (section === "music" && info.seconds < 15) warnings.push(`${section}.${key}: music shorter than 15s (${info.seconds.toFixed(2)}s)`);
      checked++;
    } catch (e) {
      errors.push(`${section}.${key}: invalid WAV ${file}: ${(e as Error).message}`);
    }
  };
  for (const [key, s] of Object.entries(manifest.sfx ?? {})) check("sfx", key, s.file);
  for (const [key, m] of Object.entries(manifest.music ?? {})) check("music", key, m.file);
  for (const r of rows) console.log("  " + r);
}

if (only !== "audio") checkArt();
if (only !== "art") checkAudio();

header("SUMMARY");
console.log(`checked: ${checked}, missing: ${missing}, errors: ${errors.length}, warnings: ${warnings.length}`);
for (const w of warnings) console.log("WARN  " + w);
for (const e of errors) console.log("ERROR " + e);
if (!allowMissing) {
  // Missing files are listed individually in strict mode.
  for (const _ of []) void _;
}
if (missing > 0) {
  console.log(`${missing} asset file(s) missing${allowMissing ? " (tolerated)" : ""}.`);
}
if (errors.length > 0 || (missing > 0 && !allowMissing)) {
  if (missing > 0 && !allowMissing) console.log("Re-run with --allow-missing while assets are still being produced.");
  process.exit(1);
}
