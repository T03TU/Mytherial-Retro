/** Bitmap text rendering using the font_main UI sheet (8x8 glyph cells, ASCII 32..126). */
import { Framebuffer, SCREEN_W } from "./framebuffer.ts";
import type { UiSheet } from "./image.ts";
import { pal, RAMP } from "./palette.ts";

export const FONT_W = 8;
export const FONT_H = 8;
export const FONT_ADVANCE = 8;
export const DEFAULT_SHADOW = pal(RAMP.GREY, 0);

export const COL = {
  white: pal(RAMP.GREY, 15),
  light: pal(RAMP.GREY, 13),
  grey: pal(RAMP.GREY, 10),
  dim: pal(RAMP.GREY, 7),
  dark: pal(RAMP.GREY, 3),
  gold: pal(RAMP.GOLD, 12),
  goldBright: pal(RAMP.GOLD, 14),
  goldDim: pal(RAMP.GOLD, 8),
  red: pal(RAMP.RED, 12),
  redBright: pal(RAMP.RED, 14),
  green: pal(RAMP.GREEN, 12),
  moss: pal(RAMP.MOSS, 11),
  sky: pal(RAMP.SKY, 12),
  skyBright: pal(RAMP.SKY, 14),
  arcane: 253, // fullbright arcane
  fire: 245, // fullbright fire
  sand: pal(RAMP.SAND, 11),
  brown: pal(RAMP.BROWN, 8),
};
export type ColorName = keyof typeof COL;

export interface TextOpts {
  color?: number;
  shadow?: number | null;
  align?: "left" | "center" | "right";
  scale?: number;
  /** Max width for wrapping (used by drawWrapped); clipping for single-line if provided. */
  maxWidth?: number;
}

export function textWidth(font: UiSheet, text: string, scale = 1): number {
  if (text.length === 0) return 0;
  return text.length * FONT_ADVANCE * scale - scale;
}

/** Draw a single line of text. `x` is the left edge (or anchor for center/right alignment). Returns drawn width. */
export function drawText(fb: Framebuffer, font: UiSheet, text: string, x: number, y: number, opts: TextOpts = {}): number {
  const scale = opts.scale ?? 1;
  const color = opts.color ?? COL.white;
  const shadow = opts.shadow === undefined ? DEFAULT_SHADOW : opts.shadow;
  const width = textWidth(font, text, scale);
  let dx = Math.round(x);
  if (opts.align === "center") dx -= Math.floor(width / 2);
  else if (opts.align === "right") dx -= width;
  const dy = Math.round(y);
  const first = font.firstChar ?? 32;
  const fw = font.fw;
  const fh = font.fh;
  const cols = font.cols;
  const pixels = font.pixels;
  const clipX0 = 0;
  const clipX1 = opts.maxWidth !== undefined ? Math.min(SCREEN_W, dx + opts.maxWidth) : SCREEN_W;
  drawPass(dx, dy, color);
  if (shadow !== null) drawPass(dx + scale, dy + scale, shadow);
  // Re-draw main colour on top of the shadow for crisp overlap? Shadow only goes down-right so no overlap on same glyph.
  return width;

  function drawPass(ox: number, oy: number, col: number): void {
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i) - first;
      if (code < 0 || code >= cols) continue;
      const gx0 = dx + i * FONT_ADVANCE * scale;
      const srcCol = code * fw;
      for (let gy = 0; gy < fh; gy++) {
        const ty0 = oy + gy * scale;
        // quick vertical reject
        if (ty0 + scale <= 0 || ty0 >= fb.height) continue;
        const srcRow = gy * (cols * fw) + srcCol;
        for (let gxx = 0; gxx < fw; gxx++) {
          if (pixels[srcRow + gxx]! < 0) continue;
          const tx0 = gx0 + gxx * scale + (ox - dx);
          if (tx0 + scale <= clipX0 || tx0 >= clipX1) continue;
          for (let sy = 0; sy < scale; sy++) {
            const ty = ty0 + sy;
            if (ty < 0 || ty >= fb.height) continue;
            for (let sx = 0; sx < scale; sx++) {
              const tx = tx0 + sx;
              if (tx < 0 || tx >= SCREEN_W) continue;
              fb.pixels[ty * SCREEN_W + tx] = col;
            }
          }
        }
      }
    }
  }
}

/** Split text into lines fitting maxWidth pixels (greedy word wrap). Explicit "\n" starts a new line. */
export function wrapText(font: UiSheet, text: string, maxWidth: number, scale = 1): string[] {
  const out: string[] = [];
  const maxChars = Math.max(1, Math.floor((maxWidth + scale) / (FONT_ADVANCE * scale)));
  for (const paragraph of text.split("\n")) {
    if (paragraph.length <= maxChars) {
      out.push(paragraph);
      continue;
    }
    const words = paragraph.split(" ");
    let line = "";
    for (const w of words) {
      if (line.length === 0) {
        line = w;
      } else if (line.length + 1 + w.length <= maxChars) {
        line += " " + w;
      } else {
        out.push(line);
        line = w;
      }
      // Hard-break extremely long words.
      while (line.length > maxChars) {
        out.push(line.slice(0, maxChars));
        line = line.slice(maxChars);
      }
    }
    out.push(line);
  }
  return out;
}

/** Draw wrapped text; returns the y coordinate just below the last line. */
export function drawWrapped(
  fb: Framebuffer,
  font: UiSheet,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  opts: TextOpts = {},
): number {
  const scale = opts.scale ?? 1;
  const lines = wrapText(font, text, maxWidth, scale);
  let cy = y;
  for (const line of lines) {
    drawText(fb, font, line, x, cy, opts);
    cy += lineHeight;
  }
  return cy;
}

/** Draw a centred paragraph block. Returns y after the block. */
export function drawParagraph(
  fb: Framebuffer,
  font: UiSheet,
  text: string,
  y: number,
  maxWidth: number,
  lineHeight: number,
  opts: TextOpts = {},
): number {
  const cx = SCREEN_W >> 1;
  const lines = wrapText(font, text, maxWidth, opts.scale ?? 1);
  let cy = y;
  for (const line of lines) {
    drawText(fb, font, line, cx, cy, { ...opts, align: "center" });
    cy += lineHeight;
  }
  return cy;
}
