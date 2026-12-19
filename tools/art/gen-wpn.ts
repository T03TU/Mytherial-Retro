/**
 * gen-wpn.ts — first-person weapon view overlays into assets/art/ui/.
 *   wpn_sword (128x120, 4 cols), wpn_axe (136x128, 4 cols), wpn_bow (128x132, 3 cols),
 *   wpn_spell_fire (96x88, 3 cols), wpn_spell_heal (96x88, 3 cols)
 * Column 0 = idle; columns 1.. = attack frames. Drawn centred horizontally with the
 * bottom edge at the bottom of the 168px view.
 */
import { join } from "node:path";
import { PixelCanvas, pi, TRANSPARENT } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { bayer, clamp, darkOutline, drawLimb, fillPoly, fillSphere, outlineSprite } from "./lib/draw.ts";
import { drawBlade2D, drawRod2D } from "./lib/weapons2d.ts";
import { hash2 } from "./lib/rng.ts";

const OUT = join(import.meta.dirname, "..", "..", "assets", "art", "ui");
const TAU = Math.PI * 2;
const FX = RAMP.FX;
const GR = RAMP.GREY;
const GOLD = RAMP.GOLD;
const BROWN = RAMP.BROWN;
const RUST = RAMP.RUST;
const SKIN = RAMP.SKIN;
const SAND = RAMP.SAND;
const RED = RAMP.RED;

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function saveSheet(frames: PixelCanvas[], fw: number, fh: number, name: string): void {
  const out = new PixelCanvas(fw * frames.length, fh, TRANSPARENT);
  frames.forEach((f, i) => out.blit(f, i * fw, 0));
  const v = out.validate();
  if (!v.ok) throw new Error(`${name}: ${v.errors.join("; ")}`);
  out.savePng(join(OUT, `${name}.png`));
  console.log(`  ui/${name}.png (${out.width}x${out.height}, ${frames.length} cols)`);
}

function norm2(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

function capsule(cv: PixelCanvas, ax: number, ay: number, ra: number, bx: number, by: number, rb: number, ramp: number, lo: number, hi: number, bias = 0): void {
  drawLimb(cv, ax, ay, ra, bx, by, rb, ramp, lo, hi, { bias });
}

function ball(cv: PixelCanvas, cx: number, cy: number, rx: number, ry: number, ramp: number, lo: number, hi: number): void {
  fillSphere(cv, cx, cy, rx, ry, ramp, lo, hi);
}

/** Dark underlay + shaded capsule, giving every part a built-in outline. */
function partCap(cv: PixelCanvas, ax: number, ay: number, ra: number, bx: number, by: number, rb: number, ramp: number, lo: number, hi: number, bias = 0, dark = 1.7): void {
  drawLimb(cv, ax, ay, ra + dark, bx, by, rb + dark, ramp, 0, 1, { bias: bias - 3 });
  drawLimb(cv, ax, ay, ra, bx, by, rb, ramp, lo, hi, { bias });
}

function partBall(cv: PixelCanvas, cx: number, cy: number, rx: number, ry: number, ramp: number, lo: number, hi: number, bias = 0, dark = 1.6): void {
  fillSphere(cv, cx, cy, rx + dark, ry + dark, ramp, 0, 1);
  fillSphere(cv, cx, cy, rx, ry, ramp, lo, hi);
}

/** Dithered translucent sweep arc. Angles are screen-space radians; signed sweep a0 -> a1. */
function slashArc(
  cv: PixelCanvas,
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  a0: number,
  a1: number,
  strength: number,
  hi: number,
  lo = 6,
  seed = 1,
  ramp: number = GR,
): void {
  const sweep = a1 - a0;
  const sign = sweep >= 0 ? 1 : -1;
  const rMid = (rIn + rOut) / 2;
  const rMin = Math.min(rIn, rOut) - 1;
  const rMax = Math.max(rIn, rOut) + 1.5;
  const x0 = Math.max(0, Math.floor(cx - rMax));
  const x1 = Math.min(cv.width - 1, Math.ceil(cx + rMax));
  const y0 = Math.max(0, Math.floor(cy - rMax));
  const y1 = Math.min(cv.height - 1, Math.ceil(cy + rMax));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      if (r < rMin || r > rMax) continue;
      let d = Math.atan2(dy, dx) - a0;
      if (sign > 0) d = ((d % TAU) + TAU) % TAU;
      else d = -((((-d % TAU) + TAU) % TAU));
      const t = d / sweep;
      if (t < 0 || t > 1) continue;
      const env = Math.pow(Math.sin(Math.PI * t), 0.62);
      const ri = rMid + (rIn - rMid) * env;
      const ro = rMid + (rOut - rMid) * env;
      if (ro - ri < 0.5 || r < ri || r > ro) continue;
      const u = (r - ri) / (ro - ri);
      const prof = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.9) * env;
      const streak = 0.8 + 0.2 * Math.sin((r - rMid) * 0.95 + t * 21 + seed * 1.7);
      const p = prof * strength * (0.86 + 0.14 * streak);
      if (p <= 0.03) continue;
      if (bayer(x + seed * 5, y + seed * 3) > p * 1.05) continue;
      const v = lo + (hi - lo) * clamp(prof * streak * 1.2, 0, 1);
      cv.set(x, y, pi(ramp, clamp(Math.round(v), 0, 15)));
    }
  }
}

/** Soft dithered radial glow (draw directly onto the frame). */
function softGlow(cv: PixelCanvas, cx: number, cy: number, rx: number, ry: number, ramp: number, strength: number, lo: number, hi: number, power = 1.5): void {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(cv.width - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(cv.height - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = Math.hypot(dx, dy);
      if (d >= 1) continue;
      const fall = Math.pow(1 - d, power);
      const p = fall * strength;
      if (bayer(x + 1, y + 2) > p) continue;
      const v = lo + (hi - lo) * clamp(fall * 1.15, 0, 1);
      cv.set(x, y, pi(ramp, clamp(Math.round(v), 0, 15)));
    }
  }
}

/** 4-point star sparkle. */
function spark4(cv: PixelCanvas, x: number, y: number, size: number, ramp: number, body = 12, coreRamp: number = FX, core = 14): void {
  for (let k = -size; k <= size; k++) {
    const v = body - Math.abs(k) * 2.2;
    if (v < 3) continue;
    const c = pi(ramp, clamp(Math.round(v), 1, 15));
    if (cv.inBounds(x + k, y)) cv.set(x + k, y, c);
    if (cv.inBounds(x, y + k)) cv.set(x, y + k, c);
  }
  if (size >= 2) {
    const d = size - 1;
    for (const [dx, dy] of [
      [-d, -d],
      [d, -d],
      [-d, d],
      [d, d],
    ] as Array<[number, number]>) {
      if (cv.inBounds(x + dx, y + dy)) cv.set(x + dx, y + dy, pi(ramp, 6));
    }
  }
  if (cv.inBounds(x, y)) cv.set(x, y, pi(coreRamp, core));
}

