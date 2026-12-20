/**
 * gen-font.ts — writes assets/art/ui/font_main.png (760x8: 95 glyphs ASCII 32..126, 8x8 cells).
 * Glyph pixels use palette index 14 (GREY ramp shade 14) only; engine recolours per draw call.
 * Run: node tools/art/gen-font.ts
 */
import { join } from "node:path";
import { PixelCanvas } from "./lib/pixel.ts";
import { FONT_CHARS, glyphRows } from "./lib/font-data.ts";

const OUT = join(import.meta.dirname, "..", "..", "assets", "art", "ui", "font_main.png");
const GLYPH_COLOR = 14; // GREY shade 14
/** Synthetic bold: extend every lit pixel one column to the right inside the 8px cell. */
const BOLD = true;

const cv = new PixelCanvas(8 * 95, 8, -1);
FONT_CHARS.forEach((ch, idx) => {
  const rows = glyphRows(ch);
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]!;
    if (row.length > 8) throw new Error(`glyph '${ch}' row ${y} wider than 8px`);
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "#") {
        cv.set(idx * 8 + x, y, GLYPH_COLOR);
        if (BOLD && x + 1 < 8) cv.set(idx * 8 + x + 1, y, GLYPH_COLOR);
      }
    }
  }
});
cv.savePng(OUT);
console.log(`  ui/font_main.png (${cv.width}x${cv.height}, ${FONT_CHARS.length} glyphs)`);
