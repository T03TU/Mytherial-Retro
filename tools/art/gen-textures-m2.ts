/**
 * gen-textures-m2.ts — generates M2 outdoor / town textures (64x64, plus 128x128 sky).
 * Run: node tools/art/gen-textures-m2.ts
 * Deterministic; all 64x64 textures tile seamlessly.
 */
import { join } from "node:path";
import { PixelCanvas, pi } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { hash2, Rng } from "./lib/rng.ts";
import { clamp, lerp, periodicFbm, bayer } from "./lib/draw.ts";

const S = 64;
const OUT_DIR = join(import.meta.dirname, "..", "..", "assets", "art", "textures");
const W = (v: number): number => ((v % S) + S) % S;

function setW(c: PixelCanvas, x: number, y: number, col: number): void {
  c.set(W(x), W(y), col);
}
function fillTex(c: PixelCanvas, fn: (x: number, y: number) => number): void {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) c.set(x, y, fn(x, y));
}
function lineW(c: PixelCanvas, x0: number, y0: number, x1: number, y1: number, col: number): void {
  let dx = Math.abs(x1 - x0);
  let dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = Math.round(x0), y = Math.round(y0);
  const tx = Math.round(x1), ty = Math.round(y1);
  for (let guard = 0; guard < 400; guard++) {
    setW(c, x, y, col);
    if (x === tx && y === ty) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
function ellipseW(c: PixelCanvas, cx: number, cy: number, rx: number, ry: number, colorAt: (nx: number, ny: number, x: number, y: number) => number): void {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) {
        const col = colorAt(nx, ny, x, y);
        if (col >= 0) setW(c, x, y, col);
      }
    }
  }
}
const newTex = (): PixelCanvas => new PixelCanvas(S, S, 0);
function save(name: string, c: PixelCanvas): void {
  c.savePng(join(OUT_DIR, `${name}.png`));
  console.log(`  textures/${name}.png (${c.width}x${c.height})`);
}
const dith = (x: number, y: number): number => bayer(x & 3, y & 3);

// ===========================================================================
// Floors
// ===========================================================================

function genFloorGrass(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(1101);
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 8, 3, 101);
    const n2 = periodicFbm(x / S, y / S, 16, 2, 102);
    const ramp = n > 0.56 ? RAMP.GREEN : RAMP.MOSS;
    let s = 3.6 + (n - 0.3) * 6.2 + (n2 - 0.5) * 2.2;
    if (hash2(x, y >> 1, 103) < 0.12) s -= 1.4;
    return pi(ramp, clamp(Math.round(s), 1, 9));
  });
  // grass blades (short wrap-aware upright strokes)
  for (let i = 0; i < 150; i++) {
    const x = rng.int(0, 63);
    const y = rng.int(0, 63);
    const len = rng.int(2, 4);
    const bright = rng.chance(0.55);
    const col = bright ? pi(RAMP.GREEN, rng.int(7, 11)) : pi(RAMP.MOSS, rng.int(1, 3));
    for (let k = 0; k < len; k++) {
      setW(c, x + (k > 1 && rng.chance(0.5) ? 1 : 0), y - k, col);
    }
  }
  // tiny wildflowers
  for (let i = 0; i < 9; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    setW(c, x, y, pi(rng.chance(0.5) ? RAMP.GOLD : RAMP.SAND, 13));
    setW(c, x + 1, y, pi(RAMP.MOSS, 5));
  }
  return c;
}

function genFloorReed(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(1202);
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 8, 3, 121);
    const ramp = n > 0.55 ? RAMP.SAND : RAMP.BROWN;
    let s = 4.8 + (n - 0.3) * 4.6 + (hash2(x, y, 122) - 0.5) * 1.6;
    if (periodicFbm(x / S, y / S, 4, 2, 123) > 0.68) {
      return pi(RAMP.MOSS, clamp(Math.round(3 + (n - 0.5) * 6), 1, 7));
    }
    return pi(ramp, clamp(Math.round(s), 2, 10));
  });
  // straw stalks lying across the ground
  for (let i = 0; i < 70; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    const len = rng.int(3, 7);
    const dx = rng.chance(0.5) ? 1 : -1;
    const dy = rng.chance(0.35) ? 1 : 0;
    const col = pi(rng.chance(0.5) ? RAMP.SAND : RAMP.GOLD, rng.int(7, 11));
    for (let k = 0; k < len; k++) {
      setW(c, x + dx * k, y + (k % 2 === 0 ? dy : 0), col);
      if (rng.chance(0.4)) setW(c, x + dx * k, y + (k % 2 === 0 ? dy : 0) + 1, pi(RAMP.BROWN, 3));
    }
  }
  return c;
}

function genFloorMarsh(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(1303);
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 8, 3, 131);
    const p = periodicFbm(x / S, y / S, 4, 2, 133);
    if (p > 0.6) {
      // standing water / wet mud
      const k = clamp((p - 0.6) / 0.2, 0, 1);
      const ramp = k > 0.55 ? RAMP.TEAL : RAMP.NAVY;
      let s = 1.6 + k * 3.4 + (hash2(x, y, 134) - 0.5) * 0.8;
      if (k > 0.7 && periodicFbm(x / S, y / S, 16, 2, 135) > 0.62) s += 1.8; // sheen
      return pi(ramp, clamp(Math.round(s), 1, 7));
    }
    const mossy = n > 0.57;
    const ramp = mossy ? RAMP.MOSS : RAMP.BROWN;
    let s = 2.6 + (n - 0.3) * 4.4 + (hash2(x, y, 136) - 0.5) * 1.4;
    if (hash2(x, y >> 1, 137) < 0.08) s += 1.5;
    return pi(ramp, clamp(Math.round(s), 1, 7));
  });
  // dead grass tufts
  for (let i = 0; i < 46; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    if (periodicFbm(x / S, y / S, 4, 2, 133) > 0.58) continue;
    const base = c.get(x, y);
    if (Math.floor(base / 16) === RAMP.TEAL || Math.floor(base / 16) === RAMP.NAVY) continue;
    const col = pi(rng.chance(0.5) ? RAMP.MOSS : RAMP.SAND, rng.int(5, 8));
    for (let k = 0; k < 3; k++) {
      setW(c, x + (k - 1), y - k, col);
      if (k === 1) setW(c, x + (k - 1), y, pi(RAMP.MOSS, 3));
    }
  }
  return c;
}

