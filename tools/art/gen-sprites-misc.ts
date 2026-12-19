/**
 * gen-sprites-misc.ts — item pickups and world props into assets/art/sprites/.
 *   potion_health, mana_crystal, arrows_bundle, gold_pile, key_gold, key_iron,
 *   tome_heal, armor_chain, weapon_axe, weapon_bow, torch, brazier, barrel,
 *   bones, chest
 */
import { join } from "node:path";
import { PixelCanvas, pi, TRANSPARENT } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { bayer, clamp, darkOutline, drawLimb, fillEllipseFn, fillPoly, fillSphere, outlineSprite } from "./lib/draw.ts";
import { drawRod2D } from "./lib/weapons2d.ts";
import { hash2, Rng } from "./lib/rng.ts";

const OUT = join(import.meta.dirname, "..", "..", "assets", "art", "sprites");
const FX = RAMP.FX;

function save(cv: PixelCanvas, name: string): void {
  const v = cv.validate();
  if (!v.ok) throw new Error(`${name}: ${v.errors.join("; ")}`);
  cv.savePng(join(OUT, `${name}.png`));
  console.log(`  sprites/${name}.png (${cv.width}x${cv.height})`);
}

function sheet(frames: PixelCanvas[], fw: number, fh: number): PixelCanvas {
  const out = new PixelCanvas(fw * frames.length, fh, TRANSPARENT);
  frames.forEach((f, i) => out.blit(f, i * fw, 0));
  return out;
}

function outline(cv: PixelCanvas, shade = 1): void {
  outlineSprite(cv, (n) => darkOutline(n, shade));
}

