/**
 * gen-music.ts — renders the M1 music tracks listed in assets/audio/manifest.json.
 *
 *   node tools/audio/gen-music.ts                # render all tracks
 *   node tools/audio/gen-music.ts title combat   # render selected tracks
 *   node tools/audio/gen-music.ts --analyze      # also print musical analysis
 *
 * Each track module composes real note data on a beat grid and renders a
 * seamless loop (see lib/seq.ts + lib/dsp.ts).
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SR, linToDb } from "./lib/dsp.ts";
import { writeWavFile } from "./lib/wav.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const AUDIO_DIR = join(ROOT, "assets", "audio");
const MANIFEST = JSON.parse(readFileSync(join(AUDIO_DIR, "manifest.json"), "utf8")) as {
  sfx: Record<string, { file: string; volume?: number }>;
  music: Record<string, { file: string; volume?: number; loop?: boolean }>;
};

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

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const names = Object.keys(MANIFEST.music).filter((k) => only.length === 0 || only.includes(k));

let totalBytes = 0;
for (const name of names) {
  const entry = MANIFEST.music[name];
  if (!entry) {
    console.error(`Unknown music key "${name}"`);
    process.exit(1);
  }
  const t0 = Date.now();
  const mod = (await import(`./tracks/${name}.ts`)) as { render: () => TrackResult };
  const res = mod.render();
  const path = join(AUDIO_DIR, entry.file);
  mkdirSync(join(AUDIO_DIR, "music"), { recursive: true });
  const bytes = writeWavFile(path, res.samples, SR);
  totalBytes += bytes;
  const s = res.stats;
  console.log(`\n== music.${name} ==  (${entry.file})`);
  console.log(
    `  ${s.seconds.toFixed(3)} s  ${s.samples} samples  |  peak ${linToDb(Math.pow(10, s.peakDb / 20)).toFixed(1)} dB (${(Math.pow(10, s.peakDb / 20) * 100).toFixed(0)}%)  rms ${s.rmsDb.toFixed(1)} dB  crest ${s.crest.toFixed(1)}  |  pre-master peak ${s.prePeakDb.toFixed(1)} dB  |  loop edge jump ${s.loopEdgeJump.toFixed(4)}`,
  );
  const chans = Object.entries(s.perChannelRms)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${linToDb(v).toFixed(1)}dB`);
  console.log(`  stems: ${chans.join(", ")}`);
  if (res.info) for (const line of res.info) console.log(`  ${line}`);
  console.log(`  ${(bytes / 1024 / 1024).toFixed(2)} MB  (${Date.now() - t0} ms)`);
}
if (names.length > 1) console.log(`\nrendered ${names.length} tracks, ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
