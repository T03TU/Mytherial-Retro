/**
 * gen-textures.ts — generates all 64x64 M1 "The Ashen Crypt" textures.
 * Run: node tools/art/gen-textures.ts
 * Deterministic; every texture tiles seamlessly (wrap-aware drawing).
 */
import { join } from "node:path";
import { PixelCanvas, pi } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { Rng, hash2 } from "./lib/rng.ts";
import { clamp, lerp, periodicFbm, periodicValueNoise, bayer, ditherLevel } from "./lib/draw.ts";

const S = 64;
const OUT_DIR = join(import.meta.dirname, "..", "..", "assets", "art", "textures");

const W = (v: number): number => ((v % S) + S) % S;

function wset(c: PixelCanvas, x: number, y: number, col: number): void {
  c.set(W(x), W(y), col);
}
function wget(c: PixelCanvas, x: number, y: number): number {
  return c.get(W(x), W(y));
}
function wline(c: PixelCanvas, x0: number, y0: number, x1: number, y1: number, col: number): void {
  let dx = Math.abs(x1 - x0);
  let dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  for (;;) {
    wset(c, x, y, col);
    if (x === tx && y === ty) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
    if (Math.abs(x) > 400 || Math.abs(y) > 400) break;
  }
}

/** Wrap-aware filled ellipse; colorAt gets normalised (-1..1) coords and pixel coords. */
function wellipse(
  c: PixelCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  colorAt: (nx: number, ny: number, x: number, y: number) => number,
): void {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) {
        const col = colorAt(nx, ny, x, y);
        if (col >= 0) wset(c, x, y, col);
      }
    }
  }
}

function wtick(c: PixelCanvas, x: number, y: number, r: number, col: number): void {
  wellipse(c, x, y, r, r, () => col);
}

function wdither(x: number, y: number): number {
  return bayer(x & 3, y & 3);
}

function newTex(): PixelCanvas {
  return new PixelCanvas(S, S, 0);
}

function save(name: string, c: PixelCanvas): void {
  c.savePng(join(OUT_DIR, `${name}.png`));
  console.log(`  textures/${name}.png`);
}

// ===========================================================================
// Brick walls
// ===========================================================================

interface BrickOpts {
  seed: number;
  rows: number;
  cols: number;
  stagger: boolean;
  mortarW: number;
  mortarH: number;
  ramp: number;
  baseLo: number;
  baseHi: number;
  mortarShade: number;
  bevelHi: number;
  bevelLo: number;
  vGrad: number; // extra darkening from top to bottom of each brick (0 = none)
  grain: number;
  bevelRamp?: number; // ramp used for top/left highlight bevel (defaults to ramp)
  tintChance?: number;
  tintRamp?: number;
  tintLo?: number;
  tintHi?: number;
  chipChance?: number;
  pit?: number;
  mortarRamp?: number;
}

function brickPixel(x: number, y: number, o: BrickOpts): number {
  const rowH = S / o.rows;
  const colW = S / o.cols;
  const row = Math.floor(y / rowH);
  const shift = o.stagger && row % 2 === 1 ? colW / 2 : 0;
  const u = W(Math.floor(x + shift));
  const col = Math.floor(u / colW);
  const lx = u - col * colW;
  const ly = y - row * rowH;

  const chipper = hash2(col, row, o.seed + 41);
  let chip = 0;
  if (o.chipChance && chipper < o.chipChance) chip = 1 + Math.floor(hash2(col, row, o.seed + 43) * 4);
  const csz = 2 + Math.floor(hash2(col, row, o.seed + 47) * 3.2);
  const colBase = colW - o.mortarW;
  const rowBase = rowH - o.mortarH;
  const ax = lx - o.mortarW;
  const ay = ly - o.mortarH;

  let isMortar = lx < o.mortarW || ly < o.mortarH;
  if (!isMortar && chip) {
    const inChip =
      chip === 1
        ? ax + ay < csz
        : chip === 2
          ? colBase - 1 - ax + ay < csz
          : chip === 3
            ? ax + (rowBase - 1 - ay) < csz
            : colBase - 1 - ax + (rowBase - 1 - ay) < csz;
    if (inChip) isMortar = true;
  }
  if (isMortar) {
    const mr = o.mortarRamp ?? RAMP.GREY;
    const n = periodicFbm(x / S, y / S, 16, 2, o.seed + 5);
    const m = n > 0.62 ? 1 : n < 0.34 ? -1 : 0;
    // bright pixel under a chipped arch for a bit of relief
    if (!(lx < o.mortarW || ly < o.mortarH)) return pi(mr, clamp(o.mortarShade + (hash2(x, y, o.seed + 3) < 0.35 ? 1 : 0), 0, 15));
    return pi(mr, clamp(o.mortarShade + m, 0, 15));
  }

  let ramp = o.ramp;
  let base = o.baseLo + hash2(col, row, o.seed) * (o.baseHi - o.baseLo);
  if (o.tintChance && hash2(col, row, o.seed + 17) < o.tintChance) {
    ramp = o.tintRamp!;
    const tl = o.tintLo ?? o.baseLo;
    const th = o.tintHi ?? o.baseHi;
    base = tl + hash2(col, row, o.seed + 29) * (th - tl);
  }
  let s = base;
  // vertical gradient per brick
  s += o.vGrad * (0.5 - (ay + 0.5) / rowBase) * -1;
  // bevel
  const topLeft = ay === 0 || ax === 0;
  const bottomRight = ax === colBase - 1 || ay === rowBase - 1;
  if (topLeft) s += o.bevelHi;
  if (ax === 0 && ay === 0) s += o.bevelHi * 0.5;
  if (bottomRight) s += o.bevelLo;
  if (ax === colBase - 1 && ay === rowBase - 1) s += o.bevelLo * 0.5;
  // second-row subtle shadow (right edge)
  if (ax === colBase - 2 && ay > 1) s -= 0.8;
  // grain
  const g = periodicFbm(x / S, y / S, 16, 2, o.seed + 3) - 0.5;
  s += g * o.grain;
  if (o.pit && hash2(x, y, o.seed + 9) < o.pit) s -= 1.6;

  let useRamp = ramp;
  if (o.bevelRamp !== undefined && topLeft && base > 0) {
    // use the bevel ramp for the highlight edge (e.g. grey rim on navy blocks)
    const b = clamp(Math.round(base + o.bevelHi + 1), 0, 15);
    if (ramp === o.ramp) return pi(o.bevelRamp, b);
  }
  return pi(useRamp, clamp(Math.round(s), 0, 15));
}

function fillBricks(c: PixelCanvas, o: BrickOpts): void {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) c.set(x, y, brickPixel(x, y, o));
}

function drawCrack(c: PixelCanvas, rng: Rng, x: number, y: number, len: number, col: number, dirX: number, dirY: number, branch = true): void {
  let cx = Math.round(x);
  let cy = Math.round(y);
  for (let i = 0; i < len; i++) {
    wset(c, cx, cy, col);
    const r = rng.f();
    if (r < 0.5) {
      cx += dirX;
      cy += dirY;
    } else if (r < 0.72) {
      cx += dirX + (rng.chance(0.5) ? 1 : -1);
      cy += dirY;
    } else if (r < 0.86) {
      cx += -dirY;
      cy += dirX;
    } else if (r < 0.95) {
      cx += dirY;
      cy += -dirX;
    }
    if (branch && rng.chance(0.06) && len - i > 5) {
      const bx = cx;
      const by = cy;
      let bdx = -dirY || (rng.chance(0.5) ? 1 : -1);
      let bdy = dirX;
      for (let k = 0; k < 4; k++) {
        wset(c, bx + bdx * k + (k > 1 ? (bdx > 0 ? 1 : -1) : 0), by + bdy * k, col);
      }
    }
  }
}

function genWallBrickGrey(): PixelCanvas {
  const c = newTex();
  const o: BrickOpts = {
    seed: 101,
    rows: 4,
    cols: 2,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.GREY,
    baseLo: 7.2,
    baseHi: 10.4,
    mortarShade: 2,
    bevelHi: 2.2,
    bevelLo: -2.4,
    vGrad: 1.0,
    grain: 3.4,
    tintChance: 0.14,
    tintRamp: RAMP.SAND,
    tintLo: 5.6,
    tintHi: 7.6,
    chipChance: 0.55,
    pit: 0.035,
  };
  fillBricks(c, o);
  // cracks
  const rng = new Rng(1011);
  drawCrack(c, rng, 12, 3, 11, pi(RAMP.GREY, 2), 1, 0);
  drawCrack(c, rng, 46, 36, 13, pi(RAMP.GREY, 2), -1, 0);
  drawCrack(c, rng, 28, 20, 7, pi(RAMP.GREY, 3), 0, 1, false);
  // a couple of small dark chips / holes
  for (let i = 0; i < 5; i++) {
    const x = rng.int(0, 63);
    const y = rng.int(0, 63);
    if (wget(c, x, y) >= 0) {
      wset(c, x, y, pi(RAMP.GREY, 3));
      wset(c, x + 1, y, pi(RAMP.GREY, 4));
    }
  }
  return c;
}

function genWallBrickMoss(): PixelCanvas {
  const c = newTex();
  const o: BrickOpts = {
    seed: 202,
    rows: 4,
    cols: 4,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.GREY,
    baseLo: 4.2,
    baseHi: 6.8,
    mortarShade: 1,
    bevelHi: 1.6,
    bevelLo: -1.8,
    vGrad: 0.8,
    grain: 3.2,
    tintChance: 0.3,
    tintRamp: RAMP.MOSS,
    tintLo: 2.4,
    tintHi: 4.4,
    chipChance: 0.5,
    pit: 0.04,
  };
  fillBricks(c, o);
  const rng = new Rng(2022);
  // moss drips running down from mortar lines
  const starts: Array<[number, number, number]> = [
    [5, 16, 20],
    [13, 34, 12],
    [22, 2, 24],
    [29, 18, 16],
    [37, 36, 20],
    [44, 4, 14],
    [52, 20, 26],
    [59, 50, 14],
    [9, 50, 12],
    [33, 50, 10],
  ];
  for (const [sx, sy, len] of starts) {
    let x = sx;
    for (let i = 0; i < len; i++) {
      const y = sy + i;
      const fade = i / len;
      const w = fade < 0.5 ? 2 : fade < 0.8 ? 1 : 0;
      for (let k = -w; k <= w; k++) {
        const edge = Math.abs(k) === w;
        if (edge && hash2(x + k, y, 77) > 0.72 - fade * 0.25) continue;
        const s = lerp(7.2, 4.0, fade) + (k < 0 ? 0.9 : k > 0 ? -0.9 : 0) + (hash2(x + k, y, 13) - 0.5) * 1.4;
        wset(c, x + k, y, pi(RAMP.MOSS, clamp(Math.round(s), 1, 12)));
      }
      if (rng.chance(0.3)) x += rng.chance(0.5) ? 1 : -1;
    }
  }
  // lichen patches / clumps with highlights
  const clumps: Array<[number, number, number]> = [
    [10, 24, 5],
    [42, 12, 4.5],
    [50, 44, 6],
    [24, 42, 4],
    [36, 28, 3.5],
    [60, 10, 3.5],
    [2, 40, 3.5],
  ];
  for (const [cx, cy, r] of clumps) {
    wellipse(c, cx, cy, r, r * 0.8, (nx, ny, x, y) => {
      const d = nx * nx + ny * ny;
      const n = periodicFbm(x / S, y / S, 16, 2, 909);
      if (d > 0.62 + (n - 0.5) * 0.7) return -1;
      const lam = -nx * 0.5 - ny * 0.6 + Math.sqrt(Math.max(0, 1 - d)) * 0.6;
      const s = 4.4 + lam * 3.0 + (hash2(x, y, 5) - 0.5) * 1.2;
      const ramp = s > 7.4 && hash2(x, y, 8) < 0.3 ? RAMP.GREEN : RAMP.MOSS;
      return pi(ramp, clamp(Math.round(s), 2, 9));
    });
  }
  // wet sheen sparse specks
  for (let i = 0; i < 26; i++) {
    const x = rng.int(0, 63);
    const y = rng.int(0, 63);
    const cur = wget(c, x, y);
    const r = Math.floor(cur / 16);
    if (r === RAMP.GREY && cur % 16 >= 5) wset(c, x, y, pi(RAMP.TEAL, 6));
  }
  return c;
}

