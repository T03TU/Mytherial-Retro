/**
 * gen-title-logo.ts — generates assets/art/ui/title_logo.png (320x64, transparent).
 * Big stone/metal "MYTHERIAL" wordmark with gold top faces + gold "THE ASHEN CRYPT" subtitle.
 * Run: node tools/art/gen-title-logo.ts
 */
import { join } from "node:path";
import { PixelCanvas, pi, TRANSPARENT } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { Rng, hash2 } from "./lib/rng.ts";
import { bayer, clamp, lerp } from "./lib/draw.ts";
import { FONT_GLYPHS } from "./lib/font-data.ts";

const W = 320;
const H = 64;
const OUT = join(import.meta.dirname, "..", "..", "assets", "art", "ui", "title_logo.png");

// 15-row x variable-width letter grids (scaled 2x to 30px tall)
const LETTERS: Record<string, string[]> = {
  M: [
    "#############",
    "#############",
    "###.......###",
    "####.....####",
    "##.##...##.##",
    "##.###.###.##",
    "##..#####..##",
    "##...###...##",
    "##....#....##",
    "##.........##",
    "##.........##",
    "##.........##",
    "##.........##",
    "#############",
    "#############",
  ],
  Y: [
    "###########",
    "###########",
    "###.....###",
    "###.....###",
    ".###...###.",
    ".###...###.",
    "..###.###..",
    "..###.###..",
    "...#####...",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "..#######..",
    "..#######..",
  ],
  T: [
    "############",
    "############",
    "....####....",
    "....####....",
    "....####....",
    "....####....",
    "....####....",
    "....####....",
    "....####....",
    "....####....",
    "....####....",
    "....####....",
    "....####....",
    "..########..",
    "..########..",
  ],
  H: [
    "####...####",
    "####...####",
    ".###...###.",
    ".###...###.",
    ".###...###.",
    ".###...###.",
    ".###...###.",
    ".#########.",
    ".#########.",
    ".###...###.",
    ".###...###.",
    ".###...###.",
    ".###...###.",
    "####...####",
    "####...####",
  ],
  E: [
    "##########",
    "##########",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".#######..",
    ".#######..",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    "##########",
    "##########",
  ],
  R: [
    "##########.",
    "##########.",
    ".####...###",
    ".####...###",
    ".####...###",
    ".####...###",
    ".#########.",
    ".#########.",
    ".####..###.",
    ".####...###",
    ".####...###",
    ".####...###",
    ".####...###",
    "#####...###",
    "#####...###",
  ],
  I: [
    "#######",
    "#######",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "#######",
    "#######",
  ],
  A: [
    "....####....",
    "....####....",
    "...######...",
    "...######...",
    "..###..###..",
    "..###..###..",
    ".###....###.",
    ".###....###.",
    ".###....###.",
    ".##########.",
    ".##########.",
    "###......###",
    "###......###",
    "###......###",
    "###......###",
  ],
  L: [
    "########..",
    "########..",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    ".####.....",
    "##########",
    "##########",
  ],
};

const WORD = "MYTHERIAL";
const S = 2; // scale of the big letters
const GAP = 4; // gap in grid columns

// ---------------------------------------------------------------------------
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

// Build the 2x-scaled letter mask, tracking each pixel's row within its letter.
interface MaskInfo {
  on: Uint8Array;
  row: Int8Array; // grid row within letter (0..14)
  edgeTop: Uint8Array;
  edgeLeft: Uint8Array;
  edgeBottom: Uint8Array;
  edgeRight: Uint8Array;
  colInLetter: Int8Array;
}