function genFloorSnow(): PixelCanvas {
  const c = newTex();
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 4, 3, 141);
    const n2 = periodicFbm(x / S, y / S, 16, 2, 142);
    const shadow = n < 0.4;
    if (shadow) {
      const ramp = n < 0.32 ? RAMP.SKY : RAMP.GREY;
      const s = 10.5 + (n - 0.2) * 6 + (n2 - 0.5) * 1.5;
      return pi(ramp, clamp(Math.round(s), 8, 14));
    }
    // warm snow white with blue dither
    if (dith(x, y) < (n - 0.4) * 1.4) {
      return pi(RAMP.SKY, clamp(Math.round(11 + (n2 - 0.5) * 3), 9, 14));
    }
    const s = 12.2 + (n - 0.4) * 5 + (n2 - 0.5) * 1.6;
    return pi(RAMP.SAND, clamp(Math.round(s), 10, 15));
  });
  const rng = new Rng(1414);
  for (let i = 0; i < 34; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    if (dith(x, y) < 0.5) setW(c, x, y, pi(rng.chance(0.5) ? RAMP.SAND : RAMP.GREY, 15));
  }
  return c;
}

function genFloorSnowPath(): PixelCanvas {
  const c = newTex();
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 8, 3, 151);
    const n2 = periodicFbm(x / S, y / S, 16, 2, 152);
    // trampled grey-brown slush
    if (n < 0.42) return pi(RAMP.GREY, clamp(Math.round(7.5 + (n - 0.3) * 8 + (n2 - 0.5) * 2), 5, 11));
    if (n > 0.62) return pi(RAMP.SAND, clamp(Math.round(11.5 + (n - 0.62) * 6), 10, 14));
    const ramp = n2 > 0.55 ? RAMP.SAND : RAMP.GREY;
    const s = ramp === RAMP.SAND ? 10 + (n2 - 0.5) * 3 : 9 + (n - 0.5) * 4;
    return pi(ramp, clamp(Math.round(s), 7, 13));
  });
  // boot prints in staggered trail
  const rows = [10, 24, 38, 52];
  for (let r = 0; r < rows.length; r++) {
    for (let k = 0; k < 2; k++) {
      const cx = 12 + k * 30 + (r % 2) * 12;
      const cy = rows[r]!;
      ellipseW(c, cx, cy, 4.2, 2.6, (nx, ny) => {
        const edge = nx * nx + ny * ny;
        if (edge > 0.62) return pi(RAMP.SAND, 13);
        return pi(RAMP.GREY, 4 + Math.round((1 - edge) * 4) - (ny > 0.2 ? 1 : 0));
      });
      // heel
      ellipseW(c, cx - 4.5, cy + 0.5, 2.4, 1.9, () => pi(RAMP.GREY, 6));
      // tread bars
      setW(c, cx, cy - 1, pi(RAMP.GREY, 3));
      setW(c, cx, cy + 1, pi(RAMP.GREY, 3));
    }
  }
  const rng = new Rng(1515);
  for (let i = 0; i < 18; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    setW(c, x, y, pi(RAMP.BROWN, rng.int(4, 6)));
    if (rng.chance(0.5)) setW(c, x + 1, y, pi(RAMP.GREY, 9));
  }
  return c;
}

function genFloorPine(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(1606);
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 8, 3, 161);
    const snow = periodicFbm(x / S, y / S, 4, 2, 162);
    // needle litter
    let s = 2.6 + (n - 0.3) * 4.2 + (hash2(x, y >> 1, 163) - 0.5) * 1.6;
    let col = pi(hash2(x, y >> 2, 164) < 0.25 ? RAMP.RUST : RAMP.BROWN, clamp(Math.round(s), 1, 7));
    // snow patches
    if (snow > 0.58) {
      const k = clamp((snow - 0.58) / 0.14, 0, 1);
      if (dith(x, y) < k) col = pi(RAMP.SAND, clamp(Math.round(12 + k * 2.4 + (n - 0.5) * 2), 10, 15));
      else if (dith(x + 1, y) < k * 0.6) col = pi(RAMP.SKY, 11);
    }
    return col;
  });
  // pine needles lying around
  for (let i = 0; i < 80; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    const cur = c.get(x, y);
    if (Math.floor(cur / 16) === RAMP.SAND) continue;
    const len = rng.int(3, 6);
    const dx = rng.chance(0.5) ? 1 : -1;
    const dy = rng.chance(0.5) ? 1 : -1;
    const col = pi(rng.chance(0.5) ? RAMP.BROWN : RAMP.RUST, rng.int(5, 9));
    for (let k = 0; k < len; k++) {
      const cx = x + dx * k, cy = y + (dy * k) / 2;
      const prev = c.get(W(cx), W(cy));
      if (Math.floor(prev / 16) !== RAMP.SAND) setW(c, cx, cy, col);
    }
  }
  // pine cone
  ellipseW(c, 46, 22, 4, 5.5, (nx, ny) => {
    return pi(RAMP.BROWN, clamp(Math.round(6 - ny * 3 + (nx > 0 ? 1 : -1)), 2, 9));
  });
  // snow cap on the cone
  ellipseW(c, 46, 18.5, 3, 1.4, () => pi(RAMP.SAND, 14));
  return c;
}