/** Golden cross with an arcane core, for healing magic. */
function plusSign(cv: PixelCanvas, cx: number, cy: number, arm: number, t: number, core = 13): void {
  const cx0 = Math.round(cx);
  const cy0 = Math.round(cy);
  for (let dy = -arm; dy <= arm; dy++) {
    for (let dx = -arm; dx <= arm; dx++) {
      const onV = Math.abs(dx) <= t;
      const onH = Math.abs(dy) <= t;
      if (!onV && !onH) continue;
      const px = cx0 + dx;
      const py = cy0 + dy;
      if (!cv.inBounds(px, py)) continue;
      let c: number;
      if (Math.abs(dx) <= Math.max(0, t - 1) && Math.abs(dy) <= Math.abs(arm - Math.max(0, t - 1))) {
        // vertical core column
        c = pi(FX, clamp(dy >= 0 ? core - Math.round(dy * 0.35) : core + 1, 9, 15));
      } else if (Math.abs(dy) <= t - 1) {
        c = pi(FX, clamp(core - Math.round(Math.abs(dx) * 0.4), 9, 15));
      } else if (Math.abs(dx) === 0 && onV) {
        c = pi(FX, core);
      } else if (Math.abs(dy) === 0 && onH) {
        c = pi(FX, clamp(core - 1, 9, 15));
      } else if (onV) {
        c = pi(GOLD, Math.abs(dy) >= arm - 1 ? 6 : dy < 0 ? 13 : 9);
      } else {
        c = pi(GOLD, Math.abs(dx) >= arm - 1 ? 6 : dx < 0 ? 12 : 8);
      }
      cv.set(px, py, c);
    }
  }
}

/** Flame teardrop painter (FX fire ramp 240..247). */
function paintFlame(cv: PixelCanvas, cx0: number, topY: number, botY: number, halfW: number, phase: number, seed: number, swayAmp = 1): void {
  const H = botY - topY;
  for (let y = Math.max(0, Math.floor(topY) - 2); y <= Math.min(cv.height - 1, Math.ceil(botY)); y++) {
    const t = clamp((y + 0.5 - topY) / H, 0, 1);
    if (t <= 0) continue;
    const sway = Math.sin(phase * 1.3 + seed) * swayAmp;
    const bend = sway * Math.pow(1 - t, 1.45) * halfW * 0.5;
    const cx = cx0 + bend + Math.sin(t * 6.5 + phase * 1.7 + seed * 2) * 0.7 * (1 - 0.55 * t);
    const lick = 1 + 0.17 * Math.sin(t * 12 + phase * 2.1 + seed) + 0.1 * Math.sin(t * 23 - phase * 1.6 + seed * 3);
    let hw = halfW * Math.pow(t, 0.8) * lick * (1 - 0.16 * t);
    if (t > 0.86) hw *= Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2) * 0.94 + 0.06);
    const x0 = Math.max(0, Math.floor(cx - hw - 1));
    const x1 = Math.min(cv.width - 1, Math.ceil(cx + hw + 1));
    for (let x = x0; x <= x1; x++) {
      const dx = Math.abs(x + 0.5 - cx) / (hw || 0.001);
      if (dx > 1) continue;
      const radial = 1 - Math.pow(dx, 1.5);
      let heat = radial * (0.52 + 0.55 * t) + 0.07 * Math.sin(t * 16 + x * 1.3 + phase * 2.2 + seed);
      heat += (bayer(x, y) - 0.5) * 0.14;
      if (t < 0.14) heat -= 0.16;
      if (heat < 0.11) continue;
      const shade = clamp(Math.round(1 + heat * 6.5), 1, 7);
      cv.set(x, y, pi(FX, shade));
    }
  }
}

// ---------------------------------------------------------------------------
// Gloved hand + bracer (screen-space first-person arm)
// ---------------------------------------------------------------------------

interface GloveOpts {
  /** Grip centre. */
  gx: number;
  gy: number;
  /** Unit vector along the grip toward the weapon head. */
  ux: number;
  uy: number;
  /** Unit vector across the fingers (knuckles = -f, fingertips = +f). */
  fx: number;
  fy: number;
  /** Unit vector from wrist toward the elbow (off-canvas). */
  armX: number;
  armY: number;
  armLen?: number;
  wristDist?: number;
  gap?: number;
  fingerLen?: number;
  backW?: number;
  scale?: number;
  plate?: boolean;
  cuffTrim?: boolean;
  /** Draw fingers only (no palm/bracer) for a second/off hand. */
  fingersOnly?: boolean;
}

function drawGlove(cv: PixelCanvas, o: GloveOpts): void {
  const sc = o.scale ?? 1;
  const ux = o.ux;
  const uy = o.uy;
  const fx = o.fx;
  const fy = o.fy;
  const gap = (o.gap ?? 6.2) * sc;
  const backW = (o.backW ?? 8.6) * sc;
  const fLen = (o.fingerLen ?? 9.2) * sc;
  const wristDist = (o.wristDist ?? 16.5) * sc;
  const armLen = o.armLen ?? 70;
  const dk = 1.7 * sc;

  // wrist point
  const wx = o.gx - ux * wristDist - fx * backW * 0.52;
  const wy = o.gy - uy * wristDist - fy * backW * 0.52;
  const ax = wx + o.armX * armLen;
  const ay = wy + o.armY * armLen;

  if (!o.fingersOnly) {
    // ---- bracer / forearm ------------------------------------------------
    partCap(cv, wx, wy, 9.6 * sc, ax, ay, 12.2 * sc, BROWN, 2, 8, 0.2, dk * 1.05);
    // leather strap grooves
    const pvx = -o.armY;
    const pvy = o.armX;
    for (let k = 1; k <= 3; k++) {
      const t = 0.16 * k + 0.08;
      const cxp = wx + (ax - wx) * t;
      const cyp = wy + (ay - wy) * t;
      const rr = (9.6 + (12.2 - 9.6) * t) * sc;
      capsule(cv, cxp - pvx * rr, cyp - pvy * rr, 1.2 * sc, cxp + pvx * rr, cyp + pvy * rr, 1.2 * sc, RUST, 1, 3, -0.5);
    }
    // iron splint plate along the back of the forearm
    if (o.plate) {
      const px = wx + o.armX * 5 - fx * 4.2 * sc;
      const py = wy + o.armY * 5 - fy * 4.2 * sc;
      const qx = wx + o.armX * (armLen * 0.78) - fx * 5.4 * sc;
      const qy = wy + o.armY * (armLen * 0.78) - fy * 5.4 * sc;
      partCap(cv, px, py, 6.4 * sc, qx, qy, 7.8 * sc, GR, 2, 11, 0.6, 1.4 * sc);
      // rivets
      for (const tt of [0.18, 0.5, 0.8]) {
        const rx = Math.round(px + (qx - px) * tt);
        const ry = Math.round(py + (qy - py) * tt);
        if (cv.inBounds(rx, ry)) cv.set(rx, ry, pi(GR, 14));
      }
      // highlight stripe
      capsule(cv, px + o.armX * 3, py + o.armY * 3, 1.6 * sc, qx, qy, 2.0 * sc, GR, 9, 13, 0.6);
    }
    // gold / iron cuff band at the wrist
    if (o.cuffTrim !== false) {
      const cr = 10.6 * sc;
      partCap(cv, wx - pvx * cr, wy - pvy * cr, 2.6 * sc, wx + pvx * cr, wy + pvy * cr, 2.6 * sc, GOLD, 3, 12, 0.8, 1.3 * sc);
    }

    // ---- back of the hand --------------------------------------------------
    const kx = o.gx - fx * backW - ux * gap * 1.5;
    const ky = o.gy - fy * backW - uy * gap * 1.5;
    partCap(cv, wx, wy, 9.8 * sc, kx, ky, 9.6 * sc, BROWN, 2, 9, 0.1, dk);
    // leather highlight on the back of the hand
    capsule(cv, wx - ux * 2 * sc - fx * 2 * sc, wy - uy * 2 * sc - fy * 2 * sc, 3.6 * sc, kx - ux * 2 * sc, ky - uy * 2 * sc, 3.0 * sc, BROWN, 8, 12, 1.5);
  }

  // ---- fingers (pinky first, index on top) --------------------------------
  for (let k = 3; k >= 0; k--) {
    const off = (1.5 - k) * gap;
    // knuckle point and tip point
    const kxx = o.gx + ux * off - fx * backW;
    const kyy = o.gy + uy * off - fy * backW;
    const curl = (1.4 - (k === 0 ? 0.3 : 0)) * sc;
    const mx = o.gx + ux * (off + 0.5 * sc) + fx * (1.2 * sc);
    const my = o.gy + uy * (off + 0.5 * sc) + fy * (1.2 * sc);
    const tx = o.gx + ux * (off + curl) + fx * fLen;
    const ty = o.gy + uy * (off + curl) + fy * fLen;
    partCap(cv, kxx, kyy, 3.9 * sc, mx, my, 3.7 * sc, BROWN, 3, 12, 0.9, 1.5 * sc);
    partCap(cv, mx, my, 3.5 * sc, tx, ty, 2.5 * sc, BROWN, 2, 11, 0.7, 1.5 * sc);
    // knuckle cap catches light
    partBall(cv, kxx, kyy, 3.2 * sc, 3.2 * sc, BROWN, 5, 13, 1.6, 1.3 * sc);
    // tiny highlight on the finger ridge
    if (cv.inBounds(Math.round(mx - fx * 1), Math.round(my - fy * 1))) cv.set(Math.round(mx - fx * 1), Math.round(my - fy * 1), pi(BROWN, 13));
  }

  // ---- thumb ----------------------------------------------------------------
  const t0x = o.gx + ux * gap * 2.3 - fx * backW * 0.62;
  const t0y = o.gy + uy * gap * 2.3 - fy * backW * 0.62;
  const t1x = o.gx + ux * gap * 3.5 + fx * (1.4 * sc);
  const t1y = o.gy + uy * gap * 3.5 + fy * (1.4 * sc);
  const tmx = (t0x + t1x) / 2 + ux * 2.6 * sc;
  const tmy = (t0y + t1y) / 2 + uy * 2.6 * sc;
  partCap(cv, t0x, t0y, 4.1 * sc, tmx, tmy, 3.5 * sc, BROWN, 3, 12, 1.1, 1.5 * sc);
  partCap(cv, tmx, tmy, 3.4 * sc, t1x, t1y, 2.6 * sc, BROWN, 3, 12, 1.1, 1.5 * sc);
  partBall(cv, tmx, tmy, 3.3 * sc, 3.3 * sc, BROWN, 5, 13, 1.8, 1.4 * sc);
}

