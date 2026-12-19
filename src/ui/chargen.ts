/**
 * Character creation screen: name, origin, background, appearance and lead.
 * Renders into the 320x200 framebuffer using font_main only.
 */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, wrapText, COL } from "../engine/video/text.ts";
import type { Input } from "../engine/input/input.ts";
import type { ChargenContent, WorldContent } from "../sim/content.ts";
import type { CharacterOptions } from "../sim/character.ts";
import { SKILL_INFO } from "../sim/skills.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";

export type AppearanceKey = "gender" | "face" | "hair" | "skin" | "build";

const APPEARANCE_ROWS: Array<{ key: AppearanceKey; list: keyof ChargenContent["appearance"]; label: string }> = [
  { key: "gender", list: "genders", label: "GENDER" },
  { key: "face", list: "faces", label: "FACE" },
  { key: "hair", list: "hairs", label: "HAIR" },
  { key: "skin", list: "skins", label: "SKIN" },
  { key: "build", list: "builds", label: "BUILD" },
];

export const CHARGEN_ROWS = 10; // name, origin, background, 5 appearance, start, back
const ROW_NAME = 0;
const ROW_ORIGIN = 1;
const ROW_BACKGROUND = 2;
const ROW_APPEARANCE = 3;
const ROW_START = 8;
const ROW_BACK = 9;
const MAX_NAME = 16;

export interface ChargenState {
  name: string;
  originIndex: number;
  backgroundIndex: number;
  appearance: Record<AppearanceKey, number>;
  row: number;
}

export function createChargenState(): ChargenState {
  return {
    name: "",
    originIndex: 0,
    backgroundIndex: 0,
    appearance: { gender: 0, face: 0, hair: 0, skin: 0, build: 0 },
    row: ROW_NAME,
  };
}

function wrapIndex(i: number, len: number): number {
  if (len <= 0) return 0;
  return ((i % len) + len) % len;
}

export function chargenOrigin(content: WorldContent, st: ChargenState) {
  const origins = content.chargen.origins;
  return origins[wrapIndex(st.originIndex, origins.length)]!;
}

export function chargenBackgrounds(content: WorldContent, st: ChargenState) {
  const origin = chargenOrigin(content, st);
  return content.chargen.backgrounds.filter((b) => b.origin === origin.id);
}

export function chargenBackground(content: WorldContent, st: ChargenState) {
  const list = chargenBackgrounds(content, st);
  return list[wrapIndex(st.backgroundIndex, Math.max(1, list.length))]!;
}

export function chargenOptions(content: WorldContent, st: ChargenState): CharacterOptions {
  const origin = chargenOrigin(content, st);
  const bg = chargenBackground(content, st);
  const ap = content.chargen.appearance;
  const pick = (list: Array<{ id: string }>, idx: number, fallback: string): string => list[wrapIndex(idx, list.length)]?.id ?? fallback;
  return {
    name: st.name.trim().slice(0, MAX_NAME) || "Wanderer",
    origin: origin.id,
    background: bg?.id ?? "",
    appearance: {
      gender: pick(ap.genders, st.appearance.gender, "woman"),
      face: pick(ap.faces, st.appearance.face, "weathered"),
      hair: pick(ap.hairs, st.appearance.hair, "cropped"),
      skin: pick(ap.skins, st.appearance.skin, "russet"),
      build: pick(ap.builds, st.appearance.build, "lithe"),
    },
  };
}

export type ChargenAction = "start" | "back" | null;

/**
 * Read keyboard input for the chargen screen. Mutates `st`; returns "start"
 * when the player confirms START and "back" when they cancel to the title.
 * While the NAME row is selected, letters/digits type into the name; use the
 * arrow keys (or Enter) to leave the field.
 */