function genFloorIce(): PixelCanvas {
  const c = newTex();
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 4, 3, 171);
    const n2 = periodicFbm(x / S, y / S, 16, 2, 172);
    // pale blue ice with cloudy depths
    let s = 8.8 + (n - 0.4) * 6.4 + (n2 - 0.5) * 1.6;
    let ramp: number = RAMP.SKY;
    if (n < 0.37) { ramp = RAMP.TEAL; s = 5.6 + (n - 0.2) * 6; }
    else if (n > 0.63) { ramp = RAMP.SAND; s = 12.4 + (n - 0.63) * 4; }
    if (dith(x, y) < 0.16 && ramp === RAMP.SKY) s += 1.2;
    return pi(ramp, clamp(Math.round(s), 4, 15));
  });
  // cracks (bright with dark shadow edge)
  const cracks: Array<[number, number, number, number]> = [
    [4, 12, 22, 20], [22, 20, 30, 34], [30, 34, 48, 40], [48, 40, 58, 56],
    [20, 46, 32, 52], [32, 52, 40, 64], [8, 44, 20, 46], [38, 6, 46, 16], [46, 16, 58, 14],
  ];
  for (const [x0, y0, x1, y1] of cracks) {
    lineW(c, x0 + 1, y0 + 1, x1 + 1, y1 + 1, pi(RAMP.SKY, 5));
    lineW(c, x0, y0, x1, y1, pi(RAMP.SAND, 15));
    if ((x0 + y0) % 3 === 0) lineW(c, x0, y0, x1 + 1, y1, pi(RAMP.SKY, 14));
  }
  // trapped bubbles
  const rng = new Rng(1717);
  for (let i = 0; i < 12; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    setW(c, x, y, pi(RAMP.SAND, 14));
    setW(c, x + 1, y, pi(RAMP.SKY, 13));
    setW(c, x, y + 1, pi(RAMP.SKY, 14));
  }
  return c;
}

function genFloorBarrow(): PixelCanvas {
  const c = newTex();
  // 2x2 large flagstones
  fillTex(c, (x, y) => {
    const sx = Math.floor(x / 32), sy = Math.floor(y / 32);
    const lx = x % 32, ly = y % 32;
    if (lx < 2 || ly < 2) {
      const n = hash2(x, y, 181);
      return pi(RAMP.GREY, n < 0.4 ? 1 : 2);
    }
    const seed = 181 + sx * 7 + sy * 13;
    const n = periodicFbm(x / S, y / S, 8, 3, seed);
    let s = 4.6 + hash2(sx, sy, 182) * 1.2 + (n - 0.5) * 2.8;
    if (lx === 2 || ly === 2) s += 2.2;
    if (lx === 31 || ly === 31) s -= 2.0;
    // chipped corners
    const cdx = lx < 6 ? 6 - lx : 0, cdy = ly < 6 ? 6 - ly : 0;
    if (cdx + cdy > 8 + hash2(sx, sy, 183) * 3) s -= 1.6;
    return pi(RAMP.GREY, clamp(Math.round(s), 1, 11));
  });
  // carved spiral/rune motif in each slab centre
  const carve = pi(RAMP.SAND, 6);
  const carveHi = pi(RAMP.SAND, 8);
  for (let sy = 0; sy < 2; sy++) {
    for (let sx = 0; sx < 2; sx++) {
      const cx = sx * 32 + 16, cy = sy * 32 + 16;
      // ring
      for (let a = 0; a < 360; a += 6) {
        const rad = (a * Math.PI) / 180;
        const r = 8.5;
        setW(c, Math.round(cx + Math.cos(rad) * r), Math.round(cy + Math.sin(rad) * r), carve);
      }
      // spiral arm
      for (let a = 0; a < 450; a += 8) {
        const rad = (a * Math.PI) / 180;
        const r = 0.6 + a * 0.017;
        setW(c, Math.round(cx + Math.cos(rad) * r), Math.round(cy + Math.sin(rad) * r), carveHi);
      }
      setW(c, cx - 1, cy - 1, pi(RAMP.GREY, 2));
    }
  }
  // moss in mortar & corners
  const rng = new Rng(1818);
  for (let i = 0; i < 90; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    if (x % 32 < 4 || y % 32 < 4) {
      if (rng.chance(0.75)) setW(c, x, y, pi(RAMP.MOSS, rng.int(2, 5)));
    } else if (rng.chance(0.2)) setW(c, x, y, pi(RAMP.MOSS, rng.int(1, 3)));
  }
  // dust & bone flecks
  for (let i = 0; i < 26; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    if (c.get(x, y) >= RAMP.GREY * 16 + 3) setW(c, x, y, pi(RAMP.SAND, rng.int(8, 11)));
  }
  return c;
}

