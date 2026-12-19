/** Runtime image types (palette-indexed). */

export interface Texture {
  name: string;
  w: number;
  h: number;
  /** Palette indices (opaque). */
  pixels: Uint8Array;
}

export interface AnimDef {
  /** Column indices (frames) in the sheet. */
  frames: number[];
  fps: number;
  loop: boolean;
}

export interface SpriteSheet {
  name: string;
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  /** Palette indices; -1 = transparent. Row-major grid. */
  pixels: Int16Array;
  anims: Record<string, AnimDef>;
  worldW: number;
  worldH: number;
}

export interface UiSheet {
  name: string;
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  pixels: Int16Array;
  anims: Record<string, AnimDef>;
  firstChar?: number;
}

export interface ArtAtlas {
  textures: Map<string, Texture>;
  sprites: Map<string, SpriteSheet>;
  ui: Map<string, UiSheet>;
}

/** Resolve texture name for an animated texture base at time `t` (seconds). */
export function animatedTexName(base: string, t: number, frameMs = 160): string {
  return `${base}_${Math.floor(t / (frameMs / 1000)) % 4}`;
}

/** Pick the column frame for an animation at elapsed time `t` (seconds). Returns -1 if invalid. */
export function animFrame(anim: AnimDef, t: number): number {
  const n = anim.frames.length;
  if (n === 0) return 0;
  let idx = Math.floor(t * anim.fps);
  if (idx < 0) idx = 0;
  if (anim.loop) idx %= n;
  else idx = Math.min(idx, n - 1);
  return anim.frames[idx]!;
}
