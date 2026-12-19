/**
 * contact-sheet.ts — renders review previews of all manifest art assets.
 *
 *   node tools/art/contact-sheet.ts            # writes all sheets into tools/art/preview/
 *   node tools/art/contact-sheet.ts out.png    # writes a single overview sheet to out.png
 *
 * Preview files are work products (not palette-constrained). Assets are drawn
 * scaled 3x (nearest neighbour) on dark backgrounds with labels.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { encodePng } from "./lib/png.ts";
import { decodePngFixed as decodePng } from "./lib/png-read.ts";
import { PALETTE_RGB, rgbToPaletteIndex } from "../../src/engine/video/palette.ts";
import { FONT_GLYPHS } from "./lib/font-data.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const ART_DIR = join(ROOT, "assets", "art");
const PREVIEW_DIR = join(import.meta.dirname, "preview");

interface GridEntry {
  file: string;
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  worldW?: number;
  worldH?: number;
  anims?: Record<string, { frames: number[]; fps?: number; loop?: boolean }>;
}
interface Manifest {
  textures: Record<string, { file: string; w?: number; h?: number }>;
  sprites: Record<string, GridEntry>;
  ui: Record<string, GridEntry & { firstChar?: number }>;
}

interface Decoded {
  w: number;
  h: number;
  data: Uint8Array; // RGBA
}

const manifest = JSON.parse(readFileSync(join(ART_DIR, "manifest.json"), "utf8")) as Manifest;

function loadAsset(file: string): Decoded | null {
  const p = join(ART_DIR, file);
  if (!existsSync(p)) return null;
  const img = decodePng(new Uint8Array(readFileSync(p)));
  return { w: img.width, h: img.height, data: img.data };
}

const BG = [22, 24, 31] as const;
const PANEL_A = [30, 33, 43] as const;
const PANEL_B = [36, 40, 52] as const;
const LABEL = [196, 202, 216] as const;
const HEAD = [244, 214, 130] as const;
const WARN = [255, 110, 110] as const;

class Sheet {
  w: number;
  h: number;
  data: Uint8Array;

  constructor(w: number, h: number, bg: readonly [number, number, number] = BG) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      this.data[i * 4] = bg[0];
      this.data[i * 4 + 1] = bg[1];
      this.data[i * 4 + 2] = bg[2];
      this.data[i * 4 + 3] = 255;
    }
  }

  px(x: number, y: number, c: readonly [number, number, number]): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = 255;
  }

  rect(x: number, y: number, w: number, h: number, c: readonly [number, number, number]): void {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.px(xx, yy, c);
  }

  /** Checker panel to visualise transparency. */
  checker(x: number, y: number, w: number, h: number, size = 8): void {
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const on = (Math.floor(xx / size) + Math.floor(yy / size)) & 1;
        this.px(x + xx, y + yy, on ? PANEL_A : PANEL_B);
      }
    }
  }

  text(x: number, y: number, s: string, c: readonly [number, number, number] = LABEL, scale = 1): void {
    let cx = x;
    for (const ch of s) {
      const g = FONT_GLYPHS[ch] ?? FONT_GLYPHS["?"]!;
      for (let ry = 0; ry < g.length; ry++) {
        const row = g[ry]!;
        for (let rx = 0; rx < row.length; rx++) {
          if (row[rx] !== "#") continue;
          for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) this.px(cx + rx * scale + sx, y + ry * scale + sy, c);
        }
      }
      cx += 6 * scale;
    }
  }

  /** Blit RGBA image scaled by integer factor. */
  blit(img: Decoded, dx: number, dy: number, scale = 1, srcX = 0, srcY = 0, srcW = img.w, srcH = img.h): void {
    for (let y = 0; y < srcH; y++) {
      for (let x = 0; x < srcW; x++) {
        const sx = srcX + x;
        const sy = srcY + y;
        if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) continue;
        const i = (sy * img.w + sx) * 4;
        if (img.data[i + 3] === 0) continue;
        const r = img.data[i]!;
        const g = img.data[i + 1]!;
        const b = img.data[i + 2]!;
        for (let yy = 0; yy < scale; yy++) {
          for (let xx = 0; xx < scale; xx++) this.px(dx + x * scale + xx, dy + y * scale + yy, [r, g, b]);
        }
      }
    }
  }

  save(path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, encodePng(this.w, this.h, this.data));
    console.log("  preview -> " + path);
  }
}

// ---------------------------------------------------------------------------
// Texture helpers
// ---------------------------------------------------------------------------