function genWallCrypt(name: string, seed: number, clean = false): PixelCanvas {
  const c = newTex();
  const o: BrickOpts = {
    seed,
    rows: 2,
    cols: 2,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.NAVY,
    baseLo: clean ? 4.2 : 3.4,
    baseHi: clean ? 6.0 : 5.4,
    mortarShade: 1,
    bevelHi: 2.2,
    bevelLo: -1.8,
    vGrad: 0.8,
    grain: 2.6,
    bevelRamp: RAMP.GREY,
    mortarRamp: RAMP.GREY,
    tintChance: 0.28,
    tintRamp: RAMP.GREY,
    tintLo: 4.0,
    tintHi: 5.6,
    chipChance: clean ? 0.3 : 0.6,
  };
  fillBricks(c, o);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let col = c.get(x, y);
      let ramp = Math.floor(col / 16);
      let s = col % 16;
      // damp stains: dark cool patches with dithered boundary
      const n = periodicFbm(x / S, y / S, 4, 3, seed + 71);
      const thr = clean ? 0.63 : 0.56;
      if (n > thr) {
        const k = (n - thr) / (1 - thr);
        if (wdither(x, y) < k * 2.2) {
          if (ramp === RAMP.NAVY || ramp === RAMP.GREY) {
            ramp = RAMP.NAVY;
            s = lerp(s, 2.2, clamp(k * 1.3, 0, 0.85));
          }
        }
      }
      // mineral streaks: subtle teal cold sheen in crevices
      const n2 = periodicFbm(x / S, y / S, 8, 2, seed + 173);
      if (!clean && n2 > 0.7 && wdither(x + 2, y) < (n2 - 0.7) * 5 && (ramp === RAMP.NAVY || ramp === RAMP.GREY)) {
        const s2 = s - 1.2;
        col = pi(RAMP.NAVY, clamp(Math.round(s2), 1, 15));
        c.set(x, y, col);
        continue;
      }
      c.set(x, y, pi(ramp, clamp(Math.round(s), 0, 15)));
    }
  }
  const rng = new Rng(seed * 7 + 3);
  const dark = pi(RAMP.GREY, 1);
  if (!clean) {
    drawCrack(c, rng, 20, 2, 14, dark, 0, 1);
    drawCrack(c, rng, 50, 34, 16, dark, 1, 1);
    drawCrack(c, rng, 8, 30, 10, pi(RAMP.GREY, 2), 1, 0);
  } else {
    drawCrack(c, rng, 28, 4, 8, pi(RAMP.GREY, 2), 0, 1, false);
  }
  // small edge nicks on blocks
  for (let i = 0; i < (clean ? 3 : 7); i++) {
    const x = rng.int(0, 63);
    const y = rng.int(0, 63);
    const cur = c.get(x, y);
    const r = Math.floor(cur / 16);
    if (r === RAMP.NAVY || r === RAMP.GREY) {
      wset(c, x, y, pi(r === RAMP.NAVY ? RAMP.GREY : RAMP.NAVY, clamp((cur % 16) - 2, 1, 15)));
    }
  }
  // clean secret door: subtle recessed seam frame at the tile border
  if (name === "door_secret") {
    for (let i = 0; i < S; i++) {
      const cur = c.get(i, 0);
      c.set(i, 0, pi(RAMP.GREY, clamp((cur % 16) - 1, 1, 15)));
      const cur2 = c.get(0, i);
      c.set(0, i, pi(RAMP.GREY, clamp((cur2 % 16) - 1, 1, 15)));
    }
  }
  return c;
}

// ===========================================================================
// Wood
// ===========================================================================

function woodBaseShade(x: number, y: number, seed: number, base: number, grainAmp: number): number {
  // vertical wavy grain via periodic noise sampled anisotropically
  const n1 = periodicFbm(x / S, y / S, 4, 2, seed + 1) - 0.5;
  const n2 = periodicValueNoise(x * 0.5, y * 0.07, 64, seed + 2) - 0.5; // hmm not periodic-safe; used only as low amp
  return base + n1 * grainAmp + (y % 64 < 64 ? n2 * grainAmp * 0.35 : 0);
}

function genWallWood(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(303);
  const pw = 16;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const p = Math.floor(x / pw);
      const lx = x - p * pw;
      // gap at lx = 0, highlight at lx = 1, shadow at lx = 14/15
      if (lx === 0) {
        c.set(x, y, pi(RAMP.BROWN, hash2(x, y >> 1, 3) < 0.25 ? 2 : 1));
        continue;
      }
      const base = 4.6 + hash2(p, 1, 303) * 1.7;
      let s = woodBaseShade(x, y, 303 + p, base, 2.2);
      // gradient across plank
      s += ((7.5 - lx) / 7.5) * 0.9;
      if (lx === 1) s += 1.3;
      if (lx === 14) s -= 1.0;
      if (lx === 15) s -= 1.8;
      // fine vertical fibre streaks (chunky, not static)
      const fib = hash2(x, Math.floor(y / 4), 303 + p * 7);
      s += (fib - 0.5) * 1.1;
      c.set(x, y, pi(RAMP.BROWN, clamp(Math.round(s), 1, 12)));
    }
  }
  // explicit grain lines (meandering dark streaks)
  for (let p = 0; p < 4; p++) {
    const lines = 2 + (p % 2);
    for (let li = 0; li < lines; li++) {
      const gx = p * pw + 3 + rng.int(0, 9);
      const ph = rng.range(0, Math.PI * 2);
      const amp = rng.range(0.6, 1.5);
      const y0 = rng.int(0, 63);
      const len = rng.int(20, 52);
      for (let i = 0; i < len; i++) {
        const y = y0 + i;
        const x = p * pw + clamp(gx - p * pw + Math.round(Math.sin(y * 0.22 + ph) * amp), 2, 13);
        const cur = wget(c, x, y);
        if (Math.floor(cur / 16) === RAMP.BROWN) {
          wset(c, x, y, pi(RAMP.BROWN, clamp((cur % 16) - 2, 1, 15)));
        }
      }
    }
  }
  // knots
  for (const [kx, ky, pr] of [
    [22, 38, 2.6],
    [50, 14, 2.2],
    [40, 52, 2.0],
  ] as Array<[number, number, number]>) {
    wellipse(c, kx, ky, pr + 1.2, pr * 1.5 + 0.8, (nx, ny, x, y) => {
      const cur = wget(c, x, y);
      return pi(RAMP.BROWN, clamp((cur % 16) - 2, 1, 15));
    });
    wellipse(c, kx, ky, pr * 0.55, pr * 0.85, (nx, ny, x, y) => pi(RAMP.BROWN, 1 + Math.round((1 - (nx * nx + ny * ny)) * 2)));
  }
  // iron nails near top & bottom of each plank
  for (let p = 0; p < 4; p++) {
    for (const ny of [9, 55]) {
      const nx = p * pw + 8;
      wset(c, nx, ny, pi(RAMP.GREY, 11));
      wset(c, nx - 1, ny, pi(RAMP.GREY, 7));
      wset(c, nx + 1, ny, pi(RAMP.GREY, 4));
      wset(c, nx, ny - 1, pi(RAMP.GREY, 8));
      wset(c, nx, ny + 1, pi(RAMP.GREY, 3));
      wset(c, nx + 1, ny + 1, pi(RAMP.BROWN, 1));
    }
  }
  return c;
}

// ===========================================================================
// Iron wall
// ===========================================================================

function genWallIron(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(404);
  const plate = 32;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const px = Math.floor(x / plate);
      const py = Math.floor(y / plate);
      const lx = x - px * plate;
      const ly = y - py * plate;
      const pr = hash2(px, py, 404);
      if (lx < 2 || ly < 2) {
        // seam: vertical seam (lx<2) vs horizontal seam (ly<2)
        const s = (lx === 0 || ly === 0) ? 1 : 2;
        const n = hash2(x, y, 19) < 0.3 ? 1 : 0;
        c.set(x, y, pi(RAMP.GREY, clamp(s + n, 0, 15)));
        continue;
      }
      let s = 4.4 + pr * 2.0;
      // bevel: top-left highlight, bottom-right shadow
      if (ly === 2 || lx === 2) s += 2.6;
      if (ly === 3 || lx === 3) s += 0.8;
      if (ly === plate - 1 || lx === plate - 1) s -= 1.9;
      if (ly === plate - 2 || lx === plate - 2) s -= 0.6;
      // hammered / brushed texture: horizontal bands
      const n = periodicFbm(x / S, y / S, 16, 2, 404 + px * 3 + py * 5) - 0.5;
      s += n * 2.6;
      const streak = hash2(Math.floor(x / 5), y, 404 + px) - 0.5;
      s += streak * 0.9;
      // rivets at plate corners
      const rvx = [6, 25];
      const rvy = [6, 25];
      let isRivet = false;
      for (const rx of rvx) {
        for (const ry of rvy) {
          const dx = lx - rx;
          const dy = ly - ry;
          const d2 = dx * dx + dy * dy;
          if (d2 <= 4.6) {
            isRivet = true;
            // 3x3-ish rivet: highlight top-left, dark bottom-right
            const rs = 8.5 - dx * 1.3 - dy * 1.3 - (dx * dx + dy * dy) * 0.15;
            c.set(x, y, pi(RAMP.GREY, clamp(Math.round(rs), 2, 13)));
          }
        }
      }
      if (isRivet) continue;
      // rivet contact shadows (bottom-right of rivet)
      for (const rx of rvx) {
        for (const ry of rvy) {
          const dx = lx - (rx + 1);
          const dy = ly - (ry + 1);
          if (dx >= 0 && dx <= 2 && dy >= 0 && dy <= 2 && dx + dy >= 1 && dx + dy <= 3) s -= 2.2;
        }
      }
      c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 12)));
    }
  }
  // rust streaks dripping from rivets & seams
  const streaks: Array<[number, number, number]> = [];
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const ox = px * plate;
      const oy = py * plate;
      streaks.push([ox + 6, oy + 9, 9 + rng.int(0, 5)]);
      streaks.push([ox + 25, oy + 9, 7 + rng.int(0, 6)]);
      streaks.push([ox + 15, oy + 2, 6 + rng.int(0, 6)]);
    }
  }
  for (const [sx, sy, len] of streaks) {
    let x = sx;
    for (let i = 0; i < len; i++) {
      const y = sy + i;
      const fade = i / len;
      const w = fade < 0.35 ? 1 : 0;
      for (let k = -w; k <= w; k++) {
        if (k !== 0 && hash2(x + k, y, 55) > 0.55) continue;
        const cur = wget(c, x + k, y);
        if (Math.floor(cur / 16) !== RAMP.GREY) continue;
        const s = lerp(5.2, 2.6, fade) + (hash2(x + k, y, 21) - 0.5) * 1.2;
        wset(c, x + k, y, pi(RAMP.RUST, clamp(Math.round(s), 1, 9)));
      }
      if (rng.chance(0.18)) x += rng.chance(0.5) ? 1 : -1;
    }
  }
  // rust blotches along the bottom of each plate (dithered)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const ly = y % plate;
      if (ly < 20) continue;
      const n = periodicFbm(x / S, y / S, 8, 3, 808);
      const k = (n - 0.5) * 2 + (ly - 20) / 14;
      if (k > 0.42 && wdither(x, y) < (k - 0.42) * 3.2) {
        const cur = c.get(x, y);
        if (Math.floor(cur / 16) === RAMP.GREY && cur % 16 < 9) {
          const rs = 2.6 + hash2(x, y, 3) * 2.4 + (ly > 28 ? 0.6 : 0);
          c.set(x, y, pi(RAMP.RUST, clamp(Math.round(rs), 1, 8)));
        }
      }
    }
  }
  // scratches
  const scratch = pi(RAMP.GREY, 9);
  wline(c, 36, 12, 48, 8, scratch);
  wline(c, 10, 42, 18, 36, scratch);
  wline(c, 46, 44, 54, 46, pi(RAMP.GREY, 8));
  return c;
}