// ---------------------------------------------------------------------------
// Sword + steel helper
// ---------------------------------------------------------------------------

interface BladeOpts {
  fuller?: boolean;
  seed?: number;
  notch?: number;
}

function steelBlade(cv: PixelCanvas, ax: number, ay: number, bx: number, by: number, w0: number, w1: number, opts: BladeOpts = {}): void {
  const seed = opts.seed ?? 0;
  drawBlade2D(cv, ax, ay, bx, by, w0, w1, GR, 4, 14, {
    notchSeed: seed,
    notchRate: opts.notch ?? 0,
    colorAt: (t, un, x, y) => {
      const au = Math.abs(un);
      if (au > 0.84) return pi(GR, t > 0.78 ? 15 : t < 0.06 ? 9 : 13);
      if (au > 0.7) return pi(GR, 6);
      // fuller groove down the middle
      if (opts.fuller && au < 0.2 && t > 0.05 && t < 0.8) {
        const g = 5.2 + Math.sin(t * 34) * 0.8;
        return pi(GR, clamp(Math.round(g), 2, 8));
      }
      let v = 12.8 - Math.pow(Math.abs(un + 0.34), 1.18) * 10.1;
      if (un > 0.25) v -= (un - 0.25) * 3.2;
      if (t > 0.88) v += (t - 0.88) * 22;
      if (t < 0.05) v -= 2.4;
      if (hash2(x >> 1, y >> 1, 11 + seed) > 0.972) v += 3.2;
      return pi(GR, clamp(Math.round(v), 2, 15));
    },
  });
}

function glintStar(cv: PixelCanvas, x: number, y: number, size: number, ramp: number = GR): void {
  for (let k = -size; k <= size; k++) {
    const v = 15 - Math.abs(k) * 3;
    if (v < 5) continue;
    if (cv.inBounds(x + k, y)) cv.set(x + k, y, pi(ramp, v));
    if (cv.inBounds(x, y + k)) cv.set(x, y, pi(ramp, v));
  }
  if (cv.inBounds(x, y)) cv.set(x, y, pi(RAMP.SAND, 15));
}

interface SwordPose {
  guardX: number;
  guardY: number;
  tipX: number;
  tipY: number;
  /** Finger direction sign along the crossguard normal (+1 or -1). */
  fingerSign: number;
  armX: number;
  armY: number;
  wristDist?: number;
  bladeLenScale?: number;
}

function drawSword(cv: PixelCanvas, pose: SwordPose): void {
  const [dx, dy] = norm2(pose.tipX - pose.guardX, pose.tipY - pose.guardY);
  const nx = -dy;
  const ny = dx;
  const gx = pose.guardX;
  const gy = pose.guardY;
  // blade starts just past the guard
  const bladeLen = 82;
  const bx = gx + dx * 2.5;
  const by = gy + dy * 2.5;
  const tx = gx + dx * (bladeLen + 2.5);
  const ty = gy + dy * (bladeLen + 2.5);
  // ---- blade
  steelBlade(cv, bx, by, tx, ty, 5.2, 1.25, { fuller: true, seed: 3, notch: 0.035 });
  // bright edge glint line near the upper third
  for (let i = 0; i < 10; i++) {
    const t = 0.16 + i * 0.045;
    const px = Math.round(gx + dx * (2.5 + bladeLen * t) + nx * 4.1);
    const py = Math.round(gy + dy * (2.5 + bladeLen * t) + ny * 4.1);
    if (cv.inBounds(px, py)) cv.set(px, py, pi(GR, i < 6 ? 15 : 13));
  }
  glintStar(cv, Math.round(tx + dx * 1.5), Math.round(ty + dy * 1.5), 3, RAMP.GREY);

  // ---- grip (behind the guard)
  const gripLen = 27;
  const px = gx - dx * gripLen;
  const py = gy - dy * gripLen;
  // dark underlay + leather grip
  drawLimb(cv, gx - dx * 1.5, gy - dy * 1.5, 5.0, px, py, 5.0, BROWN, 0, 1, { bias: -3 });
  drawRod2D(cv, gx - dx * 2, gy - dy * 2, px, py, 3.9, 3.7, BROWN, 1, 6);
  // spiral wraps
  for (let i = 0; i < 6; i++) {
    const t = 0.1 + i * 0.14;
    const cx = gx - dx * (gripLen * t);
    const cy = gy - dy * (gripLen * t);
    capsule(cv, cx - nx * 3.4 + dx * 1.4, cy - ny * 3.4 + dy * 1.4, 0.9, cx + nx * 3.4 - dx * 1.4, cy + ny * 3.4 - dy * 1.4, 0.9, i === 1 ? GOLD : RUST, i === 1 ? 5 : 1, i === 1 ? 10 : 4, 0.5);
  }

  // ---- crossguard
  const half = 15.5;
  const cgx = gx + dx * 1.2;
  const cgy = gy + dy * 1.2;
  partCap(cv, cgx - nx * half, cgy - ny * half, 3.4, cgx + nx * half, cgy + ny * half, 3.4, GOLD, 4, 12, 1.0, 1.5);
  partBall(cv, cgx - nx * half, cgy - ny * half, 3.9, 3.9, GOLD, 4, 13, 1.4, 1.4);
  partBall(cv, cgx + nx * half, cgy + ny * half, 3.9, 3.9, GOLD, 4, 13, 1.4, 1.4);
  // centre diamond boss on the guard
  partBall(cv, cgx, cgy, 3.6, 3.6, GOLD, 5, 14, 1.8, 1.4);

  // ---- pommel
  partBall(cv, px - dx * 2.2, py - dy * 2.2, 4.4, 4.4, GOLD, 3, 13, 1.4, 1.6);
  if (cv.inBounds(Math.round(px - dx * 2.2 - 1), Math.round(py - dy * 2.2 - 1))) cv.set(Math.round(px - dx * 2.2 - 1), Math.round(py - dy * 2.2 - 1), pi(GOLD, 15));

  // ---- gloved hand on the grip
  const fsign = pose.fingerSign;
  const wx = pose.wristDist ?? 17;
  drawGlove(cv, {
    gx: gx - dx * 13.5,
    gy: gy - dy * 13.5,
    ux: dx,
    uy: dy,
    fx: nx * fsign,
    fy: ny * fsign,
    armX: pose.armX,
    armY: pose.armY,
    wristDist: wx,
    plate: true,
    cuffTrim: true,
  });
}