export function updateChargen(st: ChargenState, content: WorldContent, input: Input): ChargenAction {
  const inName = st.row === ROW_NAME;
  if (inName) {
    if (st.name.length < MAX_NAME) {
      for (let c = 65; c <= 90; c++) {
        if (input.wasPressed(`Key${String.fromCharCode(c)}`)) {
          st.name += String.fromCharCode(c);
          break;
        }
      }
      if (st.name.length < MAX_NAME) {
        for (let d = 0; d <= 9; d++) {
          if (input.wasPressed(`Digit${d}`)) {
            st.name += String(d);
            break;
          }
        }
      }
      if (st.name.length > 0 && st.name.length < MAX_NAME && !st.name.endsWith(" ") && input.wasPressed("Space")) {
        st.name += " ";
      }
    }
    if (input.wasPressed("Backspace") || input.wasPressed("Delete")) st.name = st.name.slice(0, -1);
  }

  const up = inName ? input.wasPressed("ArrowUp") : input.wasActionPressed("menuUp");
  const down = inName ? input.wasPressed("ArrowDown") : input.wasActionPressed("menuDown");
  const left = inName ? input.wasPressed("ArrowLeft") : input.wasActionPressed("menuLeft");
  const right = inName ? input.wasPressed("ArrowRight") : input.wasActionPressed("menuRight");
  const confirm = input.wasActionPressed("confirm");
  const back = input.wasPressed("Escape");

  if (back) return "back";

  if (up) st.row = (st.row - 1 + CHARGEN_ROWS) % CHARGEN_ROWS;
  if (down) st.row = (st.row + 1) % CHARGEN_ROWS;

  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  if (dir !== 0) {
    if (st.row === ROW_ORIGIN) {
      st.originIndex = wrapIndex(st.originIndex + dir, content.chargen.origins.length);
      st.backgroundIndex = 0;
    } else if (st.row === ROW_BACKGROUND) {
      const list = chargenBackgrounds(content, st);
      st.backgroundIndex = wrapIndex(st.backgroundIndex + dir, list.length);
    } else if (st.row >= ROW_APPEARANCE && st.row < ROW_APPEARANCE + APPEARANCE_ROWS.length) {
      const def = APPEARANCE_ROWS[st.row - ROW_APPEARANCE]!;
      const len = content.chargen.appearance[def.list].length;
      st.appearance[def.key] = wrapIndex(st.appearance[def.key] + dir, len);
    } else if (st.row === ROW_START || st.row === ROW_BACK) {
      st.row = st.row === ROW_START ? ROW_BACK : ROW_START;
    }
  }

  if (confirm) {
    if (st.row === ROW_START) return "start";
    if (st.row === ROW_BACK) return "back";
    st.row = Math.min(ROW_START, st.row + 1);
  }
  return null;
}

/** Draw wrapped text clipped to maxLines; returns the y after the last drawn line. */
function drawClipped(
  fb: Framebuffer,
  font: UiSheet,
  text: string,
  x: number,
  y: number,
  maxW: number,
  maxLines: number,
  color: number,
  lineH = 9,
): number {
  const lines = wrapText(font, text, maxW);
  const shown = Math.min(lines.length, maxLines);
  for (let i = 0; i < shown; i++) {
    let line = lines[i]!;
    if (i === shown - 1 && lines.length > maxLines) {
      line = line.slice(0, Math.max(0, line.length - 2)) + "..";
    }
    drawText(fb, font, line, x, y, { color, maxWidth: maxW });
    y += lineH;
  }
  return y;
}

