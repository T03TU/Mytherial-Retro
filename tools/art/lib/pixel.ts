/**
 * Palette-indexed pixel canvas for art tooling.
 *
 * Pixels are palette indices 0..255, with -1 meaning transparent.
 * Saving to PNG validates that every opaque pixel is in the master palette,
 * guaranteeing the runtime can map PNG pixels back to indices losslessly.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { PALETTE_RGB, PALETTE_SIZE, PALETTE_RGBA, rgbToPaletteIndex, RAMP_SIZE } from "../../../src/engine/video/palette.ts";
import { encodePng, decodePng } from "./png.ts";

export const TRANSPARENT = -1;

/** Palette index helper: pi(ramp, shade). */
export function pi(ramp: number, shade: number): number {
  return ramp * RAMP_SIZE + shade;
}

export class PixelCanvas {
  readonly width: number;
  readonly height: number;
  readonly pixels: Int16Array;

  constructor(width: number, height: number, fill = TRANSPARENT) {
    this.width = width;
    this.height = height;
    this.pixels = new Int16Array(width * height).fill(fill);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x: number, y: number): number {
    if (!this.inBounds(x, y)) return TRANSPARENT;
    return this.pixels[y * this.width + x]!;
  }

  set(x: number, y: number, color: number): void {
    if (this.inBounds(x, y)) this.pixels[y * this.width + x] = color;
  }

  /** Set only if the target pixel is currently transparent. */
  setIfEmpty(x: number, y: number, color: number): void {
    if (this.inBounds(x, y) && this.pixels[y * this.width + x] === TRANSPARENT) this.pixels[y * this.width + x] = color;
  }

  fill(color: number): this {
    this.pixels.fill(color);
    return this;
  }

  rect(x: number, y: number, w: number, h: number, color: number): this {
    for (let yy = Math.max(0, y); yy < Math.min(this.height, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(this.width, x + w); xx++) {
        this.pixels[yy * this.width + xx] = color;
      }
    }
    return this;
  }

  hline(x0: number, x1: number, y: number, color: number): this {
    for (let x = x0; x <= x1; x++) this.set(x, y, color);
    return this;
  }

  vline(x: number, y0: number, y1: number, color: number): this {
    for (let y = y0; y <= y1; y++) this.set(x, y, color);
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, color: number): this {
    let dx = Math.abs(x1 - x0);
    let dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.set(x, y, color);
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
    return this;
  }

  /** Filled ellipse centred at (cx, cy). */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: number): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.0001);
        const dy = (y - cy) / (ry + 0.0001);
        if (dx * dx + dy * dy <= 1) this.set(x, y, color);
      }
    }
    return this;
  }

  /** Copy src onto this canvas at (dx, dy), skipping transparent pixels unless opaque=false. */
  blit(src: PixelCanvas, dx: number, dy: number, skipTransparent = true): this {
    for (let y = 0; y < src.height; y++) {
      for (let x = 0; x < src.width; x++) {
        const tx = dx + x;
        const ty = dy + y;
        if (!this.inBounds(tx, ty)) continue;
        const c = src.pixels[y * src.width + x]!;
        if (skipTransparent && c === TRANSPARENT) continue;
        this.pixels[ty * this.width + tx] = c;
      }
    }
    return this;
  }

  /** Copy a sub-rectangle (flipX / flipY optional) into a new canvas. */
  crop(x: number, y: number, w: number, h: number, flipX = false, flipY = false): PixelCanvas {
    const out = new PixelCanvas(w, h);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const sx = x + (flipX ? w - 1 - xx : xx);
        const sy = y + (flipY ? h - 1 - yy : yy);
        out.pixels[yy * w + xx] = this.get(sx, sy);
      }
    }
    return out;
  }

  /** Replace palette index `from` with `to` everywhere (0 returns unchanged). */
  replace(from: number, to: number): this {
    for (let i = 0; i < this.pixels.length; i++) if (this.pixels[i] === from) this.pixels[i] = to;
    return this;
  }

  /** Collect the set of palette indices used. */
  usedColors(): Set<number> {
    const s = new Set<number>();
    for (const c of this.pixels) if (c >= 0) s.add(c);
    return s;
  }

  /** Convert to RGBA using the master palette (transparent pixels get alpha 0). */
  toRgba(): Uint8Array {
    const out = new Uint8Array(this.width * this.height * 4);
    for (let i = 0; i < this.pixels.length; i++) {
      const c = this.pixels[i]!;
      if (c < 0) continue;
      out[i * 4] = PALETTE_RGB[c * 3]!;
      out[i * 4 + 1] = PALETTE_RGB[c * 3 + 1]!;
      out[i * 4 + 2] = PALETTE_RGB[c * 3 + 2]!;
      out[i * 4 + 3] = 255;
    }
    return out;
  }

  /** Validate that all opaque pixels are valid palette indices. */
  validate(): { ok: boolean; errors: string[] } {
    const errors: string[] = [];
    for (let i = 0; i < this.pixels.length; i++) {
      const c = this.pixels[i]!;
      if (c < 0) continue;
      if (c >= PALETTE_SIZE) {
        const x = i % this.width;
        const y = Math.floor(i / this.width);
        errors.push(`invalid palette index ${c} at (${x},${y})`);
        if (errors.length > 20) break;
      }
    }
    return { ok: errors.length === 0, errors };
  }

  toPngBytes(): Uint8Array {
    const v = this.validate();
    if (!v.ok) throw new Error(`PixelCanvas contains invalid colours: ${v.errors.join("; ")}`);
    return encodePng(this.width, this.height, this.toRgba());
  }

  savePng(path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, this.toPngBytes());
  }

  /** Load a PNG and convert RGB pixels to palette indices (alpha < 128 => transparent). */
  static loadPng(path: string): PixelCanvas {
    const img = decodePng(new Uint8Array(readFileSync(path)));
    const c = new PixelCanvas(img.width, img.height, TRANSPARENT);
    for (let i = 0; i < img.width * img.height; i++) {
      const a = img.data[i * 4 + 3]!;
      if (a < 128) continue;
      const idx = rgbToPaletteIndex(img.data[i * 4]!, img.data[i * 4 + 1]!, img.data[i * 4 + 2]!);
      if (idx < 0) {
        const x = i % img.width;
        const y = Math.floor(i / img.width);
        throw new Error(`${path}: pixel (${x},${y}) RGB(${img.data[i * 4]},${img.data[i * 4 + 1]},${img.data[i * 4 + 2]}) is not in the master palette`);
      }
      c.pixels[i] = idx;
    }
    return c;
  }

  /** Nearest-palette quantisation of an arbitrary RGB colour (for generative helpers). */
  static nearest(r: number, g: number, b: number): number {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < 224; i++) {
      const dr = PALETTE_RGB[i * 3]! - r;
      const dg = PALETTE_RGB[i * 3 + 1]! - g;
      const db = PALETTE_RGB[i * 3 + 2]! - b;
      const d = dr * dr * 2 + dg * dg * 3 + db * db;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }
}

/** Create a scaled-up copy (nearest neighbour), optionally on a background colour. */
export function scaleCanvas(src: PixelCanvas, scale: number, bg = TRANSPARENT): PixelCanvas {
  const out = new PixelCanvas(src.width * scale, src.height * scale, bg);
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const c = src.pixels[y * src.width + x]!;
      if (c === TRANSPARENT && bg === TRANSPARENT) continue;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) out.pixels[(y * scale + sy) * out.width + (x * scale + sx)] = c;
      }
    }
  }
  return out;
}

export { PALETTE_RGBA };
