/**
 * figure.ts — mini 2.5D part renderer for enemy sprites.
 *
 * A figure is a list of ellipsoids and tapered capsules in model space:
 *   +X = screen right at yaw 0, +Y = up, +Z = toward the camera.
 * Each frame rotates all parts around Y by `yaw` (positive = the figure turns
 * toward the viewer's left, i.e. clockwise seen from above), sorts them back to
 * front, and rasterises them with a fixed upper-left-front view light.
 */
import { PixelCanvas, pi, TRANSPARENT } from "./pixel.ts";
import { RAMP } from "../../../src/engine/video/palette.ts";
import { clamp, ditherLevel, drawLimb, norm3, outlineSprite } from "./draw.ts";

export type V3 = readonly [number, number, number];

export interface EllPart {
  kind: "ell";
  c: V3;
  r: V3;
  ramp: number;
  lo: number;
  hi: number;
  bias?: number;
  dither?: boolean;
  /** Return a palette index to override the shaded colour, or undefined. Normal in view space (nx right, ny up, nz toward viewer). */
  detail?: (nx: number, ny: number, nz: number, px: number, py: number) => number | undefined;
}

export interface LimbPart {
  kind: "limb";
  a: V3;
  b: V3;
  ra: number;
  rb: number;
  ramp: number;
  lo: number;
  hi: number;
  bias?: number;
  dither?: boolean;
}

export type Part = EllPart | LimbPart;

export function ell(
  c: V3,
  r: V3,
  ramp: number,
  lo: number,
  hi: number,
  extra: Partial<Omit<EllPart, "kind" | "c" | "r" | "ramp" | "lo" | "hi">> = {},
): EllPart {
  return { kind: "ell", c, r, ramp, lo, hi, ...extra };
}

export function limb(
  a: V3,
  b: V3,
  ra: number,
  rb: number,
  ramp: number,
  lo: number,
  hi: number,
  extra: Partial<Omit<LimbPart, "kind" | "a" | "b" | "ra" | "rb" | "ramp" | "lo" | "hi">> = {},
): LimbPart {
  return { kind: "limb", a, b, ra, rb, ramp, lo, hi, ...extra };
}

/** Convenience: a 3-point jointed limb (shoulder → elbow → hand) as two capsules. */
export function chain(
  a: V3,
  b: V3,
  c: V3,
  r: readonly [number, number, number],
  ramp: number,
  lo: number,
  hi: number,
  extra: Partial<Omit<LimbPart, "kind" | "a" | "b" | "ra" | "rb" | "ramp" | "lo" | "hi">> = {},
): Part[] {
  return [limb(a, b, r[0], r[1], ramp, lo, hi, extra), limb(b, c, r[1], r[2], ramp, lo, hi, extra)];
}

export interface RenderOpts {
  yaw: number;
  cx?: number;
  groundY?: number;
  scale?: number;
  outline?: boolean | ((n: number) => number);
  light?: V3;
  /** Extra rotation of the whole figure around X (radians, positive = lean toward viewer / fall forward). */
  pitch?: number;
  /** Screen-space offset applied after projection. */
  dx?: number;
  dy?: number;
  /** Hook invoked on the frame canvas after all parts are drawn, before the outline pass. */
  after?: (cv: PixelCanvas) => void;
}

/** A screen-space weapon overlay drawn before (behind=true) or after the figure parts. */
export interface WeaponHook {
  behind: boolean;
  draw: (cv: PixelCanvas) => void;
}

/** Project a model-space point to screen space. Returns [sx, sy, depth]. */
export function projectPoint(
  p: V3,
  yaw: number,
  pitch: number,
  cx: number,
  groundY: number,
  scale: number,
): [number, number, number] {
  const r = rotatePoint(p, yaw, pitch);
  return [cx + r[0] * scale, groundY - r[1] * scale, r[2]];
}

/** Rotate a model-space point by yaw around Y (then optional pitch around X). */
export function rotatePoint(p: V3, yaw: number, pitch = 0): V3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  let x = p[0] * cy - p[2] * sy;
  let z = p[0] * sy + p[2] * cy;
  let y = p[1];
  if (pitch !== 0) {
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const y2 = y * cp - z * sp;
    const z2 = y * sp + z * cp;
    y = y2;
    z = z2;
  }
  return [x, y, z];
}