function texTile(img: Decoded, tx: number, ty: number, outW: number, outH: number): Decoded {
  const data = new Uint8Array(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const sx = ((x % img.w) + img.w) % img.w;
      const sy = ((y % img.h) + img.h) % img.h;
      const si = (sy * img.w + sx) * 4;
      const di = (y * outW + x) * 4;
      data[di] = img.data[si]!;
      data[di + 1] = img.data[si + 1]!;
      data[di + 2] = img.data[si + 2]!;
      data[di + 3] = 255;
    }
  }
  return { w: outW, h: outH, data };
}

function renderTextures(scale: number, tiled: boolean, only?: string[]): Sheet {
  const entries = Object.entries(manifest.textures).filter(([k]) => !only || only.includes(k));
  const cell = tiled ? 128 : 64;
  const sc = tiled ? 2 : scale;
  const pad = 10;
  const labelH = 14;
  const cols = tiled ? 5 : 6;
  const rowsN = Math.ceil(entries.length / cols);
  const cw = cell * sc + pad;
  const ch = cell * sc + labelH + pad;
  const sheet = new Sheet(pad + cols * cw, pad + rowsN * ch);
  entries.forEach(([key, t], i) => {
    const cx = pad + (i % cols) * cw;
    const cy = pad + Math.floor(i / cols) * ch;
    sheet.text(cx, cy, key, HEAD, 1);
    const img = loadAsset(t.file);
    if (!img) {
      sheet.rect(cx, cy + 12, cell * sc, cell * sc, [70, 20, 20]);
      sheet.text(cx + 4, cy + 20, "MISSING", WARN, 1);
      return;
    }
    const draw = tiled ? texTile(img, 0, 0, 128, 128) : img;
    sheet.blit(draw, cx, cy + 12, sc);
  });
  return sheet;
}

function renderGridAssets(
  entries: Array<[string, GridEntry]>,
  scale: number,
  cols: number,
  labelName: (k: string, g: GridEntry) => string = (k) => k,
): Sheet {
  const pad = 12;
  const labelH = 14;
  const cells: Array<{ key: string; img: Decoded | null; w: number; h: number; g: GridEntry }> = entries.map(([key, g]) => {
    const img = loadAsset(g.file);
    return { key, img, w: g.fw * g.cols, h: g.fh * g.rows, g };
  });
  // simple flow layout with row wrapping
  const maxW = 1500;
  let x = pad;
  let y = pad;
  let rowH = 0;
  const place: Array<{ x: number; y: number; c: (typeof cells)[number] }> = [];
  for (const c of cells) {
    const w = Math.max(c.w * scale, 70);
    const h = c.h * scale + labelH + 6;
    if (x + w + pad > maxW && x > pad) {
      x = pad;
      y += rowH + pad;
      rowH = 0;
    }
    place.push({ x, y, c });
    x += w + pad;
    rowH = Math.max(rowH, h);
  }
  const sheetH = y + rowH + pad;
  const sheet = new Sheet(maxW, sheetH);
  for (const { x: px, y: py, c } of place) {
    sheet.text(px, py, labelName(c.key, c.g), HEAD, 1);
    const oy = py + labelH;
    sheet.checker(px, oy, c.w * scale, c.h * scale, 8);
    if (!c.img) {
      sheet.text(px + 4, oy + 4, "MISSING", WARN, 1);
      continue;
    }
    sheet.blit(c.img, px, oy, scale);
  }
  return sheet;
}

function renderEnemy(name: string, g: GridEntry, scale: number): Sheet {
  const img = loadAsset(g.file);
  const pad = 16;
  const labelH = 14;
  const rowLabelW = 86;
  const colLabelH = 14;
  const totalW = rowLabelW + g.fw * g.cols * scale + pad;
  const totalH = pad + labelH + colLabelH + g.fh * g.rows * scale + pad;
  const sheet = new Sheet(totalW, totalH);
  sheet.text(pad, 4, `${name}  ${g.fw}x${g.fh}  ${g.cols} cols x ${g.rows} rows  (x${scale})`, HEAD, 1);
  const ox = rowLabelW;
  const oy = pad + labelH + colLabelH;
  // anim legend line
  let legend = "";
  if (g.anims) {
    for (const [an, a] of Object.entries(g.anims)) legend += `${an}:${a.frames[0]}-${a.frames[a.frames.length - 1]} `;
  }
  sheet.text(pad, pad + labelH - 1, legend, LABEL, 1);
  // column labels
  for (let cIdx = 0; cIdx < g.cols; cIdx++) {
    sheet.text(ox + cIdx * g.fw * scale + 2, pad + labelH, String(cIdx), LABEL, 1);
  }
  const rowNames = ["0 front", "1 front-L", "2 left", "3 back-L", "4 back", "5 back-R", "6 right", "7 front-R"];
  for (let r = 0; r < g.rows; r++) {
    const ry = oy + r * g.fh * scale;
    sheet.text(4, ry + 4, rowNames[r] ?? `row ${r}`, LABEL, 1);
    sheet.checker(ox, ry, g.fw * g.cols * scale, g.fh * scale, 8);
    // frame separators (thin dark lines)
    if (img) sheet.blit(img, ox, ry, scale, 0, r * g.fh, g.fw * g.cols, g.fh);
  }
  return sheet;
}

