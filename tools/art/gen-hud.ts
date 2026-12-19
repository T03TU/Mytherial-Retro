/**
 * gen-hud.ts — generates the HUD frame assets:
 *   assets/art/ui/hud_bar.png       (320x32)
 *   assets/art/ui/hud_key_gold.png  (12x16)
 *   assets/art/ui/hud_key_iron.png  (12x16)
 * Run: node tools/art/gen-hud.ts
 */
import { join } from "node:path";
import { PixelCanvas, pi, TRANSPARENT } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { hash2 } from "./lib/rng.ts";
import { clamp, ditherLevel, drawAscii, parseMap, lerp } from "./lib/draw.ts";

const OUT_DIR = join(import.meta.dirname, "..", "..", "assets", "art", "ui");

// ---------------------------------------------------------------------------
// hud_bar (320x32)
// ---------------------------------------------------------------------------
const W = 320;
const H = 32;

interface Panel {
  name: string;
  x0: number;
  x1: number;
  face?: boolean;
}

// Inset rectangles are inclusive of their 1px bevelled border.
const PANELS: Panel[] = [
  { name: "face", x0: 2, x1: 27, face: true },
  { name: "health", x0: 30, x1: 92 },
  { name: "armor", x0: 94, x1: 146 },
  { name: "mana", x0: 148, x1: 200 },
  { name: "keys", x0: 206, x1: 252 },
  { name: "weapon", x0: 256, x1: 318 },
];
const PY0 = 2;
const PY1 = 30;

function framePixel(x: number, y: number): number {
  // Aged iron plate: bright top lip, dark groove, brushed body, dark base.
  const n = hash2(x, y, 71) - 0.5;
  const streak = hash2(Math.floor(x * 0.5), Math.floor(y * 0.12), 72) - 0.5;
  if (y === 0) {
    // top lip catches light; small notches give it a hand-forged feel
    let s = 8.2 + n * 1.6 + streak * 1.2;
    if (x % 16 === 7) s -= 2.2;
    return pi(RAMP.GREY, clamp(Math.round(s), 4, 11));
  }
  if (y === 1) {
    const s = 1.6 + n * 0.8;
    return pi(RAMP.GREY, clamp(Math.round(s), 0, 3));
  }
  if (y === 31) {
    return pi(RAMP.GREY, 0);
  }
  // body rows 2..30
  let s = lerp(5.2, 3.0, (y - 2) / 28) + n * 1.3 + streak * 1.0;
  // faint warm rust tint streaks
  if (hash2(x, Math.floor(y / 3), 73) > 0.9) {
    return pi(RAMP.RUST, clamp(Math.round(s - 1.5), 1, 5));
  }
  return pi(RAMP.GREY, clamp(Math.round(s), 1, 8));
}

function drawRivet(cv: PixelCanvas, x: number, y: number, size = 2): void {
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      let s: number;
      if (dx === 0 && dy === 0) s = 10;
      else if (dx === size - 1 && dy === size - 1) s = 1;
      else s = 6;
      cv.set(x + dx, y + dy, pi(RAMP.GREY, s));
    }
  }
}

function drawSkullOrnament(cv: PixelCanvas, x0: number, y0: number): void {
  // 5 wide x 29 tall carved channel with a small skull at the centre.
  for (let y = PY0; y <= PY1; y++) {
    for (let x = x0; x < x0 + 5; x++) {
      const edge = x === x0 || x === x0 + 4;
      const s = edge ? 0.8 : 1.8 + (hash2(x, y, 81) - 0.5) * 0.8;
      cv.set(x, y, pi(RAMP.GREY, clamp(Math.round(s), 0, 3)));
    }
  }
  // highlight just right of the channel
  for (let y = PY0; y <= PY1; y++) cv.set(x0 + 5, y, pi(RAMP.GREY, y === PY0 ? 3 : 6));
  const skull = [
    ".LLM.",
    "LLLLM",
    "L0L0M",
    "LLLLM",
    ".LMM.",
    ".L.M.",
  ];
  const L = pi(RAMP.GREY, 10);
  const M = pi(RAMP.GREY, 7);
  const O = pi(RAMP.GREY, 0);
  const legend: Record<string, number> = { L, M, "0": O };
  const sy = Math.floor((PY0 + PY1) / 2) - 3;
  drawAscii(cv, x0, sy, skull, legend);
  // crossguard bars above and below the skull
  for (let x = x0 + 1; x < x0 + 4; x++) {
    cv.set(x, sy - 3, pi(RAMP.GREY, 6));
    cv.set(x, sy - 2, pi(RAMP.GREY, 1));
    cv.set(x, sy + 6, pi(RAMP.GREY, 1));
    cv.set(x, sy + 7, pi(RAMP.GREY, 6));
  }
}