// ---------------------------------------------------------------------------
// wpn_sword (128x120 x4)
// ---------------------------------------------------------------------------
function newFrame(w: number, h: number): PixelCanvas {
  return new PixelCanvas(w, h, TRANSPARENT);
}

function compose(fw: number, fh: number, under: PixelCanvas | null, main: PixelCanvas, sparks?: (cv: PixelCanvas) => void): PixelCanvas {
  const out = newFrame(fw, fh);
  if (under) out.blit(under, 0, 0);
  outlineSprite(main, (n) => darkOutline(n, 1));
  out.blit(main, 0, 0);
  if (sparks) sparks(out);
  return out;
}

function genSword(): PixelCanvas[] {
  const W = 128;
  const H = 120;
  // idle
  const idleMain = newFrame(W, H);
  drawSword(idleMain, { guardX: 84, guardY: 84, tipX: 40, tipY: 17, fingerSign: -1, armX: 0.56, armY: 0.83 });
  const idle = compose(W, H, null, idleMain);

  // windup: pulled back high right
  const windMain = newFrame(W, H);
  drawSword(windMain, { guardX: 96, guardY: 78, tipX: 118, tipY: 14, fingerSign: 1, armX: 0.66, armY: 0.75, wristDist: 16 });
  const windArc = newFrame(W, H);
  slashArc(windArc, 92, 80, 42, 64, 0.55, -0.95, 0.42, 11, 6, 4);
  const windup = compose(W, H, windArc, windMain);

  // slash: big diagonal sweep across the centre
  const slashMain = newFrame(W, H);
  drawSword(slashMain, { guardX: 80, guardY: 80, tipX: 12, tipY: 104, fingerSign: 1, armX: 0.46, armY: 0.89, wristDist: 16 });
  const slashArcLayer = newFrame(W, H);
  slashArc(slashArcLayer, 86, 82, 34, 84, -0.5, -3.55, 0.85, 12, 6, 2);
  slashArc(slashArcLayer, 86, 82, 56, 86, -2.3, -3.58, 0.98, 15, 9, 5);
  const slash = compose(W, H, slashArcLayer, slashMain, (cv) => {
    glintStar(cv, 15, 99, 4, GR);
    glintStar(cv, 29, 86, 2, RAMP.GOLD);
    spark4(cv, 22, 111, 2, GR, 10, FX, 9);
  });

  // follow-through low-left
  const followMain = newFrame(W, H);
  drawSword(followMain, { guardX: 72, guardY: 92, tipX: 14, tipY: 116, fingerSign: 1, armX: 0.42, armY: 0.91, wristDist: 16 });
  const followArc = newFrame(W, H);
  slashArc(followArc, 86, 82, 46, 82, -2.25, -3.62, 0.6, 12, 6, 3);
  slashArc(followArc, 86, 82, 62, 84, -2.9, -3.64, 0.55, 14, 9, 6);
  const follow = compose(W, H, followArc, followMain);

  return [idle, windup, slash, follow];
}

// ---------------------------------------------------------------------------
// Axe helpers + wpn_axe (136x128 x4)
// ---------------------------------------------------------------------------

const AXE_BLADE: Array<[number, number]> = [
  [10, 4],
  [17, 12],
  [21, 24],
  [13, 32],
  [0, 36],
  [-13, 33],
  [-25, 27],
  [-22, 16],
  [-11, 8],
  [-9, 4],
];

const AXE_POLL: Array<[number, number]> = [
  [8, -3],
  [20, -11],
  [21, -5],
  [12, 2],
];

function drawAxe(cv: PixelCanvas, tailX: number, tailY: number, headX: number, headY: number, edgeHintX: number, edgeHintY: number, scale = 1.1, seed = 1): { dx: number; dy: number; ex: number; ey: number } {
  const [dx, dy] = norm2(headX - tailX, headY - tailY);
  // orthogonalise edge hint against the haft direction
  const dot = edgeHintX * dx + edgeHintY * dy;
  let ex = edgeHintX - dx * dot;
  let ey = edgeHintY - dy * dot;
  const el = Math.hypot(ex, ey) || 1;
  ex /= el;
  ey /= el;
  const k = scale;
  const L = (s: number, p: number): [number, number] => [headX + (dx * s + ex * p) * k, headY + (dy * s + ey * p) * k];
  const inv = (x: number, y: number): [number, number] => {
    const rx = x + 0.5 - headX;
    const ry = y + 0.5 - headY;
    return [(rx * dx + ry * dy) / k, (rx * ex + ry * ey) / k];
  };

  // ---- haft ---------------------------------------------------------------
  const hr = 3.9 * (0.85 + 0.15 * k);
  drawLimb(cv, tailX, tailY, hr + 1.9, headX, headY, hr + 1.7, BROWN, 0, 1, { bias: -3 });
  drawRod2D(cv, tailX, tailY, headX, headY, hr, hr * 0.94, BROWN, 2, 10);
  // wood highlight along the back (non-edge) side
  drawRod2D(cv, tailX - ex * hr * 0.35, tailY - ey * hr * 0.35, headX - ex * hr * 0.35, headY - ey * hr * 0.35, hr * 0.3, hr * 0.28, BROWN, 10, 14);
  // grain flecks
  for (let i = 0; i < 10; i++) {
    const t = 0.08 + i * 0.085;
    const px = Math.round(tailX + (headX - tailX) * t + ex * (((i * 7) % 5) - 2) * 0.8);
    const py = Math.round(tailY + (headY - tailY) * t + ey * (((i * 7) % 5) - 2) * 0.8);
    if (cv.inBounds(px, py) && cv.get(px, py) >= 0) cv.set(px, py, pi(BROWN, i % 2 === 0 ? 3 : 12));
  }
  // leather grip wraps (lower third of the haft)
  for (let i = 0; i < 4; i++) {
    const t = 0.14 + i * 0.06;
    const cxp = tailX + (headX - tailX) * t;
    const cyp = tailY + (headY - tailY) * t;
    const rr = hr + 0.4;
    capsule(cv, cxp - ex * rr - dx * 1.5, cyp - ey * rr - dy * 1.5, 0.95, cxp + ex * rr + dx * 1.5, cyp + ey * rr + dy * 1.5, 0.95, RUST, 2, 6, 0.6);
  }
  // pommel cap
  partBall(cv, tailX, tailY, hr + 0.9, hr + 0.9, GR, 2, 10, 0.8, 1.6);

  // ---- poll spike (behind the socket) -------------------------------------
  fillPoly(
    cv,
    AXE_POLL.map(([s, p]) => L(s, p)),
    (x, y) => {
      const [ls, lp] = inv(x, y);
      const v = 10.2 + (ls - 13) * 0.35 + (lp + 3) * 0.32;
      return pi(GR, clamp(Math.round(v), 2, 13));
    },
  );

  // ---- blade ---------------------------------------------------------------
  fillPoly(
    cv,
    AXE_BLADE.map(([s, p]) => L(s, p)),
    (x, y) => {
      const [ls, lp] = inv(x, y);
      if (ls < 2 && lp < 4.5) return -1; // leave the socket join open
      const edgeP = ls >= 0 ? 36 - (13 * (ls * ls)) / (22 * 22) : 36 - (10 * (ls * ls)) / (25 * 25);
      const dd = edgeP - lp;
      if (dd < 0) return -1;
      // nicked cutting edge
      if (dd < 1.6 && hash2(Math.floor(ls * 0.55), 7, 300 + seed) > 0.84) return pi(GR, 2);
      if (dd < 2.0) {
        const v = 14.6 - dd * 0.7;
        return pi(GR, clamp(Math.round(v), 11, 15));
      }
      if (dd < 5.6) {
        // ground bevel sloping back from the edge
        const t = (dd - 2.0) / 3.6;
        let v = 11.6 - t * 4.4 + (1 - t) * 0.5;
        if (hash2(x >> 1, y >> 1, 9 + seed) > 0.95) v += 1.5;
        return pi(GR, clamp(Math.round(v), 4, 13));
      }
      if (dd < 6.5) return pi(GR, 2);
      // blade cheek
      let v = 10.3 - lp * 0.115 + Math.max(0, ls) * 0.06 + Math.max(0, -ls) * 0.02;
      v += Math.sin(ls * 0.4 + lp * 0.19 + seed) * 0.85;
      v += (hash2(x, y, 41 + seed) - 0.5) * 1.3;
      if (dd < 8.2) v += 1.3; // bright ridge beside the forge line
      if (ls > 13) v += 1.0; // horn catches light
      if (ls < -17) v -= 0.9;
      return pi(GR, clamp(Math.round(v), 2, 13));
    },
  );
  // bright edge glints
  for (const [gs, gp] of [
    [16, 28.2],
    [10, 32.4],
    [2, 35.6],
    [-6, 34.6],
    [-15, 31.6],
  ] as Array<[number, number]>) {
    const [gx, gy] = L(gs, gp);
    const px = Math.round(gx);
    const py = Math.round(gy);
    if (cv.inBounds(px, py)) cv.set(px, py, pi(GR, 15));
  }

  // ---- socket collar + langets ------------------------------------------------
  for (const side of [-1, 1] as const) {
    const a = L(-2, side * 3.6);
    const b = L(-20, side * 3.4);
    partCap(cv, a[0], a[1], 2.0 * k * 0.8, b[0], b[1], 1.7 * k * 0.8, GR, 2, 9, 0.4, 1.4);
  }
  const s0 = L(-10.5, 0);
  const s1 = L(10.5, 0);
  partCap(cv, s0[0], s0[1], 6.1 * k, s1[0], s1[1], 5.8 * k, GR, 2, 10, 0.7, 1.9);
  const rv1 = L(-5, 0);
  const rv2 = L(5, 0);
  for (const [rx, ry] of [rv1, rv2]) {
    if (cv.inBounds(Math.round(rx), Math.round(ry))) cv.set(Math.round(rx), Math.round(ry), pi(GR, 14));
  }
  // leather binding rings on the socket
  for (const ss of [-7.5, 7.5]) {
    const a = L(ss, -6.0);
    const b = L(ss, 6.0);
    capsule(cv, a[0], a[1], 1.5, b[0], b[1], 1.5, RUST, 1, 5, 0.4);
  }
  // subtle highlight on top of the socket
  const ha = L(-4, -3.5);
  const hb = L(6, -3.5);
  capsule(cv, ha[0], ha[1], 1.2, hb[0], hb[1], 1.2, GR, 9, 13, 1.2);
  return { dx, dy, ex, ey };
}