// ===========================================================================
// Banner wall
// ===========================================================================

function genWallBanner(): PixelCanvas {
  const c = newTex();
  // crypt stone backing (grey ashlar, darker behind banner)
  const o: BrickOpts = {
    seed: 505,
    rows: 4,
    cols: 2,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.GREY,
    baseLo: 4.6,
    baseHi: 7.4,
    mortarShade: 1,
    bevelHi: 1.8,
    bevelLo: -2.0,
    vGrad: 0.8,
    grain: 3.0,
    tintChance: 0.1,
    tintRamp: RAMP.SAND,
    tintLo: 4.0,
    tintHi: 5.0,
    chipChance: 0.5,
    pit: 0.03,
  };
  fillBricks(c, o);
  const rng = new Rng(5050);
  drawCrack(c, rng, 4, 20, 10, pi(RAMP.GREY, 1), 1, 1);
  drawCrack(c, rng, 56, 44, 11, pi(RAMP.GREY, 1), -1, 1);

  // --- Banner ---
  const bx0 = 16;
  const bx1 = 47; // inclusive, 32 wide
  const top = 7;
  // rod
  for (let x = 11; x <= 52; x++) {
    const isFinial = x <= 13 || x >= 50;
    for (let y = 5; y <= 8; y++) {
      if (isFinial) {
        const s = 9 - Math.abs(y - 6.5) * 1.6 - (x <= 13 ? 0.5 : 1.2);
        wset(c, x, y, pi(RAMP.GOLD, clamp(Math.round(s), 3, 13)));
      } else {
        const s = y === 5 ? 8 : y === 8 ? 2 : y === 6 ? 6 : 4;
        wset(c, x, y, pi(RAMP.BROWN, s));
      }
    }
  }
  // rod finial tips
  wset(c, 10, 6, pi(RAMP.GOLD, 10));
  wset(c, 10, 7, pi(RAMP.GOLD, 5));
  wset(c, 53, 6, pi(RAMP.GOLD, 10));
  wset(c, 53, 7, pi(RAMP.GOLD, 5));

  // bottom edge: tattered, swallow-tail with ragged strips
  const bottomLen = (x: number): number => {
    // x from 16..47 → relative 0..31
    const rx = x - bx0;
    // deep torn V shapes + ragged tail
    let len = 41;
    // left tail strip longer, middle torn up, right tail with notch
    len -= Math.round(Math.abs(rx - 15.5) * 0.55); // swallowtail higher in middle
    if (rx >= 4 && rx <= 7) len -= 3;
    if (rx >= 11 && rx <= 13) len -= 4;
    if (rx >= 18 && rx <= 20) len -= 2;
    if (rx >= 24 && rx <= 26) len += 2;
    if (rx === 9 || rx === 10) len -= 5;
    if (rx === 28) len -= 4;
    len += Math.round(Math.sin(rx * 1.9) * 1.2);
    return len;
  };

  for (let x = bx0; x <= bx1; x++) {
    const rx = x - bx0;
    // wavy right edge: trim a pixel or two on the right columns near bottom
    const bl = bottomLen(x);
    for (let ry = 0; ry < bl; ry++) {
      const y = top + 1 + ry;
      // vertical folds
      const u = rx / 31;
      const fold = Math.sin(u * Math.PI * 5 + 0.4) * 0.6 + Math.sin(u * Math.PI * 2 + 1.2) * 0.4;
      let s = 6.2 + fold * 2.2 - u * 0.8 + (0.55 - ry / 60) * 1.0;
      // top gather shadow
      if (ry < 2) s -= 1.8;
      if (ry === 2) s += 1.2; // rod highlight
      // grain
      s += (hash2(x, Math.floor(y / 2), 515) - 0.5) * 0.9;
      // ragged bottom edge: darken last 2 rows on some columns
      const isLast = ry >= bl - 1;
      const isLast2 = ry >= bl - 2;
      if (isLast && hash2(x, 77, 4) < 0.8) s -= 2.2;
      else if (isLast2) s -= 0.7;
      // holes / tears
      const holeNoise = periodicFbm(x / S, (y - top) / S, 8, 2, 606);
      const hole = (rx === 25 && ry > 30 && ry < 34) || (rx === 24 && ry > 31 && ry < 33) || (rx === 6 && ry > 33 && ry < 36);
      if (hole) {
        wset(c, x, y, pi(RAMP.GREY, 2));
        continue;
      }
      if (holeNoise > 0.69 && ry > 26 && hash2(x, y, 8) < 0.35) s -= 1.6;
      // left/right edge outline
      if (rx === 0 || rx === 31) s -= 1.6;
      wset(c, x, y, pi(RAMP.RED, clamp(Math.round(s), 1, 12)));
    }
    // dark under-shadow below the tattered edge (cast shadow on wall)
    for (let d = 0; d < 2; d++) {
      const cur = wget(c, x, top + 1 + bl + d);
      const r = Math.floor(cur / 16);
      if (r === RAMP.GREY) wset(c, x, top + 1 + bl + d, pi(RAMP.GREY, clamp((cur % 16) - 2, 0, 15)));
    }
  }

  // gold trim: vertical stripes near edges, with a worn dashed look
  for (let ry = 2; ry < 39; ry++) {
    for (const txv of [bx0 + 2, bx0 + 3, bx1 - 3, bx1 - 2]) {
      const y = top + 1 + ry;
      // follow the tattered bottom
      const rxT = txv - bx0;
      if (ry >= bottomLen(txv) - 1) continue;
      const worn = hash2(txv, y, 909) < 0.16;
      const s = txv < 32 ? 9.2 : 6.4;
      if (!worn) wset(c, txv, y, pi(RAMP.GOLD, clamp(Math.round(s + (hash2(txv, y, 3) - 0.5) * 1.6), 3, 12)));
    }
  }
  // horizontal gold band near the top
  for (let x = bx0 + 2; x <= bx1 - 2; x++) {
    const y = top + 4;
    if (wget(c, x, y) < 0) continue;
    if (hash2(x, y, 44) < 0.12) continue;
    wset(c, x, y, pi(RAMP.GOLD, x < 32 ? 9 : 7));
    if (hash2(x, y, 45) < 0.5) wset(c, x, y + 1, pi(RAMP.GOLD, x < 32 ? 6 : 4));
  }

  // sigil: gold crown with ash-flame beneath, centered ~ (32, 25)
  const cx = 32;
  const cy = 25;
  const gold = (dx: number, dy: number, base = 9): number => {
    // bevel: top-left bright, bottom-right darker
    return pi(RAMP.GOLD, clamp(Math.round(base - dx * 0.55 - dy * 0.65), 2, 13));
  };
  // crown points (3 peaks + small side points)
  const crownRows: Array<[number, number, number]> = []; // [dxMin, dxMax, dy]
  // peaks: rows from top
  const crown = [
    // y offset, spans (dxMin..dxMax inclusive)
    [0, -7, -6],
    [0, 0, 0],
    [0, 6, 6],
    [1, -7, -6],
    [1, -1, 1],
    [1, 5, 7],
    [2, -7, -5],
    [2, -2, 2],
    [2, 5, 6],
    [3, -6, -5],
    [3, -3, -1],
    [3, 1, 2],
    [3, 4, 6],
    [4, -6, 6],
    [5, -6, 6],
    [6, -6, 6], // base band top
    [7, -6, 6], // base band
    [8, -5, 5],
  ];
  for (const [dy, a, b] of crown) {
    for (let dx = a; dx <= b; dx++) {
      const inBand = dy >= 6;
      const gem = inBand && dy === 7 && (dx === -3 || dx === 0 || dx === 3);
      if (gem) {
        wset(c, cx + dx, cy + dy, pi(RAMP.RED, 10));
      } else {
        wset(c, cx + dx, cy + dy, gold(dx, dy, dy <= 1 ? 10 : 8.6));
      }
    }
  }
  // gems on the crown band → read as darker red jewels with highlight
  wset(c, cx - 3, cy + 7, pi(RAMP.RED, 11));
  wset(c, cx, cy + 7, pi(RAMP.RED, 12));
  wset(c, cx + 3, cy + 7, pi(RAMP.RED, 11));
  // outline under crown (dark)
  for (let dx = -6; dx <= 6; dx++) {
    const cur = wget(c, cx + dx, cy + 9);
    if (Math.floor(cur / 16) === RAMP.RED) wset(c, cx + dx, cy + 9, pi(RAMP.RED, 2));
  }
  // ash flame emblem below crown (stylised, 3 tongues)
  const flame: Array<[number, number]> = [
    [0, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [-1, 2],
    [0, 2],
    [1, 2],
    [-2, 2],
    [2, 2],
    [-1, 3],
    [0, 3],
    [1, 3],
    [-2, 3],
    [2, 3],
    [0, 4],
    [-1, 4],
    [1, 4],
  ];
  for (const [dx, dy] of flame) {
    const s = 10 - dy * 1.4 - Math.abs(dx) * 0.9;
    wset(c, cx + dx, cy + 10 + dy, pi(RAMP.GOLD, clamp(Math.round(s), 4, 12)));
  }
  wset(c, cx, cy + 10, pi(RAMP.GOLD, 13));
  wset(c, cx, cy + 11, pi(RAMP.GOLD, 12));
  return c;
}

// ===========================================================================
// Skull wall
// ===========================================================================

function drawSkullOn(c: PixelCanvas, cx: number, cy: number, opts: { jade?: boolean; tilt?: number; jaw?: boolean } = {}): void {
  const dark = pi(RAMP.GREY, 0);
  // shadow / cavity glow behind (drawn before)
  // cranium
  wellipse(c, cx, cy - 2.5, 6.4, 5.8, (nx, ny, x, y) => {
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const lam = nx * -0.5 + ny * -0.6 + nz * 0.62;
    const s = 8.6 + lam * 4.6 + (hash2(x, y, 31) - 0.5) * 0.9;
    return pi(RAMP.SAND, clamp(Math.round(s), 4, 14));
  });
  // cheek / jaw block
  for (let dy = 2; dy <= 6; dy++) {
    const half = dy <= 4 ? 4.6 - (dy - 2) * 0.35 : 3.4 - (dy - 4) * 0.7;
    for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
      const x = cx + dx;
      const y = cy + dy;
      const lit = 10.2 - dx * 0.55 - (dy - 2) * 0.55 + (hash2(x, y, 9) - 0.5) * 0.8;
      wset(c, x, y, pi(RAMP.SAND, clamp(Math.round(lit), 3, 13)));
    }
  }
  // eye sockets (angled inward → menacing)
  const socket = (sx: number, sy: number, rx: number, ry: number): void => {
    wellipse(c, sx, sy, rx, ry, (nx, ny, x, y) => {
      const d = nx * nx + ny * ny;
      if (d < 0.55) return pi(RAMP.GREY, 0);
      return pi(RAMP.SAND, 2);
    });
  };
  socket(cx - 2.9, cy - 1.0, 2.3, 2.2);
  socket(cx + 2.9, cy - 1.0, 2.3, 2.2);
  // tiny glint deep in each socket
  if (opts.jade) {
    wset(c, cx - 3, cy - 1, pi(RAMP.GREEN, 9));
    wset(c, cx + 3, cy - 1, pi(RAMP.GREEN, 9));
  } else {
    wset(c, cx - 3, cy - 1, pi(RAMP.RED, 8));
    wset(c, cx + 3, cy - 1, pi(RAMP.RED, 8));
  }
  // nose hole
  wset(c, cx, cy + 2, dark);
  wset(c, cx - 1, cy + 2, pi(RAMP.SAND, 2));
  wset(c, cx + 1, cy + 2, pi(RAMP.SAND, 2));
  wset(c, cx, cy + 3, dark);
  // teeth lines
  if (opts.jaw !== false) {
    for (let dx = -2; dx <= 2; dx++) {
      wset(c, cx + dx, cy + 5, pi(RAMP.SAND, 2));
    }
    for (let dx = -1; dx <= 1; dx += 2) wset(c, cx + dx, cy + 6, pi(RAMP.SAND, 1));
  }
  // cranium crack
  wset(c, cx + 2, cy - 7, pi(RAMP.SAND, 4));
  wset(c, cx + 3, cy - 6, pi(RAMP.SAND, 4));
  wset(c, cx + 3, cy - 5, pi(RAMP.SAND, 5));
  // dark outline under shape
  wellipse(c, cx, cy + 1.5, 7.6, 7.2, (nx, ny, x, y) => {
    const cur = wget(c, x, y);
    if (cur >= 0 && Math.floor(cur / 16) === RAMP.SAND) {
      return pi(RAMP.SAND, clamp(Math.round((cur % 16) * 0.6), 1, 15));
    }
    return -1;
  });
  // actually the above darkens everything; re-apply shading inside skull
  wellipse(c, cx, cy - 2.5, 6.0, 5.4, (nx, ny, x, y) => {
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const lam = nx * -0.5 + ny * -0.6 + nz * 0.62;
    const s = 8.6 + lam * 4.6 + (hash2(x, y, 31) - 0.5) * 0.9;
    return pi(RAMP.SAND, clamp(Math.round(s), 4, 14));
  });
  // re-apply face features
  socket(cx - 2.9, cy - 1.0, 2.3, 2.2);
  socket(cx + 2.9, cy - 1.0, 2.3, 2.2);
  if (opts.jade) {
    wset(c, cx - 3, cy - 1, pi(RAMP.GREEN, 9));
    wset(c, cx + 3, cy - 1, pi(RAMP.GREEN, 9));
  } else {
    wset(c, cx - 3, cy - 1, pi(RAMP.RED, 9));
    wset(c, cx + 3, cy - 1, pi(RAMP.RED, 9));
  }
  wset(c, cx, cy + 2, dark);
  wset(c, cx - 1, cy + 2, pi(RAMP.SAND, 2));
  wset(c, cx + 1, cy + 2, pi(RAMP.SAND, 2));
  wset(c, cx, cy + 3, dark);
  for (let dy = 2; dy <= 6; dy++) {
    const half = dy <= 4 ? 4.6 - (dy - 2) * 0.35 : 3.4 - (dy - 4) * 0.7;
    for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
      const x = cx + dx;
      const y = cy + dy;
      // skip nose column and teeth if needed
      if (y === cy + 2 && Math.abs(dx) <= 1) continue;
      if (y === cy + 3 && dx === 0) continue;
      if (opts.jaw !== false && y === cy + 5) {
        wset(c, x, y, pi(RAMP.SAND, 2));
        continue;
      }
      if (opts.jaw !== false && y === cy + 6) {
        wset(c, x, y, pi(RAMP.SAND, dx === 0 ? 1 : 9));
        continue;
      }
      const lit = 10.2 - dx * 0.55 - (dy - 2) * 0.55 + (hash2(x, y, 9) - 0.5) * 0.8;
      wset(c, x, y, pi(RAMP.SAND, clamp(Math.round(lit), 3, 13)));
    }
  }
  // re-punch holes in case jaw re-apply overwrote
  for (let dy = 5; dy <= 6; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dy === 5) wset(c, cx + dx, cy + dy, pi(RAMP.SAND, 2));
      else if (Math.abs(dx) === 1) wset(c, cx + dx, cy + dy, pi(RAMP.SAND, 1));
    }
  }
  wset(c, cx, cy + 2, dark);
  wset(c, cx, cy + 3, dark);
}