// ---------------------------------------------------------------------------
// potion_health (16x20) — round glass flask of red healing potion
// ---------------------------------------------------------------------------
function genPotion(): PixelCanvas {
  const cv = new PixelCanvas(16, 20, TRANSPARENT);
  const GREY = RAMP.GREY;
  const RED = RAMP.RED;
  const BROWN = RAMP.BROWN;
  const SAND = RAMP.SAND;

  // cork
  cv.rect(6, 1, 4, 3, pi(BROWN, 7));
  cv.set(6, 1, pi(SAND, 12));
  cv.set(7, 1, pi(SAND, 10));
  cv.set(6, 2, pi(BROWN, 10));
  cv.set(9, 2, pi(BROWN, 3));
  cv.set(9, 3, pi(BROWN, 2));
  // glass neck
  for (let y = 4; y <= 7; y++) {
    cv.set(6, y, pi(GREY, 10));
    cv.set(7, y, pi(GREY, 8));
    cv.set(8, y, pi(GREY, 6));
    cv.set(9, y, pi(GREY, 4));
  }
  cv.set(6, 4, pi(GREY, 13));
  // lip
  cv.set(5, 7, pi(GREY, 12));
  cv.set(10, 7, pi(GREY, 6));
  cv.set(5, 8, pi(GREY, 9));
  cv.set(10, 8, pi(GREY, 4));

  // round body
  const cx = 8;
  const cy = 13.2;
  const R = 5.9;
  for (let y = 8; y < 20; y++) {
    for (let x = 0; x < 16; x++) {
      const nx = (x + 0.5 - cx) / R;
      const ny = (y + 0.5 - cy) / R;
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      if (cv.get(x, y) >= 0 && y <= 8) continue;
      const nz = Math.sqrt(Math.max(0, 1 - d));
      const lam = clamp((-nx * 0.5 + -ny * 0.5 + nz * 0.72) / 1.2, 0, 1);
      if (y <= 9) {
        // glass shoulder above the liquid line
        const s = Math.round(5 + lam * 6);
        cv.set(x, y, pi(GREY, clamp(s, 3, 12)));
        continue;
      }
      // liquid
      let s = 3.6 + lam * 6.6;
      // brighter rim glow at bottom right
      s += 0.8 * nz * Math.max(0, nx);
      if (y === 10 && Math.abs(nx) < 0.62) s += 2.6; // meniscus shine
      if (y === 11 && Math.abs(nx) < 0.5) s += 0.6;
      cv.set(x, y, pi(RED, clamp(Math.round(s), 2, 12)));
    }
  }
  // glass glints and rim
  cv.set(5, 10, pi(GREY, 14));
  cv.set(5, 11, pi(GREY, 15));
  cv.set(6, 9, pi(GREY, 12));
  cv.set(11, 15, pi(GREY, 11));
  cv.set(10, 17, pi(GREY, 10));
  cv.set(11, 17, pi(RED, 12));
  cv.set(4, 12, pi(GREY, 10));
  cv.set(4, 14, pi(GREY, 8));
  cv.set(5, 17, pi(GREY, 7));
  // tiny bright highlight inside the potion
  cv.set(6, 12, pi(RED, 13));
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// mana_crystal (16x20) — faceted arcane crystal
// ---------------------------------------------------------------------------
function genManaCrystal(): PixelCanvas {
  const cv = new PixelCanvas(16, 20, TRANSPARENT);
  const SKY = RAMP.SKY;
  const NAVY = RAMP.NAVY;
  const pts: Array<[number, number]> = [
    [8, 1],
    [12.6, 5.6],
    [12.9, 12.2],
    [8, 19],
    [3.1, 12.2],
    [3.4, 5.6],
  ];
  fillPoly(cv, pts, (x, y) => {
    const fx = x + 0.5;
    const fy = y + 0.5;
    // facet ridge line down the middle (slightly leant)
    const xr = 7.6 + (y - 10) * -0.06;
    const dxr = fx - xr;
    if (Math.abs(dxr) < 0.75) {
      // glowing central ridge, arcane fullbright
      const t = clamp(1 - Math.abs(fy - 10) / 9.5, 0, 1);
      return pi(FX, clamp(Math.round(9 + t * 6), 9, 15));
    }
    if (dxr < 0) {
      // lit left facets
      let s = 11.4 - Math.abs(dxr) * 1.15 - Math.abs(fy - 9) * 0.28;
      if (fy > 12.5) s -= 1.6; // lower-left facet turn
      if (fy < 5.5 && dxr < -1.8) s -= 0.8; // top-left bevel
      if (Math.abs(fy - 12.8) < 0.6 && dxr < -1) s -= 2.2; // facet break line
      // arcane veins near the ridge
      if (dxr > -2.0 && Math.abs(fy - 10) < 5 && hash2(x, y, 13) > 0.45) {
        return pi(FX, clamp(Math.round(9 + s * 0.35), 9, 14));
      }
      return pi(SKY, clamp(Math.round(s), 5, 14));
    }
    // shaded right facets
    let s = 8.4 - Math.abs(dxr) * 1.15 - Math.abs(fy - 10) * 0.26;
    if (fy > 13) s -= 1.8; // lower-right facet
    if (fy < 5.5) s += 0.6;
    if (Math.abs(fy - 13) < 0.6 && dxr > 1) s -= 1.6;
    if (dxr > 4.2 && fy > 11) s = 3.6 - (fy - 11) * 0.25; // deep notch shade
    if (dxr < 1.8 && fy > 12 && hash2(x, y, 29) > 0.55) return pi(FX, 10);
    return pi(clamp(Math.round(s), 3, 11) < 6 ? NAVY : SKY, clamp(Math.round(s), 2, 11));
  });
  // sharp tip highlights + sparkles
  cv.set(8, 1, pi(FX, 15));
  cv.set(8, 2, pi(FX, 13));
  cv.set(7, 4, pi(SKY, 14));
  cv.set(6, 7, pi(SKY, 14));
  cv.set(5, 10, pi(SKY, 13));
  cv.set(9, 15, pi(SKY, 10));
  cv.set(8, 17, pi(FX, 10));
  cv.set(8, 18, pi(FX, 9));
  // orbiting arcane motes
  cv.set(2, 3, pi(FX, 11));
  cv.set(13, 3, pi(FX, 10));
  cv.set(14, 9, pi(FX, 12));
  cv.set(1, 15, pi(FX, 10));
  cv.set(12, 17, pi(FX, 11));
  outline(cv, 0);
  return cv;
}

// ---------------------------------------------------------------------------
// arrows_bundle (18x18) — quiver with arrows
// ---------------------------------------------------------------------------
function genArrowsBundle(): PixelCanvas {
  const cv = new PixelCanvas(18, 18, TRANSPARENT);
  const BROWN = RAMP.BROWN;
  const RUST = RAMP.RUST;
  const SAND = RAMP.SAND;
  const RED = RAMP.RED;
  const GREY = RAMP.GREY;

  // arrows: three shafts angled up-right
  const shafts: Array<[number, number, number, number]> = [
    [9, 11, 14.6, 2.2],
    [10.5, 10.5, 16.6, 5.2],
    [8, 10.5, 11.6, 1.2],
  ];
  for (const [x0, y0, x1, y1] of shafts) {
    drawRod2D(cv, x0, y0, x1, y1, 0.75, 0.75, SAND, 5, 12);
  }
  // fletchings (red fins) near each arrow's top
  const fletch = (ax: number, ay: number, bx: number, by: number): void => {
    // fin spikes along the shaft from ~55% to 90% of the way up
    for (let k = 0; k <= 8; k++) {
      const t = 0.52 + k * 0.048;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      const w = k % 3 === 0 ? 2 : 1;
      for (let s = 1; s <= w; s++) {
        cv.set(Math.round(px - s * 0.8), Math.round(py + s * 0.4), pi(RED, s === 1 ? 11 : 7));
        cv.set(Math.round(px + s * 0.8), Math.round(py - s * 0.4), pi(RED, s === 1 ? 7 : 4));
      }
    }
  };
  fletch(9, 11, 14.6, 2.2);
  fletch(10.5, 10.5, 16.6, 5.2);
  fletch(8, 10.5, 11.6, 1.2);
  // steel arrowheads
  const head = (tx: number, ty: number): void => {
    cv.set(Math.round(tx), Math.round(ty), pi(GREY, 14));
    cv.set(Math.round(tx) - 1, Math.round(ty) + 1, pi(GREY, 10));
    cv.set(Math.round(tx) + 1, Math.round(ty) + 1, pi(GREY, 7));
    cv.set(Math.round(tx), Math.round(ty) + 1, pi(GREY, 11));
  };
  head(15.2, 1.2);
  head(17.2, 4.4);
  head(12.2, 0.4);

  // quiver body (leather tube) lower-left
  drawRod2D(cv, 3.4, 17.4, 8.6, 10.0, 2.9, 2.7, BROWN, 1, 9);
  // leather base cap with stitch
  drawRod2D(cv, 2.2, 17.9, 4.8, 15.4, 2.2, 2.2, RUST, 1, 5);
  // decorative stitched band
  drawRod2D(cv, 4.2, 12.6, 7.8, 15.0, 0.7, 0.7, SAND, 4, 10);
  // quiver mouth rim (a thin bright ellipse ring)
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * 0.15 + (k / 8) * Math.PI * 0.95;
    const px = Math.round(9.2 + Math.cos(a) * 3.2);
    const py = Math.round(9.4 + Math.sin(a) * 1.3);
    if (cv.inBounds(px, py)) cv.set(px, py, pi(SAND, 10 - (k > 5 ? 3 : 0)));
  }
  // leather highlight along the left side of the quiver
  for (let k = 0; k < 6; k++) {
    const t = 0.15 + k * 0.1;
    const x = Math.round(3.4 + (8.6 - 3.4) * t - 1.6);
    const y = Math.round(17.4 + (10.0 - 17.4) * t + 0.4);
    cv.set(x, y, pi(BROWN, 11));
  }
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// gold_pile (20x14) — little heap of coins with a sparkle
// ---------------------------------------------------------------------------
function genGoldPile(): PixelCanvas {
  const cv = new PixelCanvas(20, 14, TRANSPARENT);
  const G = RAMP.GOLD;
  const coin = (cx: number, cy: number, rx: number, ry: number): void => {
    fillEllipseFn(cv, cx, cy, rx, ry, (nx, ny) => {
      if (ny < -0.35) return pi(G, 13 - Math.round(Math.abs(nx) * 2)); // bright top face
      if (ny > 0.52) return pi(G, 4 + Math.round((1 + nx) * 1.2)); // dark rim
      return pi(G, 9 - Math.round(Math.abs(ny) * 4 + nx * 1.4));
    });
    // rim line at the bottom edge
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      if (Math.abs(dx) > 0.92) continue;
      const yb = cy + Math.sqrt(Math.max(0, 1 - dx * dx)) * ry;
      cv.set(x, Math.round(yb - 0.2), pi(G, 3));
    }
  };
  // back row
  coin(5.5, 7.4, 3.4, 1.6);
  coin(14.5, 7.4, 3.4, 1.6);
  // mid heap
  coin(10, 6.6, 3.6, 1.7);
  coin(4.8, 10.0, 3.6, 1.8);
  coin(15.2, 10.0, 3.6, 1.8);
  coin(10, 9.2, 4.0, 2.0);
  // front
  coin(7.2, 11.9, 3.2, 1.5);
  coin(12.8, 11.9, 3.2, 1.5);
  coin(10, 12.2, 2.6, 1.2);
  // coin emboss marks
  cv.set(10, 6, pi(G, 14));
  cv.set(6, 9, pi(G, 13));
  cv.set(14, 9, pi(G, 13));
  cv.set(5, 10, pi(G, 6));
  cv.set(15, 10, pi(G, 6));
  // sparkles
  cv.set(13, 4, pi(G, 15));
  cv.set(12, 4, pi(G, 13));
  cv.set(14, 4, pi(G, 13));
  cv.set(13, 3, pi(G, 14));
  cv.set(13, 5, pi(G, 12));
  cv.set(3, 4, pi(G, 15));
  cv.set(3, 3, pi(G, 12));
  cv.set(3, 5, pi(G, 12));
  cv.set(17, 11, pi(G, 14));
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// key_gold (16x20) — ornate key with a crown-shaped bow
// ---------------------------------------------------------------------------
function genKeyGold(): PixelCanvas {
  const cv = new PixelCanvas(16, 20, TRANSPARENT);
  const G = RAMP.GOLD;
  const SAND = RAMP.SAND;

  const paintGold = (x: number, y: number, k: number): void => {
    // k = light amount 0..1
    let s = 4 + k * 9.2;
    if (s > 12.5) s = 14; // crisp specular
    cv.set(x, y, pi(G, clamp(Math.round(s), 3, 14)));
  };

  // crown bow: ring around (8, 6.4)
  for (let y = 1; y < 12; y++) {
    for (let x = 1; x < 15; x++) {
      const dx = x + 0.5 - 8;
      const dy = y + 0.5 - 6.6;
      const d = Math.hypot(dx, dy);
      if (d > 4.6 || d < 1.9) continue;
      const nz = Math.sqrt(Math.max(0, 1 - (d / 4.6) ** 2));
      const lam = clamp((-dx / 4.6) * 0.5 + (-dy / 4.6) * 0.55 + nz * 0.7, 0, 1);
      paintGold(x, y, lam);
    }
  }
  // crown points on top of the bow
  const crowns: Array<[number, number, number]> = [
    [4.6, 2.2, 1.25],
    [8, 0.9, 1.45],
    [11.4, 2.2, 1.25],
  ];
  for (const [cx, cy, r] of crowns) {
    fillSphere(cv, cx, cy + 0.2, r, r + 0.2, G, 5, 13, { lx: -0.5, ly: 0.6, lz: 0.6 });
  }
  // little crown gems
  cv.set(8, 2, pi(RAMP.RED, 9));
  cv.set(4, 3, pi(RAMP.RED, 7));
  cv.set(11, 3, pi(RAMP.RED, 7));
  // collar
  for (let y = 10; y <= 12; y++) {
    for (let x = 5; x <= 10; x++) {
      const edge = x === 5 || x === 10 || y === 10 || y === 12;
      cv.set(x, y, pi(G, x === 5 ? 13 : x === 6 ? 11 : x === 9 ? 7 : edge ? 5 : 9 - (y - 10) * 2));
    }
  }
  // shaft
  for (let y = 13; y <= 19; y++) {
    cv.set(7, y, pi(G, 12));
    cv.set(8, y, pi(G, 5));
  }
  // bit: two ornate teeth to the right
  for (let x = 9; x <= 12; x++) {
    cv.set(x, 13, pi(G, x === 9 ? 11 : 9 - (x - 9)));
    cv.set(x, 14, pi(G, x === 9 ? 9 : 7 - (x - 9)));
  }
  // notch
  cv.set(11, 15, pi(G, 10));
  cv.set(12, 15, pi(G, 8));
  for (let x = 9; x <= 12; x++) {
    cv.set(x, 16, pi(G, x === 9 ? 10 : 8 - (x - 9)));
    cv.set(x, 17, pi(G, x === 9 ? 7 : 5 - Math.max(0, x - 10)));
  }
  // glints
  cv.set(5, 5, pi(SAND, 14));
  cv.set(5, 6, pi(G, 15));
  cv.set(7, 13, pi(G, 14));
  cv.set(7, 15, pi(G, 14));
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// key_iron (16x20) — heavy dark iron key
// ---------------------------------------------------------------------------
function genKeyIron(): PixelCanvas {
  const cv = new PixelCanvas(16, 20, TRANSPARENT);
  const GR = RAMP.GREY;
  const R = RAMP.RUST;

  // thick squared-ring bow
  for (let y = 1; y < 12; y++) {
    for (let x = 1; x < 15; x++) {
      const dx = x + 0.5 - 8;
      const dy = y + 0.5 - 6.2;
      // rounded-square distance
      const d = Math.pow(Math.abs(dx) / 4.6, 3) + Math.pow(Math.abs(dy) / 4.4, 3);
      const dIn = Math.pow(Math.abs(dx) / 2.1, 3) + Math.pow(Math.abs(dy) / 1.8, 3);
      if (d > 1 || dIn < 1) continue;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, d)));
      const lam = clamp(-dx * 0.06 - dy * 0.055 + nz * 0.78 - 0.04, 0, 1);
      let s = Math.round(2.4 + lam * 8.8);
      if (hash2(x, y, 19) > 0.9) s = 2; // pitting
      cv.set(x, y, pi(GR, clamp(s, 1, 12)));
    }
  }
  // forged corner studs
  for (const [sx, sy] of [
    [4, 2],
    [11, 2],
    [3, 9],
    [12, 9],
  ] as Array<[number, number]>) {
    cv.set(sx, sy, pi(GR, 12));
    cv.set(sx + 1, sy + 1, pi(GR, 3));
  }
  // collar block
  for (let y = 10; y <= 12; y++) {
    for (let x = 5; x <= 10; x++) {
      cv.set(x, y, pi(y === 10 && x === 6 ? GR : R, x === 5 ? 10 : x === 6 ? 11 : x === 9 ? 2 : x === 10 ? 1 : 5 - (y - 10) * 2));
    }
  }
  // thick shaft
  for (let y = 13; y <= 19; y++) {
    cv.set(6, y, pi(GR, 7));
    cv.set(7, y, pi(GR, 11));
    cv.set(8, y, pi(GR, 6));
    cv.set(9, y, pi(GR, 2));
  }
  // heavy bit teeth
  const tooth = (x0: number, x1: number, y0: number, y1: number): void => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const hi = y === y0 ? 9 : x === x0 ? 8 : 4;
        cv.set(x, y, pi(GR, hi - (x - x0) * 0.9 - (y - y0) * 0.6));
      }
    }
  };
  tooth(10, 12, 13, 14);
  tooth(10, 13, 16, 17);
  // keyhole slot in the bow
  cv.set(8, 6, pi(GR, 0));
  cv.set(8, 5, pi(GR, 0));
  // rust & glints
  cv.set(7, 14, pi(GR, 14));
  cv.set(6, 15, pi(GR, 9));
  cv.set(3, 4, pi(GR, 12));
  cv.set(12, 8, pi(R, 4));
  cv.set(8, 19, pi(R, 3));
  outline(cv, 0);
  return cv;
}