function buildMask(): { info: MaskInfo; mw: number; mh: number; ox: number; oy: number } {
  const totalGrid = WORD.length * 0 - 1;
  let gridW = 0;
  for (let i = 0; i < WORD.length; i++) {
    gridW += LETTERS[WORD[i]!]![0]!.length + (i < WORD.length - 1 ? GAP : 0);
  }
  const mw = gridW * S;
  const mh = 15 * S;
  const ox = Math.floor((W - mw) / 2);
  const oy = 4;
  const on = new Uint8Array(mw * mh);
  const row = new Int8Array(mw * mh).fill(-1);
  const colInLetter = new Int8Array(mw * mh).fill(-1);
  let gx = 0;
  for (let li = 0; li < WORD.length; li++) {
    const grid = LETTERS[WORD[li]!]!;
    const lw = grid[0]!.length;
    for (let gy = 0; gy < 15; gy++) {
      const line = grid[gy]!;
      for (let cx = 0; cx < lw; cx++) {
        if (line[cx] !== "#") continue;
        for (let sy = 0; sy < S; sy++) {
          for (let sx = 0; sx < S; sx++) {
            const mx = (gx + cx) * S + sx;
            const my = gy * S + sy;
            on[my * mw + mx] = 1;
            row[my * mw + mx] = gy;
            colInLetter[my * mw + mx] = cx;
          }
        }
      }
    }
    gx += lw + GAP;
  }
  void totalGrid;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= mw || y >= mh ? 0 : on[y * mw + x]!);
  const edgeTop = new Uint8Array(mw * mh);
  const edgeLeft = new Uint8Array(mw * mh);
  const edgeBottom = new Uint8Array(mw * mh);
  const edgeRight = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const i = y * mw + x;
      if (!on[i]) continue;
      if (!at(x, y - 1)) edgeTop[i] = 1;
      if (!at(x - 1, y)) edgeLeft[i] = 1;
      if (!at(x, y + 1)) edgeBottom[i] = 1;
      if (!at(x + 1, y)) edgeRight[i] = 1;
    }
  }
  return { info: { on, row, edgeTop, edgeLeft, edgeBottom, edgeRight, colInLetter }, mw, mh, ox, oy };
}