function genWallSkull(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(606);
  // masonry background: 2x2 niches of 32x32 inside stone blocks
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nx0 = Math.floor(x / 32);
      const ny0 = Math.floor(y / 32);
      const lx = x % 32;
      const ly = y % 32;
      // stone pillars: | between niches (lx < 5) and top stone (ly < 3)
      const isPillar = lx < 5 || ly < 3;
      if (isPillar) {
        const g = periodicFbm(x / S, y / S, 16, 2, 616) - 0.5;
        let s = 5.2 + hash2(nx0, ny0, 616) * 1.6 + g * 3.0;
        if (lx === 0 || lx === 4) s -= 1.8;
        if (lx === 1) s += 1.4;
        if (ly === 0) s += 1.2;
        if (ly === 2) s -= 1.6;
        c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 11)));
        continue;
      }
      // niche interior: arched recess (dark)
      const rx = lx - 16;
      const ry = ly - 17;
      const archR = 11.5;
      const inArch = Math.abs(rx) < 12 && ry > -10 && ry < 14 && (ry < 2 ? rx * rx + (ry + 2) * (ry + 2) * 0.85 < 13 * 13 : true);
      if (!inArch) {
        // stone between arches
        const g = periodicFbm(x / S, y / S, 16, 2, 617) - 0.5;
        let s = 5.6 + hash2(nx0, ny0, 617) * 1.4 + g * 2.8;
        if (ry >= 13) s -= 1.4;
        c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 11)));
        continue;
      }
      // deep recess: darker toward edges, slight glow of wall behind skull
      const depth = clamp(1 - Math.hypot(rx / 12, (ry - 3) / 13), 0, 1);
      const n = periodicFbm(x / S, y / S, 16, 2, 618) - 0.5;
      // arch inner rim highlight (top-left) / shadow
      const edgeDist = Math.min(12 - Math.abs(rx), 12 - ry);
      let s = 1.6 + depth * 2.2 + n * 1.2 + (rx < 0 ? 0.5 : -0.3);
      if (ry < 2 && Math.hypot(rx, ry + 2) > 10.8) s += 1.2;
      if (Math.abs(rx) > 10) s -= 0.8;
      c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 0, 6)));
      void edgeDist;
      void archR;
    }
  }
  // bones piled at the bottom of each niche + skulls
  const centers: Array<[number, number, boolean]> = [
    [16, 16, false],
    [48, 15, true],
    [15, 47, true],
    [48, 47, false],
  ];
  for (const [cx, cy, jade] of centers) {
    // shadow under bones
    wellipse(c, cx, cy + 9, 12, 3.4, (nx, ny) => (nx * nx + ny * ny < 0.75 ? pi(RAMP.GREY, 0) : -1));
    // crossbones at bottom
    const bone = (x0: number, y0: number, x1: number, y1: number): void => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n);
        const y = Math.round(y0 + ((y1 - y0) * i) / n);
        wset(c, x, y, pi(RAMP.SAND, 9));
        wset(c, x, y + 1, pi(RAMP.SAND, 5));
        if (i === 0 || i === n) {
          wset(c, x - 1, y, pi(RAMP.SAND, 11));
          wset(c, x + 1, y + 1, pi(RAMP.SAND, 4));
        }
      }
    };
    bone(cx - 9, cy + 9, cx + 8, cy + 6);
    bone(cx - 8, cy + 6, cx + 9, cy + 9);
    drawSkullOn(c, cx, cy, { jade });
  }
  // extra moss tint in corners of niches
  for (let i = 0; i < 40; i++) {
    const x = rng.int(0, 63);
    const y = rng.int(0, 63);
    const cur = c.get(x, y);
    if (Math.floor(cur / 16) === RAMP.GREY && cur % 16 <= 2) c.set(x, y, pi(RAMP.MOSS, clamp((cur % 16) + 1, 1, 4)));
  }
  // subtle crack across a pillar
  drawCrack(c, rng, 22, 1, 9, pi(RAMP.GREY, 1), 0, 1, false);
  return c;
}

// ===========================================================================
// Natural rock (tileable Voronoi)
// ===========================================================================

interface VPoint {
  x: number;
  y: number;
  h: number;
  tint: boolean;
}

function makeVoronoi(seed: number, n: number): { pts: VPoint[]; evalAt: (x: number, y: number) => { d1: number; d2: number; id: number } } {
  const rng = new Rng(seed);
  const pts: VPoint[] = [];
  // jittered grid gives more even chunk sizes than pure random
  const g = Math.ceil(Math.sqrt(n));
  for (let gy = 0; gy < g; gy++) {
    for (let gx = 0; gx < g; gx++) {
      if (pts.length >= n) break;
      pts.push({
        x: ((gx + rng.range(0.15, 0.85)) / g) * S,
        y: ((gy + rng.range(0.15, 0.85)) / g) * S,
        h: rng.f(),
        tint: rng.chance(0.28),
      });
    }
  }
  const evalAt = (x: number, y: number): { d1: number; d2: number; id: number } => {
    let d1 = 1e9;
    let d2 = 1e9;
    let id = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      let dx = Math.abs(x - p.x);
      if (dx > 32) dx = 64 - dx;
      let dy = Math.abs(y - p.y);
      if (dy > 32) dy = 64 - dy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = i;
      } else if (d < d2) d2 = d;
    }
    return { d1, d2, id };
  };
  return { pts, evalAt };
}

function genRock(name: string, seed: number, cells: number, ramp: number, lo: number, hi: number, crev: number, crevRamp: number, tintRamp: number): PixelCanvas {
  const c = newTex();
  const { pts, evalAt } = makeVoronoi(seed, cells);
  const H = (x: number, y: number): number => {
    const v = evalAt(W(x), W(y));
    const p = pts[v.id]!;
    return p.h * 4.2 - Math.min(v.d1, 9) * 0.42;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = evalAt(x, y);
      const p = pts[v.id]!;
      const edge = v.d2 - v.d1;
      let r = p.tint ? tintRamp : ramp;
      let s = lo + p.h * (hi - lo);
      const lit = (H(x - 1, y - 1) - H(x + 1, y + 1)) * 1.25;
      s += clamp(lit, -3.0, 3.0);
      // rock grain (chunky)
      s += (periodicFbm(x / S, y / S, 8, 2, seed + 5) - 0.5) * 2.4;
      // crevice between cells
      const cw = 1.9 + (periodicFbm(x / S, y / S, 16, 2, seed + 9) - 0.5) * 1.6;
      if (edge < cw) {
        const k = clamp(1 - edge / cw, 0, 1);
        s = lerp(s, crev, clamp(k * 1.45, 0, 1));
        if (k > 0.45) r = crevRamp;
      }
      // sub-facet shading: hard min/max highlights for faceted look
      if (lit > 2.2) s += 0.8;
      if (lit < -2.2) s -= 0.8;
      c.set(x, y, pi(r, clamp(Math.round(s), 0, 15)));
    }
  }
  // cracks
  const rng = new Rng(seed * 3 + 1);
  const crackCol = pi(crevRamp, 0);
  drawCrack(c, rng, rng.int(0, 63), rng.int(0, 63), 20, crackCol, 1, 1);
  drawCrack(c, rng, rng.int(0, 63), rng.int(0, 63), 16, crackCol, -1, 1);
  // lit edge next to main cracks (lower-right) — skip for simplicity
  return c;
}

// ===========================================================================
// Floors
// ===========================================================================

function genFloorFlag(): PixelCanvas {
  const c = newTex();
  const o: BrickOpts = {
    seed: 701,
    rows: 2,
    cols: 2,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.GREY,
    baseLo: 6.0,
    baseHi: 8.8,
    mortarShade: 1,
    bevelHi: 1.6,
    bevelLo: -1.9,
    vGrad: 0,
    grain: 2.6,
    tintChance: 0.2,
    tintRamp: RAMP.SAND,
    tintLo: 4.8,
    tintHi: 6.4,
    chipChance: 0.65,
    pit: 0.025,
  };
  fillBricks(c, o);
  // worn lighter centres on slabs (dithered soft patch)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = periodicFbm(x / S, y / S, 4, 2, 711);
      if (n > 0.55) {
        const cur = c.get(x, y);
        const r = Math.floor(cur / 16);
        const s = cur % 16;
        if ((r === RAMP.GREY || r === RAMP.SAND) && s >= 5 && s <= 11) {
          if (wdither(x, y) < (n - 0.55) * 2.4) {
            c.set(x, y, pi(r === RAMP.GREY ? RAMP.GREY : RAMP.SAND, clamp(s + 1, 0, 15)));
          }
        }
      }
    }
  }
  const rng = new Rng(7011);
  drawCrack(c, rng, 8, 6, 16, pi(RAMP.GREY, 2), 1, 0);
  drawCrack(c, rng, 40, 40, 13, pi(RAMP.GREY, 2), 1, 1);
  drawCrack(c, rng, 22, 46, 9, pi(RAMP.GREY, 2), 0, -1, false);
  return c;
}