interface AxeHand {
  /** Position along the haft as a fraction from tail (0) to head (1). */
  t: number;
  side: "R" | "L";
  scale?: number;
}

function drawAxePose(cv: PixelCanvas, tailX: number, tailY: number, headX: number, headY: number, edgeX: number, edgeY: number, scale: number, hands: AxeHand[], seed = 1): void {
  const { dx, dy, ex, ey } = drawAxe(cv, tailX, tailY, headX, headY, edgeX, edgeY, scale, seed);
  for (const h of hands) {
    const gx = tailX + (headX - tailX) * h.t;
    const gy = tailY + (headY - tailY) * h.t;
    if (h.side === "R") {
      // main right hand: knuckles on the back (-edge) side, arm from bottom right
      drawGlove(cv, {
        gx,
        gy,
        ux: dx,
        uy: dy,
        fx: ex,
        fy: ey,
        armX: 0.54,
        armY: 0.84,
        scale: h.scale ?? 1,
        wristDist: 13,
        armLen: 75,
        plate: true,
      });
    } else {
      // off (left) hand: mirrored grip, arm from bottom left
      drawGlove(cv, {
        gx,
        gy,
        ux: dx,
        uy: dy,
        fx: -ex,
        fy: -ey,
        armX: -0.4,
        armY: 0.92,
        scale: h.scale ?? 0.92,
        wristDist: 9,
        armLen: 70,
        plate: false,
        cuffTrim: true,
      });
    }
  }
}

function genAxe(): PixelCanvas[] {
  const W = 136;
  const H = 128;
  // idle: held lower-right, head high left
  const idleMain = newFrame(W, H);
  drawAxePose(idleMain, 120, 126, 46, 20, -0.82, 0.57, 1.12, [
    { t: 0.27, side: "R" },
    { t: 0.46, side: "L" },
  ], 1);
  const idle = compose(W, H, null, idleMain);

  // windup: hoisted high right
  const windMain = newFrame(W, H);
  drawAxePose(windMain, 86, 126, 106, 28, -0.97, -0.25, 1.0, [
    { t: 0.25, side: "R" },
    { t: 0.44, side: "L" },
  ], 2);
  const windArc = newFrame(W, H);
  slashArc(windArc, 86, 78, 46, 70, 0.6, -0.62, 0.4, 11, 6, 7);
  const windup = compose(W, H, windArc, windMain);

  // sweep: crushing swing across the upper left
  const sweepMain = newFrame(W, H);
  drawAxePose(sweepMain, 118, 68, 38, 86, -0.24, -0.97, 1.14, [
    { t: 0.24, side: "R" },
    { t: 0.44, side: "L" },
  ], 3);
  const sweepArc = newFrame(W, H);
  slashArc(sweepArc, 94, 88, 36, 90, -0.95, -3.0, 0.88, 12, 6, 8);
  slashArc(sweepArc, 94, 88, 62, 88, -2.1, -3.02, 0.98, 15, 9, 12);
  const sweep = compose(W, H, sweepArc, sweepMain, (cv) => {
    glintStar(cv, 14, 54, 4, GR);
    spark4(cv, 28, 34, 2, RAMP.GOLD, 11, FX, 10);
    spark4(cv, 9, 42, 2, GR, 11, FX, 12);
  });

  // recovery: axe down low-left, fading blur
  const recMain = newFrame(W, H);
  drawAxePose(recMain, 100, 108, 32, 74, -0.42, 0.9, 1.08, [
    { t: 0.25, side: "R" },
    { t: 0.46, side: "L" },
  ], 4);
  const recArc = newFrame(W, H);
  slashArc(recArc, 82, 82, 46, 82, -2.25, -3.55, 0.55, 12, 6, 9);
  slashArc(recArc, 82, 82, 60, 84, -2.85, -3.58, 0.5, 14, 8, 13);
  const recover = compose(W, H, recArc, recMain);

  return [idle, windup, sweep, recover];
}

// ---------------------------------------------------------------------------
// Bow helpers + wpn_bow (128x132 x3)
// ---------------------------------------------------------------------------

function bez(p0: [number, number], p1: [number, number], p2: [number, number], t: number): [number, number] {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
}