function genFloorCave(): PixelCanvas {
  const c = newTex();
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 8, 3, 191);
    const n2 = periodicFbm(x / S, y / S, 16, 2, 192);
    const damp = periodicFbm(x / S, y / S, 4, 2, 193) > 0.6;
    if (damp) {
      const s = 2 + (n - 0.4) * 5 + (n2 - 0.5) * 1.6;
      return pi(RAMP.TEAL, clamp(Math.round(s), 1, 6));
    }
    const ramp = n2 > 0.56 ? RAMP.NAVY : RAMP.GREY;
    let s = 3.4 + (n - 0.3) * 5.2 + (n2 - 0.5) * 2.4;
    if (hash2(x, y >> 1, 194) < 0.06) s -= 1.4;
    return pi(ramp, clamp(Math.round(s), 1, 8));
  });
  const rng = new Rng(1919);
  for (let i = 0; i < 16; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    ellipseW(c, x, y, rng.int(1, 2.5), rng.int(1, 2), (nx, ny) => {
      return pi(RAMP.GREY, clamp(Math.round(7 - nx * 2 - ny * 2.5), 3, 10));
    });
  }
  // crack
  lineW(c, 12, 6, 20, 26, pi(RAMP.GREY, 1));
  lineW(c, 20, 26, 16, 42, pi(RAMP.GREY, 1));
  lineW(c, 44, 36, 52, 54, pi(RAMP.GREY, 1));
  return c;
}

// ===========================================================================
// Walls
// ===========================================================================

function genWallPlaster(): PixelCanvas {
  const c = newTex();
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 4, 3, 201);
    const n2 = periodicFbm(x / S, y / S, 16, 2, 202);
    let s = 8.0 + (n - 0.4) * 5.2 + (n2 - 0.5) * 1.8;
    // weather stain creeping up from bottom
    if (y > 50 && dith(x, y) < (y - 50) / 18) s -= 2.2;
    // hairline cracks
    if (periodicFbm(x / S, y / S, 16, 2, 203) > 0.7) s -= 1.8;
    return pi(RAMP.SAND, clamp(Math.round(s), 3, 13));
  });
  // dark timber frame (tiles seamlessly)
  const beam = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = (-dy / len) * w, ny = (dx / len) * w;
    for (let t = 0; t <= len; t += 0.5) {
      const u = t / len;
      const cx = x0 + dx * u, cy = y0 + dy * u;
      for (let k = -w; k <= w; k += 0.5) {
        const px = cx + (-dy / len) * k, py = cy + (dx / len) * k;
        const edge = Math.abs(k) / w;
        let s = 6.2 - edge * 2.6 + (hash2(Math.round(px), Math.round(py), 205) - 0.5) * 1.6;
        if (edge > 0.82) s -= 2.2;
        setW(c, Math.round(px), Math.round(py), pi(RAMP.BROWN, clamp(Math.round(s), 1, 10)));
      }
    }
    void nx; void ny;
  };
  // border beams (wrap): bottom y=58..63, top hidden under next tile: draw bottom band + posts
  for (let x = 0; x < S; x++) {
    for (let k = 0; k < 5; k++) {
      const y = 59 + k;
      const s = 6.4 - k * 1.1 + (hash2(x, y, 206) - 0.5) * 1.4;
      setW(c, x, y, pi(RAMP.BROWN, clamp(Math.round(s), 1, 9)));
    }
    setW(c, x, 59, pi(RAMP.BROWN, 8));
    setW(c, x, 58, pi(RAMP.BROWN, 2));
  }
  // vertical posts at tile seams
  for (let y = 0; y < S; y++) {
    for (let k = 0; k < 6; k++) {
      const x = 61 + k;
      const s = 6.0 - Math.abs(k - 1.5) * 0.9 + (hash2(x, y, 207) - 0.5) * 1.4;
      setW(c, x, y, pi(RAMP.BROWN, clamp(Math.round(s), 1, 9)));
    }
  }
  // diagonal braces
  beam(4, 57, 28, 14, 2.4);
  beam(36, 57, 60, 14, 2.4);
  beam(14, 8, 36, 30, 2.0);
  // pegs
  for (const [px, py] of [[6, 55], [26, 18], [38, 55], [58, 18], [15, 10], [35, 28]] as Array<[number, number]>) {
    setW(c, px, py, pi(RAMP.GREY, 9));
    setW(c, px + 1, py, pi(RAMP.GREY, 4));
  }
  // subtle exposed wattle marks in one plaster bay
  for (let i = 0; i < 7; i++) {
    const x = 8 + i * 3, y = 34 + (i % 2) * 2;
    lineW(c, x, y, x + 2, y + 6, pi(RAMP.SAND, 5));
  }
  return c;
}

function genWallHedge(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(2202);
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 8, 3, 211);
    const n2 = periodicFbm(x / S, y / S, 16, 2, 212);
    // shaded undergrowth toward the bottom
    const v = 1 - y / S;
    const s = 2.0 + (n - 0.25) * 6.4 + (n2 - 0.5) * 2.6 + v * 1.8;
    const ramp = n2 > 0.56 ? RAMP.GREEN : n2 < 0.38 ? RAMP.MOSS : RAMP.GREEN;
    return pi(ramp, clamp(Math.round(s), 1, 10));
  });
  // leafy clumps along the face
  for (let i = 0; i < 150; i++) {
    const cx = rng.int(0, 63), cy = rng.int(0, 63);
    const r = rng.range(1.6, 3.4);
    const lightSide = hash2(cx, cy, 213) > 0.45;
    ellipseW(c, cx, cy, r, r * 0.8, (nx, ny) => {
      if (nx * nx + ny * ny > 0.86 + (rng.f() - 0.5) * 0.1) return -1;
      const lit = -nx * 0.45 - ny * 0.5;
      const s = 4.2 + lit * 3.4 + (lightSide ? 1.2 : -0.6) + (hash2(Math.round(cx + nx * 5), Math.round(cy + ny * 5), 214) - 0.5) * 1.6;
      return pi(lit > 0.18 ? RAMP.GREEN : RAMP.MOSS, clamp(Math.round(s), 1, 11));
    });
  }
  // a few dark gaps & twigs
  for (let i = 0; i < 26; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    setW(c, x, y, pi(RAMP.MOSS, 0));
    setW(c, x + 1, y, pi(RAMP.MOSS, 1));
  }
  for (let i = 0; i < 14; i++) {
    const x = rng.int(0, 63), y = rng.int(10, 63);
    lineW(c, x, y, x + rng.int(-2, 2), y - rng.int(4, 8), pi(RAMP.BROWN, 3));
  }
  return c;
}