// ---------------------------------------------------------------------------
// tome_heal (20x20) — thick pale-leather spellbook with golden sun emblem
// ---------------------------------------------------------------------------
function genTomeHeal(): PixelCanvas {
  const cv = new PixelCanvas(20, 20, TRANSPARENT);
  const SAND = RAMP.SAND;
  const BROWN = RAMP.BROWN;
  const GOLD = RAMP.GOLD;
  const GREY = RAMP.GREY;
  const RUST = RAMP.RUST;

  // page block peeking out on right and bottom
  for (let y = 3; y <= 17; y++) {
    cv.set(16, y, pi(GREY, 13));
    cv.set(17, y, pi(GREY, 10));
  }
  for (let x = 5; x <= 17; x++) {
    cv.set(x, 18, pi(GREY, 11));
    cv.set(x, 17, x > 15 ? pi(GREY, 12) : pi(SAND, 5));
  }
  cv.set(18, 5, pi(GREY, 9));
  cv.set(18, 9, pi(GREY, 8));
  cv.set(18, 13, pi(GREY, 8));
  cv.set(18, 16, pi(GREY, 6));

  // front cover: (4,2) to (15,17)
  for (let y = 2; y <= 17; y++) {
    for (let x = 4; x <= 15; x++) {
      const nx = (x - 9.5) / 6;
      const ny = (y - 9.5) / 8;
      let s = 10.5 - nx * 1.3 - ny * 1.5 + (hash2(x, y, 5) - 0.5) * 1.2;
      if (x >= 14 && y >= 15) s -= 1.5;
      // cover frame
      const border = x === 4 || x === 15 || y === 2 || y === 17;
      const inner = x === 6 || x === 13 || y === 4 || y === 15;
      if (border) {
        cv.set(x, y, pi(x === 4 || y === 2 ? SAND : BROWN, x === 4 || y === 2 ? 13 : 4));
        continue;
      }
      if (inner) {
        cv.set(x, y, pi(x === 6 || y === 4 ? SAND : GOLD, 7));
        continue;
      }
      cv.set(x, y, pi(SAND, clamp(Math.round(s), 5, 13)));
    }
  }
  // spine on the left
  for (let y = 2; y <= 17; y++) {
    cv.set(3, y, pi(BROWN, y === 2 ? 10 : 6));
    cv.set(4, y, pi(BROWN, y === 2 ? 8 : 4));
  }
  // spine bands
  for (const y of [5, 10, 14]) {
    cv.set(3, y, pi(GOLD, 11));
    cv.set(4, y, pi(GOLD, 6));
  }

  // golden sun emblem centred at (9.5, 9.5)
  const cx = 9.5;
  const cy = 9.6;
  // rays
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    const len = k % 2 === 0 ? 4.4 : 3.7;
    for (let r = 2.6; r <= len; r += 0.5) {
      cv.set(Math.round(cx + Math.cos(a) * r - 0.5), Math.round(cy + Math.sin(a) * r - 0.5), pi(GOLD, r > len - 1 ? 12 : 10));
    }
  }
  // disc
  fillSphere(cv, cx, cy, 2.6, 2.6, GOLD, 6, 13, { lx: -0.5, ly: 0.55, lz: 0.65 });
  // central sun core glows arcane
  cv.set(9, 9, pi(FX, 13));
  cv.set(10, 10, pi(FX, 11));
  cv.set(9, 10, pi(GOLD, 15));
  cv.set(10, 9, pi(FX, 12));
  // gold cross under the sun
  for (let y = 12; y <= 14; y++) {
    cv.set(9, y, pi(GOLD, 11));
    cv.set(10, y, pi(GOLD, 7));
  }
  cv.set(8, 12, pi(GOLD, 10));
  cv.set(11, 12, pi(GOLD, 6));

  // arcane motes around the book
  cv.set(17, 2, pi(FX, 12));
  cv.set(18, 2, pi(FX, 9));
  cv.set(17, 3, pi(FX, 10));
  cv.set(2, 8, pi(FX, 10));
  cv.set(2, 9, pi(FX, 8));
  cv.set(19, 13, pi(FX, 10));
  cv.set(1, 16, pi(FX, 9));
  cv.set(16, 0, pi(FX, 11));
  cv.set(2, 3, pi(FX, 11));
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// armor_chain (24x24) — chainmail hauberk icon
// ---------------------------------------------------------------------------
function genArmorChain(): PixelCanvas {
  const cv = new PixelCanvas(24, 24, TRANSPARENT);
  const GR = RAMP.GREY;
  const RUST = RAMP.RUST;

  const mask = (x: number, y: number): boolean => {
    // collar hole
    const cdx = (x + 0.5 - 12) / 3.3;
    const cdy = (y + 0.5 - 2.6) / 2.8;
    if (cdx * cdx + cdy * cdy < 1) return false;
    // torso
    if (y >= 3 && y <= 21) {
      let half = 6.2;
      if (y > 17) half = 6.2 + (y - 17) * 0.28; // flared hem
      if (Math.abs(x + 0.5 - 12) <= half) {
        // rounded hem corners
        if (y === 21 && Math.abs(x + 0.5 - 12) > half - 1.4) return false;
        return true;
      }
    }
    // shoulders + sleeves
    if (y >= 4 && y <= 12) {
      // sleeve outer silhouette slopes outwards downwards
      const reach = 3.0 + (y - 4) * 0.34; // column distance from centre
      const ax = Math.abs(x + 0.5 - 12);
      const inner = 5.0;
      if (ax >= inner - 0.5 && ax <= 10.6 - (y - 4) * 0.16) return true;
      // shoulder bridge
      if (y <= 7 && ax <= 6.4) return true;
    }
    return false;
  };

  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      if (!mask(x, y)) continue;
      // ring mesh: alternating rows of little "o" links
      const row = y;
      const off = (row & 1) === 0 ? 0 : 2;
      const col = (x + off) % 4;
      const r = row % 4;
      // base metal brightness with cylinder shading
      const nx = (x + 0.5 - 12) / 8.5;
      const lam = clamp(0.5 - nx * 0.42, 0, 1);
      let s = 3 + lam * 6.5;
      let ring = 0;
      if (r === 0 || r === 1) {
        // upper arc of the link catches light
        if (col === 1 || col === 2) ring = 3.4;
        else if (col === 0 || col === 3) ring = 1.2;
      } else if (r === 2 || r === 3) {
        if (col === 0 || col === 3) ring = 2.6;
        else if (col === 1 || col === 2) ring = -1.6;
      }
      s += ring;
      // collars & hems get a trim
      const isHem = y === 11 || y === 12;
      const nearCollar = Math.abs(x + 0.5 - 12) < 5.2 && y <= 5;
      if (isHem && (col === 0 || col === 1)) s = 8;
      if (nearCollar && y <= 4) s += 1.2;
      if (hash2(x, y, 77) > 0.94) s -= 1.5;
      s = clamp(Math.round(s), 1, 13);
      cv.set(x, y, pi(GR, s));
    }
  }
  // collar rim highlight
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    const px = Math.round(11.5 + Math.cos(ang) * 3.3);
    const py = Math.round(2.6 + Math.sin(ang) * 2.8);
    if (mask(px, py) || cv.get(px, py) < 0) {
      if (py >= 2) cv.set(px, py, pi(RUST, 4));
    }
  }
  // chest rings highlights
  cv.set(10, 9, pi(GR, 13));
  cv.set(13, 12, pi(GR, 12));
  cv.set(9, 15, pi(GR, 11));
  cv.set(12, 18, pi(GR, 10));
  outline(cv, 0);
  return cv;
}