function drawArrow(cv: PixelCanvas, nx: number, ny: number, hx: number, hy: number): void {
  const [dx, dy] = norm2(hx - nx, hy - ny);
  const px = -dy;
  const py = dx;
  const len = Math.hypot(hx - nx, hy - ny);
  // shaft
  const sx = hx - dx * 5;
  const sy = hy - dy * 5;
  drawLimb(cv, nx, ny, 2.0, sx, sy, 1.9, BROWN, 0, 1, { bias: -3 });
  drawRod2D(cv, nx, ny, sx, sy, 1.05, 1.0, RAMP.SAND, 4, 13);
  // fletching fins (red feathers)
  const finLen = Math.min(13, len * 0.32);
  for (const side of [-1, 1] as const) {
    const pts: Array<[number, number]> = [
      [nx + dx * 0.6 + px * side * 1.3, ny + dy * 0.6 + py * side * 1.3],
      [nx + dx * finLen * 0.3 + px * side * 4.3, ny + dy * finLen * 0.3 + py * side * 4.3],
      [nx + dx * finLen * 0.7 + px * side * 3.3, ny + dy * finLen * 0.7 + py * side * 3.3],
      [nx + dx * finLen + px * side * 1.2, ny + dy * finLen + py * side * 1.2],
    ];
    fillPoly(cv, pts, (x, y) => {
      const rx = x + 0.5 - nx;
      const ry = y + 0.5 - ny;
      const along = (rx * dx + ry * dy) / finLen;
      const across = rx * px + ry * py;
      const feather = Math.sin(along * 22 + across * side * 0.6) > 0.15;
      const v = side < 0 ? 11 : 7;
      return pi(RED, clamp(Math.round(v - along * 2 + (feather ? 1.6 : -1.2)), 3, 13));
    });
  }
  // steel broadhead
  const pts: Array<[number, number]> = [
    [hx, hy],
    [hx - dx * 9 + px * 3.9, hy - dy * 9 + py * 3.9],
    [hx - dx * 6.4, hy - dy * 6.4],
    [hx - dx * 9 - px * 3.9, hy - dy * 9 - py * 3.9],
  ];
  fillPoly(cv, pts, (x, y) => {
    const rx = x + 0.5 - hx;
    const ry = y + 0.5 - hy;
    const along = rx * dx + ry * dy; // negative behind the tip
    const across = rx * px + ry * py;
    let v = 13.6 + along * 0.35 - Math.abs(across) * 1.5;
    if (across < -0.6) v += 1.2;
    if (across > 1.6) v -= 1.6;
    return pi(GR, clamp(Math.round(v), 3, 15));
  });
  if (cv.inBounds(Math.round(hx), Math.round(hy))) cv.set(Math.round(hx), Math.round(hy), pi(GR, 15));
}

const BOW_TOP_TIP: [number, number] = [66, 12];
const BOW_BOT_TIP: [number, number] = [66, 130];
const BOW_TOP_CTRL: [number, number] = [20, 34];
const BOW_BOT_CTRL: [number, number] = [20, 108];
const BOW_RISER_TOP: [number, number] = [45, 68];
const BOW_RISER_BOT: [number, number] = [45, 74];
const BOW_NOCK_Y = 71;

function drawBow(cv: PixelCanvas, pull: number): void {
  // ---- limbs (dark underlay then wood, tapering toward the tips) ------------
  const drawLimbChain = (p0: [number, number], p1: [number, number], p2: [number, number], rTip: number, rRiser: number): void => {
    const N = 18;
    // underlay
    for (let i = 0; i < N; i++) {
      const a = bez(p0, p1, p2, i / N);
      const b = bez(p0, p1, p2, (i + 1) / N);
      const ra = rTip + (rRiser - rTip) * Math.pow(i / N, 0.8) + 1.7;
      const rb = rTip + (rRiser - rTip) * Math.pow((i + 1) / N, 0.8) + 1.7;
      drawLimb(cv, a[0], a[1], ra, b[0], b[1], rb, BROWN, 0, 1, { bias: -3 });
    }
    for (let i = 0; i < N; i++) {
      const t = i / N;
      const a = bez(p0, p1, p2, t);
      const b = bez(p0, p1, p2, (i + 1) / N);
      const ra = rTip + (rRiser - rTip) * Math.pow(t, 0.8);
      const rb = rTip + (rRiser - rTip) * Math.pow((i + 1) / N, 0.8);
      drawRod2D(cv, a[0], a[1], b[0], b[1], ra, rb, BROWN, 2, 9 + t * 2);
    }
    // light stripe on the upper/outer face
    for (let i = 2; i < N - 2; i += 2) {
      const a = bez(p0, p1, p2, i / N);
      const b = bez(p0, p1, p2, (i + 1) / N);
      capsule(cv, a[0] - 0.7, a[1] - 0.9, 0.7, b[0] - 0.7, b[1] - 0.9, 0.7, BROWN, 11, 13, 1.2);
    }
  };
  drawLimbChain(BOW_TOP_TIP, BOW_TOP_CTRL, BOW_RISER_TOP, 1.3, 3.7);
  drawLimbChain(BOW_BOT_TIP, BOW_BOT_CTRL, BOW_RISER_BOT, 1.3, 3.7);

  // ---- riser (grip) ----------------------------------------------------------
  partCap(cv, 44.6, 60, 4.9, 45.4, 82, 4.9, BROWN, 2, 10, 0.4, 1.8);
  // leather wraps
  for (let y = 64; y <= 79; y += 3) {
    capsule(cv, 40.4, y, 1.0, 49.4, y + 0.6, 1.0, RUST, 1, 5, 0.4);
  }
  // horn nocks at both tips
  partBall(cv, 66.5, 12, 2.1, 2.0, SAND, 6, 13, 0.8, 1.2);
  partBall(cv, 66.5, 130, 2.1, 2.0, SAND, 6, 13, 0.8, 1.2);
  // arrow shelf bump
  partBall(cv, 48.6, 61.5, 2.4, 1.9, BROWN, 5, 12, 1.0, 1.2);

  // ---- string -----------------------------------------------------------------
  if (pull > 0.5) {
    // drawn V-string
    const nx = 67 + pull;
    const ny = BOW_NOCK_Y;
    for (const [tx, ty] of [
      [67, 13],
      [67, 129],
    ] as Array<[number, number]>) {
      drawRod2D(cv, tx, ty, nx, ny, 0.85, 0.85, RAMP.SAND, 9, 14);
    }
  } else {
    drawRod2D(cv, 67, 13, 67, 129, 0.85, 0.85, RAMP.SAND, 9, 14);
  }
}

function bowLeftHand(cv: PixelCanvas): void {
  drawGlove(cv, {
    gx: 44.5,
    gy: 71.5,
    ux: 0.02,
    uy: -1,
    fx: -1,
    fy: 0.04,
    armX: 0.3,
    armY: 0.95,
    wristDist: 13,
    scale: 0.95,
    armLen: 62,
    plate: true,
    cuffTrim: true,
  });
}