// ---------------------------------------------------------------------------
// UI composites
// ---------------------------------------------------------------------------

function drawFontChar(target: Sheet, x: number, y: number, ch: string, scale: number, color: readonly [number, number, number]): void {
  const g = FONT_GLYPHS[ch] ?? FONT_GLYPHS["?"]!;
  for (let ry = 0; ry < g.length; ry++) {
    const row = g[ry]!;
    for (let rx = 0; rx < row.length; rx++) {
      if (row[rx] !== "#") continue;
      target.rect(x + rx * scale, y + ry * scale, scale, scale, color);
    }
  }
}

/** Composite the HUD bar with face + sample text using font_main if present. */
function buildHudComposite(): { sheet: Sheet; scale: number } | null {
  const bar = loadAsset(manifest.ui.hud_bar!.file);
  if (!bar) return null;
  const scale = 3;
  const base = new Sheet(320, 32);
  // copy bar RGBA
  for (let i = 0; i < 320 * 32; i++) {
    base.data[i * 4] = bar.data[i * 4]!;
    base.data[i * 4 + 1] = bar.data[i * 4 + 1]!;
    base.data[i * 4 + 2] = bar.data[i * 4 + 2]!;
    base.data[i * 4 + 3] = 255;
  }
  const face = loadAsset(manifest.ui.hud_face!.file);
  if (face) {
    // face frame inset x 2..27, y 2..30 → draw frame 0 at (3, 2)
    for (let y = 0; y < 29; y++) for (let x = 0; x < 24; x++) {
      const si = (y * face.w + x) * 4;
      if (face.data[si + 3] === 0) continue;
      const di = ((y + 2) * 320 + (x + 3)) * 4;
      base.data[di] = face.data[si]!;
      base.data[di + 1] = face.data[si + 1]!;
      base.data[di + 2] = face.data[si + 2]!;
    }
  }
  const font = loadAsset(manifest.ui.font_main!.file);
  const put = (x: number, y: number, s: string, color: readonly [number, number, number]): void => {
    if (font) {
      for (const ch of s) {
        const gi = ch.charCodeAt(0) - 32;
        for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
          const si = (gy * font.w + gi * 8 + gx) * 4;
          // font_main is drawn in index 14 → rgb (212,212,214)
          if (font.data[si + 3] === 0) continue;
          const di = ((y + gy) * 320 + (x + gx)) * 4;
          base.data[di] = color[0];
          base.data[di + 1] = color[1];
          base.data[di + 2] = color[2];
        }
        x += 8;
      }
    } else {
      for (const ch of s) {
        drawFontChar(base, x, y, ch, 1, color);
        x += 6;
      }
    }
  };
  put(33, 6, "HP 100%", [222, 222, 224]);
  put(97, 6, "AR 75%", [222, 222, 224]);
  put(151, 6, "MP 50", [130, 172, 226]);
  put(209, 4, "KEYS:", [214, 214, 216]);
  put(259, 6, "SWORD", [232, 216, 102]);
  put(33, 18, "LV 1", [150, 150, 156]);
  put(97, 18, "CHAIN", [150, 150, 156]);
  put(151, 18, "FIRE", [96, 130, 190]);
  put(259, 18, "AMMO 24", [170, 170, 176]);
  // key icons inside the KEYS well
  const kg = loadAsset(manifest.ui.hud_key_gold!.file);
  const ki = loadAsset(manifest.ui.hud_key_iron!.file);
  const blitSmall = (img: Decoded | null, dx: number, dy: number): void => {
    if (!img) return;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const si = (y * img.w + x) * 4;
      if (img.data[si + 3] === 0) continue;
      const di = ((y + dy) * 320 + (x + dx)) * 4;
      base.data[di] = img.data[si]!;
      base.data[di + 1] = img.data[si + 1]!;
      base.data[di + 2] = img.data[si + 2]!;
    }
  };
  blitSmall(kg, 212, 12);
  blitSmall(ki, 230, 12);
  const s = new Sheet(320 * scale + 32, 32 * scale + 56);
  s.text(12, 6, "hud_bar + hud_face + font_main (composite, x3)", HEAD, 1);
  s.checker(16, 24, 320 * scale, 32 * scale, 16);
  s.blit({ w: 320, h: 32, data: base.data }, 16, 24, scale);
  return { sheet: s, scale };
}