function genFloorCobble(): PixelCanvas {
  const c = newTex();
  const cw = 16;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const row = Math.floor(y / cw);
      const shift = row % 2 === 1 ? cw / 2 : 0;
      const u = W(x + shift);
      const col = Math.floor(u / cw);
      const lx = u - col * cw;
      const ly = y - row * cw;
      const hx = (lx + 0.5 - cw / 2) / (cw / 2);
      const hy = (ly + 0.5 - cw / 2) / (cw / 2);
      // rounded-square cobble: superellipse-ish
      const rad = 0.86 + (hash2(col, row, 721) - 0.5) * 0.12;
      const d = Math.pow(Math.abs(hx), 2.6) + Math.pow(Math.abs(hy), 2.6);
      if (d > rad * rad) {
        // joint
        const n = hash2(x >> 1, y >> 1, 722);
        c.set(x, y, pi(RAMP.GREY, n < 0.3 ? 1 : 2));
        continue;
      }
      const nx = hx / rad;
      const ny = hy / rad;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)));
      const lam = nx * -0.5 + ny * -0.55 + nz * 0.67;
      const tint = hash2(col, row, 723) < 0.18;
      const base = 4.0 + lam * 4.6 + (hash2(col, row, 724) - 0.5) * 1.4;
      const ramp = tint ? RAMP.SAND : RAMP.GREY;
      c.set(x, y, pi(ramp, clamp(Math.round(base), 1, 10)));
    }
  }
  return c;
}

function genFloorMoss(): PixelCanvas {
  const c = newTex();
  const o: BrickOpts = {
    seed: 731,
    rows: 2,
    cols: 2,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.GREY,
    baseLo: 4.6,
    baseHi: 7.0,
    mortarShade: 1,
    bevelHi: 1.4,
    bevelLo: -1.8,
    vGrad: 0,
    grain: 2.6,
    tintChance: 0.2,
    tintRamp: RAMP.SAND,
    tintLo: 4.0,
    tintHi: 5.2,
    chipChance: 0.6,
    pit: 0.02,
  };
  fillBricks(c, o);
  const n1 = 12;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // moss mask
      const m = periodicFbm(x / S, y / S, 4, 3, 741);
      const mm = m + (periodicFbm(x / S, y / S, 8, 2, 742) - 0.5) * 0.18;
      const mossThr = 0.5;
      if (mm > mossThr - 0.08) {
        const prob = clamp((mm - (mossThr - 0.08)) / 0.12, 0, 1);
        if (wdither(x, y) < prob) {
          const depth = clamp((mm - mossThr) / 0.22, -1, 1.5);
          const fine = periodicFbm(x / S, y / S, 16, 2, 743) - 0.5;
          let s = 4.3 + depth * 2.2 + fine * 2.4;
          if (hash2(x, y, 744) < 0.05) s += 2.0; // bright moss sprigs
          const ramp = s > 6.6 && hash2(x, y, 745) < 0.45 ? RAMP.GREEN : RAMP.MOSS;
          c.set(x, y, pi(ramp, clamp(Math.round(s), 1, 10)));
          continue;
        }
      }
      // puddles in low areas: dark teal pools
      const p = periodicFbm(x / S, y / S, 4, 2, 751);
      const puddleThr = 0.615;
      if (p > puddleThr - 0.05) {
        const prob = clamp((p - (puddleThr - 0.05)) / 0.08, 0, 1);
        if (wdither(x + 1, y + 2) < prob) {
          const k = clamp((p - puddleThr) / 0.15, 0, 1);
          let s = 2.0 + k * 2.2;
          // ripple highlight ring near puddle centre (sparse)
          const ring = Math.abs(k - 0.62) < 0.07 && hash2(x, y, 752) < 0.4;
          if (ring) {
            c.set(x, y, pi(RAMP.TEAL, 8));
          } else {
            c.set(x, y, pi(k > 0.35 ? RAMP.TEAL : RAMP.NAVY, clamp(Math.round(s), 1, 7)));
          }
          continue;
        }
      }
    }
  }
  void n1;
  return c;
}

function genFloorBlood(): PixelCanvas {
  const c = newTex();
  const o: BrickOpts = {
    seed: 761,
    rows: 2,
    cols: 2,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.GREY,
    baseLo: 4.6,
    baseHi: 7.0,
    mortarShade: 1,
    bevelHi: 1.4,
    bevelLo: -1.8,
    vGrad: 0,
    grain: 2.4,
    bevelRamp: RAMP.GREY,
    tintChance: 0.35,
    tintRamp: RAMP.NAVY,
    tintLo: 3.4,
    tintHi: 4.8,
    chipChance: 0.55,
    pit: 0.025,
  };
  fillBricks(c, o);
  // dried blood stains: metaballs from a few centres
  const blobs: Array<[number, number, number]> = [
    [20, 22, 12],
    [31, 27, 9],
    [14, 31, 6],
    [44, 44, 10],
    [52, 38, 6],
    [42, 53, 6],
    [36, 50, 8],
    [10, 54, 5],
    [56, 12, 6],
    [48, 8, 4],
  ];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let field = 0;
      for (const [bx, by, br] of blobs) {
        let dx = Math.abs(x - bx);
        if (dx > 32) dx = 64 - dx;
        let dy = Math.abs(y - by);
        if (dy > 32) dy = 64 - dy;
        const d = Math.hypot(dx, dy);
        if (d < br) field += (1 - d / br) ** 2;
      }
      const n = periodicFbm(x / S, y / S, 8, 3, 771);
      const f = field + (n - 0.5) * 0.35;
      if (f > 0.08) {
        const prob = clamp((f - 0.08) / 0.12, 0, 1);
        if (wdither(x, y) < prob) {
          const k = clamp(f / 0.9, 0, 1);
          let s = 2.2 + k * 3.4 + (hash2(x, y, 772) - 0.5) * 1.0;
          // darker rim
          if (prob < 0.6) s -= 0.8;
          c.set(x, y, pi(RAMP.RED, clamp(Math.round(s), 1, 8)));
        }
      }
    }
  }
  // bright wet highlight specks in the big pool
  const wet: Array<[number, number]> = [
    [18, 19],
    [24, 23],
    [20, 26],
    [14, 24],
    [44, 42],
    [38, 50],
  ];
  for (const [x, y] of wet) {
    c.set(x, y, pi(RAMP.RED, 8));
    c.set(x, y + 1, pi(RAMP.RED, 5));
  }
  // scratches: pale lines
  const rng = new Rng(7711);
  const pale = pi(RAMP.GREY, 9);
  for (const [x0, y0, x1, y1] of [
    [8, 10, 20, 4],
    [12, 13, 24, 8],
    [38, 20, 52, 26],
    [40, 34, 46, 22],
    [4, 44, 14, 48],
  ] as Array<[number, number, number, number]>) {
    // only draw on stone pixels
    let dx = Math.abs(x1 - x0);
    let dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      const cur = wget(c, x, y);
      const r = Math.floor(cur / 16);
      if (r === RAMP.GREY || r === RAMP.NAVY) wset(c, x, y, clamp((cur % 16) + 2, 0, 15) >= 9 ? pale : pi(r, (cur % 16) + 2));
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }
  void rng;
  // droplet spatter
  const drops: Array<[number, number]> = [
    [9, 18],
    [7, 24],
    [34, 16],
    [58, 28],
    [30, 58],
    [52, 56],
    [4, 36],
  ];
  for (const [x, y] of drops) {
    const cur = wget(c, x, y);
    const r = Math.floor(cur / 16);
    if (r === RAMP.GREY || r === RAMP.NAVY) {
      wset(c, x, y, pi(RAMP.RED, 4));
      wset(c, x + 1, y, pi(RAMP.RED, 3));
    }
  }
  return c;
}

function genFloorWood(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(781);
  const ph = 16;
  // horizontal planks
  for (let y = 0; y < S; y++) {
    const row = Math.floor(y / ph);
    const ly = y - row * ph;
    // staggered vertical end joints per row
    const jointA = (row * 23 + 7) % S;
    const jointB = (jointA + 32) % S;
    for (let x = 0; x < S; x++) {
      const gapH = ly === 0;
      const gapV = x === jointA || x === jointB;
      if (gapH || gapV) {
        c.set(x, y, pi(RAMP.BROWN, hash2(x, y, 781) < 0.3 ? 2 : 1));
        continue;
      }
      const seg = x < Math.min(jointA, jointB) || x >= Math.max(jointA, jointB) ? 0 : 1;
      const base = 4.4 + hash2(row, seg, 782) * 1.6;
      // horizontal grain noise
      const n = periodicFbm(x / S, y / S, 4, 2, 783 + row) - 0.5;
      const fib = hash2(Math.floor(x / 5), y, 784 + row) - 0.5;
      let s = base + n * 1.8 + fib * 0.9;
      if (ly === 1) s += 1.5;
      if (ly === 2) s += 0.5;
      if (ly === ph - 1) s -= 1.5;
      if (ly === ph - 2) s -= 0.6;
      if (x === jointA + 1 || x === jointB + 1 || x === (jointA + S - 1) % S || x === (jointB + S - 1) % S) s -= 0.8;
      c.set(x, y, pi(RAMP.BROWN, clamp(Math.round(s), 1, 11)));
    }
  }
  // meandering horizontal grain lines
  for (let row = 0; row < 4; row++) {
    for (let li = 0; li < 2; li++) {
      const gy = row * ph + 4 + li * 6 + rng.int(0, 2);
      const ph2 = rng.range(0, 6.28);
      const amp = rng.range(0.5, 1.3);
      const x0 = rng.int(0, 63);
      const len = rng.int(18, 44);
      for (let i = 0; i < len; i++) {
        const x = x0 + i;
        const y = row * ph + 1 + clamp(gy - row * ph + Math.round(Math.sin(x * 0.25 + ph2) * amp), 1, ph - 2);
        const cur = wget(c, x, y);
        if (Math.floor(cur / 16) === RAMP.BROWN) wset(c, x, y, pi(RAMP.BROWN, clamp((cur % 16) - 1, 1, 15)));
      }
    }
  }
  // nails near joints
  for (let row = 0; row < 4; row++) {
    const jointA = (row * 23 + 7) % S;
    const jointB = (jointA + 32) % S;
    for (const jx of [jointA, jointB]) {
      for (const dx of [3, S - 3]) {
        const x = (jx + dx) % S;
        const y = row * ph + 8;
        wset(c, x, y, pi(RAMP.GREY, 10));
        wset(c, x, y + 1, pi(RAMP.GREY, 3));
        wset(c, x + 1, y, pi(RAMP.GREY, 6));
        wset(c, x + 1, y + 1, pi(RAMP.BROWN, 1));
      }
    }
  }
  return c;
}