// ---------------------------------------------------------------------------
// weapon_axe (32x32) — bearded war axe, world pickup
// ---------------------------------------------------------------------------
function genWeaponAxe(): PixelCanvas {
  const cv = new PixelCanvas(32, 32, TRANSPARENT);
  const BROWN = RAMP.BROWN;
  const GR = RAMP.GREY;
  const RUST = RAMP.RUST;

  // haft from lower-left to upper-right
  drawRod2D(cv, 6.2, 29.0, 23.6, 7.2, 1.55, 1.35, BROWN, 2, 10);
  // leather grip wrap
  for (let k = 0; k < 4; k++) {
    const t = 0.06 + k * 0.055;
    const x = 6.2 + (23.6 - 6.2) * t;
    const y = 29.0 + (7.2 - 29.0) * t;
    cv.set(Math.round(x - 1.2), Math.round(y + 0.2), pi(RUST, 5));
    cv.set(Math.round(x - 0.2), Math.round(y), pi(RUST, 4));
    cv.set(Math.round(x + 0.8), Math.round(y - 0.4), pi(RUST, 2));
  }
  // pommel
  fillSphere(cv, 5.6, 29.6, 2.2, 2.0, GR, 2, 10, { lx: -0.4, ly: 0.6, lz: 0.6 });

  // --- axe head: bearded crescent to the upper-left of the socket -------
  // socket sits at ~(22, 9). Blade edge is a convex arc from top (16,1) to beard tip (11,22).
  const blade: Array<[number, number]> = [
    [24.8, 1.6],
    [19.0, 1.0],
    [13.6, 4.2],
    [10.2, 9.4],
    [9.4, 15.2],
    [11.4, 21.6],
    [16.6, 20.4],
    [20.6, 15.8],
    [23.2, 11.0],
    [25.4, 7.4],
  ];
  fillPoly(cv, blade, (x, y) => {
    const fx = x + 0.5;
    const fy = y + 0.5;
    // parameter v = vertical 0 at top .. 1 at bottom of blade
    // edge curve: xEdge(y)
    const v = clamp((fy - 2) / 19, 0, 1);
    const xEdge = 12.4 + 4.6 * Math.pow(v, 2.4) - 2.4 * Math.pow(1 - v, 2.0) + 3.0 * Math.sin(v * Math.PI) * 0.9;
    const xBack = 23.2 - 3.0 * v + 1.6 * Math.sin(v * Math.PI * 1.0);
    const dxEdge = fx - xEdge;
    const dxBack = xBack - fx;
    // bevel: bright cutting edge band (outer 2px), then steep dark bevel, then mid body
    if (dxEdge < 1.4) {
      // polished cutting edge
      const s = 14 - dxEdge * 1.8;
      return pi(GR, clamp(Math.round(s), 8, 15));
    }
    if (dxEdge < 3.2) {
      // ground bevel sloping back (mid-light going darker inward)
      const t = (dxEdge - 1.4) / 1.8;
      return pi(GR, clamp(Math.round(9.5 - t * 4.5), 4, 10));
    }
    // dark forge line between bevel and cheek
    if (Math.abs(dxEdge - 3.8) < 0.55) return pi(GR, 2);
    // blade cheek: steel gradient from top-left light
    let s = 8.6 - (fx - 13) * 0.18 - (fy - 8) * 0.11 + Math.sin(fy * 0.9 + fx * 0.3) * 0.9;
    if (dxBack < 1.2) s -= 2.2; // shadowed near socket
    if (fy < 5) s += 1.4;
    if (hash2(x, y, 31) > 0.92) s -= 1.5;
    return pi(GR, clamp(Math.round(s), 2, 12));
  });
  // bright edge glints
  cv.set(11, 13, pi(GR, 15));
  cv.set(11, 14, pi(GR, 14));
  cv.set(12, 18, pi(GR, 14));
  cv.set(14, 5, pi(GR, 15));
  cv.set(15, 4, pi(GR, 13));

  // top spike (poll) on the back of the socket
  fillPoly(
    cv,
    [
      [23.8, 7.2],
      [28.6, 3.2],
      [29.4, 5.2],
      [25.6, 10.4],
    ],
    (x, y) => pi(GR, clamp(10 - (y - 4) * 0.8 - (x - 26) * 0.5, 3, 12)),
  );
  // socket collar wrapping the haft
  drawRod2D(cv, 21.2, 12.4, 24.2, 8.4, 2.5, 2.3, GR, 1, 8);
  drawRod2D(cv, 20.6, 13.2, 24.9, 7.8, 0.8, 0.8, RUST, 2, 6);
  cv.set(23, 8, pi(GR, 13));
  cv.set(24, 9, pi(GR, 11));
  cv.set(21, 11, pi(RUST, 8));
  // haft highlight
  for (let k = 0; k < 12; k++) {
    const t = 0.22 + k * 0.045;
    const x = Math.round(6.2 + (23.6 - 6.2) * t - 1.0);
    const y = Math.round(29.0 + (7.2 - 29.0) * t);
    cv.set(x, y, pi(BROWN, 12));
  }
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// weapon_bow (32x40) — tall hunting bow + quiver silhouette
// ---------------------------------------------------------------------------
function genWeaponBow(): PixelCanvas {
  const cv = new PixelCanvas(32, 40, TRANSPARENT);
  const BROWN = RAMP.BROWN;
  const RUST = RAMP.RUST;
  const SAND = RAMP.SAND;
  const GR = RAMP.GREY;
  const RED = RAMP.RED;

  // quiver diagonal on the left (behind the bow)
  drawRod2D(cv, 2.6, 15.4, 7.4, 5.4, 2.6, 2.3, BROWN, 1, 8);
  drawRod2D(cv, 4.6, 4.8, 9.6, 3.2, 1.4, 1.4, RUST, 2, 7);
  // arrow fletchings peeking from quiver
  for (const [fx, fy, c] of [
    [5, 2, RED],
    [8, 1, RED],
    [10, 3, SAND],
  ] as Array<[number, number, number]>) {
    cv.set(fx, fy, pi(c, 11));
    cv.set(fx - 1, fy + 1, pi(c, 7));
    cv.set(fx, fy + 1, pi(c, 8));
    cv.set(fx + 1, fy, pi(c, 9));
    cv.set(fx, fy - 1 >= 0 ? fy - 1 : fy, pi(c, 12));
  }

  // bow limbs: quadratic Bezier from top tip to bottom tip, belly to the right
  const tipT: [number, number] = [10.5, 2.5];
  const tipB: [number, number] = [10.5, 37.5];
  const ctrl: [number, number] = [36, 20];
  const N = 40;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    const x = u * u * tipT[0] + 2 * u * t * ctrl[0] + t * t * tipB[0];
    const y = u * u * tipT[1] + 2 * u * t * ctrl[1] + t * t * tipB[1];
    pts.push([x, y]);
  }
  // draw the limb as tapering shaded segments
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    // thickness: thin near tips, thick at grip
    const w = 0.95 + 1.15 * Math.sin(Math.min(1, t * 1.06) * Math.PI) ** 1.2;
    const a = pts[i]!;
    const b = pts[i + 1]!;
    drawRod2D(cv, a[0], a[1], b[0], b[1], w, w, BROWN, 2, 10);
  }
  // bow tips: recurved nocks
  drawRod2D(cv, 10.5, 2.5, 8.2, 1.2, 1.0, 0.55, SAND, 6, 13);
  drawRod2D(cv, 10.5, 37.5, 8.2, 38.8, 1.0, 0.55, SAND, 6, 13);
  // grip / leather wrap at the belly
  const gx = 18.4 + 1.4;
  for (let k = 0; k < 6; k++) {
    const gy = 17.6 + k * 1.0;
    // find limb x around this y at belly (t=0.5 region)
    const belly = 24.2 - (k - 2.5) * 0.02;
    cv.set(Math.round(belly - 1.6), Math.round(gy), pi(RUST, 5));
    cv.set(Math.round(belly - 0.6), Math.round(gy), pi(RUST, 7));
    cv.set(Math.round(belly + 0.4), Math.round(gy), pi(RUST, 4));
    cv.set(Math.round(belly + 1.4), Math.round(gy), pi(RUST, 2));
  }
  void gx;
  // string: taut line from top tip to bottom tip (bow-tip nock to nock)
  for (let y = 3; y <= 37; y++) {
    cv.set(10, y, pi(SAND, y % 5 === 0 ? 13 : 10));
  }
  // limb highlight along the belly
  for (let i = 4; i < N - 3; i++) {
    const p = pts[i]!;
    const lx = Math.round(p[0] - 1.1);
    const ly = Math.round(p[1]);
    cv.set(lx, ly, pi(BROWN, 12));
  }
  // small gold ornament near the upper limb
  cv.set(16, 8, pi(RAMP.GOLD, 11));
  cv.set(17, 8, pi(RAMP.GOLD, 8));
  cv.set(16, 9, pi(RAMP.GOLD, 7));
  cv.set(15, 9, pi(RUST, 3));
  outline(cv, 1);
  void GR;
  return cv;
}

