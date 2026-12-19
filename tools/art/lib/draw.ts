/**
 * Drawing + procedural helper library for the Mytherial Retro art generators.
 * Only uses the palette-indexed PixelCanvas from pixel.ts.
 */
import { PixelCanvas, pi, TRANSPARENT } from "./pixel.ts";
import { RAMP } from "../../../src/engine/video/palette.ts";
import { hash2 } from "./rng.ts";

export { RAMP, pi, TRANSPARENT };

export type Pt = readonly [number, number];

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smooth(t: number): number {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

export function shade(ramp: number, s: number): number {
  return pi(ramp, clamp(Math.round(s), 0, 15));
}

/** 4x4 Bayer threshold in [0, 1). */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function bayer(x: number, y: number): number {
  const xi = ((x % 4) + 4) % 4;
  const yi = ((y % 4) + 4) % 4;
  return (BAYER4[yi * 4 + xi]! + 0.5) / 16;
}

/** Quantise a float level to an integer by 4x4 ordered dithering. */
export function ditherLevel(v: number, x: number, y: number): number {
  return Math.floor(v + (bayer(x, y) - 0.5));
}

// ---------------------------------------------------------------------------
// Periodic noise (tiles seamlessly when u,v are tile coordinates in [0,1))
// ---------------------------------------------------------------------------

export function periodicValueNoise(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const p = Math.max(1, Math.round(period));
  const xa = ((x0 % p) + p) % p;
  const xb = (xa + 1) % p;
  const ya = ((y0 % p) + p) % p;
  const yb = (ya + 1) % p;
  const v00 = hash2(xa, ya, seed);
  const v10 = hash2(xb, ya, seed);
  const v01 = hash2(xa, yb, seed);
  const v11 = hash2(xb, yb, seed);
  return lerp(lerp(v00, v10, sx), lerp(v01, v11, sx), sy);
}

/** Tileable fbm over tile coords u,v in [0,1). Returns ~[0,1]. */
export function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicValueNoise(u * period, v * period, period, seed + o * 101);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// Polygon / shape rasterisation
// ---------------------------------------------------------------------------

/** Even-odd scanline polygon fill; colorAt(x,y) returns a palette index or -1 to skip. */
export function fillPoly(cv: PixelCanvas, pts: ReadonlyArray<Pt>, colorAt: (x: number, y: number) => number): void {
  const n = pts.length;
  if (n < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(cv.height - 1, Math.ceil(maxY));
  const xMin = Math.max(0, Math.floor(minX));
  const xMax = Math.min(cv.width - 1, Math.ceil(maxX));
  const xs: number[] = [];
  for (let y = y0; y <= y1; y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % n]!;
      const ay = a[1];
      const by = b[1];
      if (ay === by) continue;
      if (sy >= Math.min(ay, by) && sy < Math.max(ay, by)) {
        xs.push(a[0] + ((sy - ay) / (by - ay)) * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(xMin, Math.ceil(xs[k]! - 0.5));
      const xb = Math.min(xMax, Math.floor(xs[k + 1]! - 0.5));
      for (let x = xa; x <= xb; x++) {
        const c = colorAt(x, y);
        if (c >= 0) cv.set(x, y, c);
      }
    }
  }
}

export function fillPolySolid(cv: PixelCanvas, pts: ReadonlyArray<Pt>, color: number): void {
  fillPoly(cv, pts, () => color);
}

/** Filled ellipse with pixel-centre test. */
export function fillEllipseFn(
  cv: PixelCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  colorAt: (nx: number, ny: number, x: number, y: number) => number,
): void {
  if (rx <= 0 || ry <= 0) return;
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(cv.height - 1, Math.ceil(cy + ry));
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(cv.width - 1, Math.ceil(cx + rx));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d <= 1) {
        const c = colorAt(nx, ny, x, y);
        if (c >= 0) cv.set(x, y, c);
      }
    }
  }
}

/** Shaded ball/ellipse using a light from the top-left-front. */
export function fillSphere(
  cv: PixelCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ramp: number,
  lo: number,
  hi: number,
  opts: { dither?: boolean; lx?: number; ly?: number; lz?: number; noise?: number; seed?: number } = {},
): void {
  const L = norm3(opts.lx ?? -0.45, opts.ly ?? 0.55, opts.lz ?? 0.7);
  fillEllipseFn(cv, cx, cy, rx, ry, (nx, ny, x, y) => {
    const d2 = nx * nx + ny * ny;
    const nz = Math.sqrt(Math.max(0, 1 - d2));
    const lam = nx * L[0] + -ny * L[1] + nz * L[2];
    let t = clamp((lam + 0.35) / 1.25, 0, 1);
    let v = lo + t * (hi - lo);
    if (opts.noise) v += (hash2(x, y, opts.seed ?? 7) - 0.5) * opts.noise;
    const s = opts.dither ? ditherLevel(v, x, y) : Math.round(v);
    return pi(ramp, clamp(s, 0, 15));
  });
}

export function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** Thick line as a chain of discs (pixel-art brush). */
export function thickLine(cv: PixelCanvas, x0: number, y0: number, x1: number, y1: number, r: number, color: number): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillEllipseFn(cv, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, () => color);
  }
}

export interface SegInfo {
  t: number;
  d: number;
  off: number; // signed perpendicular offset in pixels (positive = to the "right" of A->B? see impl)
}