function renderUi(): Array<{ name: string; sheet: Sheet }> {
  const out: Array<{ name: string; sheet: Sheet }> = [];
  const pad = 12;
  // title_bg @2x
  {
    const bg = loadAsset(manifest.ui.title_bg!.file);
    const logo = loadAsset(manifest.ui.title_logo!.file);
    const s = new Sheet(320 * 2 + 24, 200 * 2 + 34);
    s.text(12, 6, "title_bg (x2)", HEAD, 1);
    if (bg) s.blit(bg, 12, 24, 2);
    else s.text(20, 30, "title_bg MISSING", WARN, 2);
    out.push({ name: "ui_title_bg.png", sheet: s });
    // composite
    const s2 = new Sheet(320 * 2 + 24, 200 * 2 + 34);
    s2.text(12, 6, "title composite: title_bg + title_logo at y=18 (x2)", HEAD, 1);
    if (bg) {
      s2.blit(bg, 12, 24, 2);
      if (logo) s2.blit(logo, 12, 24 + 18 * 2, 2);
    } else s2.text(20, 30, "title_bg MISSING", WARN, 2);
    out.push({ name: "ui_title_composite.png", sheet: s2 });
    // logo alone @2x on checker
    const s3 = new Sheet(320 * 2 + 24, 64 * 2 + 34);
    s3.text(12, 6, "title_logo alone (x2)", HEAD, 1);
    s3.checker(12, 24, 320 * 2, 64 * 2, 16);
    if (logo) s3.blit(logo, 12, 24, 2);
    else s3.text(20, 30, "title_logo MISSING", WARN, 2);
    out.push({ name: "ui_title_logo.png", sheet: s3 });
  }
  // HUD composite
  {
    const hud = buildHudComposite();
    if (hud) out.push({ name: "ui_hud_composite.png", sheet: hud.sheet });
    const s = new Sheet(320 * 3 + 24, 32 * 3 + 34);
    s.text(12, 6, "hud_bar alone (x3)", HEAD, 1);
    const bar = loadAsset(manifest.ui.hud_bar!.file);
    if (bar) s.blit(bar, 12, 24, 3);
    else s.text(20, 30, "hud_bar MISSING", WARN, 2);
    out.push({ name: "ui_hud_bar.png", sheet: s });
  }
  // faces + keys
  {
    const entries: Array<[string, GridEntry]> = [];
    if (manifest.ui.hud_face) entries.push(["hud_face", manifest.ui.hud_face]);
    if (manifest.ui.hud_key_gold) entries.push(["hud_key_gold", manifest.ui.hud_key_gold]);
    if (manifest.ui.hud_key_iron) entries.push(["hud_key_iron", manifest.ui.hud_key_iron]);
    out.push({ name: "ui_hud_faces_keys.png", sheet: renderGridAssets(entries, 4, 4) });
  }
  // font: 3 rows of glyphs + sample text
  {
    const font = loadAsset(manifest.ui.font_main!.file);
    const s = new Sheet(1500, 400);
    s.text(12, 8, "font_main (ASCII 32..126, palette index 14, x3) + sample", HEAD, 1);
    if (!font) {
      s.text(20, 30, "font_main MISSING", WARN, 2);
    } else {
      const scale = 3;
      const perRow = 32;
      for (let row = 0; row < 3; row++) {
        const y = 26 + row * (8 * scale + 14);
        s.checker(12, y, perRow * 8 * scale, 8 * scale, 8);
        const start = row * perRow;
        const count = Math.min(perRow, 95 - start);
        s.blit(font, 12, y, scale, start * 8, 0, count * 8, 8);
        // char codes legend
        for (let k = 0; k < count; k += 4) {
          s.text(12 + k * 8 * scale, y + 8 * scale + 2, String(32 + start + k), LABEL, 1);
        }
      }
      // sample paragraph rendered using font pixels (index 14 recoloured)
      const sy = 26 + 3 * (8 * scale + 14) + 10;
      const lines = [
        "The gate of the Ashen Crypt groans open. Cold air spills from the dark,",
        "carrying the reek of old smoke and older bones. Something stirs below.",
        "Press [E] to open.  HP: 100/100  Mana: 50/50  Gold: 1,250  \"Warden\" awaits!",
      ];
      lines.forEach((ln, li) => {
        // draw at x2 using glyph data (recoloured to warm white)
        let cx = 14;
        const y0 = sy + li * 20;
        for (const ch of ln) {
          const g = FONT_GLYPHS[ch] ?? FONT_GLYPHS["?"]!;
          for (let ry = 0; ry < g.length; ry++) {
            const r = g[ry]!;
            for (let rx = 0; rx < r.length; rx++) if (r[rx] === "#") s.rect(cx + rx * 2, y0 + ry * 2, 2, 2, [226, 220, 200]);
          }
          cx += 12;
        }
      });
    }
    out.push({ name: "ui_font.png", sheet: s });
  }
  return out;
}