function genBow(): PixelCanvas[] {
  const W = 128;
  const H = 132;

  // ---- frame 0: idle, arrow nocked -------------------------------------------
  const m0 = newFrame(W, H);
  drawBow(m0, 0);
  drawArrow(m0, 67, BOW_NOCK_Y, 24, 53);
  bowLeftHand(m0);
  const idle = compose(W, H, null, m0);

  // ---- frame 1: drawn string, arrow pulled back --------------------------------
  const m1 = newFrame(W, H);
  drawBow(m1, 31);
  drawArrow(m1, 67 + 31, BOW_NOCK_Y + 1, 49, 52);
  // drawing hand (right) gripping the nock
  drawGlove(m1, {
    gx: 100,
    gy: 73,
    ux: -0.92,
    uy: -0.39,
    fx: 0.4,
    fy: -0.92,
    armX: 0.62,
    armY: 0.78,
    wristDist: 12,
    scale: 0.92,
    armLen: 62,
    backW: 7.5,
    fingerLen: 8.4,
    plate: true,
    cuffTrim: true,
  });
  bowLeftHand(m1);
  const drawn = compose(W, H, null, m1);

  // ---- frame 2: released — straight string, arrow streak ------------------------
  const m2 = newFrame(W, H);
  // motion streak along the arrow's flight path
  const streak = newFrame(W, H);
  for (let k = 0; k < 4; k++) {
    const off = (k - 1.5) * 2.2;
    for (let i = 0; i < 54; i++) {
      const x = 104 - i;
      const y = Math.round(67 - i * 0.28 + off * (0.4 + i * 0.012));
      const fade = 1 - i / 58;
      if (bayer(x + k * 3, y) > fade * 0.9) continue;
      if (!streak.inBounds(x, y)) continue;
      const shade = Math.round(7 + fade * 7 - Math.abs(off) * 1.2);
      streak.set(x, y, pi(GR, clamp(shade, 4, 14)));
    }
  }
  // a couple of fletching-red specks
  for (const [sx, sy] of [
    [96, 64],
    [88, 66],
    [78, 61],
  ] as Array<[number, number]>) {
    streak.set(sx, sy, pi(RED, 9));
  }
  drawBow(m2, 0);
  // string vibration ghost curves
  for (const s of [-1, 1] as const) {
    for (let y = 18; y <= 124; y++) {
      const t = (y - 18) / 106;
      const amp = Math.sin(Math.PI * t) * 3.2 * s;
      const x = Math.round(67 + amp);
      if (y > 26 && y < 116 && bayer(x, y + s * 2) > 0.34) m2.set(x, y, pi(RAMP.SAND, s * amp > 0 ? 11 : 8));
    }
  }
  bowLeftHand(m2);
  const released = compose(W, H, streak, m2);
  return [idle, drawn, released];
}

// ---------------------------------------------------------------------------
// Open spell-casting hand (shared by wpn_spell_fire / wpn_spell_heal)
// ---------------------------------------------------------------------------

function drawOpenHandBase(out: PixelCanvas): void {
  const hand = newFrame(out.width, out.height);
  // ---- leather bracer + forearm rising from the bottom edge ------------------
  partCap(hand, 47, 97, 14.2, 46.6, 74, 11.6, BROWN, 2, 8, 0.2, 1.9);
  // strap grooves
  for (const y of [82, 86.5, 92]) {
    const hw = y < 85 ? 12.0 : 13.2;
    capsule(hand, 46 - hw, y, 1.2, 46 + hw, y + 0.5, 1.2, RUST, 1, 4, -0.6);
  }
  // iron splint plate on the forearm
  partCap(hand, 46.5, 79, 5.8, 46, 94, 7.2, GR, 2, 10, 0.5, 1.5);
  for (const y of [82, 87, 92]) {
    hand.set(43 + (y % 2), y, pi(GR, 14));
    hand.set(50, y + 1, pi(GR, 4));
  }
  // gold cuff band at the wrist
  partCap(hand, 34.5, 75.5, 2.8, 59, 75.0, 2.8, GOLD, 3, 12, 0.8, 1.4);

  // ---- palm --------------------------------------------------------------------
  fillSphere(hand, 47, 61, 13.6, 14.6, SKIN, 0, 1);
  fillSphere(hand, 47, 61, 12.2, 13.2, SKIN, 4, 13);
  // palm creases
  capsule(hand, 39.5, 57.5, 0.8, 46, 60.5, 0.8, SKIN, 4, 5, 0.6);
  capsule(hand, 46, 60.5, 0.8, 53.5, 57.5, 0.8, SKIN, 4, 5, 0.6);
  capsule(hand, 41, 65.5, 0.8, 48.5, 66.8, 0.8, SKIN, 4, 5, 0.6);
  capsule(hand, 48.5, 66.8, 0.8, 55, 62.5, 0.8, SKIN, 4, 5, 0.6);
  // soft highlight on the heel of the palm
  capsule(hand, 41.5, 68.5, 2.0, 44.5, 70.5, 1.8, SKIN, 11, 14, 1.2);
  // shadow under the fingers
  capsule(hand, 39, 54.5, 2.0, 55, 54.5, 2.0, SKIN, 4, 6, 0.2);

  // ---- fingers (pinky -> index) -----------------------------------------------
  interface Finger {
    b: [number, number];
    m: [number, number];
    t: [number, number];
    rb: number;
    rm: number;
    rt: number;
  }
  const fingers: Finger[] = [
    { b: [38.2, 57.0], m: [31.4, 43.5], t: [28.0, 32.0], rb: 3.5, rm: 3.1, rt: 2.3 }, // pinky
    { b: [42.4, 55.5], m: [38.4, 37.5], t: [37.5, 24.0], rb: 3.9, rm: 3.4, rt: 2.5 }, // ring
    { b: [47.2, 54.6], m: [47.6, 34.5], t: [48.0, 20.0], rb: 4.1, rm: 3.6, rt: 2.6 }, // middle
    { b: [52.4, 55.6], m: [56.6, 38.5], t: [61.6, 26.5], rb: 4.0, rm: 3.5, rt: 2.6 }, // index
  ];
  for (const f of fingers) {
    // dark silhouette underlay
    partCap(hand, f.b[0], f.b[1], f.rb, f.m[0], f.m[1], f.rm, SKIN, 4, 13, 0.6, 1.55);
    // knuckle ball
    fillSphere(hand, f.m[0], f.m[1], f.rm + 1.55, f.rm + 1.55, SKIN, 0, 1);
    fillSphere(hand, f.m[0], f.m[1], f.rm + 0.25, f.rm + 0.25, SKIN, 5, 14);
    // distal segment
    partCap(hand, f.m[0], f.m[1], f.rm * 0.94, f.t[0], f.t[1], f.rt, SKIN, 4, 13, 0.7, 1.5);
    // knuckle crease + nail hint
    capsule(hand, f.m[0] - 2.2, f.m[1] + 0.4, 0.7, f.m[0] + 2.2, f.m[1] - 0.2, 0.7, SKIN, 4, 5, 0.8);
    const nx = Math.round(f.t[0] + (f.m[0] - f.t[0]) * 0.22);
    const ny = Math.round(f.t[1] + (f.m[1] - f.t[1]) * 0.22);
    if (hand.inBounds(nx, ny)) {
      hand.set(nx, ny, pi(SKIN, 14));
      hand.set(nx + 1, ny + 1, pi(SKIN, 13));
    }
  }

  // ---- thumb ---------------------------------------------------------------------
  const tb: [number, number] = [56.0, 65.5];
  const tm: [number, number] = [66.5, 59.0];
  const tt: [number, number] = [73.0, 50.0];
  partCap(hand, tb[0], tb[1], 4.7, tm[0], tm[1], 3.9, SKIN, 4, 13, 0.9, 1.6);
  fillSphere(hand, tm[0], tm[1], 5.4, 5.4, SKIN, 0, 1);
  fillSphere(hand, tm[0], tm[1], 3.9, 3.9, SKIN, 5, 14);
  partCap(hand, tm[0], tm[1], 3.5, tt[0], tt[1], 2.7, SKIN, 4, 13, 0.9, 1.5);
  hand.set(Math.round(tt[0] - 1), Math.round(tt[1] - 1), pi(SKIN, 14));

  outlineSprite(hand, (n) => darkOutline(n, 1));
  out.blit(hand, 0, 0);
}

// ---------------------------------------------------------------------------
// wpn_spell_fire (96x88 x3)
// ---------------------------------------------------------------------------