function genFloorMetal(): PixelCanvas {
  const c = newTex();
  const plate = 32;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const px = Math.floor(x / plate);
      const py = Math.floor(y / plate);
      const lx = x - px * plate;
      const ly = y - py * plate;
      if (lx < 2 || ly < 2) {
        c.set(x, y, pi(RAMP.GREY, lx === 0 || ly === 0 ? 0 : 1));
        continue;
      }
      // grate slots: 3 vertical slots in the centre of each plate
      const slotCols = [9, 15, 21];
      let inSlot = false;
      let slotEdge = 0; // -1 left lip, +1 right lip
      for (const sc of slotCols) {
        const d = lx - sc;
        if (d >= 0 && d <= 2 && ly >= 6 && ly <= 25) {
          inSlot = true;
          break;
        }
        if (d === -1 && ly >= 6 && ly <= 25) slotEdge = -1;
        if (d === 3 && ly >= 6 && ly <= 25) slotEdge = 1;
      }
      if (inSlot) {
        // dark hole with faint depth
        const depth = ly >= 8 && ly <= 23 ? 0 : 1;
        c.set(x, y, pi(RAMP.GREY, depth));
        continue;
      }
      let s = 3.6 + hash2(px, py, 791) * 1.6;
      const n = periodicFbm(x / S, y / S, 16, 2, 792 + px * 2 + py * 3) - 0.5;
      s += n * 2.2;
      s += (hash2(Math.floor(x / 6), y, 793) - 0.5) * 0.8;
      if (slotEdge === -1) s = 7.2;
      if (slotEdge === 1) s = 2.2;
      // horizontal lip shadow above/below slots
      if (ly === 5 && ((lx >= 9 && lx <= 11) || (lx >= 15 && lx <= 17) || (lx >= 21 && lx <= 23))) s += 2.0;
      if (ly === 26 && ((lx >= 9 && lx <= 11) || (lx >= 15 && lx <= 17) || (lx >= 21 && lx <= 23))) s -= 1.5;
      // bevel
      if (lx === 2 || ly === 2) s += 2.0;
      if (lx === plate - 1 || ly === plate - 1) s -= 1.6;
      // rivets at corners
      for (const [rx, ry] of [
        [5, 5],
        [26, 5],
        [5, 26],
        [26, 26],
      ] as Array<[number, number]>) {
        const dx = lx - rx;
        const dy = ly - ry;
        if (dx * dx + dy * dy <= 3.4) {
          s = 8.2 - dx * 1.1 - dy * 1.1 - (dx * dx + dy * dy) * 0.2;
        } else if (dx >= 1 && dx <= 2 && dy >= 1 && dy <= 2) {
          s -= 1.8;
        }
      }
      c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 11)));
    }
  }
  // rust accents in some plate corners (dithered, subtle)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = periodicFbm(x / S, y / S, 8, 3, 797);
      if (n > 0.63) {
        const cur = c.get(x, y);
        if (Math.floor(cur / 16) === RAMP.GREY && cur % 16 >= 3 && cur % 16 <= 6 && wdither(x, y) < (n - 0.63) * 4) {
          c.set(x, y, pi(RAMP.RUST, clamp((cur % 16) + 1, 2, 6)));
        }
      }
    }
  }
  return c;
}

function genFloorDirt(): PixelCanvas {
  const c = newTex();
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = periodicFbm(x / S, y / S, 4, 3, 801);
      const n2 = periodicFbm(x / S, y / S, 8, 2, 802);
      // smooth packed earth in brown, with sand-tinted dry patches
      let s = 3.2 + n * 2.6 + (n2 - 0.5) * 1.0;
      let ramp: number = RAMP.BROWN;
      const dry = periodicFbm(x / S, y / S, 4, 2, 803);
      if (dry > 0.54) {
        const prob = clamp((dry - 0.54) / 0.1, 0, 1);
        if (wdither(x, y) < prob) {
          ramp = RAMP.SAND;
          s = 3.2 + n * 2.4 + (n2 - 0.5) * 0.8;
        }
      }
      // subtle ruts (dark curved lines)
      const rut = Math.sin((y + Math.sin(x * 0.16) * 3.5) * 0.29) ;
      if (rut > 0.93) s -= 1.1;
      c.set(x, y, pi(ramp, clamp(Math.round(s), 1, 8)));
    }
  }
  // pebbles
  const rng = new Rng(8011);
  for (let i = 0; i < 16; i++) {
    const cx = rng.int(2, 61);
    const cy = rng.int(2, 61);
    const rx = rng.range(1.4, 2.8);
    const ry = rx * rng.range(0.65, 0.9);
    const warm = rng.chance(0.5);
    const ramp = warm ? RAMP.SAND : RAMP.GREY;
    const base = rng.range(5.2, 7.2);
    // cast shadow (lower right)
    wellipse(c, cx + Math.max(1, rx * 0.45), cy + Math.max(1, ry * 0.5), rx + 0.8, ry + 0.6, (nx, ny, x, y) => {
      const cur = wget(c, x, y);
      const r = Math.floor(cur / 16);
      if (r === RAMP.BROWN || r === RAMP.SAND) return pi(r, clamp((cur % 16) - 2, 0, 15));
      return -1;
    });
    wellipse(c, cx, cy, rx, ry, (nx, ny) => {
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const lam = nx * -0.5 + ny * -0.55 + nz * 0.67;
      const s = base - 1.4 + lam * 3.6;
      return pi(ramp, clamp(Math.round(s), 2, 11));
    });
  }
  return c;
}

// ===========================================================================
// Water (4 frames)
// ===========================================================================

function genWater(frame: number): PixelCanvas {
  const c = newTex();
  const phase = (frame / 4) * Math.PI * 2;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const TAU = Math.PI * 2;
      // swell field (periodic in u,v)
      const d = periodicFbm(u, v, 4, 2, 811) - 0.5;
      const w1 = Math.sin(TAU * (2 * u + v) + phase + Math.sin(TAU * (u - 2 * v) - phase) * 0.9);
      const w2 = Math.sin(TAU * (u + 3 * v) - phase * 2 + Math.sin(TAU * (2 * u + v) + phase) * 0.7);
      const wave = w1 * 0.65 + w2 * 0.35;
      let lvl = 3.3 + wave * 1.5 + d * 2.2;
      // dithered quantisation for a liquid look
      lvl = ditherLevel(lvl * 1.15, x, y) / 1.15;
      let ramp: number = RAMP.TEAL;
      if (lvl < 2.7) ramp = RAMP.NAVY;
      c.set(x, y, pi(ramp, clamp(Math.round(lvl), 1, 8)));
    }
  }
  // ripple arcs / glints that travel with phase (sparse, bright <= 12)
  const rng = new Rng(8111);
  for (let i = 0; i < 9; i++) {
    const cx = rng.range(0, S);
    const cy = rng.range(0, S);
    const r = rng.range(3.5, 6.5);
    const arcStart = rng.range(0, Math.PI * 2);
    const sweep = rng.range(1.0, 1.9);
    const drift = ((i * 7 + frame * 11) % 16) - 8;
    const ox = cx + ((i % 2 === 0 ? drift : -drift) * 0.5);
    const oy = cy + (i % 2 === 0 ? -drift * 0.4 : drift * 0.4) * 0.5;
    const steps = Math.round((sweep * r) * 2.2);
    for (let s = 0; s <= steps; s++) {
      const a = arcStart + (s / steps) * sweep;
      const x = Math.round(ox + Math.cos(a) * r);
      const y = Math.round(oy + Math.sin(a) * r * 0.55);
      const cur = wget(c, x, y);
      const rr = Math.floor(cur / 16);
      const cs = cur % 16;
      if (rr !== RAMP.TEAL && rr !== RAMP.NAVY) continue;
      const fade = 1 - Math.abs(s / steps - 0.5) * 2; // brightest in middle
      const lvl = cs + 1 + fade * 3.2;
      if (lvl > cs) wset(c, x, y, pi(RAMP.TEAL, clamp(Math.round(lvl), 2, 12)));
    }
  }
  // scattered glints
  for (let i = 0; i < 12; i++) {
    const gx = rng.int(0, 63);
    const gy = rng.int(0, 63);
    const shift = frame * 5;
    const x = (gx + shift + (i % 3) * 4) % S;
    const y = (gy + frame * (i % 2 === 0 ? 1 : S - 1) * 1 + 3) % S;
    const cur = wget(c, x, y);
    const rr = Math.floor(cur / 16);
    if (rr === RAMP.TEAL && cur % 16 >= 4) {
      wset(c, x, y, pi(RAMP.TEAL, clamp((cur % 16) + 3, 2, 12)));
    }
  }
  return c;
}

// ===========================================================================
// Ceilings
// ===========================================================================

function genCeilDark(): PixelCanvas {
  const c = newTex();
  const o: BrickOpts = {
    seed: 901,
    rows: 2,
    cols: 2,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.GREY,
    baseLo: 2.6,
    baseHi: 5.2,
    mortarShade: 0,
    bevelHi: 1.8,
    bevelLo: -1.4,
    vGrad: 0,
    grain: 2.4,
    tintChance: 0.15,
    tintRamp: RAMP.NAVY,
    tintLo: 2.4,
    tintHi: 3.8,
    chipChance: 0.5,
  };
  fillBricks(c, o);
  const rng = new Rng(9011);
  drawCrack(c, rng, 14, 10, 14, pi(RAMP.GREY, 0), 1, 0);
  drawCrack(c, rng, 44, 44, 12, pi(RAMP.GREY, 0), 1, 1);
  return c;
}

function genCeilWood(): PixelCanvas {
  const c = newTex();
  // vertical dark planks with 8px width behind two horizontal heavy beams
  const beamH = 10;
  for (let y = 0; y < S; y++) {
    const by = y % 32;
    const onBeam = by < beamH;
    for (let x = 0; x < S; x++) {
      if (onBeam) {
        // beam: horizontal wood grain
        const n = periodicFbm(x / S, y / S, 8, 2, 911) - 0.5;
        const fib = hash2(Math.floor(x / 6), y, 912) - 0.5;
        let s = 4.2 + n * 2.2 + fib * 1.0;
        if (by === 0) s += 1.8;
        if (by === 1) s += 0.8;
        if (by === beamH - 1) s -= 2.0;
        if (by === beamH - 2) s -= 0.8;
        // beam ends? continuous beams (tile horizontally)
        // dark vertical post shadow lines where beams cross mortar/planks
        c.set(x, y, pi(RAMP.BROWN, clamp(Math.round(s), 1, 10)));
      } else {
        // dark planks running vertically, 8px wide
        const pw = 8;
        const p = Math.floor(x / pw);
        const lx = x - p * pw;
        if (lx === 0) {
          c.set(x, y, pi(RAMP.BROWN, 0));
          continue;
        }
        const base = 2.2 + hash2(p, 3, 913) * 1.2;
        const n = periodicFbm(x / S, y / S, 8, 2, 914 + p) - 0.5;
        let s = base + n * 1.6 + (lx === 1 ? 0.9 : lx === pw - 1 ? -0.8 : 0);
        // shadow cast by the beam above (in each 32px period)
        if (by >= beamH && by <= beamH + 2) s -= 1.0;
        c.set(x, y, pi(RAMP.BROWN, clamp(Math.round(s), 0, 7)));
      }
    }
  }
  // iron bolts on beams at plank joints
  for (let yb = 0; yb < 2; yb++) {
    for (let k = 0; k < 4; k++) {
      const x = k * 16 + 4;
      const y = yb * 32 + 4;
      wset(c, x, y, pi(RAMP.GREY, 9));
      wset(c, x + 1, y, pi(RAMP.GREY, 8));
      wset(c, x, y + 1, pi(RAMP.GREY, 4));
      wset(c, x + 1, y + 1, pi(RAMP.GREY, 2));
    }
  }
  // cracks / splits along beams
  const rng = new Rng(9111);
  for (let i = 0; i < 5; i++) {
    const x = rng.int(0, 63);
    const yb = rng.int(0, 1) * 32 + rng.int(3, 7);
    wline(c, x, yb, x + rng.int(4, 10), yb, pi(RAMP.BROWN, 1));
  }
  return c;
}