/** Render one figure frame to its own canvas. */
export function renderFigure(fw: number, fh: number, parts: Part[], opts: RenderOpts): PixelCanvas {
  const cv = new PixelCanvas(fw, fh, TRANSPARENT);
  const yaw = opts.yaw;
  const pitch = opts.pitch ?? 0;
  const scale = opts.scale ?? 1;
  const cx = (opts.cx ?? fw / 2) + (opts.dx ?? 0);
  const groundY = (opts.groundY ?? fh - 2) + (opts.dy ?? 0);
  const L = norm3((opts.light ?? [-0.45, 0.55, 0.7])[0], (opts.light ?? [-0.45, 0.55, 0.7])[1], (opts.light ?? [-0.45, 0.55, 0.7])[2]);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  interface Item {
    part: Part;
    z: number;
    idx: number;
  }
  const items: Item[] = parts.map((p, idx) => {
    let mz: number;
    if (p.kind === "ell") mz = rotatePoint(p.c, yaw, pitch)[2];
    else mz = (rotatePoint(p.a, yaw, pitch)[2] + rotatePoint(p.b, yaw, pitch)[2]) / 2;
    return { part: p, z: mz + (p.bias ?? 0), idx };
  });
  items.sort((u, v) => u.z - v.z || u.idx - v.idx);

  for (const it of items) {
    const p = it.part;
    if (p.kind === "ell") {
      const c = rotatePoint(p.c, yaw, pitch);
      const scx = cx + c[0] * scale;
      const scy = groundY - c[1] * scale;
      const rxS = Math.sqrt((p.r[0] * cosY) ** 2 + (p.r[2] * sinY) ** 2) * scale;
      const ryS = p.r[1] * scale;
      if (rxS < 0.3 || ryS < 0.3) continue;
      const x0 = Math.max(0, Math.floor(scx - rxS - 0.5));
      const x1 = Math.min(fw - 1, Math.ceil(scx + rxS + 0.5));
      const y0 = Math.max(0, Math.floor(scy - ryS - 0.5));
      const y1 = Math.min(fh - 1, Math.ceil(scy + ryS + 0.5));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5 - scx;
          const py = scy - (y + 0.5);
          const nx = px / rxS;
          const ny = py / ryS;
          const d2 = nx * nx + ny * ny;
          if (d2 > 1) continue;
          const nz = Math.sqrt(1 - d2);
          if (p.detail) {
            const ov = p.detail(nx, ny, nz, x, y);
            if (ov !== undefined && ov >= 0) {
              cv.set(x, y, ov);
              continue;
            }
          }
          const lam = nx * L[0] + ny * L[1] + nz * L[2];
          const t = clamp((lam + 0.35) / 1.3, 0, 1);
          const v = p.lo + t * (p.hi - p.lo);
          const s = p.dither ? ditherLevel(v, x, y) : Math.round(v);
          cv.set(x, y, pi(p.ramp, clamp(s, 0, 15)));
        }
      }
    } else {
      const a = rotatePoint(p.a, yaw, pitch);
      const b = rotatePoint(p.b, yaw, pitch);
      const ax = cx + a[0] * scale;
      const ay = groundY - a[1] * scale;
      const bx = cx + b[0] * scale;
      const by = groundY - b[1] * scale;
      drawLimb(cv, ax, ay, p.ra * scale, bx, by, p.rb * scale, p.ramp, p.lo, p.hi, {
        lx: L[0],
        ly: L[1],
        lz: L[2],
        dither: p.dither,
      });
    }
  }

  if (opts.after) opts.after(cv);
  if (opts.outline !== false) {
    const fn = typeof opts.outline === "function" ? opts.outline : (n: number) => pi(Math.floor(n / 16), 1);
    outlineSprite(cv, (n) => fn(n), false);
  }
  return cv;
}

/** Stamp frames into a grid sheet (row-major). */
export function sheetFromFrames(frames: PixelCanvas[], fw: number, fh: number, cols: number, rows: number): PixelCanvas {
  const out = new PixelCanvas(fw * cols, fh * rows, TRANSPARENT);
  frames.forEach((f, i) => {
    out.blit(f, (i % cols) * fw, Math.floor(i / cols) * fh);
  });
  return out;
}

/** Mix helper for joints: returns a point on the segment a→b at t, offset by d in x/y/z. */
export function mixV3(a: V3, b: V3, t: number, off: V3 = [0, 0, 0]): V3 {
  return [a[0] + (b[0] - a[0]) * t + off[0], a[1] + (b[1] - a[1]) * t + off[1], a[2] + (b[2] - a[2]) * t + off[2]];
}

export { RAMP };