// ---------------------------------------------------------------------------
function drawWordmark(cv: PixelCanvas): void {
  const { info, mw, mh, ox, oy } = buildMask();
  const { on, row, edgeTop, edgeLeft, edgeBottom, edgeRight } = info;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= mw || y >= mh ? 0 : on[y * mw + x]!);

  // 1) chipped edges: nibble a few bottom/side edge pixels for an ancient look (never the gold cap)
  const chipped = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const i = y * mw + x;
      if (!on[i]) continue;
      const isEdge = edgeBottom[i] || edgeRight[i] || (edgeLeft[i] && row[i]! > 4);
      if (!isEdge) continue;
      const n = vnoise(x * 0.35, y * 0.35, 501);
      const h = hash2(x, y, 502);
      if ((n > 0.72 && h < 0.5) || h < 0.02) chipped[i] = 1;
    }
  }
  for (let i = 0; i < mw * mh; i++) if (chipped[i]) on[i] = 0;

  // 2) cracks: a few short dark 1px cracks in the lower half of the letters
  const crackMask = new Uint8Array(mw * mh);
  const rng = new Rng(777);
  for (let k = 0; k < 6; k++) {
    let cx = rng.int(10, mw - 10);
    let cy = rng.int(16, mh - 4);
    const len = rng.int(7, 15);
    let dx = rng.chance(0.5) ? 1 : -1;
    let dy = 1;
    for (let i = 0; i < len; i++) {
      if (cx >= 0 && cy >= 0 && cx < mw && cy < mh && on[cy * mw + cx]) crackMask[cy * mw + cx] = 1;
      const r = rng.f();
      if (r < 0.6) {
        cx += dx;
        cy += dy;
      } else if (r < 0.8) {
        cx += dx;
      } else {
        cy += 1;
      }
    }
  }

  // 3) per-pixel colour
  const out = new PixelCanvas(W, H, TRANSPARENT);
  const paint = new Int16Array(mw * mh).fill(-1);
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const i = y * mw + x;
      if (!on[i]) continue;
      const gr = row[i]!; // 0..14 grid row inside letter
      const sy = y % 2; // sub-row inside the 2x-scale grid row
      const px = x + ox;
      const py = y + oy;

      // boundary detect (after chipping)
      const t = !at(x, y - 1);
      const l = !at(x - 1, y);
      const b = !at(x, y + 1);
      const r = !at(x + 1, y);

      // mottled stone noise (smooth, low amplitude)
      const n = vnoise(px * 0.09, py * 0.3, 601) * 0.65 + vnoise(px * 0.3, py * 0.55, 602) * 0.35;

      let ramp: number;
      let shadeV: number;

      if (gr <= 1) {
        // gold cap (top 4 px of each letter)
        ramp = RAMP.GOLD;
        shadeV = 10.6 + (n - 0.5) * 1.4;
        if (t) shadeV = 14.2;
        else if (l) shadeV += 1.9;
        if (r) shadeV -= 2.4;
        if (b && gr === 1) shadeV -= 1.0;
        if (l && t) shadeV = 14.6;
      } else if (gr === 2) {
        // gold lower lip: 1px gold + 1px dithered transition into stone
        if (sy === 0) {
          ramp = RAMP.GOLD;
          shadeV = 8.6 + (n - 0.5) * 1.2;
          if (l) shadeV += 1.4;
          if (r) shadeV -= 2.0;
        } else if (bayer(px, py) < 0.42) {
          ramp = RAMP.GOLD;
          shadeV = 6.8;
        } else {
          ramp = RAMP.GREY;
          shadeV = 8.4;
          if (r) shadeV -= 2.2;
        }
      } else {
        ramp = RAMP.GREY;
        shadeV = 8.9 + (n - 0.5) * 1.7;
        if (gr === 3 && sy === 0) shadeV -= 1.5; // shadow cast by the gold cap
        if (t) shadeV = 12.6 + (n - 0.5) * 0.6;
        else if (l) shadeV += 2.4;
        if (b) shadeV = 4.4 + n * 0.8;
        else if (r) shadeV -= 2.8;
        if (l && t) shadeV = 13.4;
        // lower rows a touch darker (weight)
        if (gr === 13) shadeV -= 0.7;
        if (gr === 14) shadeV -= 1.6;
      }
      // cracks
      if (crackMask[i]) {
        ramp = RAMP.GREY;
        shadeV = 2.2;
      }
      paint[i] = pi(ramp, clamp(Math.round(shadeV), 0, 15));
    }
  }

  // 4) shadow + outline + body onto the final canvas
  // drop shadow (offset +2,+2 and +2,+3)
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      if (!on[y * mw + x]) continue;
      for (const [sx, sy] of [[2, 2], [2, 3], [1, 3], [3, 3]] as Array<[number, number]>) {
        const tx = x + ox + sx;
        const ty = y + oy + sy;
        if (out.inBounds(tx, ty) && out.get(tx, ty) === TRANSPARENT) {
          // shadow only where no body pixel (body drawn later overwrites)
        }
      }
    }
  }
  // draw shadow layer first
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      if (!on[y * mw + x]) continue;
      for (const [sx, sy] of [[2, 2], [2, 3], [1, 3]] as Array<[number, number]>) {
        const tx = x + ox + sx;
        const ty = y + oy + sy;
        if (out.inBounds(tx, ty)) out.set(tx, ty, pi(RAMP.GREY, 0));
      }
    }
  }
  // outline: 8-neighbour dilation of the mask
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      if (on[y * mw + x]) continue;
      let nearBody = false;
      let nearGold = false;
      for (let dy = -1; dy <= 1 && !nearBody; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
          if (on[ny * mw + nx]) {
            nearBody = true;
            if (row[ny * mw + nx]! <= 2) nearGold = true;
            break;
          }
        }
      }
      if (!nearBody) continue;
      const tx = x + ox;
      const ty = y + oy;
      if (!out.inBounds(tx, ty)) continue;
      // outline: dark near-black; slightly warm under the gold cap
      out.set(tx, ty, nearGold && y < 12 ? pi(RAMP.RUST, 1) : pi(RAMP.GREY, 0));
    }
  }
  // body
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const i = y * mw + x;
      if (!on[i]) continue;
      const tx = x + ox;
      const ty = y + oy;
      if (out.inBounds(tx, ty)) out.set(tx, ty, paint[i]!);
    }
  }

  // sprinkle a few gold glints (sparkle pixels) on top-left corners of letters
  for (let y = 1; y < mh - 1; y++) {
    for (let x = 1; x < mw - 1; x++) {
      const i = y * mw + x;
      if (!on[i]) continue;
      if (row[i]! <= 1 && on[i - 1] === 0 && on[i - mw] === 0) {
        // small bright corner pixel
        out.set(x + ox - 1, y + oy - 1, pi(RAMP.GOLD, 14));
        out.set(x + ox, y + oy - 1, pi(RAMP.GOLD, 12));
      }
    }
  }
  cv.blit(out, 0, 0);
}

