/**
 * gen-title-bg.ts — generates assets/art/ui/title_bg.png (320x200, opaque).
 * Moonlit night, brooding crypt gate, dead trees, embers, tiny warrior.
 * Run: node tools/art/gen-title-bg.ts
 */
import { join } from "node:path";
import { PixelCanvas, pi } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { Rng, hash2 } from "./lib/rng.ts";
import { bayer, clamp, lerp, drawAscii, thickLine, fillEllipseFn } from "./lib/draw.ts";

const W = 320;
const H = 200;
const OUT = join(import.meta.dirname, "..", "..", "assets", "art", "ui", "title_bg.png");

// --- local noise helpers ---------------------------------------------------
function vnoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}
function fbm(x: number, y: number, oct: number, seed: number): number {
  let s = 0;
  let a = 1;
  let n = 0;
  let f = 1;
  for (let o = 0; o < oct; o++) {
    s += a * vnoise(x * f, y * f, seed + o * 31);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return s / n;
}
function gradPick(x: number, y: number, t: number, stops: Array<[number, number]>): number {
  if (t <= stops[0]![0]) return stops[0]![1];
  for (let i = 0; i + 1 < stops.length; i++) {
    const [t0, c0] = stops[i]!;
    const [t1, c1] = stops[i + 1]!;
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0 || 1);
      return bayer(x, y) < k ? c1 : c0;
    }
  }
  return stops[stops.length - 1]![1];
}

// --- scene constants -------------------------------------------------------
const MOON_X = 251;
const MOON_Y = 86;
const MOON_R = 15;
const GATE_X = 160;
const GROUND_Y = 153;

