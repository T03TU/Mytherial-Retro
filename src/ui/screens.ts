/** Menu, intro, intermission, victory and pause screens drawn into the 320x200 framebuffer. */
import { Framebuffer, SCREEN_W, SCREEN_H } from "../engine/video/framebuffer.ts";
import { getColormap, getFlashColormap } from "../engine/video/colormap.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { ArtAtlas, UiSheet } from "../engine/video/image.ts";
import { animFrame } from "../engine/video/image.ts";
import { drawText, drawWrapped, wrapText, COL, textWidth } from "../engine/video/text.ts";
import type { M1Text } from "../game/m1text.ts";
import type { GameRuntime } from "../game/runtime.ts";
import type { Settings } from "../engine/save/save.ts";

export const PANEL_BG = pal(RAMP.GREY, 2);
export const PANEL_EDGE = pal(RAMP.GREY, 7);
export const PANEL_EDGE_HI = pal(RAMP.GREY, 9);
export const SELECT_BG = pal(RAMP.NAVY, 3);
export const SELECT_EDGE = pal(RAMP.GOLD, 8);

/** Darken the whole framebuffer through the crypt mood colormap (keeps pixels palette-exact). */
export function darkenScreen(fb: Framebuffer, level: number): void {
  fb.applyColormap(getColormap("crypt"), level);
}

/** Draw a central dark menu panel. Returns its rect. */
export function drawPanel(fb: Framebuffer, x: number, y: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  fb.fillRect(x + 1, y + 1, w, h, pal(RAMP.GREY, 0));
  fb.fillRect(x, y, w, h, PANEL_BG);
  fb.outlineRect(x, y, w, h, PANEL_EDGE);
  fb.fillRect(x + 1, y + 1, w - 2, 1, PANEL_EDGE_HI);
  fb.fillRect(x + 1, y + 1, 1, h - 2, PANEL_EDGE_HI);
  return { x, y, w, h };
}

export interface MenuItem {
  label: string;
  /** Optional right-side value text (settings). */
  value?: string;
}

/** Draw a vertical menu inside a panel; returns y coordinate of each item row. */
export function drawMenuList(fb: Framebuffer, font: UiSheet, items: MenuItem[], index: number, cx: number, top: number, lineHeight = 14, panelW = 200): void {
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    const y = top + i * lineHeight;
    const selected = i === index;
    if (selected) {
      const px = cx - Math.floor(panelW / 2);
      fb.fillRect(px, y - 3, panelW, 12, SELECT_BG);
      fb.fillRect(px, y - 3, panelW, 1, SELECT_EDGE);
      fb.fillRect(px, y + 8, panelW, 1, SELECT_EDGE);
    }
    const color = selected ? COL.goldBright : COL.light;
    if (it.value !== undefined) {
      drawText(fb, font, it.label, cx - Math.floor(panelW / 2) + 10, y, { color });
      drawText(fb, font, it.value, cx + Math.floor(panelW / 2) - 10, y, { color: selected ? COL.white : COL.gold, align: "right" });
    } else {
      drawText(fb, font, it.label, cx, y, { color, align: "center" });
    }
  }
}