// ---------------------------------------------------------------------------
// torch (16x40 x4) and brazier (24x36 x4) — shared flame painter
// ---------------------------------------------------------------------------
function paintFlame(cv: PixelCanvas, cx0: number, topY: number, botY: number, halfW: number, frame: number, phase: number): void {
  const sway = [0, 1.0, 0.25, -0.9][frame % 4]!;
  const H = botY - topY;
  for (let y = Math.floor(topY) - 1; y <= botY; y++) {
    const t = clamp((y - topY) / H, 0, 1); // 0 tip .. 1 base
    if (t <= 0) continue;
    // flame body widens toward base; sway bends the top
    const bend = sway * Math.pow(1 - t, 1.5) * halfW * 0.55;
    const cx = cx0 + bend + Math.sin(t * 7 + frame * 1.6 + phase) * 0.5 * (1 - t);
    // licking edge noise
    const lick = 1 + 0.16 * Math.sin(t * 13 + frame * 2.1 + phase) + 0.09 * Math.sin(t * 25 - frame * 1.3 + phase * 2);
    let hw = halfW * Math.pow(t, 0.82) * lick * (1 - 0.18 * t);
    if (t > 0.86) hw *= Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2) * 0.92 + 0.08); // rounded base
    const x0 = Math.floor(cx - hw - 1);
    const x1 = Math.ceil(cx + hw + 1);
    for (let x = x0; x <= x1; x++) {
      const dx = Math.abs(x + 0.5 - cx) / (hw || 0.001);
      if (dx > 1) continue;
      const radial = 1 - Math.pow(dx, 1.55);
      // hotter toward the base and the core
      let heat = radial * (0.5 + 0.55 * t) + 0.08 * Math.sin(t * 17 + x * 1.4 + frame * 2.3 + phase);
      heat += (bayer(x, y) - 0.5) * 0.16;
      // occasional detached tip hole for a lively flame silhouette
      if (t < 0.12) heat -= 0.22;
      if (heat < 0.1) continue;
      const shade = clamp(Math.round(1 + heat * 6.6), 1, 7);
      cv.set(x, y, pi(FX, shade));
    }
  }
  // flying sparks
  const sparkY = Math.round(topY - (frame % 2 === 0 ? 1 : 2));
  const sparkX = Math.round(cx0 + [2.2, -2.4, 1.0, -1.3][frame % 4]! + sway * 1.5);
  if (cv.inBounds(sparkX, sparkY)) cv.set(sparkX, sparkY, pi(FX, [6, 5, 4, 6][frame % 4]!));
  if (cv.inBounds(sparkX + 1, sparkY + 2)) cv.set(sparkX + 1, sparkY + 2, pi(FX, 3));
}

