/** Shared helpers for Node tests (read content straight from disk). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseMapText } from "../src/engine/map/compiler.ts";
import type { MapDef } from "../src/engine/map/types.ts";
import { DEFAULT_M1_TEXT } from "../src/game/m1text.ts";
import type { M1Text } from "../src/game/m1text.ts";
import { GameRuntime } from "../src/game/runtime.ts";
import { WORLD_FILES, parseWorldContent } from "../src/sim/contentFiles.ts";
import type { WorldContent } from "../src/sim/content.ts";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function readMapText(name = "ashen_crypt"): string {
  return fs.readFileSync(path.join(ROOT, "content", "maps", `${name}.map.txt`), "utf8");
}

export function loadMap(name = "ashen_crypt"): MapDef {
  return parseMapText(readMapText(name), name);
}

export function loadText(): M1Text {
  const raw = fs.readFileSync(path.join(ROOT, "content", "text", "m1.json"), "utf8");
  return { ...DEFAULT_M1_TEXT, ...(JSON.parse(raw) as Partial<M1Text>) };
}

export function readManifest<T = unknown>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")) as T;
}

export function makeRuntime(seed: number | string = "test-seed"): GameRuntime {
  return new GameRuntime(loadMap(), loadText(), seed);
}

export function cellCenter(cx: number, cy: number): { x: number; y: number } {
  return { x: (cx + 0.5) * 64, y: (cy + 0.5) * 64 };
}

/** Parse the complete M2 world content bundle from content/world/*.json. */
export function loadWorldContent(): WorldContent {
  const texts: Record<string, string> = {};
  for (const name of WORLD_FILES) {
    texts[name] = fs.readFileSync(path.join(ROOT, "content", "world", `${name}.json`), "utf8");
  }
  return parseWorldContent(texts);
}