/** Closest-point info from point P to segment AB (2D). Perp vector = (-(by-ay), bx-ax)/len. */
export function segInfo(px: number, py: number, ax: number, ay: number, bx: number, by: number): SegInfo {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-6;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = clamp(t, 0, 1);
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  const len = Math.sqrt(len2);
  const nx = -dy / len;
  const ny = dx / len;
  const off = (px - cx) * nx + (py - cy) * ny;
  return { t, d: Math.hypot(px - cx, py - cy), off };
}

/**
 * Shaded tapered limb (capsule) between A and B with radii ra -> rb.
 * Lighting: cylinder normal across the limb + facing viewer.
 */
export function drawLimb(
  cv: PixelCanvas,
  ax: number,
  ay: number,
  ra: number,
  bx: number,
  by: number,
  rb: number,
  ramp: number,
  lo: number,
  hi: number,
  opts: { lx?: number; ly?: number; lz?: number; dither?: boolean; bias?: number } = {},
): void {
  const L = norm3(opts.lx ?? -0.45, opts.ly ?? 0.55, opts.lz ?? 0.7);
  const rmax = Math.max(ra, rb) + 1.5;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - rmax));
  const x1 = Math.min(cv.width - 1, Math.ceil(Math.max(ax, bx) + rmax));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by) - rmax));
  const y1 = Math.min(cv.height - 1, Math.ceil(Math.max(ay, by) + rmax));
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1e-6;
  // perpendicular in screen coords (y up): tangent = (dx, -dy)/len ; perp = (dy, dx)/len
  const tx = dx / len;
  const ty = -dy / len;
  const npx = -ty;
  const npy = tx;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const info = segInfo(px, py, ax, ay, bx, by);
      const r = ra + (rb - ra) * info.t;
      let nx: number;
      let ny: number;
      let nz: number;
      if (info.d <= r) {
        const u = info.off / r;
        nz = Math.sqrt(Math.max(0, 1 - u * u));
        nx = npx * u;
        ny = -npy * u;
      } else {
        continue;
      }
      const lam = nx * L[0] + ny * L[1] + nz * L[2];
      let t = clamp((lam + 0.35 + (opts.bias ?? 0)) / 1.25, 0, 1);
      let v = lo + t * (hi - lo);
      const s = opts.dither ? ditherLevel(v, x, y) : Math.round(v);
      cv.set(x, y, pi(ramp, clamp(s, 0, 15)));
    }
  }
}

// ---------------------------------------------------------------------------
// ASCII pixel-map sprites
// ---------------------------------------------------------------------------

export type Legend = Record<string, number>;

/** Draw an ASCII pixel map. '.' or ' ' = transparent / skip. Throws on unknown chars. */
export function drawAscii(cv: PixelCanvas, ox: number, oy: number, rows: ReadonlyArray<string>, legend: Legend): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]!;
      if (ch === "." || ch === " ") continue;
      const c = legend[ch];
      if (c === undefined) throw new Error(`drawAscii: unknown legend char '${ch}' at (${x},${y})`);
      if (c >= 0) cv.set(ox + x, oy + y, c);
    }
  }
}

/** ASCII map that must be rectangular (all rows same length) — returns parsed rows with validation. */
export function parseMap(rows: string[], w: number, h: number, name = "map"): string[] {
  if (rows.length !== h) throw new Error(`${name}: expected ${h} rows, got ${rows.length}`);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i]!.length !== w) throw new Error(`${name}: row ${i} has length ${rows[i]!.length}, expected ${w}`);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Outline pass
// ---------------------------------------------------------------------------

/**
 * Add a 1px outline around the opaque silhouette. The outline colour is derived
 * from the neighbouring opaque pixel via colorAt(neighbourColor).
 */
export function outlineSprite(cv: PixelCanvas, colorAt: (neighbour: number, x: number, y: number) => number | -1, diagonal = false): void {
  const w = cv.width;
  const h = cv.height;
  const src = cv.pixels.slice();
  const neigh = diagonal
    ? [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]
    : [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[y * w + x]! >= 0) continue;
      for (const [dx, dy] of neigh) {
        const nx = x + dx!;
        const ny = y + dy!;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nc = src[ny * w + nx]!;
        if (nc < 0) continue;
        const c = colorAt(nc, x, y);
        if (c >= 0) {
          cv.pixels[y * w + x] = c;
          break;
        }
      }
    }
  }
}

/** Outline colour helper: darkest shade of the neighbour's ramp (FX pixels map to a dark warm outline). */
export function darkOutline(neighbour: number, shade = 1): number {
  const ramp = Math.floor(neighbour / 16);
  if (ramp === 15) return pi(RAMP.RUST, 1);
  return pi(ramp, shade);
}

/** Stamp a rectangular grid of frames from a list of canvases (row-major). */
export function makeSheet(frames: PixelCanvas[], cols: number, fw: number, fh: number, rows = 1): PixelCanvas {
  const out = new PixelCanvas(fw * cols, fh * rows);
  for (let i = 0; i < frames.length; i++) {
    const fx = (i % cols) * fw;
    const fy = Math.floor(i / cols) * fh;
    out.blit(frames[i]!, fx, fy);
  }
  return out;
}

export function mirrorX(src: PixelCanvas): PixelCanvas {
  return src.crop(0, 0, src.width, src.height, true, false);
}

/** 2D rotation of a point around (cx, cy), angles in radians, screen coords (y down). */
export function rot2(x: number, y: number, cx: number, cy: number, ang: number): [number, number] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}
