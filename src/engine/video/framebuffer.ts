/**
 * 320x200 palette-indexed framebuffer + 2D blitting primitives.
 * The view (world render) occupies rows 0..167; the HUD occupies rows 168..199.
 */
import { PALETTE_SIZE } from "./palette.ts";
import type { UiSheet } from "./image.ts";

export const SCREEN_W = 320;
export const SCREEN_H = 200;
export const VIEW_W = 320;
export const VIEW_H = 168;
export const HUD_Y = 168;
export const HUD_H = 32;

export interface BlitOptions {
  /** Light colormap (32*256 bytes) + level for dimmed drawing. */
  colormap?: Uint8Array;
  level?: number;
  /** Remap palette index before drawing (e.g. font recolour). Return -1 to skip. */
  remap?: (c: number) => number;
}

export class Framebuffer {
  readonly width = SCREEN_W;
  readonly height = SCREEN_H;
  readonly pixels = new Uint8Array(SCREEN_W * SCREEN_H);

  clear(color = 0): void {
    this.pixels.fill(color & 0xff);
  }

  clearView(color: number): void {
    this.pixels.fill(color & 0xff, 0, VIEW_W * VIEW_H);
  }

  pixel(x: number, y: number, color: number): void {
    if (x < 0 || y < 0 || x >= SCREEN_W || y >= SCREEN_H) return;
    this.pixels[y * SCREEN_W + x] = color;
  }

  fillRect(x: number, y: number, w: number, h: number, color: number): void {
    const x0 = Math.max(0, x | 0);
    const y0 = Math.max(0, y | 0);
    const x1 = Math.min(SCREEN_W, (x + w) | 0);
    const y1 = Math.min(SCREEN_H, (y + h) | 0);
    if (x1 <= x0 || y1 <= y0) return;
    const row = new Uint8Array(x1 - x0).fill(color & 0xff);
    for (let yy = y0; yy < y1; yy++) this.pixels.set(row, yy * SCREEN_W + x0);
  }

  /** 1px rectangle outline. */
  outlineRect(x: number, y: number, w: number, h: number, color: number): void {
    this.fillRect(x, y, w, 1, color);
    this.fillRect(x, y + h - 1, w, 1, color);
    this.fillRect(x, y, 1, h, color);
    this.fillRect(x + w - 1, y, 1, h, color);
  }

  /** Draw one frame (col,row) of a UI sheet at (dx,dy) with no scaling. */
  blitUi(sheet: UiSheet, col: number, row: number, dx: number, dy: number, opts?: BlitOptions): void {
    this.blitGrid(sheet.pixels, sheet.fw, sheet.fh, sheet.cols, col, row, dx, dy, opts);
  }

  /** Draw a frame from a sprite sheet grid (pixels + fw/fh/cols). */
  blitGrid(
    pixels: Int16Array,
    fw: number,
    fh: number,
    cols: number,
    col: number,
    row: number,
    dx: number,
    dy: number,
    opts?: BlitOptions,
  ): void {
    const cm = opts?.colormap;
    const levelBase = (opts?.level ?? 0) * PALETTE_SIZE;
    const remap = opts?.remap;
    const srcX0 = col * fw;
    const srcY0 = row * fh;
    const xFrom = Math.max(0, -dx);
    const xTo = Math.min(fw, SCREEN_W - dx);
    if (xTo <= xFrom) return;
    for (let y = 0; y < fh; y++) {
      const ty = dy + y;
      if (ty < 0 || ty >= SCREEN_H) continue;
      const srcRow = (srcY0 + y) * (cols * fw) + srcX0;
      let dst = ty * SCREEN_W + dx + xFrom;
      for (let x = xFrom; x < xTo; x++, dst++) {
        const c = pixels[srcRow + x]!;
        if (c < 0) continue;
        let out = c;
        if (remap) {
          out = remap(c);
          if (out < 0) continue;
        }
        if (cm) out = cm[levelBase + out]!;
        this.pixels[dst] = out;
      }
    }
  }

  /** Blit a sub-rectangle of raw pixels (clipped safely). color = palette index or -1 skip. */
  blitRaw(pixels: Int16Array, srcW: number, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void {
    for (let y = 0; y < h; y++) {
      const ty = dy + y;
      if (ty < 0 || ty >= SCREEN_H) continue;
      for (let x = 0; x < w; x++) {
        const tx = dx + x;
        if (tx < 0 || tx >= SCREEN_W) continue;
        const c = pixels[(sy + y) * srcW + sx + x]!;
        if (c >= 0) this.pixels[ty * SCREEN_W + tx] = c;
      }
    }
  }

  /** Remap a region (default whole screen) through a light colormap level. */
  applyColormap(cm: Uint8Array, level: number, x = 0, y = 0, w = SCREEN_W, h = SCREEN_H): void {
    const lvl = Math.max(0, Math.min(31, Math.round(level)));
    const base = lvl * PALETTE_SIZE;
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(SCREEN_W, x + w);
    const y1 = Math.min(SCREEN_H, y + h);
    for (let yy = y0; yy < y1; yy++) {
      let i = yy * SCREEN_W + x0;
      for (let xx = x0; xx < x1; xx++, i++) this.pixels[i] = cm[base + this.pixels[i]!]!;
    }
  }

  /** Remap a region through a full 256-entry colormap (e.g. pain flash). */
  applyFlash(cm: Uint8Array, x = 0, y = 0, w = SCREEN_W, h = SCREEN_H): void {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(SCREEN_W, x + w);
    const y1 = Math.min(SCREEN_H, y + h);
    for (let yy = y0; yy < y1; yy++) {
      let i = yy * SCREEN_W + x0;
      for (let xx = x0; xx < x1; xx++, i++) this.pixels[i] = cm[this.pixels[i]!]!;
    }
  }
}
