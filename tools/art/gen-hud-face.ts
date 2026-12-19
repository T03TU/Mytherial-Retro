/**
 * gen-hud-face.ts — generates assets/art/ui/hud_face.png (24x29, 6 frames in a row).
 * Frames: 0 idle, 1 blink, 2 hurt, 3 attack, 4 pickup, 5 dead.
 * Run: node tools/art/gen-hud-face.ts
 */
import { join } from "node:path";
import { PixelCanvas, pi, TRANSPARENT } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { hash2 } from "./lib/rng.ts";
import { bayer, clamp, outlineSprite, segInfo } from "./lib/draw.ts";

const FW = 24;
const FH = 29;
const OUT = join(import.meta.dirname, "..", "..", "assets", "art", "ui", "hud_face.png");
const CX = 12.0;

// Forehead hairline: lowest hair row per column x (6..17).
const HAIRLINE: Record<number, number> = { 6: 10, 7: 9, 8: 8, 9: 7, 10: 7, 11: 8, 12: 8, 13: 7, 14: 7, 15: 8, 16: 9, 17: 10 };

function headHalfW(y: number): number {
  if (y < 4 || y > 21) return 0;
  if (y === 4) return 3.2;
  if (y === 5) return 4.6;
  if (y === 6) return 5.2;
  if (y <= 15) return 5.8;
  const taper = [5.6, 5.3, 4.9, 4.4, 3.8, 2.9]; // y 16..21
  return taper[y - 16]!;
}

function hairCapW(y: number): number {
  if (y === 1) return 2.9;
  if (y === 2) return 5.0;
  if (y === 3) return 6.4;
  if (y === 4) return 7.4;
  if (y <= 9) return 8.0;
  if (y === 10) return 0; // below the cap only side hair exists
  return 0;
}

function inHead(x: number, y: number): boolean {
  const w = headHalfW(y);
  if (w <= 0) return false;
  return Math.abs(x + 0.5 - CX) <= w;
}

function inHair(x: number, y: number): boolean {
  const adx = Math.abs(x + 0.5 - CX);
  // side hair / sideburns
  if (y >= 5 && y <= 10 && adx >= 5.5 && adx <= 8.0) return true;
  // top cap
  const cw = hairCapW(y);
  if (cw > 0 && adx <= cw) {
    if (x >= 6 && x <= 17) {
      const hl = HAIRLINE[x] ?? 0;
      if (y >= hl) return false; // forehead opening
    }
    return true;
  }
  return false;
}

function shoulderHalfW(y: number): number {
  const t: Record<number, number> = { 23: 4.9, 24: 6.9, 25: 8.0, 26: 8.8, 27: 9.8, 28: 10.8 };
  return t[y] ?? 0;
}