function genCeilCrypt(): PixelCanvas {
  const c = newTex();
  // rib-vault: diagonal ribs x-y=0 and x+y=0 (mod 64) crossing at (0,0),(32,32)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dA = Math.min(...[0, 32, 64].map((k) => Math.abs(((x - y - k + 64 * 2) % 64) - (k === 64 ? 0 : 0))));
      // simpler: distance to diag lines modulo 32
      const mA = (((x - y) % 32) + 32) % 32;
      const d1 = Math.min(mA, 32 - mA);
      const mB = (((x + y) % 32) + 32) % 32;
      const d2 = Math.min(mB, 32 - mB);
      const dRib = Math.min(d1, d2);
      const halfW = 3.6;
      if (dRib < halfW + 2.5) {
        // rib
        if (dRib < halfW) {
          // which diagonal is closer, to determine lit side
          const nearA = d1 < d2;
          // signed position across rib: negative = top-left side
          let across: number;
          if (nearA) across = mA <= 16 ? mA : mA - 32; // x-y small positive → below diagonal
          else across = mB <= 16 ? mB : mB - 32; // x+y small positive → right/below
          // light from top-left: for the x-y diagonal, pixels with x-y<0 are above-left; for x+y, x+y<0 is up-left
          const litSide = nearA ? across > 0 : across < 0;
          let s = 4.0 + (litSide ? 1.8 : -0.8) + (1 - Math.abs(across) / halfW) * (litSide ? 1.6 : 0.6);
          if (Math.abs(across) > halfW - 1) s -= 1.0;
          // stone joint ticks along the rib
          const tick = (nearA ? (x + y) % 8 : (x - y + 64) % 8) === 0;
          if (tick) s -= 1.2;
          c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 9)));
        } else {
          // crease shadow beside rib over the web
          const k = (dRib - halfW) / 2.5;
          c.set(x, y, pi(RAMP.NAVY, clamp(Math.round(1.4 + k * 1.4 + (hash2(x, y, 921) - 0.5) * 0.6), 0, 4)));
        }
        continue;
      }
      // web: dark vault stone, slightly lighter toward the middle of cells
      const n = periodicFbm(x / S, y / S, 8, 2, 922);
      let s = 2.2 + n * 1.6 + dRib * 0.035;
      let ramp: number = RAMP.NAVY;
      // occasional grey stone blotch
      if (periodicFbm(x / S, y / S, 8, 2, 923) > 0.62) {
        ramp = RAMP.GREY;
        s -= 0.2;
      }
      s += (hash2(Math.floor(x / 2), Math.floor(y / 2), 924) - 0.5) * 0.7;
      c.set(x, y, pi(ramp, clamp(Math.round(s), 0, 6)));
    }
  }
  // stone bosses at (0,0) and (32,32)
  for (const [bx, by] of [
    [0, 0],
    [32, 32],
  ] as Array<[number, number]>) {
    wellipse(c, bx, by, 6.2, 6.2, (nx, ny, x, y) => pi(RAMP.GREY, clamp(Math.round((nx * nx + ny * ny) > 0.8 ? 2 : 5.8 - nx * 2.2 - ny * 2.2), 1, 9)));
    wellipse(c, bx, by, 3.2, 3.2, (nx, ny, x, y) => pi(RAMP.GREY, clamp(Math.round(7.2 - nx * 2.6 - ny * 2.6), 2, 11)));
  }
  return c;
}

function genCeilRock(): PixelCanvas {
  return genRock("ceil_rock", 931, 16, RAMP.GREY, 1.0, 4.4, 0, RAMP.GREY, RAMP.NAVY);
}

function genWallRock(): PixelCanvas {
  const c = genRock("wall_rock", 621, 14, RAMP.GREY, 3.2, 8.0, 0.6, RAMP.GREY, RAMP.SAND);
  // add some extra moss in crevices for atmosphere
  const rng = new Rng(6211);
  for (let i = 0; i < 60; i++) {
    const x = rng.int(0, 63);
    const y = rng.int(0, 63);
    const cur = c.get(x, y);
    const r = Math.floor(cur / 16);
    const s = cur % 16;
    if ((r === RAMP.GREY || r === RAMP.SAND) && s <= 2 && rng.chance(0.7)) {
      c.set(x, y, pi(RAMP.MOSS, clamp(s + 2, 1, 5)));
      if (rng.chance(0.4) && x < 63) {
        const nx = c.get(x + 1, y);
        if (nx % 16 <= 3) c.set(x + 1, y, pi(RAMP.MOSS, 3));
      }
    }
  }
  return c;
}

// ===========================================================================
// Doors
// ===========================================================================

function doorBase(c: PixelCanvas, gold: boolean): void {
  const frame = 3;
  // interior: 4 vertical oak planks (x from 3..60, plank width 14.5 → use explicit columns)
  const plankEdges = [3, 17, 31, 45, 61]; // widths 14,14,14,16
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const inFrame = x < frame || x >= S - frame || y < frame || y >= S - frame;
      if (inFrame) {
        // dark iron frame with bevel
        const edgeOuter = x === 0 || x === S - 1 || y === 0 || y === S - 1;
        const edgeInner = x === frame - 1 || x === S - frame || y === frame - 1 || y === S - frame;
        let s = 4.4;
        if (x < frame || x >= S - frame) {
          s += x === 1 || x === S - 2 ? 2.2 : x === 0 || x === S - 1 ? 1.0 : 0;
        }
        if (y < frame || y >= S - frame) {
          s += y === 1 || y === S - 2 ? 2.2 : y === 0 || y === S - 1 ? 1.0 : 0;
        }
        if (edgeOuter) s = 1.5;
        if (edgeInner) s = 2.0;
        s += (hash2(x, y, 1001) - 0.5) * 1.4;
        c.set(x, y, pi(gold && (x === 1 || x === S - 2 || y === 1 || y === S - 2) ? RAMP.GOLD : RAMP.GREY, clamp(Math.round(gold && (x === 1 || x === S - 2 || y === 1 || y === S - 2) ? s + 4.2 : s), 0, 12)));
        continue;
      }
      // find plank
      let p = 0;
      while (p < 3 && x >= plankEdges[p + 1]!) p++;
      const x0 = plankEdges[p]!;
      const x1 = plankEdges[p + 1]! - 1;
      const lx = x - x0;
      const pw = x1 - x0 + 1;
      if (lx === 0) {
        c.set(x, y, pi(RAMP.BROWN, 1));
        continue;
      }
      const base = 4.6 + hash2(p, 5, 1002) * 1.8;
      const n = periodicFbm(x / S, y / S, 4, 2, 1003 + p) - 0.5;
      const fib = hash2(x, Math.floor(y / 4), 1004 + p * 3) - 0.5;
      let s = base + n * 2.0 + fib * 1.0;
      s += ((pw / 2 - lx) / pw) * 1.3;
      if (lx === 1) s += 1.2;
      if (lx === pw - 1) s -= 1.4;
      if (lx === pw - 2) s -= 0.5;
      c.set(x, y, pi(RAMP.BROWN, clamp(Math.round(s), 1, 11)));
    }
  }
  // grain streaks on planks
  const rng = new Rng(1005);
  for (let p = 0; p < 4; p++) {
    const x0 = plankEdges[p]! + 2;
    const w = plankEdges[p + 1]! - plankEdges[p]! - 3;
    for (let li = 0; li < 2; li++) {
      let gx = x0 + rng.int(0, w - 1);
      const y0 = rng.int(4, 50);
      const len = rng.int(14, 44);
      for (let i = 0; i < len; i++) {
        const y = y0 + i;
        if (y < 4 || y > 59) continue;
        const cur = c.get(gx, y);
        if (Math.floor(cur / 16) === RAMP.BROWN) c.set(gx, y, pi(RAMP.BROWN, clamp((cur % 16) - 1, 1, 15)));
        if (i % 5 === 0) gx = clamp(gx + (rng.chance(0.5) ? 1 : -1), x0, x0 + w - 1);
      }
    }
  }
}

function ironBand(c: PixelCanvas, y0: number, y1: number, gold: boolean): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = 3; x <= 60; x++) {
      const top = y === y0;
      const bot = y === y1;
      let s = 5.0 + (hash2(Math.floor(x / 4), y, 1010) - 0.5) * 1.6 + (periodicFbm(x / S, y / S, 8, 2, 1011) - 0.5) * 1.8;
      if (top) s += 2.6;
      if (y === y0 + 1) s += 1.0;
      if (bot) s -= 2.2;
      if (x === 3 || x === 60) s -= 1.8;
      if (gold && (top || bot)) {
        c.set(x, y, pi(RAMP.GOLD, clamp(Math.round(top ? 9.5 : 5.0), 2, 13)));
        continue;
      }
      if (gold && (x === 4 || x === 59)) {
        c.set(x, y, pi(RAMP.GOLD, 7));
        continue;
      }
      c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 12)));
    }
  }
  // rivets along the band
  for (let x = 7; x <= 57; x += 8) {
    const y = Math.round((y0 + y1) / 2);
    const g = gold ? RAMP.GOLD : RAMP.GREY;
    const b = gold ? 7.5 : 6.0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const s = b - dx * 2.0 - dy * 2.0 - (dx === 0 && dy === 0 ? -1.6 : 0);
        c.set(x + dx, y + dy, pi(g, clamp(Math.round(s + (gold ? 3 : 4)), 1, 13)));
      }
    }
    c.set(x + 1, y + 1, pi(gold ? RAMP.GOLD : RAMP.GREY, 2));
  }
}

function ringHandle(c: PixelCanvas, cx: number, cy: number): void {
  // mount plate
  for (let y = -4; y <= 4; y++) {
    for (let x = -4; x <= 4; x++) {
      const d = Math.max(Math.abs(x), Math.abs(y));
      const s = d === 4 ? 2 : 6.5 - x * 0.7 - y * 0.8;
      c.set(cx + x, cy + y, pi(RAMP.GREY, clamp(Math.round(s), 1, 11)));
    }
  }
  c.set(cx - 2, cy - 2, pi(RAMP.GREY, 11));
  c.set(cx, cy, pi(RAMP.GREY, 2));
  // hanging iron ring
  const r = 5.6;
  const ringY = cy + 5.5;
  for (let a = 0; a < 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    const x = Math.round(cx + Math.cos(rad) * r);
    const y = Math.round(ringY + Math.sin(rad) * r * 1.05);
    if (y < cy + 2) continue; // hidden behind mount top
    const lit = Math.cos(rad) < 0 || Math.sin(rad) < 0;
    const s = lit ? 8.5 : 4.5;
    c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s + (hash2(x, y, 3) - 0.5) * 1.5), 1, 12)));
    // thicken on outer rim
    if (Math.cos(rad) < -0.3) c.set(x - 1, y, pi(RAMP.GREY, 9));
    if (Math.cos(rad) > 0.4) c.set(x + 1, y, pi(RAMP.GREY, 3));
  }
  // ring top hidden under mount lip → shadow
  for (let x = -3; x <= 3; x++) c.set(cx + x, cy + 4, pi(RAMP.GREY, 2));
}

function genDoorWood(): PixelCanvas {
  const c = newTex();
  doorBase(c, false);
  ironBand(c, 12, 19, false);
  ironBand(c, 44, 51, false);
  ringHandle(c, 46, 31);
  // hinge straps on the left
  for (const hy of [15, 47]) {
    for (let x = 3; x <= 15; x++) {
      for (let y = hy - 2; y <= hy + 2; y++) {
        const s = y === hy - 2 ? 8.5 : y === hy + 2 ? 2.5 : 6.0 - (hy - y) * 0.4;
        c.set(x, y, pi(RAMP.GREY, clamp(Math.round(s + (hash2(x, y, 55) - 0.5)), 1, 11)));
      }
    }
    c.set(14, hy, pi(RAMP.GREY, 10));
    c.set(15, hy + 1, pi(RAMP.GREY, 2));
  }
  // scratches
  wline(c, 28, 24, 36, 30, pi(RAMP.BROWN, 8));
  wline(c, 52, 24, 56, 28, pi(RAMP.BROWN, 2));
  return c;
}

