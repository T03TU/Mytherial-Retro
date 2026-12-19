/**
 * weapons2d.ts — 2D screen-space helpers for blades, hafts and glows drawn on top of
 * (or behind) rendered figures before the outline pass.
 */
import { PixelCanvas, pi } from "./pixel.ts";
import { clamp } from "./draw.ts";
import { hash2 } from "./rng.ts";

export interface BladeOpts {
  /** Seed for edge notches (0 = clean edge). */
  notchSeed?: number;
  /** Fraction of edge pixels nibbled (0..1). */
  notchRate?: number;
  /** Override colour callback (t along blade, un across [-1,1]) -> palette index or -1. */
  colorAt?: (t: number, un: number, x: number, y: number) => number;
  /** Starting t (0..1) where the blade begins (for partial draws). */
  t0?: number;
  t1?: number;
}

/**
 * Tapered diamond-section blade from (ax,ay) to (bx,by), half-widths w0 -> w1.
 * Shading has a bright ridge slightly toward the upper-left and darker edges.
 */
export function drawBlade2D(
  cv: PixelCanvas,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  w0: number,
  w1: number,
  ramp: number,
  lo: number,
  hi: number,
  opts: BladeOpts = {},
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-6;
  const len = Math.sqrt(len2);
  const t0 = opts.t0 ?? 0;
  const t1 = opts.t1 ?? 1;
  const minX = Math.max(0, Math.floor(Math.min(ax, bx) - Math.max(w0, w1) - 1));
  const maxX = Math.min(cv.width - 1, Math.ceil(Math.max(ax, bx) + Math.max(w0, w1) + 1));
  const minY = Math.max(0, Math.floor(Math.min(ay, by) - Math.max(w0, w1) - 1));
  const maxY = Math.min(cv.height - 1, Math.ceil(Math.max(ay, by) + Math.max(w0, w1) + 1));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5 - ax;
      const py = y + 0.5 - ay;
      const t = (px * dx + py * dy) / len2;
      if (t < t0 || t > t1) continue;
      const half = w0 + (w1 - w0) * t;
      const u = (px * -dy + py * dx) / len;
      if (Math.abs(u) > half) continue;
      const un = u / (half || 1);
      if (opts.colorAt) {
        const c = opts.colorAt(t, un, x, y);
        if (c >= 0) cv.set(x, y, c);
        continue;
      }
      const seed = opts.notchSeed ?? 0;
      if (seed && opts.notchRate && Math.abs(un) > 0.45) {
        const along = Math.floor(t * len * 0.9);
        if (hash2(along, 3, seed) < opts.notchRate) continue;
      }
      let v = hi - Math.pow(Math.abs(un + 0.22), 1.25) * (hi - lo);
      if (Math.abs(un) > 0.82) v -= 1.4;
      cv.set(x, y, pi(ramp, clamp(Math.round(v), 0, 15)));
    }
  }
}

/** Round tapered rod (haft, staff, bone) from (ax,ay) to (bx,by), radii ra -> rb. */
export function drawRod2D(
  cv: PixelCanvas,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  ra: number,
  rb: number,
  ramp: number,
  lo: number,
  hi: number,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-6;
  const len = Math.sqrt(len2);
  const rmax = Math.max(ra, rb) + 1;
  const minX = Math.max(0, Math.floor(Math.min(ax, bx) - rmax));
  const maxX = Math.min(cv.width - 1, Math.ceil(Math.max(ax, bx) + rmax));
  const minY = Math.max(0, Math.floor(Math.min(ay, by) - rmax));
  const maxY = Math.min(cv.height - 1, Math.ceil(Math.max(ay, by) + rmax));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5 - ax;
      const py = y + 0.5 - ay;
      let t = (px * dx + py * dy) / len2;
      t = clamp(t, 0, 1);
      const cx = ax + dx * t;
      const cy = ay + dy * t;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const r = ra + (rb - ra) * t;
      if (d > r) continue;
      const u = (px * -dy + py * dx) / len;
      const un = clamp(u / (r || 1), -1, 1);
      // cylinder shading: light from upper-left
      const nz = Math.sqrt(Math.max(0, 1 - un * un));
      const lam = -0.45 * un + 0.7 * nz;
      const k = clamp((lam + 0.35) / 1.2, 0, 1);
      cv.set(x, y, pi(ramp, clamp(Math.round(lo + k * (hi - lo)), 0, 15)));
    }
  }
}

/** Fill a screen-space disc with a radial ramp (fx = true uses the FX ramp directly). */
export function drawGlowDisc(
  cv: PixelCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ramp: number,
  lo: number,
  hi: number,
  power = 0.8,
): void {
  for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(cv.height - 1, Math.ceil(cy + ry)); y++) {
    for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(cv.width - 1, Math.ceil(cx + rx)); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d = Math.sqrt(nx * nx + ny * ny);
      if (d > 1) continue;
      const k = Math.pow(1 - d, power);
      cv.set(x, y, pi(ramp, clamp(Math.round(lo + k * (hi - lo)), 0, 15)));
    }
  }
}