function genWallPalisade(): PixelCanvas {
  const c = newTex();
  // upright logs, 8px wide, varied heights via shading; tile horizontally & vertically
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const log = Math.floor(x / 8);
      const lx = x % 8;
      const base = 4.2 + hash2(log, 0, 221) * 1.6;
      const grain = periodicFbm(x / S, y / S, 8, 2, 222 + log) - 0.5;
      let s = base + grain * 2.2 + (hash2(x, y >> 2, 223) - 0.5) * 0.8;
      if (lx === 0) { s = 1.4; c.set(x, y, pi(RAMP.BROWN, 1)); continue; }
      if (lx === 1) s += 1.6;
      if (lx === 6) s -= 1.4;
      if (lx === 7) s -= 2.2;
      // pointed log tops at the seam (decorative)
      if (y >= 61 || y <= 2) {
        const tip = y <= 2 ? y : 61 - y;
        if (lx === 0 || lx === 7 || tip <= 0) { c.set(x, y, pi(RAMP.BROWN, 1)); continue; }
        s = 2.2 - tip * 0.4 + (lx === 1 ? 1.0 : 0);
      }
      c.set(x, y, pi(RAMP.BROWN, clamp(Math.round(s), 1, 10)));
    }
  }
  // iron bands with rivets
  for (const by of [18, 46]) {
    for (let x = 0; x < S; x++) {
      for (let k = 0; k < 4; k++) {
        const s = k === 0 ? 8 : k === 1 ? 6 : k === 2 ? 4 : 2;
        c.set(x, by + k, pi(RAMP.GREY, s + (hash2(x >> 2, by, 224) < 0.2 ? 1 : 0)));
      }
    }
    for (let log = 0; log < 8; log++) {
      const rx = log * 8 + 4;
      c.set(rx, by + 1, pi(RAMP.GREY, 12));
      c.set(rx + 1, by + 1, pi(RAMP.GREY, 7));
      c.set(rx, by + 2, pi(RAMP.GREY, 9));
      c.set(rx + 1, by + 2, pi(RAMP.GREY, 3));
      c.set(rx, by + 3, pi(RAMP.GREY, 2));
    }
  }
  // moss at the base
  const rng = new Rng(2222);
  for (let i = 0; i < 80; i++) {
    const x = rng.int(0, 63), y = rng.int(50, 63);
    if (x % 8 === 0) continue;
    if (rng.chance((y - 48) / 20)) c.set(x, y, pi(RAMP.MOSS, rng.int(3, 6)));
  }
  return c;
}

function genWallPine(): PixelCanvas {
  const c = newTex();
  const trees = [8, 24, 40, 56];
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 16, 2, 231);
    // dark forest ambience behind the trees
    return pi(RAMP.NAVY, clamp(Math.round(1.2 + (n - 0.5) * 3.0), 0, 4));
  });
  // layered pine trees (wrap horizontally)
  for (let ti = 0; ti < trees.length; ti++) {
    const tx = trees[ti]!;
    const top = ti === 1 || ti === 3 ? -4 : 2;
    // trunk
    for (let y = Math.max(0, top + 6); y < S; y++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (top + 6 > y) continue;
        const s = 3.2 + (dx === -1 ? 1.6 : dx === 2 ? -1.6 : 0) + (hash2(tx + dx, y, 232) - 0.5) * 1.2;
        setW(c, tx + dx, y, pi(RAMP.BROWN, clamp(Math.round(s), 1, 7)));
      }
    }
    // boughs: tiers of drooping triangles
    for (let y = Math.max(4, top + 4); y < S; y++) {
      const tier = (y - top) % 16;
      const tierIdx = Math.floor((y - top) / 16);
      if (tier > 13) continue;
      const wid = 3 + tier * 1.05;
      const wob = Math.sin(tier * 0.9) * 1.2;
      for (let dx = -Math.ceil(wid + 2); dx <= Math.ceil(wid + 2); dx++) {
        const ax = Math.abs(dx - wob * 0.3);
        if (ax > wid) continue;
        const edge = ax / wid;
        const lit = dx < 0 ? 1.4 : -0.9;
        let s = 4.4 + lit + (1 - edge) * 1.2 + (hash2(tx + dx, y, 233 + tierIdx) - 0.5) * 1.8;
        let ramp: number = RAMP.GREEN;
        if (edge > 0.72) { ramp = RAMP.MOSS; s -= 1.0; }
        if (tier === 0 || tier === 1) {
          // snow on the top edge of each bough tier
          if (dx < wid * 0.55) { ramp = RAMP.SAND; s = 12.2 + (hash2(tx + dx, y, 234) - 0.5) * 2.2 - edge * 2; }
        }
        setW(c, tx + dx, y, pi(ramp, clamp(Math.round(s), 1, 13)));
      }
    }
  }
  // snow drifts at the bottom
  for (let x = 0; x < S; x++) {
    const h = 3 + Math.round(periodicFbm(x / S, 0.1, 8, 2, 235) * 4);
    for (let k = 0; k < h; k++) {
      c.set(x, S - 1 - k, pi(RAMP.SAND, clamp(13 - k + (hash2(x, k, 236) < 0.3 ? 1 : 0), 10, 15)));
    }
  }
  return c;
}