// ---------------------------------------------------------------------------
function drawSubtitle(cv: PixelCanvas): void {
  const text = "THE GREYFORD MARCHES";
  const scale = 2;
  const adv = 6 * scale; // 12 px
  const totalW = text.length * adv - 2; // trailing gap trimmed
  const x0 = Math.floor((W - totalW) / 2);
  const y0 = 45;
  // measure mask
  const mw = totalW + 4;
  const mh = 16;
  const mask = new Uint8Array(mw * mh);
  let cx = 2;
  for (const ch of text) {
    const g = FONT_GLYPHS[ch]!;
    for (let ry = 0; ry < g.length; ry++) {
      const line = g[ry]!;
      for (let rx = 0; rx < line.length; rx++) {
        if (line[rx] !== "#") continue;
        for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
          const mx = cx + rx * scale + sx;
          const my = 1 + ry * scale + sy;
          if (mx >= 0 && my >= 0 && mx < mw && my < mh) mask[my * mw + mx] = 1;
        }
      }
    }
    cx += adv;
  }
  const ox = x0 - 2;
  const oy = y0 - 1;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= mw || y >= mh ? 0 : mask[y * mw + x]!);

  // drop shadow (2px down, 1 right) in near black
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      if (!mask[y * mw + x]) continue;
      for (const [dx, dy] of [[1, 2], [2, 2], [0, 2]] as Array<[number, number]>) {
        const tx = x + ox + dx;
        const ty = y + oy + dy;
        if (cv.inBounds(tx, ty)) cv.set(tx, ty, pi(RAMP.GREY, 0));
      }
    }
  }
  // outline (8-neigh)
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      if (mask[y * mw + x]) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < mw && ny < mh && mask[ny * mw + nx]) {
          near = true;
          break;
        }
      }
      if (!near) continue;
      const tx = x + ox;
      const ty = y + oy;
      if (cv.inBounds(tx, ty)) cv.set(tx, ty, pi(RAMP.RUST, 1));
    }
  }
  // body: gold/white vertical gradient with top highlight & bottom darker
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      if (!mask[y * mw + x]) continue;
      const top = !at(x, y - 1);
      const bot = !at(x, y + 1);
      const left = !at(x - 1, y);
      // gradient by row within its glyph (rows 1..14)
      const t = clamp((y - 1) / 13, 0, 1);
      let s = lerp(13.2, 8.2, t);
      if (top) s = 15;
      else if (left) s = Math.min(14, s + 1.2);
      if (bot) s = 5.2;
      // tiny white-hot centre on the top row of each horizontal bar
      const c = pi(RAMP.GOLD, clamp(Math.round(s), 2, 15));
      if (cv.inBounds(x + ox, y + oy)) cv.set(x + ox, y + oy, c);
    }
  }
  // side flourishes: lines + diamonds
  const lineY = 52;
  const drawFlourish = (from: number, to: number, dir: number): void => {
    for (let x = from; x <= to; x++) {
      const d = Math.abs(x - from);
      const c = dir > 0 ? (d % 3 === 0 ? pi(RAMP.GOLD, 9) : pi(RAMP.GOLD, 6)) : d % 3 === 0 ? pi(RAMP.GOLD, 8) : pi(RAMP.GOLD, 5);
      cv.set(x, lineY, c);
      cv.set(x, lineY + 2, pi(RAMP.GREY, 0));
    }
    // diamond near the subtitle
    const dx0 = to + 4 * dir;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 3) continue;
        const s = Math.abs(dx) + Math.abs(dy) === 3 ? 4 : 8 + (dy < 0 ? 2 : 0) - (dx > 0 && dy > 0 ? 2 : 0);
        cv.set(dx0 + dx, lineY + 1 + dy, pi(RAMP.GOLD, clamp(s, 2, 13)));
      }
    }
    // dark outline for the diamond
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d !== 4) continue;
        if (cv.get(dx0 + dx, lineY + 1 + dy) === TRANSPARENT) cv.set(dx0 + dx, lineY + 1 + dy, pi(RAMP.GREY, 0));
      }
    }
    // dark line shadow
    for (let x = from; x <= to; x++) if (cv.get(x, lineY + 2) === pi(RAMP.GREY, 0)) continue;
  };
  drawFlourish(22, 56, 1);
  drawFlourish(298, 264, -1);
}

const cv = new PixelCanvas(W, H, TRANSPARENT);
drawWordmark(cv);
drawSubtitle(cv);
cv.savePng(OUT);
console.log(`  ui/title_logo.png (${cv.width}x${cv.height})`);