function torchBase(): PixelCanvas {
  const cv = new PixelCanvas(16, 40, TRANSPARENT);
  const BROWN = RAMP.BROWN;
  const GR = RAMP.GREY;
  const RUST = RAMP.RUST;
  // wooden post (base ~24px tall, from y=16 to y=39)
  for (let y = 17; y <= 38; y++) {
    cv.set(6, y, pi(BROWN, 9));
    cv.set(7, y, pi(BROWN, 11));
    cv.set(8, y, pi(BROWN, 6));
    cv.set(9, y, pi(BROWN, 3));
  }
  // wood grain marks
  for (const y of [22, 27, 31, 35]) {
    cv.set(7, y, pi(BROWN, 7));
    cv.set(8, y + 1, pi(BROWN, 8));
  }
  // iron foot cap
  for (let y = 36; y <= 39; y++) {
    for (let x = 5; x <= 10; x++) {
      if (x === 5 && y === 39) continue;
      if (x === 10 && y === 39) continue;
      const hi = x === 5 ? 8 : x === 6 ? 10 : x === 9 ? 3 : 2;
      cv.set(x, y, pi(GR, hi));
    }
  }
  cv.set(6, 36, pi(GR, 11));
  cv.set(6, 37, pi(RUST, 4));
  // iron cage / basket under the flame (y 14..19)
  for (let y = 14; y <= 19; y++) {
    for (let x = 3; x <= 12; x++) {
      const taper = y === 19 ? 1 : 0;
      if (x < 3 + taper || x > 12 - taper) continue;
      // prongs: vertical bars with gaps on the lower ring
      const bar = x === 3 || x === 5 || x === 10 || x === 12 || y === 14 || y === 18;
      if (!bar) continue;
      const hi = y === 14 ? 11 : x <= 5 ? 9 : x >= 10 ? 4 : 6;
      cv.set(x, y, pi(GR, y === 14 ? hi - (x > 10 ? 2 : 0) : hi));
    }
  }
  cv.set(4, 15, pi(GR, 13));
  cv.set(4, 16, pi(GR, 11));
  cv.set(11, 18, pi(RUST, 4));
  cv.set(5, 19, pi(GR, 4));
  cv.set(10, 19, pi(GR, 3));
  outline(cv, 1);
  return cv;
}

function genTorch(): PixelCanvas {
  const base = torchBase();
  const frames: PixelCanvas[] = [];
  for (let f = 0; f < 4; f++) {
    const cv = new PixelCanvas(16, 40, TRANSPARENT);
    cv.blit(base, 0, 0);
    // ember bed inside the basket
    for (let x = 5; x <= 10; x++) {
      const s = 2 + ((x + f) % 3);
      cv.set(x, 15, pi(FX, clamp(1 + s, 1, 5)));
    }
    // flame: from top y≈1 to the embers at y≈15
    paintFlame(cv, 7.5, 1.4, 15.5, 4.4, f, 0.4);
    // dark ember chunks inside the flames near the base
    cv.set(6, 14, pi(RAMP.BROWN, 3));
    cv.set(9, 14, pi(RAMP.RUST, 3));
    frames.push(cv);
  }
  return sheet(frames, 16, 40);
}

function brazierBase(): PixelCanvas {
  const cv = new PixelCanvas(24, 36, TRANSPARENT);
  const GR = RAMP.GREY;
  const RUST = RAMP.RUST;
  const FXr = RAMP.FX;

  // tripod legs (drawn back to front)
  drawLimb(cv, 12, 22, 1.1, 12.2, 34.5, 1.4, GR, 1, 6, { bias: -0.2 });
  drawLimb(cv, 7.2, 23, 1.3, 3.2, 35.4, 1.5, GR, 1, 8, { bias: 0 });
  drawLimb(cv, 16.8, 23, 1.3, 20.8, 35.4, 1.5, GR, 0, 6, { bias: 0 });
  // little feet
  cv.set(2, 35, pi(GR, 9));
  cv.set(3, 35, pi(GR, 5));
  cv.set(21, 35, pi(GR, 4));
  cv.set(11, 35, pi(GR, 4));
  cv.set(12, 35, pi(GR, 3));
  // ring brace
  drawLimb(cv, 4.8, 29, 0.75, 19.2, 29, 0.75, GR, 2, 8, { bias: 0 });
  // bowl: lower shell (polygon narrowing down to the base)
  fillPoly(
    cv,
    [
      [2.4, 19.6],
      [21.6, 19.6],
      [19.6, 22.6],
      [16.4, 25.6],
      [12, 27.4],
      [7.6, 25.6],
      [4.4, 22.6],
    ],
    (x, y) => {
      const nx = (x + 0.5 - 12) / 9.8;
      const ny = (y + 0.5 - 19.6) / 8;
      const nz = Math.sqrt(Math.max(0.05, 1 - Math.min(1, nx * nx) * 0.9));
      const lam = clamp(-nx * 0.45 + nz * 0.62 - ny * 0.28, 0, 1);
      let s = 2.2 + lam * 8.2;
      // rim lip at the top catches light
      if (y <= 20) s = 11 - (x > 15 ? 3 : 0);
      // decorative band
      if (y === 23) s = clamp(s - 1.6 + (x < 10 ? 1.4 : 0), 1, 10);
      if (hash2(x, y, 37) > 0.93) s -= 1.7;
      const c = pi(GR, clamp(Math.round(s), 1, 13));
      return c;
    },
  );
  // rim highlight & rust accents
  cv.set(4, 20, pi(GR, 13));
  cv.set(5, 20, pi(GR, 12));
  cv.set(6, 19, pi(GR, 12));
  cv.set(15, 24, pi(RUST, 4));
  cv.set(17, 22, pi(RUST, 3));
  cv.set(9, 26, pi(RUST, 2));
  // faint inner ember glow on the lip underside
  cv.set(8, 22, pi(FXr, 2));
  cv.set(14, 23, pi(FXr, 1));
  outline(cv, 1);
  return cv;
}

function genBrazier(): PixelCanvas {
  const base = brazierBase();
  const frames: PixelCanvas[] = [];
  for (let f = 0; f < 4; f++) {
    const cv = new PixelCanvas(24, 36, TRANSPARENT);
    cv.blit(base, 0, 0);
    // coal bed
    fillEllipseFn(cv, 12, 19.6, 8.2, 2.6, (nx, ny) => {
      if (ny > 0.25) return pi(RAMP.BROWN, 2);
      const flick = Math.sin(nx * 9 + f * 1.6) * 0.5 + 0.5;
      const heat = clamp((1 - Math.abs(nx)) * 0.5 + flick * 0.55 + (hash2(Math.round(nx * 10), f, 23) - 0.5) * 0.5, 0, 1);
      if (heat < 0.22) return pi(RAMP.GREY, 2);
      return pi(FX, clamp(Math.round(1 + heat * 4), 1, 5));
    });
    // three tongues of flame above the coals
    paintFlame(cv, 12, 2.6, 19.2, 5.6, f, 2.1);
    paintFlame(cv, 7.4, 8.4, 19.2, 3.2, (f + 2) % 4, 0.7);
    paintFlame(cv, 16.6, 9.4, 19.2, 3.0, (f + 1) % 4, 4.4);
    // dark coals sitting in front of the flame base
    for (const [x, y, r] of [
      [8, 19, 1],
      [11, 20, 1],
      [14, 19, 1],
      [17, 20, 1],
    ] as Array<[number, number, number]>) {
      cv.set(x, y, pi(RAMP.BROWN, 1 + ((x + f) % 2)));
      cv.set(x + r, y, pi(RAMP.RUST, 2));
    }
    // embers drifting up
    const ex = [5, 19, 4, 18][f]!;
    const ey = [6, 4, 11, 9][f]!;
    cv.set(ex, ey, pi(FX, 5));
    cv.set(ex + 1, ey + 1, pi(FX, 3));
    frames.push(cv);
  }
  return sheet(frames, 24, 36);
}