function genWallSnowRock(): PixelCanvas {
  const c = newTex();
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 8, 3, 241);
    const n2 = periodicFbm(x / S, y / S, 16, 2, 242);
    // jagged strata
    const strata = Math.sin(y * 0.42 + n * 4.5) * 0.5 + 0.5;
    let ramp: number = RAMP.GREY;
    let s = 3.6 + (n - 0.35) * 5 + strata * 2.2 + (n2 - 0.5) * 1.8;
    if (n < 0.36) { ramp = RAMP.NAVY; s = 3.4 + (n - 0.2) * 6; }
    // snow ledges where the strata crestiles are high
    const snow = periodicFbm(x / S, y / S, 4, 2, 243);
    if (snow > 0.55 && strata > 0.6 - (snow - 0.55) * 1.2) {
      const k = clamp((snow - 0.55) / 0.16, 0, 1);
      if (dith(x, y) < k) {
        return pi(RAMP.SAND, clamp(Math.round(12.6 + k * 2.4 + (n2 - 0.5) * 2), 10, 15));
      }
      return pi(RAMP.SKY, clamp(Math.round(10.6 + k * 2.6), 8, 14));
    }
    // ice veins
    if (periodicFbm(x / S, y / S, 16, 2, 244) > 0.69) s += 1.4;
    return pi(ramp, clamp(Math.round(s), 1, 11));
  });
  // cracks
  lineW(c, 10, 8, 18, 30, pi(RAMP.GREY, 1));
  lineW(c, 18, 30, 14, 50, pi(RAMP.GREY, 1));
  lineW(c, 40, 24, 50, 44, pi(RAMP.GREY, 1));
  lineW(c, 50, 44, 48, 60, pi(RAMP.GREY, 1));
  lineW(c, 28, 40, 34, 56, pi(RAMP.NAVY, 1));
  // icicles hanging from snow ledges
  const rng = new Rng(2424);
  for (let i = 0; i < 20; i++) {
    const x = rng.int(0, 63);
    let y = 0;
    while (y < S && !(Math.floor(c.get(x, y) / 16) === RAMP.SAND)) y++;
    if (y >= S - 2) continue;
    const len = rng.int(2, 5);
    for (let k = 0; k < len; k++) setW(c, x, y + k, pi(RAMP.TEAL, 9 - k));
  }
  return c;
}

function genWallReeds(): PixelCanvas {
  const c = newTex();
  const rng = new Rng(2525);
  fillTex(c, (x, y) => {
    if (y >= 44) {
      // dark mire water at the base
      const ripple = Math.sin(y * 1.1 + periodicFbm(x / S, y / S, 8, 2, 251) * 5) * 0.5 + 0.5;
      const s = 1.4 + ripple * 2.4 + (y - 44) * 0.05;
      return pi(ripple > 0.72 ? RAMP.TEAL : RAMP.NAVY, clamp(Math.round(s), 1, 6));
    }
    // dim misty backdrop
    const n = periodicFbm(x / S, y / S, 4, 2, 252);
    if (y < 10) return pi(RAMP.NAVY, clamp(Math.round(3.4 + n * 2.5), 2, 6));
    return pi(RAMP.NAVY, clamp(Math.round(2.2 + n * 2.0), 1, 5));
  });
  // reeds
  for (let i = 0; i < 85; i++) {
    const bx = rng.int(0, 63);
    const top = rng.int(4, 26);
    const lean = rng.range(-3, 3);
    const ramp = rng.chance(0.5) ? RAMP.MOSS : rng.chance(0.5) ? RAMP.BROWN : RAMP.SAND;
    const bright = rng.range(4.5, 8.5);
    const head = rng.chance(0.35);
    for (let y = 63; y >= top; y--) {
      const u = (63 - y) / (63 - top);
      const x = Math.round(bx + Math.sin(u * 2.4) * lean * 0.6 + lean * u * 0.9);
      const s = bright + Math.sin(u * 6 + i) * 0.8;
      setW(c, x, y, pi(ramp, clamp(Math.round(s), 2, 11)));
      if (rng.chance(0.3) && y < 44) setW(c, x + 1, y, pi(ramp, clamp(Math.round(s - 1.8), 1, 9)));
    }
    if (head) {
      const u = (63 - top) / (63 - top);
      const hx = Math.round(bx + lean * 0.9);
      ellipseW(c, hx, top + 2, 1.6, 3.2, (nx, ny) => {
        return pi(RAMP.SAND, clamp(Math.round(7.5 - nx * 1.5 + ny), 4, 11));
      });
      setW(c, hx + 1, top - 1, pi(RAMP.SAND, 9));
    }
  }
  // lily pads / floating scum near the waterline
  for (let i = 0; i < 10; i++) {
    const x = rng.int(0, 63), y = rng.int(51, 62);
    if (rng.chance(0.6)) ellipseW(c, x, y, 2.4, 1.0, () => pi(hash2(x, y, 253) > 0.5 ? RAMP.MOSS : RAMP.GREEN, rng.int(4, 7)));
    else setW(c, x, y, pi(RAMP.TEAL, 7));
  }
  return c;
}

