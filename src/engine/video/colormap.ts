/**
 * Palette light colormaps ("moods").
 *
 * A colormap has 32 light levels (0 = fully lit, 31 = darkest/fog). For each
 * level and each of the 256 palette indices it stores the palette index to
 * display. Fullbright indices (240..255) always map to themselves.
 */

import { PALETTE_RGB, PALETTE_SIZE, FULLBRIGHT_START, RAMP_SIZE, RAMP } from "./palette.ts";

export const LIGHT_LEVELS = 32;
export const MAX_LEVEL = LIGHT_LEVELS - 1;

export interface MoodDef {
  /** Colour the world fades into at max darkness / distance fog. */
  fog: [number, number, number];
  /** Multiplicative tint applied before fog blending (1,1,1 = none). */
  tint: [number, number, number];
  /** Extra light levels added per 1000 world units of distance (fog density). */
  fogRate: number;
  /** How quickly the level ramps into fog (0..1.2). */
  fogPower: number;
}

export const MOODS: Record<string, MoodDef> = {
  crypt: { fog: [6, 6, 12], tint: [1.0, 0.97, 1.04], fogRate: 13, fogPower: 0.95 },
  moss: { fog: [6, 12, 10], tint: [0.96, 1.02, 0.98], fogRate: 15, fogPower: 0.95 },
  iron: { fog: [10, 8, 8], tint: [1.04, 0.99, 0.95], fogRate: 12, fogPower: 0.9 },
  ember: { fog: [16, 7, 3], tint: [1.06, 0.98, 0.93], fogRate: 12, fogPower: 0.9 },
  cave: { fog: [5, 5, 8], tint: [0.99, 0.99, 1.0], fogRate: 16, fogPower: 1.0 },
  day: { fog: [128, 160, 200], tint: [1.0, 1.0, 1.0], fogRate: 3, fogPower: 1.0 },
  night: { fog: [6, 8, 20], tint: [0.85, 0.9, 1.1], fogRate: 8, fogPower: 1.0 },
  dusk: { fog: [62, 42, 50], tint: [1.05, 0.92, 0.88], fogRate: 8, fogPower: 1.0 },
  rain: { fog: [52, 62, 78], tint: [0.86, 0.92, 1.0], fogRate: 16, fogPower: 0.95 },
  fog: { fog: [132, 138, 144], tint: [0.95, 0.97, 1.0], fogRate: 30, fogPower: 0.82 },
  snow: { fog: [150, 164, 186], tint: [0.96, 0.99, 1.05], fogRate: 13, fogPower: 0.95 },
  snow_night: { fog: [22, 30, 50], tint: [0.8, 0.88, 1.08], fogRate: 15, fogPower: 0.95 },
};

function nearestLit(r: number, g: number, b: number): number {
  let best = 0;
  let bestD = Infinity;
  // Only lit ramps (0..239) are valid targets for darkened colours.
  for (let i = 0; i < FULLBRIGHT_START; i++) {
    const dr = PALETTE_RGB[i * 3]! - r;
    const dg = PALETTE_RGB[i * 3 + 1]! - g;
    const db = PALETTE_RGB[i * 3 + 2]! - b;
    // Perceptual-ish weights.
    const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

const cache = new Map<string, Uint8Array>();

/** Build (or fetch cached) colormap table: LIGHT_LEVELS * 256 bytes. */
export function getColormap(moodName: string): Uint8Array {
  const cached = cache.get(moodName);
  if (cached) return cached;
  const mood = MOODS[moodName] ?? MOODS.crypt!;
  const cm = new Uint8Array(LIGHT_LEVELS * PALETTE_SIZE);

  // Level 0: identity for every colour.
  for (let i = 0; i < PALETTE_SIZE; i++) cm[i] = i;

  const [fr, fg, fb] = mood.fog;
  const [tr, tg, tb] = mood.tint;
  for (let l = 1; l < LIGHT_LEVELS; l++) {
    const t = Math.min(1, Math.pow(l / MAX_LEVEL, mood.fogPower)) * 0.96;
    const base = l * PALETTE_SIZE;
    for (let i = 0; i < FULLBRIGHT_START; i++) {
      const r = PALETTE_RGB[i * 3]! * tr;
      const g = PALETTE_RGB[i * 3 + 1]! * tg;
      const b = PALETTE_RGB[i * 3 + 2]! * tb;
      const nr = r + (fr - r) * t;
      const ng = g + (fg - g) * t;
      const nb = b + (fb - b) * t;
      cm[base + i] = nearestLit(nr, ng, nb);
    }
    for (let i = FULLBRIGHT_START; i < PALETTE_SIZE; i++) cm[base + i] = i;
  }
  cache.set(moodName, cm);
  return cm;
}

/** Convert a 0..1 sector light value to a base colormap level (0..31). */
export function lightToLevel(light: number): number {
  return (1 - Math.max(0, Math.min(1, light))) * MAX_LEVEL;
}

/** Extra colormap levels contributed by distance (world units) for a mood. */
export function fogLevels(moodName: string, distWorld: number): number {
  const mood = MOODS[moodName] ?? MOODS.crypt!;
  return (distWorld / 1000) * mood.fogRate;
}

/** The palette index a fully fogged pixel becomes under a mood (for clearing). */
export function fogColorIndex(moodName: string): number {
  const cm = getColormap(moodName);
  return cm[MAX_LEVEL * PALETTE_SIZE + 0]!;
}

// ---------------------------------------------------------------------------
// Screen-flash colormaps (pain red, pickup gold, etc.)
// ---------------------------------------------------------------------------

const flashCache = new Map<string, Uint8Array>();

function buildFlash(name: string): Uint8Array {
  const cm = new Uint8Array(PALETTE_SIZE);
  for (let i = 0; i < PALETTE_SIZE; i++) {
    if (i >= FULLBRIGHT_START) {
      cm[i] = i;
      continue;
    }
    const ramp = Math.floor(i / RAMP_SIZE);
    const shade = i % RAMP_SIZE;
    if (name === "pain") {
      // Push everything toward the RED ramp, keeping brightness roughly.
      const target = RAMP.RED * RAMP_SIZE + Math.min(15, Math.max(1, shade + 1));
      cm[i] = ramp === RAMP.RED ? i : target;
    } else if (name === "gold") {
      const target = RAMP.GOLD * RAMP_SIZE + Math.min(15, Math.max(2, shade + 2));
      cm[i] = ramp === RAMP.GOLD ? i : target;
    } else if (name === "heal") {
      const target = RAMP.GREEN * RAMP_SIZE + Math.min(15, Math.max(2, shade + 3));
      cm[i] = target;
    } else if (name === "red30") {
      cm[i] = ramp === RAMP.RED ? i : RAMP.RUST * RAMP_SIZE + Math.min(15, shade);
    } else {
      cm[i] = i;
    }
  }
  return cm;
}

export function getFlashColormap(name: "pain" | "gold" | "heal" | "red30"): Uint8Array {
  let cm = flashCache.get(name);
  if (!cm) {
    cm = buildFlash(name);
    flashCache.set(name, cm);
  }
  return cm;
}