function renderWeapons(): Sheet {
  const keys = ["wpn_sword", "wpn_axe", "wpn_bow", "wpn_spell_fire", "wpn_spell_heal"];
  const entries = keys.filter((k) => manifest.ui[k]).map((k) => [k, manifest.ui[k]!] as [string, GridEntry]);
  // scale 2 fits screen widths
  return renderGridAssets(
    entries,
    2,
    4,
    (k, g) => `${k} ${g.fw}x${g.fh} x${g.cols} cols`,
  );
}

function renderEnemies(): Sheet[] {
  const out: Sheet[] = [];
  for (const name of ["ghoul", "skeleton", "spider", "cultist", "warden"]) {
    const g = manifest.sprites[name];
    if (!g) continue;
    const scale = name === "warden" ? 2 : 3;
    out.push(renderEnemy(name, g, scale));
  }
  return out;
}

function renderFxItems(): Sheet {
  const skip = new Set(["ghoul", "skeleton", "spider", "cultist", "warden", "arrow", "fireball", "darkbolt", "boss_fire", "ember_burst", "heal_glow", "torch", "brazier"]);
  const keys = Object.keys(manifest.sprites).filter((k) => !skip.has(k));
  return renderGridAssets(
    keys.map((k) => [k, manifest.sprites[k]!] as [string, GridEntry]),
    4,
    5,
    (k, g) => `${k} ${g.fw}x${g.fh}${g.cols > 1 ? ` x${g.cols}` : ""}`,
  );
}

function renderFx(): Sheet {
  const keys = ["arrow", "fireball", "darkbolt", "boss_fire", "ember_burst", "heal_glow", "torch", "brazier"];
  return renderGridAssets(
    keys.filter((k) => manifest.sprites[k]).map((k) => [k, manifest.sprites[k]!] as [string, GridEntry]),
    4,
    4,
    (k, g) => `${k} ${g.fw}x${g.fh}${g.cols > 1 ? ` x${g.cols}` : ""}`,
  );
}

function renderOverview(): Sheet {
  // compact overview: textures 2x, fx/items 3x, ui 1x/2x, enemies 1x
  const pad = 16;
  const parts: Sheet[] = [];
  parts.push(renderTextures(2, false));
  parts.push(renderFxItems());
  parts.push(renderFx());
  const width = Math.max(...parts.map((p) => p.w));
  const height = parts.reduce((n, p) => n + p.h + 8, pad);
  const overview = new Sheet(width, height);
  let y = pad;
  for (const p of parts) {
    overview.blit({ w: p.w, h: p.h, data: p.data }, 0, y, 1);
    // draw border
    overview.rect(0, y - 2, width, 1, [60, 66, 84]);
    y += p.h + 8;
  }
  return overview;
}

function main(): void {
  const arg = process.argv[2];
  if (arg) {
    const outPath = resolve(process.cwd(), arg);
    const sheet = renderOverview();
    sheet.save(outPath);
    return;
  }
  console.log("Rendering contact sheets -> " + PREVIEW_DIR);
  renderTextures(3, false).save(join(PREVIEW_DIR, "textures.png"));
  renderTextures(2, true).save(join(PREVIEW_DIR, "textures_tiled.png"));
  for (const name of ["ghoul", "skeleton", "spider", "cultist", "warden"]) {
    const g = manifest.sprites[name];
    if (!g) continue;
    if (!loadAsset(g.file)) continue;
    renderEnemy(name, g, name === "warden" ? 2 : 3).save(join(PREVIEW_DIR, `enemy_${name}.png`));
  }
  renderFxItems().save(join(PREVIEW_DIR, "sprites_items.png"));
  renderFx().save(join(PREVIEW_DIR, "sprites_fx_props.png"));
  for (const u of renderUi()) u.sheet.save(join(PREVIEW_DIR, u.name));
  renderWeapons().save(join(PREVIEW_DIR, "ui_weapons.png"));
}

main();