function drawHudBar(): PixelCanvas {
  const cv = new PixelCanvas(W, H);
  // 1) frame metal
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) cv.set(x, y, framePixel(x, y));
  }
  // 2) left & right end caps: slightly darker vertical lip on the far left
  for (let y = 2; y <= 30; y++) {
    cv.set(0, y, pi(RAMP.GREY, 6));
    cv.set(1, y, pi(RAMP.GREY, 1));
    cv.set(W - 2, y, pi(RAMP.GREY, 4));
    cv.set(W - 1, y, pi(RAMP.GREY, 1));
  }

  // 3) panels
  for (const p of PANELS) {
    const { x0, x1 } = p;
    if (p.face) {
      for (let y = PY0; y <= PY1; y++) {
        for (let x = x0; x <= x1; x++) {
          const edge = x === x0 || x === x1;
          cv.set(x, y, pi(RAMP.GREY, edge ? (x === x0 ? 4 : 0) : 1));
        }
      }
      // thin top/bottom rims of the face well
      for (let x = x0 + 1; x < x1; x++) {
        cv.set(x, PY0, pi(RAMP.GREY, 0));
        cv.set(x, PY1, pi(RAMP.GREY, 4));
      }
      // the face sprite (24x29) is blitted at (3,2): x=2 is its left rim, x=27 right rim
      continue;
    }
    for (let y = PY0; y <= PY1; y++) {
      for (let x = x0; x <= x1; x++) {
        const top = y === PY0;
        const bot = y === PY1;
        const left = x === x0;
        const right = x === x1;
        if (top) {
          cv.set(x, y, pi(RAMP.GREY, left ? 1 : 0));
        } else if (left) {
          cv.set(x, y, pi(RAMP.GREY, 0));
        } else if (bot) {
          cv.set(x, y, pi(RAMP.GREY, right ? 3 : 5));
        } else if (right) {
          cv.set(x, y, pi(RAMP.GREY, 5));
        } else {
          // recessed dark interior (shades 1..3)
          const depth = (y - PY0) / (PY1 - PY0);
          let s = 1.3 + depth * 1.0 - (y - PY0 <= 1 ? 0.5 : 0);
          s += (hash2(x, y, 91 + x0) - 0.5) * 0.7;
          cv.set(x, y, pi(RAMP.GREY, clamp(ditherLevel(s, x, y), 1, 4)));
        }
      }
    }
    // tiny corner notches inside the bright bevel corners
    cv.set(x1 - 1, PY1, pi(RAMP.GREY, 3));
    cv.set(x1, PY1 - 1, pi(RAMP.GREY, 3));
  }

  // 4) dividers & rivets
  // 28..29 (between face and health)
  for (let y = 2; y <= 30; y++) {
    cv.set(28, y, pi(RAMP.GREY, 1));
    cv.set(29, y, pi(RAMP.GREY, 6));
  }
  drawRivet(cv, 28, 4, 2);
  drawRivet(cv, 28, 26, 2);
  // 93 (health | armor)
  for (let y = 2; y <= 30; y++) cv.set(93, y, pi(RAMP.GREY, y === 2 ? 1 : 2));
  drawRivet(cv, 93, 5, 1);
  drawRivet(cv, 93, 26, 1);
  // 147 (armor | mana)
  for (let y = 2; y <= 30; y++) cv.set(147, y, pi(RAMP.GREY, y === 2 ? 1 : 2));
  drawRivet(cv, 147, 5, 1);
  drawRivet(cv, 147, 26, 1);
  // 201..205 skull ornament
  drawSkullOrnament(cv, 201, 2);
  // 253..255 (keys | weapon)
  for (let y = 2; y <= 30; y++) {
    cv.set(253, y, pi(RAMP.GREY, 6));
    cv.set(254, y, pi(RAMP.GREY, 3));
    cv.set(255, y, pi(RAMP.GREY, 1));
  }
  drawRivet(cv, 254, 5, 1);
  drawRivet(cv, 254, 26, 1);

  // 5) a few small highlights on the top lip at panel centres (worn metal glints)
  for (const gx of [36, 61, 108, 132, 162, 186, 220, 238, 272, 300]) {
    cv.set(gx, 0, pi(RAMP.GREY, 11));
  }
  return cv;
}

// ---------------------------------------------------------------------------
// HUD keys (12x16)
// ---------------------------------------------------------------------------
const KEY_MAP = parseMap(
  [
    "...oHLLMo...",
    "..oHLLMMMo..",
    "..oH....Mo..",
    "..oL....Do..",
    "..oL....Do..",
    "..oM....Do..",
    "..oMMDDDDo..",
    "...oDDDDo...",
    "....oMDo....",
    "....oMDo....",
    "....oMDo....",
    "....oMDMLo..",
    "....oMDMDo..",
    "....oMDo....",
    "....oMDMLLo.",
    "....oooo....",
  ],
  12,
  16,
  "key",
);

function drawKey(file: string, ramp: number, shades: { o: number; H: number; L: number; M: number; D: number }): void {
  const cv = new PixelCanvas(12, 16, TRANSPARENT);
  const legend: Record<string, number> = {
    o: pi(ramp, shades.o),
    H: pi(ramp, shades.H),
    L: pi(ramp, shades.L),
    M: pi(ramp, shades.M),
    D: pi(ramp, shades.D),
  };
  drawAscii(cv, 0, 0, KEY_MAP, legend);
  cv.savePng(join(OUT_DIR, file));
  console.log(`  ui/${file} (12x16)`);
}

// ---------------------------------------------------------------------------
const bar = drawHudBar();
bar.savePng(join(OUT_DIR, "hud_bar.png"));
console.log(`  ui/hud_bar.png (${bar.width}x${bar.height})`);
drawKey("hud_key_gold.png", RAMP.GOLD, { o: 1, H: 13, L: 11, M: 8, D: 4 });
drawKey("hud_key_iron.png", RAMP.GREY, { o: 0, H: 12, L: 9, M: 6, D: 3 });