export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec < 10 ? "0" : ""}${sec}`;
}

/** Paginate paragraphs into pages of wrapped lines. */
export function paginate(font: UiSheet, paragraphs: string[], maxWidth: number, maxLines: number): string[][] {
  const allLines: string[] = [];
  for (let p = 0; p < paragraphs.length; p++) {
    if (p > 0) allLines.push("");
    for (const line of wrapText(font, paragraphs[p]!, maxWidth)) allLines.push(line);
  }
  const pages: string[][] = [];
  let cur: string[] = [];
  for (const line of allLines) {
    if (cur.length >= maxLines) {
      // Avoid starting a page with a blank line.
      if (line === "") {
        pages.push(cur);
        cur = [];
        continue;
      }
      pages.push(cur);
      cur = [];
    }
    cur.push(line);
  }
  if (cur.length > 0) pages.push(cur);
  return pages.length > 0 ? pages : [[""]];
}

// ---------------------------------------------------------------------------
// Title
// ---------------------------------------------------------------------------

export interface TitleItem {
  id: string;
  label: string;
}

export function drawTitleScreen(fb: Framebuffer, atlas: ArtAtlas, font: UiSheet, items: TitleItem[], index: number, time: number, tip: string): void {
  const bg = atlas.ui.get("title_bg");
  if (bg) fb.blitUi(bg, 0, 0, 0, 0);
  else fb.clear(pal(RAMP.NAVY, 1));
  const logo = atlas.ui.get("title_logo");
  if (logo) {
    // Gentle ember flicker shimmer on the logo: alternate between two colormap levels every few frames? Keep crisp.
    fb.blitUi(logo, 0, 0, 0, 16);
  } else {
    drawText(fb, font, "MYTHERIAL", 160, 34, { color: COL.goldBright, align: "center", scale: 2, shadow: 0 });
  }

  // Menu panel in the lower third.
  const px = 82;
  const py = 116;
  const pw = 156;
  const ph = 14 + items.length * 14 + 10;
  drawPanel(fb, px, py, pw, ph);
  for (let i = 0; i < items.length; i++) {
    const y = py + 10 + i * 14;
    const selected = i === index;
    if (selected) {
      fb.fillRect(px + 4, y - 3, pw - 8, 12, SELECT_BG);
      fb.fillRect(px + 4, y - 3, pw - 8, 1, SELECT_EDGE);
      fb.fillRect(px + 4, y + 8, pw - 8, 1, SELECT_EDGE);
      // Animated marker.
      const pulse = Math.floor(time * 4) % 2 === 0 ? 0 : 1;
      drawText(fb, font, ">", px + 10 + pulse, y, { color: COL.goldBright });
      drawText(fb, font, "<", px + pw - 18 - pulse, y, { color: COL.goldBright });
    }
    drawText(fb, font, items[i]!.label, 160, y, { color: selected ? COL.white : COL.sand, align: "center" });
  }
  // Footer tip (wrapped to at most two lines so long tips never clip).
  const tipLines = wrapText(font, tip, SCREEN_W - 24).slice(0, 2);
  if (tipLines.length <= 1) {
    drawText(fb, font, tipLines[0] ?? "", 160, 190, { color: COL.grey, align: "center", shadow: 0 });
  } else {
    drawText(fb, font, tipLines[0]!, 160, 182, { color: COL.grey, align: "center", shadow: 0 });
    drawText(fb, font, tipLines[1]!, 160, 191, { color: COL.grey, align: "center", shadow: 0 });
  }
}

// ---------------------------------------------------------------------------
// Generic text page (intro / victory)
// ---------------------------------------------------------------------------

export function drawStoryPage(
  fb: Framebuffer,
  atlas: ArtAtlas,
  font: UiSheet,
  heading: string,
  subheading: string,
  lines: string[],
  prompt: string,
  pageLabel: string,
): void {
  const bg = atlas.ui.get("title_bg");
  if (bg) {
    fb.blitUi(bg, 0, 0, 0, 0);
    darkenScreen(fb, 18);
  } else {
    fb.clear(pal(RAMP.NAVY, 1));
  }
  // Header band.
  fb.fillRect(0, 0, SCREEN_W, 26, pal(RAMP.GREY, 1));
  fb.fillRect(0, 26, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, heading, 160, 6, { color: COL.goldBright, align: "center" });
  drawText(fb, font, subheading, 160, 15, { color: COL.sand, align: "center" });

  let y = 40;
  const lineH = 10;
  for (const line of lines) {
    if (line.length > 0) drawText(fb, font, line, 160, y, { color: COL.white, align: "center" });
    y += lineH;
  }
  // Footer band.
  fb.fillRect(0, SCREEN_H - 20, SCREEN_W, 20, pal(RAMP.GREY, 1));
  fb.fillRect(0, SCREEN_H - 21, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, prompt, 8, SCREEN_H - 14, { color: COL.gold });
  drawText(fb, font, pageLabel, SCREEN_W - 8, SCREEN_H - 14, { color: COL.grey, align: "right" });
}

// ---------------------------------------------------------------------------
// Help / controls
// ---------------------------------------------------------------------------

const HELP_LINES: Array<[string, string]> = [
  ["W A S D", "Move / strafe"],
  ["MOUSE", "Look (click game to capture)"],
  ["ARROWS / Q R", "Turn left / right"],
  ["SHIFT", "Run (fast!)   ALT: walk"],
  ["SPACE", "Jump"],
  ["C / CTRL", "Crouch"],
  ["LMB or CTRL?", ""],
];

export function drawHelpScreen(fb: Framebuffer, atlas: ArtAtlas, font: UiSheet, page: number): void {
  fb.clear(pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 22, pal(RAMP.GREY, 2));
  fb.fillRect(0, 22, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, page === 0 ? "HOW TO PLAY" : "SURVIVAL GUIDE", 160, 7, { color: COL.goldBright, align: "center" });

  // Rows are kept within 24 characters so the description column never clips the screen edge.
  const rows: Array<[string, string]> =
    page === 0
      ? [
          ["W A S D", "Walk and strafe"],
          ["MOUSE", "Look (click to capture)"],
          ["ARROWS / Q R", "Turn without a mouse"],
          ["SHIFT", "Run (Alt: slow walk)"],
          ["SPACE", "Jump"],
          ["C / CTRL", "Crouch"],
          ["LEFT CLICK", "Attack with weapon"],
          ["E or F", "Talk, read, use, travel"],
          ["1 2 3 4 5", "Sword Axe Bow Ember Heal"],
          ["TAB", "Journal, map and quests"],
          ["F5 / F9", "Quick-save / load"],
          ["ESC", "Pause menu"],
        ]
      : [
          ["THE TRUCE", "Find out who ambushed the convoy"],
          ["EVIDENCE", "Talk, track and inspect clues"],
          ["TIME", "The border escalates if you wait"],
          ["SECOND SPARK", "Your choices shape the next crisis"],
          ["TRADE", "Buy supplies, sell loot"],
          ["TRAIN", "Pay NPCs to raise your skills"],
          ["EMBER BOLT", "Hidden in the Old Barrow"],
          ["HEAL SPELL", "Restores health for mana"],
          ["OUTCOMES", "Five fates; choices have costs"],
          ["SAVE OFTEN", "F5 before a big decision"],
        ];
  let y = 32;
  for (const [key, desc] of rows) {
    drawText(fb, font, key, 12, y, { color: COL.gold });
    drawText(fb, font, desc, 112, y, { color: COL.light });
    y += 12;
  }
  fb.fillRect(0, SCREEN_H - 18, SCREEN_W, 18, pal(RAMP.GREY, 2));
  drawText(fb, font, page === 0 ? "ENTER: next page    ESC: back" : "ENTER / ESC: back", 160, SCREEN_H - 12, { color: COL.grey, align: "center" });
}

export function helpPageCount(): number {
  return 2;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function settingsItems(s: Settings): MenuItem[] {
  return [
    { label: "Mouse Sensitivity", value: `${Math.round(s.mouseSensitivity * 100)}` },
    { label: "SFX Volume", value: `${Math.round(s.sfxVolume * 100)}%` },
    { label: "Music Volume", value: `${Math.round(s.musicVolume * 100)}%` },
    { label: "Show FPS", value: s.showFps ? "ON" : "OFF" },
    { label: "Text Outline", value: s.textContrast ? "ON" : "OFF" },
    { label: "Back", value: "" },
  ];
}

export function drawSettingsScreen(fb: Framebuffer, font: UiSheet, s: Settings, index: number): void {
  fb.clear(pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 22, pal(RAMP.GREY, 2));
  fb.fillRect(0, 22, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, "SETTINGS", 160, 7, { color: COL.goldBright, align: "center" });
  const panel = drawPanel(fb, 34, 40, 252, 120);
  const items = settingsItems(s);
  drawMenuList(fb, font, items, index, panel.x + panel.w / 2, panel.y + 12, 17, panel.w - 16);
  const help =
    index === 0
      ? "LEFT / RIGHT: adjust mouse sensitivity."
      : index === 1
        ? "LEFT / RIGHT: adjust sound effect volume."
        : index === 2
          ? "LEFT / RIGHT: adjust music volume."
          : index === 3
            ? "LEFT / RIGHT / ENTER: toggle the FPS counter."
            : index === 4
              ? "LEFT / RIGHT / ENTER: toggle high-contrast text outline."
              : "ENTER or ESC: return to the previous menu.";
  drawWrapped(fb, font, help, 40, 166, 240, 10, { color: COL.light });
  drawText(fb, font, "UP/DOWN select    LEFT/RIGHT adjust", 160, 190, { color: COL.grey, align: "center" });
}

// ---------------------------------------------------------------------------
// Pause / death menus (drawn over darkened game view)
// ---------------------------------------------------------------------------

export function drawPauseScreen(fb: Framebuffer, font: UiSheet, items: MenuItem[], index: number, subtitle: string): void {
  darkenScreen(fb, 14);
  const px = 60;
  const py = 38;
  const pw = 200;
  const ph = 52 + items.length * 14;
  drawPanel(fb, px, py, pw, ph);
  drawText(fb, font, "PAUSED", 160, py + 8, { color: COL.goldBright, align: "center" });
  drawText(fb, font, subtitle, 160, py + 20, { color: COL.grey, align: "center" });
  fb.fillRect(px + 16, py + 31, pw - 32, 1, pal(RAMP.GREY, 5));
  drawMenuList(fb, font, items, index, 160, py + 42, 14, pw - 16);
}

export function drawDeadScreen(fb: Framebuffer, font: UiSheet, text: M1Text, items: MenuItem[], index: number): void {
  darkenScreen(fb, 20);
  fb.applyFlash(getFlashColormap("red30"), 0, 0, SCREEN_W, 168);
  fb.fillRect(0, 0, SCREEN_W, 168, pal(RAMP.RED, 1));
  fb.applyColormap(getColormap("crypt"), 16, 0, 0, SCREEN_W, 168);
  // Lay out dynamically so the defeat prose never collides with the menu, however it wraps.
  const pw = 224;
  const px = Math.round((SCREEN_W - pw) / 2);
  const lines = wrapText(font, text.defeat[0] ?? "The dark closes over you.", pw - 32);
  const menuTop = 30 + lines.length * 10 + 8;
  const ph = menuTop + items.length * 14 + 10;
  const py = Math.max(8, Math.round((168 - ph) / 2));
  drawPanel(fb, px, py, pw, ph);
  drawText(fb, font, "YOU HAVE FALLEN", 160, py + 8, { color: COL.redBright, align: "center" });
  fb.fillRect(px + 16, py + 20, pw - 32, 1, pal(RAMP.GREY, 5));
  lines.forEach((line, i) => drawText(fb, font, line, 160, py + 30 + i * 10, { color: COL.light, align: "center" }));
  drawMenuList(fb, font, items, index, 160, py + menuTop, 14, pw - 16);
}

// ---------------------------------------------------------------------------
// Intermission (results) + victory
// ---------------------------------------------------------------------------

export function drawIntermissionScreen(fb: Framebuffer, atlas: ArtAtlas, font: UiSheet, text: M1Text, rt: GameRuntime, time: number): void {
  const bg = atlas.ui.get("title_bg");
  if (bg) {
    fb.blitUi(bg, 0, 0, 0, 0);
    darkenScreen(fb, 17);
  } else {
    fb.clear(pal(RAMP.NAVY, 1));
  }
  drawText(fb, font, text.levelName.toUpperCase(), 160, 10, { color: COL.goldBright, align: "center" });
  drawText(fb, font, "LEVEL COMPLETE", 160, 21, { color: COL.white, align: "center" });
  const panel = drawPanel(fb, 44, 36, 232, 126);
  drawWrapped(fb, font, text.intermission, 160, panel.y + 9, 204, 10, { color: COL.sand, align: "center" });

  const rows: Array<[string, string]> = [
    ["KILLS", `${rt.stats.kills} / ${rt.stats.totalEnemies}  (${rt.killsPercent()}%)`],
    ["ITEMS", `${rt.stats.items} / ${rt.stats.totalItems}  (${rt.itemsPercent()}%)`],
    ["SECRETS", `${rt.stats.secrets} / ${rt.stats.totalSecrets}  (${rt.secretsPercent()}%)`],
    ["TIME", `${formatTime(rt.stats.timeSeconds)}   (par ${formatTime(rt.stats.par)})`],
    ["GOLD", `${rt.stats.gold}`],
  ];
  let y = panel.y + 42;
  for (const [k, v] of rows) {
    drawText(fb, font, k, panel.x + 24, y, { color: COL.grey });
    drawText(fb, font, v, panel.x + panel.w - 24, y, { color: COL.white, align: "right" });
    y += 13;
  }
  const pulse = Math.sin(time * 5) > -0.3;
  if (pulse) drawText(fb, font, "PRESS ENTER TO CONTINUE", 160, 174, { color: COL.gold, align: "center" });
}

export function drawVictoryPage(fb: Framebuffer, atlas: ArtAtlas, font: UiSheet, text: M1Text, lines: string[], pageLabel: string): void {
  drawStoryPage(fb, atlas, font, "VICTORY", text.subtitle, lines, "ENTER: finish", pageLabel);
  // Small celebratory footer note.
  drawText(fb, font, "The road to Greyford lies open.", 160, 168, { color: COL.goldDim, align: "center" });
}

export function drawIntroPage(fb: Framebuffer, atlas: ArtAtlas, font: UiSheet, text: M1Text, lines: string[], pageLabel: string): void {
  drawStoryPage(fb, atlas, font, text.subtitle, "Greyford Marches, Western Kingdom", lines, "ENTER: continue    ESC: skip", pageLabel);
}

export { textWidth, animFrame };