function genDoorGold(): PixelCanvas {
  const c = newTex();
  doorBase(c, true);
  ironBand(c, 12, 19, true);
  ironBand(c, 44, 51, true);
  // gold lock plate: shield shape centred (42, 33)
  const px = 42;
  const py = 33;
  const halfW = 12;
  for (let y = -15; y <= 16; y++) {
    for (let x = -halfW; x <= halfW; x++) {
      // shield outline: rounded top corners, tapered bottom
      let inside = true;
      if (y < -11) {
        const dy = -11 - y;
        const cut = Math.max(0, dy + 1);
        if (Math.abs(x) > halfW - cut) inside = false;
      }
      if (y > 6) {
        const t = (y - 6) / 10;
        if (Math.abs(x) > halfW - t * (halfW - 2)) inside = false;
      }
      if (!inside) continue;
      const edge = y === -15 || y === 16 || Math.abs(x) === halfW;
      // bevel lighting
      let s = 7.6 - x * 0.22 - y * 0.14;
      // rim
      const rim =
        (y <= -13 && Math.abs(x) <= halfW - Math.abs(-11 - y) - 1) ||
        y >= 13 ||
        Math.abs(x) >= halfW - 1 ||
        (y > 6 && Math.abs(x) >= halfW - (y - 6) * 1.0 - 1 && Math.abs(x) <= halfW - (y - 6) * 1.0 + 1);
      if (rim) s += y < 0 || x < 0 ? 2.4 : -1.6;
      s += (periodicFbm((px + x) / S, (py + y) / S, 8, 2, 1021) - 0.5) * 1.8;
      // inner recessed panel
      const inner = Math.abs(x) <= halfW - 4 && y >= -10 && y <= 9 && !(y > 6 && Math.abs(x) > halfW - 4 - (y - 6));
      if (inner) s -= 1.4;
      if ((x === -(halfW - 3) || x === halfW - 3 || y === -10 || y === 9) && inner) s -= 0.8;
      if (edge) s -= 1.5;
      c.set(px + x, py + y, pi(RAMP.GOLD, clamp(Math.round(s), 1, 13)));
    }
  }
  // keyhole (dark round hole + slot)
  for (let y = -4; y <= 7; y++) {
    for (let x = -2; x <= 2; x++) {
      const circle = x * x + (y + 1) * (y + 1) * 0.9 <= 4.4;
      const slot = y >= 0 && y <= 6 && Math.abs(x) <= (y > 3 ? 0 : 1);
      if (circle || slot) c.set(px + x, py + y, pi(RAMP.GREY, 0));
    }
  }
  // keyhole rim highlight
  c.set(px - 3, py - 3, pi(RAMP.GOLD, 13));
  c.set(px - 2, py - 4, pi(RAMP.GOLD, 12));
  // decorative studs around the plate
  for (const [sx, sy] of [
    [-8, -11],
    [8, -11],
    [-8, 8],
    [8, 8],
    [0, -13],
    [0, 12],
  ] as Array<[number, number]>) {
    c.set(px + sx, py + sy, pi(RAMP.GOLD, 13));
    c.set(px + sx + 1, py + sy + 1, pi(RAMP.GOLD, 3));
    c.set(px + sx - 1, py + sy, pi(RAMP.GOLD, 10));
  }
  ringHandle(c, 20, 31);
  // small golden keyhole-cover plate beside ring? not needed
  return c;
}

// ===========================================================================
// Switches
// ===========================================================================

function switchWall(): PixelCanvas {
  const c = newTex();
  const o: BrickOpts = {
    seed: 1101,
    rows: 4,
    cols: 4,
    stagger: true,
    mortarW: 2,
    mortarH: 2,
    ramp: RAMP.GREY,
    baseLo: 4.4,
    baseHi: 6.8,
    mortarShade: 1,
    bevelHi: 1.6,
    bevelLo: -1.8,
    vGrad: 0.8,
    grain: 3.0,
    tintChance: 0.15,
    tintRamp: RAMP.SAND,
    tintLo: 4.0,
    tintHi: 5.0,
    chipChance: 0.45,
  };
  fillBricks(c, o);
  return c;
}

function brassPlate(c: PixelCanvas): void {
  // riveted brass plate x 21..42, y 9..51
  const x0 = 21;
  const x1 = 42;
  const y0 = 9;
  const y1 = 51;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || y === y0 || y === y1;
      const bevelHi = x === x0 + 1 || y === y0 + 1;
      const bevelLo = x === x1 - 1 || y === y1 - 1;
      if (edge) {
        c.set(x, y, pi(RAMP.GOLD, 2));
        continue;
      }
      let s = 5.0 + (periodicFbm(x / S, y / S, 16, 2, 1111) - 0.5) * 2.0 + (hash2(x, Math.floor(y / 3), 1112) - 0.5) * 1.0;
      if (bevelHi) s += 3.2;
      if (bevelLo) s -= 2.2;
      // corner cut studs
      s += ((x1 - x) / (x1 - x0)) * -0.8;
      // rust patina toward bottom
      if (y > 38 && wdither(x, y) < (y - 38) / 22) {
        c.set(x, y, pi(RAMP.RUST, clamp(Math.round(3.6 + hash2(x, y, 1113) * 1.8), 1, 7)));
        continue;
      }
      c.set(x, y, pi(RAMP.GOLD, clamp(Math.round(s), 1, 11)));
    }
  }
  // corner rivets
  for (const [rx, ry] of [
    [x0 + 3, y0 + 3],
    [x1 - 3, y0 + 3],
    [x0 + 3, y1 - 3],
    [x1 - 3, y1 - 3],
    [x0 + 3, 30],
    [x1 - 3, 30],
  ] as Array<[number, number]>) {
    c.set(rx, ry, pi(RAMP.GOLD, 12));
    c.set(rx - 1, ry, pi(RAMP.GOLD, 9));
    c.set(rx + 1, ry, pi(RAMP.GOLD, 4));
    c.set(rx, ry - 1, pi(RAMP.GOLD, 10));
    c.set(rx, ry + 1, pi(RAMP.GOLD, 3));
    c.set(rx + 2, ry + 1, pi(RAMP.GOLD, 1));
  }
  // decorative engraved border line
  for (let x = x0 + 4; x <= x1 - 4; x++) {
    if (x < 29 || x > 34) {
      c.set(x, y0 + 5, pi(RAMP.GOLD, 3));
      c.set(x, y1 - 5, pi(RAMP.GOLD, 3));
    }
  }
}

function drawLever(c: PixelCanvas, pivotX: number, pivotY: number, endX: number, endY: number, glow: boolean): void {
  // outline
  const lineWithR = (ax: number, ay: number, bx: number, by: number, r: number, col: number): void => {
    const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      wtick(c, Math.round(ax + (bx - ax) * t), Math.round(ay + (by - ay) * t), r, col);
    }
  };
  lineWithR(pivotX, pivotY, endX, endY, 3.4, pi(RAMP.GREY, 0));
  lineWithR(pivotX, pivotY, endX, endY, 2.4, pi(RAMP.GREY, 5));
  // lit edge (offset perpendicular toward top-left)
  const dx = endX - pivotX;
  const dy = endY - pivotY;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  // ensure offset points up-left
  const sgn = px + py < 0 ? 1 : -1;
  lineWithR(pivotX + px * sgn * 1.2, pivotY + py * sgn * 1.2, endX + px * sgn * 1.2, endY + py * sgn * 1.2, 0.7, pi(RAMP.GREY, 10));
  // knob at lever end: shaded ball
  wellipse(c, endX, endY, 4.4, 4.4, (nx, ny, x, y) => {
    const d = nx * nx + ny * ny;
    if (d > 0.82) return pi(RAMP.GREY, 0);
    const nz = Math.sqrt(Math.max(0, 1 - d));
    const lam = nx * -0.45 + ny * -0.55 + nz * 0.7;
    const s = 3.6 + lam * 7.4;
    return pi(RAMP.GREY, clamp(Math.round(s), 2, 13));
  });
  wtick(c, Math.round(endX - 1), Math.round(endY - 1), 0.7, pi(RAMP.GREY, 13));
  // pivot boss (donut)
  wellipse(c, pivotX, pivotY, 5.2, 5.2, (nx, ny, x, y) => {
    const d = nx * nx + ny * ny;
    if (d > 0.92) return pi(RAMP.GREY, 1);
    if (d < 0.2) return pi(RAMP.GREY, 2);
    const nz = Math.sqrt(Math.max(0, 1 - d));
    const lam = nx * -0.45 + ny * -0.55 + nz * 0.7;
    const s = 4.0 + lam * 6.6;
    return pi(RAMP.GREY, clamp(Math.round(s), 2, 12));
  });
  wtick(c, pivotX, pivotY, 1.5, pi(RAMP.GREY, 1));
  wtick(c, Math.round(pivotX - 0.5), Math.round(pivotY - 0.5), 0.8, pi(RAMP.GREY, 11));
  if (glow) {
    // red glow accents pooled near the pivot
    wellipse(c, pivotX, pivotY, 9.5, 9, (nx, ny, x, y) => {
      const d = nx * nx + ny * ny;
      if (d > 0.75) return -1;
      const cur = wget(c, x, y);
      const r = Math.floor(cur / 16);
      const s = cur % 16;
      if (r === RAMP.GREY && s <= 5 && wdither(x, y) < (1 - d) * 0.85) return pi(RAMP.RED, clamp(5 + Math.round((1 - d) * 4), 3, 10));
      if (r === RAMP.GOLD && s <= 6 && wdither(x, y) < (1 - d) * 0.7) return pi(RAMP.RED, 6);
      return -1;
    });
  }
}

function genSwitch(on: boolean): PixelCanvas {
  const c = switchWall();
  brassPlate(c);
  // indicator lamp at top-centre of plate
  const lx = 32;
  const ly = 18;
  wellipse(c, lx, ly, 3.4, 3.4, (nx, ny, x, y) => {
    const d = nx * nx + ny * ny;
    if (d > 0.78) return pi(RAMP.GOLD, 2);
    if (!on) {
      const s = 2.6 - nx * 0.8 - ny * 0.8;
      return pi(RAMP.RED, clamp(Math.round(s), 1, 5));
    }
    const nz = Math.sqrt(Math.max(0, 1 - d));
    const lam = nx * -0.4 + ny * -0.5 + nz * 0.75;
    return pi(RAMP.RED, clamp(Math.round(6.5 + lam * 5.5), 3, 13));
  });
  if (on) {
    // halo around lit lamp
    wellipse(c, lx, ly, 6.5, 6.5, (nx, ny, x, y) => {
      const d = nx * nx + ny * ny;
      if (d < 0.3) return -1;
      const cur = wget(c, x, y);
      const r = Math.floor(cur / 16);
      if (r === RAMP.GOLD && wdither(x, y) < (1 - d) * 0.9) return pi(RAMP.RED, 6);
      if (r === RAMP.RED && cur % 16 < 7 && wdither(x, y + 1) < 0.5) return pi(RAMP.RED, 8);
      return -1;
    });
  }
  if (!on) {
    drawLever(c, 32, 32, 24, 23, false);
  } else {
    drawLever(c, 32, 32, 40, 42, true);
    // small red sparks/arcs on plate
    wset(c, 36, 37, pi(RAMP.RED, 10));
    wset(c, 37, 38, pi(RAMP.RED, 8));
    wset(c, 28, 39, pi(RAMP.RED, 9));
  }
  return c;
}

// ===========================================================================
// Main
// ===========================================================================

function main(): void {
  console.log("Generating textures -> " + OUT_DIR);
  save("wall_brick_grey", genWallBrickGrey());
  save("wall_brick_moss", genWallBrickMoss());
  save("wall_crypt", genWallCrypt("wall_crypt", 404));
  const secret = genWallCrypt("door_secret", 404, true);
  save("wall_wood", genWallWood());
  save("wall_iron", genWallIron());
  save("wall_banner", genWallBanner());
  save("wall_skull", genWallSkull());
  save("wall_rock", genWallRock());
  save("door_wood", genDoorWood());
  save("door_gold", genDoorGold());
  save("door_secret", secret);
  save("switch_off", genSwitch(false));
  save("switch_on", genSwitch(true));
  save("floor_flag", genFloorFlag());
  save("floor_cobble", genFloorCobble());
  save("floor_moss", genFloorMoss());
  save("floor_blood", genFloorBlood());
  save("floor_wood", genFloorWood());
  save("floor_metal", genFloorMetal());
  save("floor_dirt", genFloorDirt());
  for (let f = 0; f < 4; f++) save(`water_${f}`, genWater(f));
  save("ceil_dark", genCeilDark());
  save("ceil_wood", genCeilWood());
  save("ceil_crypt", genCeilCrypt());
  save("ceil_rock", genCeilRock());
  console.log("Done: 28 textures.");
}

main();