function genSpellFire(): PixelCanvas[] {
  const W = 96;
  const H = 88;
  const frames: PixelCanvas[] = [];
  const specs = [
    { top: 40.5, half: 6.6, glowR: 20, glowS: 0.42, phase: 0.5 },
    { top: 29.0, half: 10.0, glowR: 27, glowS: 0.62, phase: 2.4 },
    { top: 13.0, half: 14.6, glowR: 35, glowS: 0.86, phase: 4.3 },
  ];
  for (let f = 0; f < 3; f++) {
    const sp = specs[f]!;
    const cv = newFrame(W, H);
    drawOpenHandBase(cv);
    // embers / glow halo around the palm and rising flame
    softGlow(cv, 48, 47 - f * 5, sp.glowR + 8, sp.glowR + 12, FX, sp.glowS, 1, 4, 1.5);
    // flame rising out of the palm
    const bot = 56.5;
    paintFlame(cv, 48, sp.top, bot, sp.half * 0.55, sp.phase + 0.9, 3.1, 0.9);
    paintFlame(cv, 48, sp.top + 2.5, bot, sp.half, sp.phase, 1.2, 1.0);
    // white-hot base
    for (let k = 0; k < 3 + f; k++) {
      const px = 46 + ((k * 3 + f) % 5);
      const py = 52 + (k % 3);
      if (cv.inBounds(px, py)) cv.set(px, py, pi(FX, 7));
    }
    // flickering embers
    const embers: Array<[number, number, number, number]> = [
      [36, 34, 5, 4],
      [59, 30, 6, 3],
      [41, 22, 6, 5],
      [55, 15, 5, 6],
      [30, 24, 4, 5],
      [66, 22, 4, 4],
      [44, 9, 5, 6],
      [58, 6, 4, 5],
    ];
    const n = [2, 5, 8][f]!;
    for (let k = 0; k < n; k++) {
      const [ex, ey, s, sh] = embers[(k + f * 2) % embers.length]!;
      const dx = ex + (f === 2 ? (k % 2 === 0 ? -2 : 2) : 0);
      if (cv.inBounds(dx, ey)) cv.set(dx, ey, pi(FX, sh));
      if (s >= 5 && cv.inBounds(dx + 1, ey + 1)) cv.set(dx + 1, ey + 1, pi(FX, Math.max(1, sh - 2)));
      if (f === 2 && k % 3 === 0) {
        // hot 3px cross sparks
        for (const [ax, ay] of [
          [dx + 2, ey],
          [dx - 2, ey],
          [dx, ey + 2],
        ] as Array<[number, number]>) {
          if (cv.inBounds(ax, ay)) cv.set(ax, ay, pi(FX, 4));
        }
      }
    }
    if (f === 2) glintStar(cv, 48, 44, 4, RAMP.GOLD);
    frames.push(cv);
  }
  return frames;
}

// ---------------------------------------------------------------------------
// wpn_spell_heal (96x88 x3)
// ---------------------------------------------------------------------------

function genSpellHeal(): PixelCanvas[] {
  const W = 96;
  const H = 88;
  const frames: PixelCanvas[] = [];
  for (let f = 0; f < 3; f++) {
    const cv = newFrame(W, H);
    drawOpenHandBase(cv);
    // golden aura growing with each frame
    const gr = [19, 26, 34][f]!;
    const gs = [0.7, 0.88, 1.05][f]!;
    const gy = [50, 46, 41][f]!;
    softGlow(cv, 48, gy, gr, gr + 6, GOLD, gs, 2, 10, 1.45);
    // bright arcane heart of the glow
    softGlow(cv, 48, gy + 2, [10, 13, 17][f]!, [12, 16, 21][f]!, FX, 0.72, 9, 15, 1.7);

    if (f === 0) {
      plusSign(cv, 48, 46, 3, 1, 12);
    } else if (f === 1) {
      plusSign(cv, 48, 41, 5, 1, 14);
      plusSign(cv, 31, 51, 3, 0, 12);
      plusSign(cv, 65, 37, 3, 0, 12);
    } else {
      // rising column of light
      for (let y = 2; y < 48; y++) {
        const spread = 14 - (y / 48) * 7;
        for (let x = Math.round(48 - spread); x <= Math.round(48 + spread); x++) {
          const d = Math.abs(x - 48) / spread;
          if (d > 1) continue;
          const p = (1 - d) * 0.8 * (0.35 + 0.65 * (1 - y / 60));
          if (bayer(x + 3, y) > p) continue;
          const c = cv.get(x, y);
          // only brighten, never erase the hand/flame pixels with darkness
          const shade = Math.round(4 + (1 - d) * 8);
          if (c < 0 || Math.floor(c / 16) === GOLD || Math.floor(c / 16) === FX) cv.set(x, y, pi(GOLD, clamp(shade, 2, 13)));
        }
      }
      plusSign(cv, 48, 29, 7, 1, 15);
      plusSign(cv, 29, 42, 4, 1, 13);
      plusSign(cv, 67, 45, 4, 1, 13);
      plusSign(cv, 39, 12, 2, 0, 13);
      plusSign(cv, 66, 21, 2, 0, 12);
    }

    // drifting sparkles (cross-shaped)
    const sparkleSets: Array<Array<[number, number, number, number]>> = [
      [
        [34, 39, 2, 13],
        [62, 43, 2, 12],
        [42, 28, 1, 13],
        [56, 33, 1, 11],
        [27, 55, 1, 10],
        [70, 53, 2, 11],
      ],
      [
        [29, 32, 2, 13],
        [58, 21, 3, 14],
        [71, 52, 2, 12],
        [39, 18, 2, 12],
        [54, 30, 1, 13],
        [24, 47, 1, 11],
        [76, 33, 2, 11],
        [47, 12, 1, 13],
      ],
      [
        [22, 26, 3, 13],
        [75, 27, 3, 12],
        [33, 16, 2, 14],
        [57, 10, 3, 14],
        [17, 44, 2, 12],
        [80, 42, 2, 11],
        [44, 3, 2, 13],
        [69, 9, 2, 12],
        [26, 58, 2, 13],
        [72, 62, 2, 12],
        [61, 56, 1, 12],
      ],
    ];
    sparkleSets[f]!.forEach(([sx, sy, size, sh], i) => {
      const px = sx + Math.round(Math.sin(i * 1.7 + f) * 1.6);
      const py = sy + Math.round(Math.cos(i * 2.1 + f * 0.7) * 1.4);
      if (i % 3 === 0) spark4(cv, px, py, size, GOLD, sh, FX, 15);
      else {
        // simple plus sparkle
        if (cv.inBounds(px, py)) cv.set(px, py, pi(FX, 14));
        if (size >= 1) {
          if (cv.inBounds(px - 1, py)) cv.set(px - 1, py, pi(GOLD, 13));
          if (cv.inBounds(px + 1, py)) cv.set(px + 1, py, pi(GOLD, 12));
          if (cv.inBounds(px, py - 1)) cv.set(px, py - 1, pi(GOLD, 13));
          if (cv.inBounds(px, py + 1)) cv.set(px, py + 1, pi(GOLD, 10));
        }
        if (size >= 2) {
          if (cv.inBounds(px - 2, py)) cv.set(px - 2, py, pi(GOLD, 8));
          if (cv.inBounds(px + 2, py)) cv.set(px + 2, py, pi(GOLD, 8));
          if (cv.inBounds(px, py - 2)) cv.set(px, py - 2, pi(GOLD, 9));
          if (cv.inBounds(px, py + 2)) cv.set(px, py + 2, pi(GOLD, 6));
        }
      }
    });
    frames.push(cv);
  }
  return frames;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
saveSheet(genSword(), 128, 120, "wpn_sword");
saveSheet(genAxe(), 136, 128, "wpn_axe");
saveSheet(genBow(), 128, 132, "wpn_bow");
saveSheet(genSpellFire(), 96, 88, "wpn_spell_fire");
saveSheet(genSpellHeal(), 96, 88, "wpn_spell_heal");