export function drawChargen(fb: Framebuffer, font: UiSheet, content: WorldContent, st: ChargenState, time: number): void {
  fb.clear(pal(RAMP.NAVY, 1));
  fb.fillRect(0, 0, SCREEN_W, 15, pal(RAMP.GREY, 1));
  fb.fillRect(0, 15, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, "CREATE YOUR CHARACTER", SCREEN_W / 2, 4, { color: COL.goldBright, align: "center" });

  // ---- Fields panel (single column so long names never overflow) ----
  const px = 4;
  const py = 18;
  const pw = 312;
  const rowH = 10;
  const buttonsY = py + 4 + 8 * rowH + 2;
  drawPanel(fb, px, py, pw, buttonsY + 13 + 4 - py);
  const origin = chargenOrigin(content, st);
  const bg = chargenBackground(content, st);
  const bgList = chargenBackgrounds(content, st);
  const ap = content.chargen.appearance;

  const fields: Array<{ row: number; label: string; value: string; color: number }> = [
    { row: ROW_NAME, label: "NAME", value: st.name.length > 0 ? st.name : "Wanderer", color: st.name.length > 0 ? COL.white : COL.dim },
    { row: ROW_ORIGIN, label: "ORIGIN", value: `< ${origin.name} >`, color: COL.white },
    { row: ROW_BACKGROUND, label: "BACKGROUND", value: `< ${bg?.name ?? "-"} >`, color: COL.white },
  ];
  for (let i = 0; i < APPEARANCE_ROWS.length; i++) {
    const def = APPEARANCE_ROWS[i]!;
    const list = ap[def.list];
    const idx = wrapIndex(st.appearance[def.key], list.length);
    fields.push({ row: ROW_APPEARANCE + i, label: def.label, value: `< ${list[idx]?.name ?? "-"} >`, color: COL.light });
  }

  for (const f of fields) {
    const y = py + 4 + f.row * rowH;
    const selected = f.row === st.row;
    if (selected) {
      fb.fillRect(px + 3, y - 2, pw - 6, 10, SELECT_BG);
      fb.fillRect(px + 3, y - 2, pw - 6, 1, SELECT_EDGE);
      fb.fillRect(px + 3, y + 7, pw - 6, 1, SELECT_EDGE);
    }
    drawText(fb, font, f.label, px + 8, y, { color: selected ? COL.goldBright : COL.grey });
    let value = f.value;
    if (f.row === ROW_NAME && selected && Math.floor(time * 2) % 2 === 0) value += "_";
    drawText(fb, font, value, px + pw - 8, y, {
      color: selected ? (f.row === ROW_NAME ? COL.white : COL.goldBright) : f.color,
      align: "right",
    });
  }

  // ---- START / BACK buttons ----
  const buttons: Array<{ row: number; label: string; color: number }> = [
    { row: ROW_START, label: "BEGIN THE JOURNEY", color: COL.green },
    { row: ROW_BACK, label: "BACK", color: COL.sand },
  ];
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i]!;
    const bx = px + 4 + i * 153;
    const bw = 150;
    const selected = st.row === b.row;
    fb.fillRect(bx, buttonsY, bw, 13, selected ? SELECT_BG : pal(RAMP.GREY, 2));
    fb.outlineRect(bx, buttonsY, bw, 13, selected ? SELECT_EDGE : pal(RAMP.GREY, 5));
    drawText(fb, font, b.label, bx + bw / 2, buttonsY + 3, { color: selected ? COL.goldBright : b.color, align: "center" });
  }

  // ---- Details panel ----
  const dy = buttonsY + 19;
  const dh = 186 - dy;
  drawPanel(fb, px, dy, pw, dh);
  const tx = px + 7;
  const tw = pw - 14;
  const bottom = dy + dh - 4;
  let ty = dy + 4;
  const remaining = (): number => Math.max(0, Math.floor((bottom - 8 - ty) / 9) + 1);
  const header = (s: string): void => {
    drawText(fb, font, s, tx, ty, { color: COL.goldBright, maxWidth: tw });
    ty += 9;
  };
  const block = (text: string, color: number, maxLines: number): void => {
    const avail = Math.min(maxLines, remaining());
    if (avail <= 0) return;
    ty = drawClipped(fb, font, text, tx, ty, tw, avail, color);
  };
  const apNames = (): string =>
    APPEARANCE_ROWS.map((def) => {
      const list = ap[def.list];
      return list[wrapIndex(st.appearance[def.key], list.length)]?.name ?? "-";
    }).join(", ");

  if (st.row === ROW_ORIGIN) {
    header(`ORIGIN: ${origin.name.toUpperCase()}`);
    block(origin.desc, COL.light, 2);
    block(origin.intro, COL.sand, 4);
  } else if (st.row === ROW_BACKGROUND && bg) {
    header(`${bg.name.toUpperCase()}  (${st.backgroundIndex + 1}/${bgList.length})`);
    block(bg.desc, COL.light, 2);
    block(`Kit: ${bg.kitText}. ${bg.gold} gold. Skills: ${bg.skills.map((s) => SKILL_INFO[s]?.short ?? s).join(", ")}.`, COL.sand, 4);
  } else if (st.row === ROW_NAME && bg) {
    header("YOUR LEAD");
    block(bg.lead, COL.goldBright, 2);
    block(bg.leadHint, COL.light, 4);
  } else if ((st.row === ROW_START || st.row === ROW_BACK) && bg) {
    header(`${bg.name.toUpperCase()} OF THE ${origin.name.toUpperCase()}`);
    block(`${st.name.trim() || "Wanderer"}: ${apNames()}.`, COL.light, 2);
    block(bg.lead, COL.goldBright, 2);
    block(`Kit: ${bg.kitText} (${bg.gold} gold)`, COL.sand, 2);
  } else if (bg) {
    header(`${bg.name.toUpperCase()} OF THE ${origin.name.toUpperCase()}`);
    block(apNames() + ".", COL.light, 1);
    block(bg.lead, COL.goldBright, 2);
    block(`Kit: ${bg.kitText} (${bg.gold} gold)`, COL.sand, 4);
  } else {
    header("CHOOSE A BACKGROUND");
  }

  // ---- Footer ----
  fb.fillRect(0, 189, SCREEN_W, 11, pal(RAMP.GREY, 1));
  fb.fillRect(0, 189, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, "ARROWS CHANGE  ENTER CONFIRM  ESC BACK", SCREEN_W / 2, 191, { color: COL.grey, align: "center" });
}