function drawFace(frame: number): PixelCanvas {
  const cv = new PixelCanvas(FW, FH, TRANSPARENT);
  const dead = frame === 5;
  const skinRamp = dead ? RAMP.GREY : RAMP.SKIN;
  const skinBase = dead ? 7.4 : 9.1;
  const skinAmp = dead ? 0.26 : 0.4;
  const skin = (v: number, x: number, y: number): number => {
    const s = Math.round(v + (bayer(x, y) - 0.5) * 0.65);
    return pi(skinRamp, clamp(s, 1, 13));
  };

  // ------------------------------------------------------------- neck ----
  for (let y = 20; y <= 25; y++) {
    for (let x = 9; x <= 14; x++) {
      const dx = x + 0.5 - CX;
      let v = 8.2 - dx * 0.35 - (y - 21) * 0.22;
      if (y <= 22) v -= 1.8; // shadow thrown by the jaw
      if (dx > 1.6) v -= 0.8;
      cv.set(x, y, skin(v, x, y));
    }
  }

  // --------------------------------------------------------- shoulders ---
  for (let y = 23; y <= 28; y++) {
    const w = shoulderHalfW(y);
    for (let x = 0; x < FW; x++) {
      const dx = x + 0.5 - CX;
      const adx = Math.abs(dx);
      if (adx > w) continue;
      const collarHalf = 3.2 + (y - 23) * 0.34;
      const n = hash2(x, y, 301) - 0.5;
      // leather strap running diagonally across the breastplate
      const st = segInfo(x + 0.5, y + 0.5, 16.6, 22.8, 7.6, 28.6);
      if (adx < collarHalf) {
        // tunic / leather V-neck
        let v = 3.3 + (dx < 0 ? 0.9 : 0) - (y - 23) * 0.1 + n * 0.8;
        if (collarHalf - adx < 0.95) {
          // rust-brown trim along the collar
          cv.set(x, y, pi(RAMP.RUST, clamp(Math.round(4.4 + (dx < 0 ? 1.8 : 0) + n), 2, 8)));
        } else {
          cv.set(x, y, pi(RAMP.BROWN, clamp(Math.round(v), 1, 6)));
        }
        continue;
      }
      if (st.d < 1.1 && adx > collarHalf + 0.5) {
        // strap: lit on the upper-left edge, dark underneath
        const v = 4.4 + (st.off < 0 ? 1.5 : -1.1) + n * 0.8;
        cv.set(x, y, pi(RAMP.BROWN, clamp(Math.round(v), 1, 7)));
        continue;
      }
      // iron breastplate / pauldrons
      let v = 6.0 - dx * 0.32 - (y - 24) * 0.26 + n * 0.9;
      if (adx > w - 1.1) v -= 1.2; // rounded edge
      // left pauldron catches the light
      if (dx < -1.5 && dx > -7.5 && y <= 26) v += Math.max(0, 2.2 - (y - 23) * 0.6);
      if (dx > 3.5 && y <= 25) v += 0.6;
      // dark crease where the collar meets the plate
      if (adx < collarHalf + 1.0) v -= 1.3;
      cv.set(x, y, pi(RAMP.GREY, clamp(Math.round(v + (bayer(x, y) - 0.5) * 0.7), 1, 11)));
    }
  }
  // rivets on the pauldrons
  cv.set(5, 25, pi(RAMP.GREY, 10));
  cv.set(5, 26, pi(RAMP.GREY, 3));
  cv.set(18, 25, pi(RAMP.GREY, 8));
  cv.set(18, 26, pi(RAMP.GREY, 2));

  // -------------------------------------------------------------- ears ---
  cv.set(5, 11, skin(skinRamp === RAMP.SKIN ? 8.2 : 6.4, 5, 11));
  cv.set(5, 12, skin(skinRamp === RAMP.SKIN ? 7.4 : 5.8, 5, 12));
  cv.set(5, 13, skin(skinRamp === RAMP.SKIN ? 6.2 : 4.8, 5, 13));
  cv.set(18, 11, skin(skinRamp === RAMP.SKIN ? 6.2 : 4.8, 18, 11));
  cv.set(18, 12, skin(skinRamp === RAMP.SKIN ? 5.4 : 4.2, 18, 12));
  cv.set(18, 13, skin(skinRamp === RAMP.SKIN ? 4.4 : 3.4, 18, 13));

  // ------------------------------------------------------------ head -----
  for (let y = 4; y <= 21; y++) {
    const w = headHalfW(y);
    for (let x = 0; x < FW; x++) {
      if (!inHead(x, y) || inHair(x, y)) continue;
      const dx = x + 0.5 - CX;
      const adx = Math.abs(dx);
      let v = skinBase - dx * skinAmp - (y - 12) * (dead ? 0.14 : 0.12);
      if (adx > w - 1.0) v -= dead ? 1.0 : 1.5; // edge AO
      // shadow under the fringe
      const hl = HAIRLINE[x] ?? 0;
      if (y === hl) v -= 1.7;
      else if (y === hl + 1) v -= 0.8;
      // cheekbone highlight (lit side)
      v += Math.max(0, 1.0 - Math.hypot((x - 8.5) / 2.2, (y - 12.5) / 1.6));
      // hollow under the cheekbone / jaw shadow
      if (y >= 17 && adx > 3.2) v -= 0.9;
      if (y === 15 && adx > 4.4) v -= 0.5;
      // forehead highlight
      if (y >= 8 && y <= 10 && adx < 3.2) v += 0.6;
      cv.set(x, y, skin(v, x, y));
    }
  }

  // ------------------------------------------------------------- hair ----
  for (let y = 1; y <= 10; y++) {
    for (let x = 0; x < FW; x++) {
      if (!inHair(x, y)) continue;
      const dx = x + 0.5 - CX;
      const n = hash2(x, y, 311) - 0.5;
      const strand = Math.sin((x + y * 0.6) * 1.35 + n * 2.2) * 0.5 + 0.5;
      let v = 2.2 + strand * 1.3 + n * 0.8;
      // top-left sheen
      if (y <= 4 && dx < 1 && dx > -5.5) v += 0.9 - y * 0.1;
      // darker where hair meets the forehead
      if (y >= 5 && inHead(x, y)) {
        const hl = HAIRLINE[x] ?? 99;
        if (y === hl - 1) v -= 0.9;
      }
      if (dead) cv.set(x, y, pi(RAMP.GREY, clamp(Math.round(v - 0.6), 0, 5)));
      else cv.set(x, y, pi(RAMP.BROWN, clamp(Math.round(v), 0, 7)));
    }
  }

  // --------------------------------------------------------- features ----
  const ov = (x0: number, y0: number, rows: string[]): void => {
    const legend: Record<string, number> = {
      b: dead ? pi(RAMP.GREY, 1) : pi(RAMP.BROWN, 1),
      h: dead ? pi(RAMP.GREY, 2) : pi(RAMP.BROWN, 2),
      o: pi(RAMP.GREY, 0),
      W: dead ? pi(RAMP.GREY, 8) : pi(RAMP.GREY, 11),
      P: pi(RAMP.GREY, 0),
      I: pi(RAMP.SKY, 3),
      d: skin(skinBase - 3.4, x0, y0),
      s: skin(skinBase - 3.0, x0, y0),
      m: dead ? pi(RAMP.GREY, 2) : pi(RAMP.SKIN, 2),
      M: dead ? pi(RAMP.GREY, 4) : pi(RAMP.SKIN, 5),
      T: dead ? pi(RAMP.SAND, 8) : pi(RAMP.GREY, 13),
      "0": pi(RAMP.GREY, 0),
      x: pi(RAMP.RED, 4),
      X: pi(RAMP.RED, 6),
      R: pi(RAMP.RED, 8),
    };
    for (let yy = 0; yy < rows.length; yy++) {
      const row = rows[yy]!;
      if (row.length !== 12) throw new Error(`hud_face overlay row ${yy} has length ${row.length}: ${row}`);
      for (let xx = 0; xx < row.length; xx++) {
        const ch = row[xx]!;
        if (ch === ".") continue;
        const c = legend[ch];
        if (c === undefined) throw new Error(`hud_face: unknown legend '${ch}'`);
        cv.set(x0 + xx, y0 + yy, c);
      }
    }
  };

  // Eye / brow region at x=6..17, y=8..11
  const eyes: Record<number, string[]> = {
    0: [".hbbb..bbbh.", ".oWWo..oWWo.", ".oPIo..oPIo.", "..dd....dd.."],
    1: [".hbbb..bbbh.", "..ddd..ddd..", "..ooo..ooo..", "............"],
    2: [".hbbb..bbbh.", ".oWWo..oWWo.", ".oPPo..oPPo.", "..oo....oo.."],
    3: ["hbbbb..bbbbh", ".oWWo..oWWo.", ".oPPo..oPPo.", "..oo....oo.."],
    4: [".hbbb..bbbh.", ".oWWo..oWWo.", ".oPIo..oPIo.", "..dd....dd.."],
    5: [".hbbb..bbbh.", "..ddd..ddd..", "..ooo..ooo..", "............"],
  };
  // Mouth region at x=6..17, y=15..18
  const mouths: Record<number, string[]> = {
    0: ["............", "...mMMMMm...", "...sdddds...", "............"],
    1: ["............", "...mMMMMm...", "...sdddds...", "............"],
    2: ["............", "...oTTTTo...", "...m0000m...", "....sMMs...."],
    3: ["....mMMm....", "...m0TT0m...", "...m0000m...", "....m00m...."],
    4: ["............", "..mTT0TT0m..", "...sMMMMs...", "............"],
    5: ["............", "...mM00Mm...", "...m0000m...", "....sMMs...."],
  };
  ov(6, 8, eyes[frame]!);
  ov(6, 15, mouths[frame]!);

  // nose shadow column (x=11..12) and nostrils
  const ns = dead ? pi(RAMP.SAND, 4) : pi(RAMP.SKIN, 5);
  const nl = dead ? pi(RAMP.SAND, 6) : pi(RAMP.SKIN, 10);
  cv.set(11, 11, nl);
  cv.set(12, 11, ns);
  cv.set(11, 12, nl);
  cv.set(12, 12, ns);
  cv.set(11, 13, dead ? ns : pi(RAMP.SKIN, 7));
  cv.set(12, 13, ns);
  cv.set(10, 14, ns);
  cv.set(11, 14, pi(RAMP.GREY, 0));
  cv.set(12, 14, pi(RAMP.GREY, 0));
  cv.set(13, 14, ns);
  // philtrum + chin crease
  cv.set(11, 15, ns);
  cv.set(12, 15, ns);
  cv.set(11, 19, skin(skinBase - 3.6, 11, 19));
  cv.set(12, 19, skin(skinBase - 3.6, 12, 19));

  // scar on the right cheek (all living frames)
  if (!dead) {
    cv.set(15, 12, pi(RAMP.SKIN, 11));
    cv.set(15, 13, pi(RAMP.SKIN, 4));
    cv.set(15, 14, pi(RAMP.SKIN, 10));
  }

  // frame-specific wounds
  if (frame === 2) {
    // blood trickle from the hairline on the left temple + cut on the right cheek
    const blood: Array<[number, number, number]> = [
      [10, 6, 6],
      [10, 7, 8],
      [9, 8, 6],
      [9, 9, 8],
      [9, 10, 5],
      [10, 10, 4],
      [15, 12, 8],
      [16, 13, 6],
      [15, 13, 5],
      [16, 14, 5],
      [15, 14, 4],
      [16, 15, 4],
    ];
    for (const [x, y, s] of blood) cv.set(x, y, pi(RAMP.RED, s));
    // bruise around the right eye
    cv.set(16, 11, pi(RAMP.RED, 3));
    cv.set(17, 12, pi(RAMP.RED, 3));
  }
  if (frame === 5) {
    // blood at the corner of the mouth
    cv.set(14, 17, pi(RAMP.RED, 4));
    cv.set(14, 18, pi(RAMP.RED, 3));
  }
  if (frame === 3) {
    // flushed cheeks in the shout frame
    cv.set(8, 13, pi(RAMP.RED, 8));
    cv.set(15, 13, pi(RAMP.RED, 7));
  }

  // ---------------------------------------------------------- outline ----
  outlineSprite(cv, (n) => {
    const ramp = Math.floor(n / 16);
    if (ramp === RAMP.BROWN) return pi(RAMP.BROWN, 0);
    if (ramp === RAMP.SKIN) return pi(RAMP.SKIN, 1);
    if (ramp === RAMP.SAND) return pi(RAMP.SAND, 1);
    return pi(RAMP.GREY, 0);
  });
  return cv;
}

const frames: PixelCanvas[] = [];
for (let f = 0; f < 6; f++) frames.push(drawFace(f));
const sheet = new PixelCanvas(FW * 6, FH, TRANSPARENT);
frames.forEach((f, i) => sheet.blit(f, i * FW, 0));
sheet.savePng(OUT);
console.log(`  ui/hud_face.png (${sheet.width}x${sheet.height})`);