// ---------------------------------------------------------------------------
// barrel (24x32) — iron-hooped wooden barrel
// ---------------------------------------------------------------------------
function genBarrel(): PixelCanvas {
  const cv = new PixelCanvas(24, 32, TRANSPARENT);
  const BROWN = RAMP.BROWN;
  const GR = RAMP.GREY;
  const RUST = RAMP.RUST;
  const cx = 12;
  const top = 3.2;
  const bot = 29.6;
  const half = (y: number): number => 9.3 + 2.4 * Math.sin(Math.PI * clamp((y - 2.6) / 28, 0, 1));
  // body silhouette
  for (let y = 4; y <= 30; y++) {
    const hw = half(y + 0.5);
    for (let x = 0; x < 24; x++) {
      const nx = (x + 0.5 - cx) / hw;
      if (Math.abs(nx) > 1) continue;
      // vertical row also needs within y silhouette (top/bottom curves handled by half)
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
      const lam = clamp((-nx * 0.42 + nz * 0.74) / 1.14, 0, 1);
      let s = 2.4 + lam * 9.0;
      // staves: vertical seams
      const sx = x - cx + (nx < 0 ? 0.2 : -0.2);
      const stave = ((sx % 4.6) + 4.6) % 4.6;
      if (stave < 0.7) s -= 2.4;
      else if (stave < 1.2 && nx < 0.3) s += 0.8;
      // wood grain
      s += (hash2(x, y >> 1, 41) - 0.5) * 1.2;
      // darken near top/bottom edges
      if (y >= 29) s -= 1.4;
      cv.set(x, y, pi(BROWN, clamp(Math.round(s), 1, 13)));
    }
  }
  // subtle curved shading on the top/bottom via curve cut of corners
  for (const [cx0, cy0, rx, ry] of [
    [cx, 4.2, 12, 2.6],
    [cx, 29.8, 12, 2.8],
  ] as Array<[number, number, number, number]>) {
    // erase outside the elliptical lip line of the top/bottom
    for (let x = 0; x < 24; x++) {
      const dx = (x + 0.5 - cx) / rx;
      if (Math.abs(dx) >= 1) continue;
      const edgeY = cy0 + (cy0 < 10 ? -1 : 1) * Math.sqrt(1 - dx * dx) * ry;
      if (cy0 < 10) {
        // clear pixels above the top lip curve
        for (let y = 0; y < Math.ceil(edgeY); y++) {
          if (y < 4 && Math.abs(x + 0.5 - cx) > half(4)) cv.set(x, y, TRANSPARENT);
        }
      } else {
        for (let y = Math.floor(edgeY); y < 32; y++) {
          if (Math.abs(x + 0.5 - cx) > half(30) - 0.2 || y > 30) cv.set(x, y, TRANSPARENT);
        }
      }
    }
  }
  // top lid ellipse
  fillEllipseFn(cv, cx, 4.6, 9.3, 2.7, (nx, ny) => {
    const ny2 = ny + (nx * nx) * 0.18;
    if (ny < -0.34) return pi(BROWN, 12 - Math.round(Math.abs(nx) * 2.2));
    if (Math.abs(Math.hypot(nx, ny) - 0.86) < 0.1) return pi(BROWN, 3);
    return pi(BROWN, 8 - Math.round(ny * 3 + Math.abs(nx) * 2.6));
  });
  // lid plank lines
  for (const px of [-4.2, 0.4, 4.8]) {
    for (let dy = -1.6; dy <= 1.9; dy += 0.5) {
      const px2 = cx + px + dy * 0.3;
      if (cv.get(Math.round(px2), Math.round(4.6 + dy)) >= 0) cv.set(Math.round(px2), Math.round(4.6 + dy), pi(BROWN, 4));
    }
  }
  // iron hoops
  for (const hy of [8, 16.5, 25]) {
    for (let x = 0; x < 24; x++) {
      const hw = half(hy) + 0.55;
      const nx = (x + 0.5 - cx) / hw;
      if (Math.abs(nx) > 1) continue;
      const lam = clamp(-nx * 0.5 + Math.sqrt(Math.max(0, 1 - nx * nx)) * 0.78, 0, 1);
      for (let y = Math.floor(hy); y <= Math.floor(hy) + 1; y++) {
        let s = Math.round(1.6 + lam * 9.2 - (y - hy) * 1.4);
        if (hash2(x, y, 59) > 0.92) s -= 2;
        cv.set(x, y, pi(GR, clamp(s, 1, 13)));
      }
    }
    // rivets
    for (const rx of [5, 12, 19]) {
      const yy = Math.round(hy);
      cv.set(rx, yy, pi(GR, 13));
      cv.set(rx, yy + 1, pi(GR, 3));
    }
  }
  // rust drips + glints
  cv.set(7, 10, pi(RUST, 4));
  cv.set(7, 11, pi(RUST, 3));
  cv.set(17, 18, pi(RUST, 3));
  cv.set(6, 14, pi(BROWN, 13));
  cv.set(9, 21, pi(BROWN, 12));
  cv.set(15, 6, pi(BROWN, 11));
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// bones (28x12) — skull and long bones on the floor
// ---------------------------------------------------------------------------
function genBones(): PixelCanvas {
  const cv = new PixelCanvas(28, 12, TRANSPARENT);
  const SAND = RAMP.SAND;
  const BROWN = RAMP.BROWN;

  // long bone A (bottom, slight diagonal)
  const bone = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
    drawLimb(cv, x0, y0, w, x1, y1, w, SAND, 4, 13, { bias: 0.2 });
    // knobbed ends: two lobes each side
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len;
    const py = dx / len;
    for (const [ex, ey] of [
      [x0, y0],
      [x1, y1],
    ] as Array<[number, number]>) {
      for (const s of [-1, 1]) {
        fillSphere(cv, ex + px * 1.0 * s, ey + py * 1.0 * s, 1.5, 1.3, SAND, 5, 13, { lx: -0.45, ly: 0.55, lz: 0.65 });
      }
    }
  };
  // bone behind
  bone(16.5, 4.2, 25.8, 3.6, 0.95);
  // main foreground bone
  bone(13.2, 8.8, 25.2, 7.4, 1.05);
  // small bone shard
  bone(15.2, 6.4, 20.2, 6.9, 0.8);

  // skull on the left
  const sx = 6.4;
  const sy = 5.4;
  fillSphere(cv, sx, sy, 4.6, 4.1, SAND, 4, 14, { lx: -0.45, ly: 0.6, lz: 0.66 });
  // jaw
  for (let y = 8; y <= 10; y++) {
    for (let x = 4; x <= 8; x++) {
      const edge = x === 4 && y === 10;
      if (edge) continue;
      cv.set(x, y, pi(SAND, x === 4 ? 8 : x === 5 ? 11 : x === 8 ? 3 : 6 - (y - 8)));
    }
  }
  // teeth gaps
  cv.set(5, 9, pi(BROWN, 2));
  cv.set(6, 9, pi(SAND, 11));
  cv.set(7, 9, pi(BROWN, 2));
  cv.set(5, 10, pi(BROWN, 3));
  cv.set(7, 10, pi(BROWN, 3));
  // eye sockets & nose
  for (const [x, y] of [
    [4, 5],
    [5, 5],
    [4, 6],
    [5, 6],
    [8, 5],
    [9, 5],
    [8, 6],
    [9, 6],
  ] as Array<[number, number]>) {
    cv.set(x, y, pi(BROWN, 1));
  }
  cv.set(4, 6, pi(SAND, 2));
  cv.set(7, 7, pi(BROWN, 1));
  cv.set(6, 8, pi(BROWN, 2));
  cv.set(7, 8, pi(SAND, 5));
  // crack on cranium
  cv.set(7, 2, pi(BROWN, 3));
  cv.set(8, 3, pi(BROWN, 3));
  cv.set(8, 4, pi(SAND, 6));
  cv.set(5, 3, pi(SAND, 14));
  cv.set(6, 2, pi(SAND, 13));
  // ground shadow specks
  cv.set(12, 10, pi(BROWN, 2));
  cv.set(22, 10, pi(BROWN, 2));
  cv.set(26, 9, pi(BROWN, 2));
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// chest (32x28) — iron-bound treasure chest (closed)
// ---------------------------------------------------------------------------
function genChest(): PixelCanvas {
  const cv = new PixelCanvas(32, 28, TRANSPARENT);
  const BROWN = RAMP.BROWN;
  const GR = RAMP.GREY;
  const GOLD = RAMP.GOLD;
  const RUST = RAMP.RUST;
  const cx = 16;

  // lid: rounded dome from y=4..13 spanning x=4..28
  for (let y = 4; y <= 13; y++) {
    for (let x = 3; x <= 29; x++) {
      const nx = (x + 0.5 - cx) / 12.4;
      if (Math.abs(nx) > 1) continue;
      const topY = 4.6 + (1 - Math.sqrt(Math.max(0, 1 - nx * nx))) * 7.6;
      if (y + 0.5 < topY) continue;
      // lid surface normal ~ curved cylinder around vertical axis
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
      const lam = clamp(-nx * 0.45 + nz * 0.72, 0, 1);
      let s = 2.4 + lam * 9.4;
      // horizontal plank shading
      const plank = (y - 4) % 4;
      if (plank === 0) s -= 1.8;
      if (plank === 1) s += 0.9;
      // curve highlight near the top
      if (y + 0.5 - topY < 1.4) s += 1.6;
      s += (hash2(x, y, 83) - 0.5) * 1.1;
      cv.set(x, y, pi(BROWN, clamp(Math.round(s), 1, 13)));
    }
  }
  // body: from y=13..26, x=4..28 slightly narrower at bottom corners
  for (let y = 13; y <= 26; y++) {
    for (let x = 4; x <= 27; x++) {
      const nx = (x + 0.5 - cx) / 12.0;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx * 0.92));
      const lam = clamp(-nx * 0.45 + nz * 0.72, 0, 1);
      let s = 2.0 + lam * 9.0;
      // vertical planks
      const seam = ((x - 4 + 1) % 5 + 5) % 5;
      if (seam === 0) s -= 2.2;
      else if (seam === 1) s += 0.9;
      s += (hash2(x, y >> 1, 89) - 0.5) * 1.2;
      // darker toward bottom
      if (y >= 24) s -= 1.6;
      cv.set(x, y, pi(BROWN, clamp(Math.round(s), 1, 13)));
    }
  }
  // horizontal seam between lid and body
  for (let x = 3; x <= 28; x++) cv.set(x, 13, pi(BROWN, 1));
  for (let x = 4; x <= 27; x++) cv.set(x, 14, pi(BROWN, 10 - Math.floor(Math.abs(x - cx) * 0.25)));

  // iron bands (vertical) at left, right and edges
  const band = (x0: number, x1: number): void => {
    for (let x = x0; x <= x1; x++) {
      for (let y = 4; y <= 26; y++) {
        // only where wood exists
        if (cv.get(x, y) < 0) continue;
        const hi = x === x0 ? 11 : x === x0 + 1 ? 8 : 3;
        const wear = hash2(x, y, 97) > 0.93 ? -3 : 0;
        // keep lid curve: if pixel above lid silhouette skip
        cv.set(x, y, pi(GR, clamp(hi + wear - (y >= 24 ? 1 : 0), 1, 13)));
      }
    }
    // rivets
    for (const y of [7, 11, 16, 21, 25]) {
      const rx = x0;
      if (cv.get(rx, y) >= 0) {
        cv.set(rx, y, pi(GR, 14));
        cv.set(x0 + 1, y, pi(GR, 5));
      }
    }
  };
  band(4, 7);
  band(24, 27);
  // corner edge trim
  for (let y = 14; y <= 26; y++) {
    cv.set(3, y, pi(GR, 3));
    cv.set(28, y, pi(GR, 2));
  }
  // bottom iron rim
  for (let x = 3; x <= 28; x++) {
    for (let y = 25; y <= 27; y++) {
      if (cv.get(x, y) < 0 && !(y === 25 && x > 4 && x < 27)) continue;
      const s = y === 25 ? 7 - Math.floor(Math.abs(x - cx) * 0.22) : y === 26 ? 5 : 2;
      if (y <= 25 || (x >= 3 && x <= 28)) cv.set(x, y, pi(GR, clamp(Math.round(s), 1, 11)));
    }
  }
  // top iron arc trim across the lid crest
  for (let x = 5; x <= 26; x++) {
    const nx = (x + 0.5 - cx) / 12.4;
    const topY = 4.6 + (1 - Math.sqrt(Math.max(0, 1 - nx * nx))) * 7.6;
    const yy = Math.floor(topY);
    if (cv.get(x, yy) >= 0) cv.set(x, yy, pi(GR, nx < -0.2 ? 11 : 5));
  }
  // lock plate + hasp
  for (let y = 11; y <= 18; y++) {
    for (let x = 13; x <= 18; x++) {
      const corner = (x === 13 || x === 18) && (y === 11 || y === 18);
      if (corner) continue;
      const border = x === 13 || x === 18 || y === 11 || y === 18;
      if (border) {
        cv.set(x, y, pi(GOLD, x === 13 || y === 11 ? 12 : 5));
      } else {
        const s = x < 15 ? 11 : 7;
        cv.set(x, y, pi(GOLD, s));
      }
    }
  }
  // hasp strap above the lock
  for (let y = 10; y <= 11; y++) {
    cv.set(15, y, pi(GR, 11));
    cv.set(16, y, pi(GR, 8));
  }
  // keyhole
  cv.set(15, 14, pi(BROWN, 0));
  cv.set(16, 14, pi(BROWN, 0));
  cv.set(15, 15, pi(BROWN, 0));
  cv.set(16, 15, pi(BROWN, 0));
  cv.set(15, 16, pi(BROWN, 0));
  cv.set(16, 16, pi(BROWN, 0));
  cv.set(15, 13, pi(BROWN, 0));
  cv.set(16, 13, pi(BROWN, 0));
  // gold glints & rust
  cv.set(14, 12, pi(GOLD, 15));
  cv.set(17, 17, pi(GOLD, 3));
  cv.set(9, 8, pi(BROWN, 14));
  cv.set(11, 17, pi(BROWN, 12));
  cv.set(20, 19, pi(RUST, 4));
  cv.set(6, 19, pi(RUST, 3));
  outline(cv, 1);
  return cv;
}

// ---------------------------------------------------------------------------
save(genPotion(), "potion_health");
save(genManaCrystal(), "mana_crystal");
save(genArrowsBundle(), "arrows_bundle");
save(genGoldPile(), "gold_pile");
save(genKeyGold(), "key_gold");
save(genKeyIron(), "key_iron");
save(genTomeHeal(), "tome_heal");
save(genArmorChain(), "armor_chain");
save(genWeaponAxe(), "weapon_axe");
save(genWeaponBow(), "weapon_bow");
save(genTorch(), "torch");
save(genBrazier(), "brazier");
save(genBarrel(), "barrel");
save(genBones(), "bones");
save(genChest(), "chest");
void Rng;