function build(): PixelCanvas {
  const cv = new PixelCanvas(W, H, pi(RAMP.NAVY, 0));
  const rng = new Rng(4242);

  // ------------------------------------------------------------------ sky --
  const skyStops: Array<[number, number]> = [
    [0.0, pi(RAMP.NAVY, 1)],
    [0.22, pi(RAMP.NAVY, 2)],
    [0.42, pi(RAMP.SKY, 1)],
    [0.58, pi(RAMP.SKY, 2)],
    [0.74, pi(RAMP.SKY, 2)],
    [0.86, pi(RAMP.SKY, 3)],
    [1.0, pi(RAMP.NAVY, 5)],
  ];
  for (let y = 0; y < 168; y++) {
    for (let x = 0; x < W; x++) {
      let t = clamp(y / 156, 0, 1);
      // horizon glow toward the gate
      const glow = Math.exp(-(((x - GATE_X) / 92) ** 2) - (((y - 148) / 30) ** 2)) * 0.12;
      t = clamp(t + glow, 0, 1);
      cv.set(x, y, gradPick(x, y, t, skyStops));
    }
  }

  // ---------------------------------------------------------------- stars --
  for (let i = 0; i < 150; i++) {
    const x = rng.int(0, W - 1);
    const y = Math.floor(112 * Math.pow(rng.f(), 1.45));
    // keep the logo band calmer
    const inLogoBand = y > 12 && y < 72 && x > 18 && x < 302;
    if (inLogoBand && rng.chance(0.7)) continue;
    const dm = Math.hypot(x - MOON_X, y - MOON_Y);
    if (dm < MOON_R + 16) continue;
    const r = rng.f();
    if (r < 0.45) cv.set(x, y, pi(RAMP.SKY, 3));
    else if (r < 0.8) cv.set(x, y, pi(RAMP.SKY, 5 + Math.floor(rng.f() * 2)));
    else {
      cv.set(x, y, pi(RAMP.SKY, 9 + Math.floor(rng.f() * 3)));
      if (rng.chance(0.6)) {
        cv.set(x - 1, y, pi(RAMP.SKY, 4));
        cv.set(x + 1, y, pi(RAMP.SKY, 4));
        cv.set(x, y - 1, pi(RAMP.SKY, 5));
        cv.set(x, y + 1, pi(RAMP.SKY, 4));
      }
    }
  }

  // ----------------------------------------------------------- moon halo --
  for (let y = MOON_Y - 64; y <= MOON_Y + 64; y++) {
    for (let x = MOON_X - 70; x <= MOON_X + 70; x++) {
      if (x < 0 || x >= W || y < 0 || y >= 168) continue;
      const d = Math.hypot(x - MOON_X, y - MOON_Y);
      if (d < MOON_R) continue;
      const k = Math.exp(-(d - MOON_R) / 13) * 0.85;
      if (bayer(x, y) < k) {
        const cur = cv.get(x, y);
        const ramp = Math.floor(cur / 16);
        const s = cur % 16;
        if (ramp === RAMP.SKY && s < 5) cv.set(x, y, pi(RAMP.SKY, s + 1));
        else if (ramp === RAMP.NAVY && s <= 3) cv.set(x, y, pi(RAMP.SKY, 2 + Math.floor(k * 2)));
      }
    }
  }

  // ----------------------------------------------------------------- moon --
  for (let y = MOON_Y - MOON_R; y <= MOON_Y + MOON_R; y++) {
    for (let x = MOON_X - MOON_R; x <= MOON_X + MOON_R; x++) {
      const dx = x + 0.5 - MOON_X;
      const dy = y + 0.5 - MOON_Y;
      const d = Math.hypot(dx, dy);
      if (d > MOON_R) continue;
      const n = fbm(x * 0.16, y * 0.16, 3, 77);
      let s = 12.6 - (d / MOON_R) * 1.6;
      // maria (darker seas)
      if (n < 0.42) s -= 2.2;
      else if (n > 0.62) s += 0.6;
      if (d > MOON_R - 1) s -= 1.5;
      if (Math.hypot(dx + 4, dy + 3) < 3.2) s -= 1.6; // crater
      if (Math.hypot(dx - 5, dy - 4) < 2.4) s -= 1.2;
      if (Math.hypot(dx + 1, dy - 7) < 1.8) s -= 1.0;
      cv.set(x, y, pi(RAMP.SKY, clamp(Math.round(s), 7, 14)));
    }
  }

  // --------------------------------------------------------------- clouds --
  for (let y = 34; y < 150; y++) {
    for (let x = 0; x < W; x++) {
      const warp = fbm(x * 0.008, y * 0.03, 2, 5) * 2.2;
      const n = fbm(x * 0.013 + warp, y * 0.07, 3, 11);
      // thin out clouds over the logo band
      const logoMask = y > 14 && y < 68 && x > 20 && x < 300 ? 0.14 : 0;
      const d = n - logoMask;
      const dm = Math.hypot(x - MOON_X, y - MOON_Y);
      if (d > 0.575) {
        const k = clamp((d - 0.575) / 0.1, 0, 1);
        if (bayer(x, y) > k * 1.15) continue;
        const cur = cv.get(x, y);
        if (dm < MOON_R + 12) {
          // cloud wisps lit by the moon
          const lit = clamp(1 - (dm - MOON_R) / 14, 0, 1);
          cv.set(x, y, pi(RAMP.SKY, clamp(Math.round(4 + lit * 5 + (k - 0.5) * 2), 2, 10)));
        } else {
          // dark cloud body: slightly darker than the sky, cool navy
          const ramp = Math.floor(cur / 16);
          const s = cur % 16;
          if (ramp === RAMP.NAVY) cv.set(x, y, pi(RAMP.NAVY, clamp(s + 1, 1, 5)));
          else if (ramp === RAMP.SKY) cv.set(x, y, pi(RAMP.NAVY, clamp(s + 1, 2, 4)));
        }
      }
    }
  }

  // -------------------------------------------------------------- ridges ---
  const ridgeY = (x: number, base: number, waves: Array<[number, number, number]>, jag: number, seed: number): number => {
    let y = base;
    for (const [f, a, p] of waves) y += Math.sin(x * f + p) * a;
    y += (fbm(x * 0.09, 1.3, 3, seed) - 0.5) * jag;
    return y;
  };
  // far mountains (moonlit, hazy)
  const farStops: Array<[number, number]> = [
    [0.0, pi(RAMP.SKY, 5)],
    [0.12, pi(RAMP.SKY, 3)],
    [0.35, pi(RAMP.SKY, 2)],
    [0.8, pi(RAMP.NAVY, 4)],
    [1.0, pi(RAMP.NAVY, 3)],
  ];
  for (let x = 0; x < W; x++) {
    const top = Math.round(
      ridgeY(x, 121, [[0.021, 9, 0.4], [0.057, 6, 2.1], [0.011, 7, 4.0]], 7, 301) - (x > 180 ? 8 * Math.exp(-(((x - 262) / 46) ** 2)) : 0),
    );
    for (let y = Math.max(0, top); y < 170; y++) {
      const k = (y - top) / 40;
      let c = gradPick(x, y, k, farStops);
      // moonlit right-facing slopes
      const slope = ridgeY(x + 2, 121, [[0.021, 9, 0.4], [0.057, 6, 2.1], [0.011, 7, 4.0]], 7, 301) - ridgeY(x - 2, 121, [[0.021, 9, 0.4], [0.057, 6, 2.1], [0.011, 7, 4.0]], 7, 301);
      if (y === top && x > 150 && slope > 0.05) c = pi(RAMP.SKY, 6);
      // subtle rock facets
      if (fbm(x * 0.05, y * 0.1, 2, 302) > 0.62 && k > 0.1) c = pi(RAMP.NAVY, 3);
      cv.set(x, y, c);
    }
  }
  // mid ridge (dark blue)
  for (let x = 0; x < W; x++) {
    const top = Math.round(ridgeY(x, 136, [[0.017, 9, 2.6], [0.043, 4.5, 0.3], [0.09, 2, 1.2]], 5, 311));
    for (let y = Math.max(0, top); y < 172; y++) {
      const k = (y - top) / 30;
      let c = gradPick(x, y, k, [
        [0, pi(RAMP.NAVY, 4)],
        [0.25, pi(RAMP.NAVY, 3)],
        [0.7, pi(RAMP.NAVY, 2)],
        [1, pi(RAMP.NAVY, 1)],
      ]);
      if (y === top && x > 120) c = pi(RAMP.SKY, 2);
      cv.set(x, y, c);
    }
  }
  // near ridge / plateau line
  for (let x = 0; x < W; x++) {
    const top = Math.round(ridgeY(x, 149, [[0.013, 4, 1.1], [0.05, 2.2, 3.3]], 4, 321));
    for (let y = Math.max(0, top); y < 178; y++) {
      const k = (y - top) / 22;
      let c = gradPick(x, y, k, [
        [0, pi(RAMP.NAVY, 2)],
        [0.3, pi(RAMP.NAVY, 1)],
        [1, pi(RAMP.GREY, 0)],
      ]);
      if (y === top && x > 190) c = pi(RAMP.NAVY, 3);
      cv.set(x, y, c);
    }
  }

  // ---------------------------------------------------------- dead trees ---
  const treeCol = pi(RAMP.GREY, 0);
  const treeHi = pi(RAMP.NAVY, 2);
  const branch = (x: number, y: number, ang: number, len: number, width: number, depth: number, sd: number): void => {
    const r = new Rng(sd);
    let cx = x;
    let cy = y;
    let a = ang;
    const steps = Math.max(2, Math.round(len / 4));
    for (let i = 0; i < steps; i++) {
      a += r.range(-0.22, 0.22);
      const nx = cx + Math.cos(a) * (len / steps);
      const ny = cy + Math.sin(a) * (len / steps);
      thickLine(cv, cx, cy, nx, ny, width / 2, treeCol);
      // moonlit edge (right side)
      if (width >= 2) {
        cv.set(Math.round((cx + nx) / 2) + 1, Math.round((cy + ny) / 2), treeHi);
      }
      cx = nx;
      cy = ny;
      if (depth > 0 && r.chance(0.55)) {
        branch(cx, cy, a + r.range(0.35, 0.95) * r.sign(), len * r.range(0.45, 0.7), Math.max(1, width - 1), depth - 1, sd * 3 + i);
      }
    }
    if (depth > 0) {
      branch(cx, cy, a - r.range(0.2, 0.6), len * r.range(0.5, 0.75), Math.max(1, width - 1), depth - 1, sd * 5 + 1);
    }
  };
  // left tree: gnarled, taller
  thickLine(cv, 30, 174, 34, 140, 3.6, treeCol);
  thickLine(cv, 34, 140, 28, 112, 2.8, treeCol);
  thickLine(cv, 28, 112, 38, 86, 2.0, treeCol);
  branch(32, 136, -0.5, 32, 3, 2, 901);
  branch(29, 116, -2.5, 30, 3, 2, 902);
  branch(37, 92, -0.3, 22, 2, 2, 903);
  branch(30, 150, -2.7, 22, 2, 1, 904);
  // right tree: smaller, leaning in
  thickLine(cv, 295, 176, 290, 148, 2.8, treeCol);
  thickLine(cv, 290, 148, 298, 124, 2.0, treeCol);
  branch(291, 146, -2.4, 24, 2.4, 2, 911);
  branch(296, 128, -0.7, 22, 2, 2, 912);
  branch(298, 126, -1.9, 16, 2, 1, 913);

  // ---------------------------------------------------------- crypt gate ---
  const stone = (x: number, y: number, base: number, lit = 0): number => {
    const n = fbm(x * 0.13, y * 0.13, 2, 55) - 0.5;
    const rowH = 6;
    const row = Math.floor((y - 80) / rowH);
    const off = (row & 1) * 5;
    const vx = (x + off) % 10;
    let s = base + n * 1.6 + lit;
    if ((y - 80) % rowH === 0 || vx === 0) s -= 1.8; // mortar
    else if ((y - 80) % rowH === 1 || vx === 1) s += 0.8; // bevel
    return pi(RAMP.GREY, clamp(Math.round(s), 0, 12));
  };
  const archApexY = 106;
  const archSpringY = 127;
  const archHalfW = 17;
  const inArch = (x: number, y: number): boolean => {
    const dx = Math.abs(x + 0.5 - GATE_X);
    if (y < archApexY || y > GROUND_Y + 8) return false;
    if (y < archSpringY) {
      // pointed arch: half width grows from 0 at apex to archHalfW at spring
      const t = (y - archApexY) / (archSpringY - archApexY);
      return dx < archHalfW * Math.pow(t, 0.72);
    }
    return dx < archHalfW;
  };

  // portal glow (drawn first, stone drawn around it)
  for (let y = archApexY; y <= GROUND_Y + 8; y++) {
    for (let x = GATE_X - archHalfW - 1; x <= GATE_X + archHalfW + 1; x++) {
      if (!inArch(x, y)) continue;
      const dx = x + 0.5 - GATE_X;
      const dy = y - (GROUND_Y + 2);
      const d = Math.hypot(dx / 15, dy / 42);
      let g = clamp(1 - d, 0, 1);
      g = Math.pow(g, 0.8) + (fbm(x * 0.2, y * 0.11, 2, 88) - 0.5) * 0.22;
      // lighter toward bottom-centre where the mist spills out
      g += clamp((y - 120) / 60, 0, 1) * 0.16;
      const lvl = g * 11;
      let c: number;
      if (lvl < 1.2) c = pi(RAMP.NAVY, 1);
      else if (lvl < 3) c = gradPick(x, y, (lvl - 1.2) / 1.8, [[0, pi(RAMP.NAVY, 1)], [1, pi(RAMP.TEAL, 2)]]);
      else if (lvl < 5.5) c = gradPick(x, y, (lvl - 3) / 2.5, [[0, pi(RAMP.TEAL, 3)], [0.6, pi(RAMP.TEAL, 4)], [1, pi(RAMP.TEAL, 5)]]);
      else if (lvl < 8) c = gradPick(x, y, (lvl - 5.5) / 2.5, [[0, pi(RAMP.TEAL, 6)], [1, pi(RAMP.TEAL, 8)]]);
      else c = gradPick(x, y, clamp((lvl - 8) / 2.5, 0, 1), [[0, pi(RAMP.TEAL, 9)], [0.6, pi(RAMP.TEAL, 11)], [1, pi(RAMP.SKY, 12)]]);
      cv.set(x, y, c);
    }
  }
  // portcullis bars inside the portal
  for (const bx of [GATE_X - 11, GATE_X - 5, GATE_X + 5, GATE_X + 11]) {
    for (let y = archApexY + 2; y <= GROUND_Y + 4; y++) {
      if (!inArch(bx, y) || !inArch(bx + 1, y)) continue;
      const cur = cv.get(bx, y);
      const s = cur % 16;
      const ramp = Math.floor(cur / 16);
      // keep the glow visible: bars are dark silhouettes
      cv.set(bx, y, pi(RAMP.NAVY, 0));
      cv.set(bx + 1, y, pi(ramp === RAMP.TEAL && s > 5 ? RAMP.TEAL : RAMP.NAVY, ramp === RAMP.TEAL && s > 5 ? 2 : 0));
    }
  }
  // cross bars of the portcullis (lowered halfway)
  for (const by of [116, 126, 136]) {
    for (let x = GATE_X - archHalfW; x <= GATE_X + archHalfW; x++) {
      if (!inArch(x, by)) continue;
      if (by === 136 && Math.abs(x - GATE_X) > 14) continue;
      cv.set(x, by, pi(RAMP.NAVY, 0));
      cv.set(x, by + 1, pi(RAMP.NAVY, 1));
    }
  }

  // steps below portal (light spill)
  for (let s = 0; s < 5; s++) {
    const sy = GROUND_Y - 3 + s * 3;
    const half = 32 + s * 6;
    for (let x = GATE_X - half; x <= GATE_X + half; x++) {
      for (let yy = sy; yy < sy + 3; yy++) {
        const d = Math.abs(x + 0.5 - GATE_X) / half;
        const spill = clamp(1 - Math.abs(x - GATE_X) / 22, 0, 1) * clamp(1 - s * 0.16, 0, 1);
        let base = 4.2 - s * 0.25 + (fbm(x * 0.2, yy * 0.3, 2, 99) - 0.5) * 1.2;
        if (yy === sy) base += 1.6; // top highlight
        if (yy === sy + 2) base -= 1.4; // step shadow
        if (d > 0.97) base -= 1.6;
        if (spill > 0.12 && bayer(x, yy) < spill * 1.05) {
          cv.set(x, yy, pi(RAMP.TEAL, clamp(Math.round(3 + spill * 4.5), 2, 8)));
        } else {
          cv.set(x, yy, pi(RAMP.GREY, clamp(Math.round(base), 0, 8)));
        }
      }
    }
  }

  // gatehouse stonework: towers + wall (drawn around the arch)
  const paintStone = (x: number, y: number, base: number, rimRight: boolean, rimTop = false): void => {
    let lit = 0;
    if (rimRight) lit += 1.8;
    if (rimTop) lit += 1.2;
    cv.set(x, y, stone(x, y, base, lit));
  };
  // main wall (between towers)
  for (let y = 98; y <= GROUND_Y; y++) {
    for (let x = 124; x <= 196; x++) {
      if (x > 130 && x < 190 && y < 104) continue; // gable region handled separately
      if (inArch(x, y)) continue;
      // arch frame: darker outline, lighter ring
      const dx = Math.abs(x + 0.5 - GATE_X);
      let ring = false;
      if (y >= archApexY && y <= GROUND_Y) {
        if (inArch(x - 2, y) || inArch(x + 2, y) || inArch(x, y - 2)) ring = true;
        if (inArch(x - 1, y) || inArch(x + 1, y) || inArch(x, y - 1)) {
          // inner rim of the arch (keystone ring)
          cv.set(x, y, pi(RAMP.GREY, clamp(Math.round(5.5 + (fbm(x * 0.3, y * 0.3, 1, 7) - 0.5) * 1.5), 2, 8)));
          continue;
        }
      }
      const base = (ring ? 3.6 : 3.2) + (y - 98) * 0.012;
      paintStone(x, y, base, x >= 188 && x < 190);
      void dx;
    }
  }
  // gable (triangular pediment above the wall)
  for (let y = 82; y < 104; y++) {
    for (let x = 130; x <= 190; x++) {
      const half = ((y - 81) / 22) * 31;
      if (Math.abs(x + 0.5 - GATE_X) > half) continue;
      const edge = Math.abs(x + 0.5 - GATE_X) > half - 1.6;
      const base = edge ? 2.4 : 3.4 + (y - 82) * 0.02;
      paintStone(x, y, base, x > GATE_X + 12 && !edge, false);
    }
  }
  // vertical streaks of dampness on the wall
  for (let i = 0; i < 16; i++) {
    const x = rng.int(132, 188);
    const y0 = rng.int(104, 140);
    const len = rng.int(6, 22);
    for (let k = 0; k < len; k++) {
      const y = y0 + k;
      if (y >= GROUND_Y || inArch(x, y)) continue;
      const cur = cv.get(x, y);
      if (Math.floor(cur / 16) === RAMP.GREY) cv.set(x, y, pi(RAMP.GREY, clamp((cur % 16) - 1, 0, 15)));
    }
  }
  // sigil on the gable: small crown + flame in muted gold
  const sig = [
    [0, -6],
    [0, 5],
    [1, -5],
    [1, 5],
    [2, -4],
    [2, 4],
    [3, -3],
    [3, 2],
    [4, -2],
    [4, 1],
    [5, -1],
    [5, 0],
  ];
  // simple crown silhouette at gable centre (160, 92)
  for (const [dx, dy] of [[-6, -1], [-6, 0], [-5, 0], [-5, 1], [-4, 0], [-4, 1], [-3, 1], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, -1], [6, 0], [-4, -1], [-4, -2], [-3, -1], [0, -2], [0, -3], [0, -1], [4, -1], [4, -2], [3, -1], [-2, 0], [-1, 0], [1, 0], [2, 0]] as Array<[number, number]>) {
    cv.set(GATE_X + dx, 91 + dy, pi(RAMP.GOLD, dy < 0 ? 8 : 6));
  }
  sig.length = 0;
  // lintel band above the arch
  for (let x = 126; x <= 194; x++) {
    for (let y = 98; y <= 103; y++) {
      let s = 4.4 + (fbm(x * 0.2, y * 0.3, 2, 41) - 0.5) * 1.4;
      if (y === 98) s += 2.0;
      if (y === 103) s -= 1.8;
      if (y === 100 && x % 9 === 0) s -= 1.6;
      if (x >= 190) s += 1.4;
      if (x === 126) s -= 1.2;
      cv.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 9)));
    }
  }

  // towers
  const tower = (x0: number, x1: number, top: number): void => {
    for (let y = top; y <= GROUND_Y; y++) {
      for (let x = x0; x <= x1; x++) {
        const rightEdge = x >= x1 - 1;
        const leftEdge = x <= x0 + 1;
        let base = 3.4;
        if (leftEdge) base -= 1.6;
        if (rightEdge) base += 1.8;
        paintStone(x, y, base, rightEdge);
      }
    }
    // battlement cap: protruding band + merlons
    for (let x = x0 - 2; x <= x1 + 2; x++) {
      for (let y = top - 4; y <= top; y++) {
        let s = 4.6 + (fbm(x * 0.2, y * 0.4, 1, 43) - 0.5) * 1.2;
        if (y === top - 4) s += 2.2;
        if (y === top) s -= 2.0;
        if (x === x0 - 2) s -= 1.4;
        if (x >= x1) s += 1.8;
        cv.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 9)));
      }
    }
    // merlons
    const n = 4;
    const tw = x1 - x0 + 5;
    for (let m = 0; m < n; m++) {
      const mx0 = x0 - 2 + Math.round((m * tw) / n) + 1;
      const mx1 = x0 - 2 + Math.round(((m + 0.62) * tw) / n) - 1;
      for (let x = mx0; x <= mx1; x++) {
        for (let y = top - 9; y < top - 4; y++) {
          let s = 3.8 + (fbm(x * 0.2, y * 0.4, 1, 44) - 0.5) * 1.2;
          if (y === top - 9) s += 1.8;
          if (x === mx1) s += 1.6;
          if (x === mx0) s -= 1.0;
          cv.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 1, 9)));
        }
      }
    }
  };
  tower(104, 129, 88);
  tower(191, 216, 88);
  // arrow slits on towers (dark)
  for (const sx of [112, 121, 200, 209]) {
    for (let y = 108; y <= 120; y++) cv.set(sx, y, pi(RAMP.GREY, 0));
    cv.set(sx + 1, 113, pi(RAMP.GREY, 1));
    cv.set(sx, 113, pi(RAMP.GREY, 1));
  }

  // small torches on tower fronts
  const torch = (tx: number, ty: number): void => {
    // sconce
    for (let y = 0; y < 4; y++) for (let x = -1; x <= 1; x++) cv.set(tx + x, ty + y, pi(RAMP.GREY, 2 + (x < 0 ? 2 : 0)));
    const f: Array<[number, number, number]> = [
      [0, -1, 3],
      [0, -2, 5],
      [0, -3, 6],
      [0, -4, 4],
      [-1, -2, 4],
      [1, -2, 4],
      [-1, -3, 3],
      [1, -3, 3],
      [0, -5, 2],
      [-1, -1, 2],
      [1, -1, 2],
    ];
    for (const [dx, dy, s] of f) cv.set(tx + dx, ty + dy, pi(RAMP.FX, s));
    // warm halo
    for (let dy = -8; dy <= 3; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const d = Math.hypot(dx, dy + 2.5);
        if (d > 6.5 || d < 1.5) continue;
        const k = (1 - d / 6.5) * 0.7;
        if (bayer(tx + dx, ty + dy) > k) continue;
        const px = tx + dx;
        const py = ty + dy;
        const cur = cv.get(px, py);
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        const ramp = Math.floor(cur / 16);
        const s = cur % 16;
        if (ramp === RAMP.GREY && s <= 6) cv.set(px, py, pi(s > 3 ? RAMP.ORANGE : RAMP.RUST, clamp(s + 2, 2, 7)));
      }
    }
  };
  torch(115, 132);
  torch(205, 132);

  // braziers flanking the steps
  const brazier = (bx: number, by: number): void => {
    // bowl
    for (let x = -5; x <= 5; x++) {
      const h = 4 - Math.abs(x) * 0.5;
      for (let y = -Math.floor(h); y <= 0; y++) {
        const s = y === -Math.floor(h) ? 6.5 : 4.2 + (x < 0 ? 1.2 : -0.8);
        cv.set(bx + x, by + y, pi(RAMP.GREY, clamp(Math.round(s), 1, 9)));
      }
    }
    // legs
    for (const lx of [-3, 0, 3]) {
      for (let y = 1; y <= 6; y++) cv.set(bx + lx + (y > 3 ? (lx > 0 ? 1 : lx < 0 ? -1 : 0) : 0), by + y, pi(RAMP.GREY, lx < 0 ? 3 : 1));
    }
    // flame
    const fl: Array<[number, number, number]> = [
      [0, -5, 6],
      [0, -6, 5],
      [0, -7, 3],
      [-1, -6, 4],
      [1, -6, 4],
      [-2, -5, 3],
      [2, -5, 3],
      [-1, -5, 6],
      [1, -5, 5],
      [-2, -6, 2],
      [2, -7, 2],
      [-3, -7, 2],
      [3, -8, 2],
      [1, -2, 7],
    ];
    for (const [dx, dy, s] of fl) cv.set(bx + dx, by + dy, pi(RAMP.FX, s));
    // glow halo
    for (let dy = -13; dy <= 8; dy++) {
      for (let dx = -11; dx <= 11; dx++) {
        const d = Math.hypot(dx, dy + 3);
        if (d > 11) continue;
        const k = Math.pow(1 - d / 11, 1.5) * 1.15;
        if (bayer(bx + dx, by + dy) > k) continue;
        const px = bx + dx;
        const py = by + dy;
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        const cur = cv.get(px, py);
        const ramp = Math.floor(cur / 16);
        const s = cur % 16;
        if (ramp === RAMP.GREY && s <= 6) cv.set(px, py, pi(s >= 4 ? RAMP.ORANGE : RAMP.RUST, clamp(s + 1 + Math.floor(k * 3), 1, 8)));
      }
    }
  };
  brazier(126, 148);
  brazier(194, 148);

  // ----------------------------------------------------------- foreground --
  // dark mound silhouettes left & right, with a path leading up to the steps
  for (let x = 0; x < W; x++) {
    const leftMound = 171 - 14 * Math.exp(-(((x - 30) / 70) ** 2)) - 4 * Math.sin(x * 0.05);
    const rightMound = 172 - 13 * Math.exp(-(((x - 290) / 62) ** 2)) - 3 * Math.sin(x * 0.06 + 1);
    // path region (rising toward gate)
    const pathCx = 160 + Math.sin((x - 160) * 0.01) * 2;
    const onPath = x > 132 && x < 188;
    let top: number;
    if (onPath) {
      const k = (x - 132) / 56;
      top = 168 + Math.abs(k - 0.5) * 30 + (fbm(x * 0.2, 7, 2, 21) - 0.5) * 4;
    } else if (x <= 132) top = leftMound + (132 - x) * -0.02;
    else top = rightMound + (x - 188) * -0.02;
    top = Math.max(top, 160);
    for (let y = Math.round(top); y < H; y++) {
      const depth = y - top;
      // base silhouette gets darker toward the bottom (menu area)
      let ramp: number = RAMP.NAVY;
      let s = 1.2 - (y - 160) * 0.012 + (fbm(x * 0.08, y * 0.11, 2, 23) - 0.5) * 1.6;
      if (y > 182) s -= 0.6;
      if (depth < 1.2) {
        // top rim catches cold light near the gate
        const nearGate = Math.exp(-(((x - GATE_X) / 80) ** 2));
        if (onPath) {
          // path: lit by portal glow at the top, fading dark at the bottom
          const k = clamp((y - 166) / 30, 0, 1);
          const gl = Math.exp(-(((x - GATE_X) / (30 - k * 12)) ** 2)) * (1 - k);
          if (gl > 0.25 && bayer(x, y) < gl * 1.25) {
            cv.set(x, y, pi(RAMP.TEAL, clamp(Math.round(2 + gl * 4), 2, 6)));
            continue;
          }
          ramp = RAMP.GREY;
          s = 1.6 - k * 1.2 + (fbm(x * 0.3, y * 0.3, 2, 24) - 0.5) * 1.2;
          if (bayer(x, y) < 0.25) s += 1;
          cv.set(x, y, pi(ramp, clamp(Math.round(s), 0, 4)));
          continue;
        }
        if (nearGate > 0.45 && bayer(x, y) < nearGate * 0.6) {
          cv.set(x, y, pi(RAMP.NAVY, 3));
          continue;
        }
        cv.set(x, y, pi(RAMP.NAVY, 2));
        continue;
      }
      if (onPath) {
        const k = clamp((y - 166) / 30, 0, 1);
        const gl = Math.exp(-(((x - GATE_X) / (34 - k * 14)) ** 2)) * (1 - k) * 0.9;
        if (gl > 0.2 && bayer(x, y) < gl) {
          cv.set(x, y, pi(RAMP.TEAL, clamp(Math.round(1.6 + gl * 2.6), 2, 5)));
          continue;
        }
        s = 1.9 - k * 1.4 + (fbm(x * 0.28, y * 0.32, 2, 25) - 0.5) * 1.4;
        cv.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 0, 4)));
        continue;
      }
      // sparse cold rock glints on the mounds near the gate
      const nearGate = Math.exp(-(((x - GATE_X) / 90) ** 2)) * clamp(1 - depth / 16, 0, 1);
      if (fbm(x * 0.16, y * 0.2, 2, 26) > 0.64 && bayer(x, y) < nearGate * 0.85) {
        cv.set(x, y, pi(RAMP.NAVY, clamp(Math.round(2 + s), 2, 4)));
        continue;
      }
      cv.set(x, y, pi(ramp, clamp(Math.round(s), 0, 3)));
    }
  }
  // path edge rim highlight
  for (let y = 170; y < 200; y++) {
    const k = (y - 168) / 32;
    for (const side of [-1, 1] as const) {
      const ex = Math.round(GATE_X + side * (28 + k * 22));
      const cur = cv.get(ex, y);
      if (cur >= 0 && Math.floor(cur / 16) === RAMP.GREY) cv.set(ex, y, pi(RAMP.NAVY, 2));
    }
  }

  // ------------------------------------------------------ warrior figure ---
  // tiny armoured back-view silhouette standing on the path facing the gate
  const wLegend: Record<string, number> = {
    K: pi(RAMP.GREY, 0),
    k: pi(RAMP.NAVY, 0),
    h: pi(RAMP.GREY, 5), // highlight on right edge (moonlit)
    H: pi(RAMP.GREY, 8),
    r: pi(RAMP.RED, 4),
    R: pi(RAMP.RED, 6),
    b: pi(RAMP.BROWN, 2),
    s: pi(RAMP.GREY, 4), // steel glint
    S: pi(RAMP.GREY, 10),
  };
  const warrior = [
    "....kKKk....",
    "...kKKKKk...",
    "...kKsKKkh..",
    "...kKKKKKh..",
    "..kbKKKKKkh.",
    ".kKbKKrKKKh.",
    ".kKKbRRrKKh.",
    ".kKRbRRrKkh.",
    ".kKRRbRrKkh.",
    "..kRRRbKkh..",
    "..kRrRbkkh..",
    "...kRRbkk...",
    "...kKKKKk...",
    "...kKKKKk...",
    "...kKKKkk...",
    "...kKKkKk...",
    "...kKKkKk...",
    "..kKKKkKKk..",
    "..kKKKkKKk..",
    "..kkkkkkkk..",
  ];
  const wx = 147;
  const wy = 152;
  drawAscii(cv, wx, wy, warrior, wLegend);
  // sword silhouette in the right hand, angled down-right
  for (let i = 0; i < 12; i++) {
    const x = wx + 10 + Math.round(i * 0.45);
    const y = wy + 11 + Math.round(i * 0.9);
    cv.set(x, y, pi(RAMP.GREY, i < 9 ? 6 : 9));
    cv.set(x + 1, y, pi(RAMP.NAVY, 0));
  }
  for (let i = 0; i < 4; i++) cv.set(wx + 9 + i, wy + 11, pi(RAMP.BROWN, 3));

  // --------------------------------------------------------------- embers --
  const emberCols = [pi(RAMP.FX, 2), pi(RAMP.FX, 3), pi(RAMP.FX, 4), pi(RAMP.FX, 5), pi(RAMP.FX, 6)];
  // rising from braziers
  for (const bx of [126, 194]) {
    for (let i = 0; i < 16; i++) {
      const ex = bx + rng.int(-13, 17);
      const ey = 146 - Math.pow(rng.f(), 1.4) * 46;
      const w = rng.chance(0.6);
      const c = rng.pick(emberCols);
      cv.set(ex, Math.round(ey), c);
      if (w) cv.set(ex + 1, Math.round(ey), rng.pick(emberCols.slice(0, 3)));
    }
  }
  // floating sparks across the scene
  for (let i = 0; i < 26; i++) {
    const ex = rng.int(90, 250);
    const ey = rng.int(70, 150);
    const c = rng.pick(emberCols.slice(0, 4));
    cv.set(ex, ey, c);
  }
  // a few bright motes drifting in the portal mouth
  for (let i = 0; i < 8; i++) {
    const ex = GATE_X + rng.int(-12, 12);
    const ey = rng.int(126, 150);
    cv.set(ex, ey, rng.pick([pi(RAMP.FX, 5), pi(RAMP.FX, 6), pi(RAMP.SKY, 13)]));
  }

  // subtle vignette on the extreme upper corners (keeps the focus centre)
  for (let y = 0; y < 46; y++) {
    for (let x = 0; x < 60; x++) {
      const k = (1 - Math.hypot(x / 60, y / 46)) * 1.2;
      if (k > 0.35 && bayer(x, y) < (k - 0.35) * 1.3) {
        const cur = cv.get(x, y);
        const ramp = Math.floor(cur / 16);
        const s = cur % 16;
        if (ramp === RAMP.NAVY) cv.set(x, y, pi(RAMP.NAVY, clamp(s - 1, 0, 15)));
        cv.set(W - 1 - x, y, cv.get(x, y));
      }
    }
  }
  return cv;
}

const cv = build();
cv.savePng(OUT);
console.log(`  ui/title_bg.png (${cv.width}x${cv.height})`);