function genWallBarrow(): PixelCanvas {
  const c = newTex();
  // 3 courses of big stone blocks with bevels
  const rows = 4;
  const rowH = S / rows;
  fillTex(c, (x, y) => {
    const row = Math.floor(y / rowH);
    const shift = row % 2 === 1 ? 16 : 0;
    const u = W(x + shift);
    const col = Math.floor(u / 32);
    const lx = u % 32;
    const ly = y - row * rowH;
    const seed = 261 + row * 11 + col * 7;
    if (lx < 2 || ly < 2) {
      const n = periodicFbm(x / S, y / S, 16, 2, 262);
      return pi(RAMP.GREY, n > 0.6 ? 1 : 0);
    }
    const n = periodicFbm(x / S, y / S, 8, 3, seed);
    let s = 3.4 + hash2(col, row, 263) * 1.6 + (n - 0.5) * 2.6;
    if (lx === 2 || ly === 2) s += 2.2;
    if (lx === 3 || ly === 3) s += 0.6;
    if (lx === 31 || ly === 15) s -= 1.8;
    // vertical weathering streaks
    if (periodicFbm(x / S, y / S, 16, 2, seed + 5) > 0.66) s -= 1.2;
    return pi(RAMP.GREY, clamp(Math.round(s), 1, 10));
  });
  // carved rune circles along the centre band
  for (const cx of [8, 24, 40, 56]) {
    const cy = 22;
    for (let a = 0; a < 360; a += 5) {
      const rad = (a * Math.PI) / 180;
      setW(c, Math.round(cx + Math.cos(rad) * 5.2), Math.round(cy + Math.sin(rad) * 5.2), pi(RAMP.TEAL, 8));
      if (a % 15 === 0) setW(c, Math.round(cx + Math.cos(rad) * 6.2), Math.round(cy + Math.sin(rad) * 6.2), pi(RAMP.SAND, 5));
    }
    setW(c, cx, cy - 2, pi(RAMP.TEAL, 10));
    setW(c, cx - 2, cy + 1, pi(RAMP.TEAL, 9));
    setW(c, cx + 2, cy + 1, pi(RAMP.TEAL, 9));
    setW(c, cx, cy + 3, pi(RAMP.TEAL, 8));
  }
  // chisel marks & moss
  const rng = new Rng(2626);
  for (let i = 0; i < 60; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    const cur = c.get(x, y);
    if (Math.floor(cur / 16) === RAMP.GREY) {
      if (rng.chance(0.5)) setW(c, x, y, pi(RAMP.GREY, clamp((cur % 16) + 1, 1, 14)));
      else setW(c, x, y, pi(RAMP.GREY, clamp((cur % 16) - 1, 1, 14)));
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    if (x % 32 < 3 || y % 16 < 3 || rng.chance(0.12)) setW(c, x, y, pi(RAMP.MOSS, rng.int(2, 5)));
  }
  return c;
}

// ===========================================================================
// Sky (128x128, vertically + horizontally periodic)
// ===========================================================================

function genSkyMarches(): PixelCanvas {
  const T = 128;
  const c = new PixelCanvas(T, T, 0);
  for (let y = 0; y < T; y++) {
    // height above the horizon band (texture row 72 is the horizon)
    const up = (((72 - y) % T) + T) % T;
    const ang = (up / T) * Math.PI * 2;
    const bright = 0.5 + 0.5 * Math.cos(ang); // 1 at horizon, 0 at zenith (up=64)
    for (let x = 0; x < T; x++) {
      // base gradient: SKY ramp from deep zenith to pale horizon
      let shade = lerp(2.0, 11.5, Math.pow(bright, 0.85));
      let ramp: number = RAMP.SKY;
      // clouds: periodic fbm, stronger in mid-sky bands
      const n = periodicFbm(x / T, y / T, 4, 3, 271);
      const n2 = periodicFbm(x / T, y / T, 8, 2, 272);
      const cloudBand = clamp(Math.sin(clamp(up / 64, 0, 1) * Math.PI) * 1.4, 0, 1) * (1 - clamp((up - 80) / 30, 0, 1) * 0.4);
      const cloud = n + (n2 - 0.5) * 0.18;
      if (cloud > 0.56 - cloudBand * 0.06 && bright > 0.12) {
        const k = clamp((cloud - (0.56 - cloudBand * 0.06)) / 0.16, 0, 1);
        // lit top edge / darker underside
        const under = periodicFbm(x / T, (y + 3) / T, 4, 2, 273) > cloud + 0.015;
        if (under) {
          ramp = RAMP.GREY;
          shade = lerp(8.5, 11.5, bright) - k * 1.6;
        } else {
          ramp = RAMP.SAND;
          shade = lerp(9.0, 14.6, clamp(bright * 0.6 + k * 0.6, 0, 1));
        }
        if (dith(x, y) < (1 - k) * 0.55) {
          // dithered cloud edge back into sky
          ramp = RAMP.SKY;
          shade = lerp(4.0, 11.0, bright);
        }
      }
      // warm glow near the horizon
      if (up < 10 && ramp === RAMP.SKY) {
        ramp = RAMP.SAND;
        shade = lerp(11.5, 13.5, (10 - up) / 10) - (1 - bright) * 2;
      }
      c.set(x, y, pi(ramp, clamp(Math.round(shade), 1, 15)));
    }
  }
  return c;
}

// ===========================================================================
// M3 region textures (Sestara marble + Sarvand sand)
// ===========================================================================

function genFloorSand(): PixelCanvas {
  const c = newTex();
  fillTex(c, (x, y) => {
    const n = periodicFbm(x / S, y / S, 4, 3, 311);
    const ridge = periodicFbm(x / S + n * 0.03, y / S, 8, 2, 312);
    const grain = hash2(x, y, 313);
    let s = 7.2 + (n - 0.5) * 3.4 + (grain - 0.5) * 1.1;
    if (ridge > 0.58) s += (ridge - 0.58) * 9;
    if (ridge < 0.36) s -= (0.36 - ridge) * 7;
    return pi(RAMP.SAND, clamp(Math.round(s), 4, 13));
  });
  const rng = new Rng(3131);
  for (let i = 0; i < 40; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    setW(c, x, y, pi(rng.chance(0.5) ? RAMP.SAND : RAMP.GOLD, rng.int(11, 14)));
  }
  for (let i = 0; i < 22; i++) {
    const x = rng.int(0, 63), y = rng.int(0, 63);
    setW(c, x, y, pi(RAMP.RUST, rng.int(3, 6)));
  }
  return c;
}

function genWallSandstone(): PixelCanvas {
  const c = newTex();
  const bh = 16;
  const bw = 32;
  fillTex(c, (x, y) => {
    const row = Math.floor(y / bh);
    const off = (row % 2) * (bw / 2);
    const lx = (x + off) % bw;
    const ly = y % bh;
    const n = periodicFbm(x / S, y / S, 8, 3, 321);
    let s = 6.2 + (n - 0.5) * 2.6 + hash2(Math.floor((x + off) / bw), row, 322) * 1.4;
    // mortar joints
    if (lx === 0 || ly === 0) s = 2.3;
    if (lx === 1 || ly === 1) s += 1.8;
    // sun-bleached top edge + undercut shade
    if (ly === bh - 1) s -= 1.6;
    if (ly === bh - 2) s += 1.0;
    // strata lines
    if (periodicFbm(x / S, y / S, 4, 2, 323) > 0.62) s -= 0.9;
    return pi(RAMP.SAND, clamp(Math.round(s), 1, 13));
  });
  // warm rust weathering
  for (let i = 0; i < 46; i++) {
    const x = (i * 23 + 7) % S, y = (i * 37 + 11) % S;
    if (c.get(x, y) < RAMP.SAND * 16 + 4) continue;
    setW(c, x, y, pi(RAMP.RUST, 5 + (i % 3)));
  }
  return c;
}

function genFloorMarble(): PixelCanvas {
  const c = newTex();
  const tile = 32;
  fillTex(c, (x, y) => {
    const tx = Math.floor(x / tile);
    const ty = Math.floor(y / tile);
    const lx = x % tile;
    const ly = y % tile;
    const veined = periodicFbm(x / S, y / S, 6, 3, 331);
    let s = 9.6 + (veined - 0.5) * 2.4 + hash2(tx, ty, 332) * 0.9;
    // veins
    if (veined > 0.6) s = 12.5 + (veined - 0.6) * 3;
    if (veined < 0.38) s = 6.5 + (veined - 0.3) * 4;
    // tile seams
    if (lx === 0 || ly === 0) s = 4.2;
    if (lx === 1 || ly === 1) s += 3.2;
    // inlaid corner diamonds
    const dx = Math.min(lx, tile - 1 - lx);
    const dy = Math.min(ly, tile - 1 - ly);
    if (dx + dy === 5) return pi(RAMP.GOLD, 8);
    if (dx + dy === 4) return pi(RAMP.TEAL, 6);
    return pi(s >= 9 ? RAMP.GREY : RAMP.SAND, clamp(Math.round(s), 4, 14));
  });
  return c;
}

function genWallMarble(): PixelCanvas {
  const c = newTex();
  fillTex(c, (x, y) => {
    // fluted columns every 16 px over marble panels
    const col = x % 16;
    const n = periodicFbm(x / S, y / S, 6, 3, 341);
    let ramp: number = RAMP.GREY;
    let s = 8.4 + (n - 0.5) * 2.6;
    // horizontal cornice band
    if (y < 6) {
      s = 10.5 + (5 - y) * 0.4;
      ramp = RAMP.SAND;
    } else if (y === 6) {
      s = 3.6;
    } else if (y === 7) {
      s = 12.2;
    } else if (y > 56) {
      s = 5.4 + (63 - y) * 0.12;
      ramp = RAMP.GREY;
    } else if (col < 6) {
      // column shaft: vertical fluting
      s = 6.2 + Math.sin(col * 1.15) * 3.2 + (n - 0.5) * 1.2;
      ramp = RAMP.SAND;
    } else if (col === 6 || col === 7) {
      s = 12.2 - (col - 6) * 3.2;
      ramp = RAMP.SAND;
    } else if (col === 14 || col === 15) {
      s = 5.2 - (col - 14) * 1.2;
      ramp = RAMP.GREY;
    } else {
      // panel veining
      if (n > 0.62) s = 12.6;
      if (n < 0.36) s = 5.6;
      if (y % 24 === 0) s = 4.2;
      if (y % 24 === 1) s += 2.4;
    }
    // gilded inlay diamond on panels
    if (col >= 9 && col <= 11 && y % 24 === 12) return pi(RAMP.GOLD, 9);
    return pi(ramp, clamp(Math.round(s), 2, 14));
  });
  return c;
}

// ===========================================================================
// Run
// ===========================================================================
console.log("Generating M2 textures...");
save("floor_grass", genFloorGrass());
save("floor_reed", genFloorReed());
save("floor_marsh", genFloorMarsh());
save("floor_snow", genFloorSnow());
save("floor_snow_path", genFloorSnowPath());
save("floor_pine", genFloorPine());
save("floor_ice", genFloorIce());
save("floor_barrow", genFloorBarrow());
save("floor_cave", genFloorCave());
save("wall_plaster", genWallPlaster());
save("wall_hedge", genWallHedge());
save("wall_palisade", genWallPalisade());
save("wall_pine", genWallPine());
save("wall_snow_rock", genWallSnowRock());
save("wall_reeds", genWallReeds());
save("wall_barrow", genWallBarrow());
save("sky_marches", genSkyMarches());
save("floor_sand", genFloorSand());
save("wall_sandstone", genWallSandstone());
save("floor_marble", genFloorMarble());
save("wall_marble", genWallMarble());
console.log("Done.");
