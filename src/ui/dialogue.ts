/** Dialogue overlay: typewriter text + scrollable choice list drawn into the framebuffer. */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { SpriteSheet, UiSheet } from "../engine/video/image.ts";
import { drawText, wrapText, COL, textWidth } from "../engine/video/text.ts";
import type { Input } from "../engine/input/input.ts";
import type { DialogueChoiceView, DialogueSession } from "../sim/dialogue.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";

const PANEL_X = 4;
const PANEL_Y = 4;
const PANEL_W = 312;
const PANEL_H = 192;
const SPEAKER_Y = 9;
const TEXT_X = 12;
const TEXT_Y = 20;
const TEXT_W = 294;
const CHOICES_Y = 100;
const CHOICES_H = 82;
const HINT_Y = 186;
const LINE_H = 9;
const CHAR_RATE = 120; // characters per second for the typewriter reveal.

export interface DialogueLogEntry {
  speaker: string;
  text: string;
}

export interface DialogueUiState {
  npcId: string;
  nodeId: string;
  selected: number;
  scroll: number;
  textChars: number;
  t: number;
  /** Conversation history (most recent last), shared across conversations in a session. */
  log: DialogueLogEntry[];
  historyOpen: boolean;
  /** Lines scrolled up from the newest entry in the log overlay. */
  historyOffset: number;
  historyMax: number;
  lineKey: string;
}

export interface DialoguePortrait {
  sheet: SpriteSheet;
  col?: number;
  row?: number;
}

export function createDialogueUiState(): DialogueUiState {
  return {
    npcId: "",
    nodeId: "",
    selected: 0,
    scroll: 0,
    textChars: 0,
    t: 0,
    log: [],
    historyOpen: false,
    historyOffset: 0,
    historyMax: 0,
    lineKey: "",
  };
}

function recordDialogueLine(st: DialogueUiState, session: DialogueSession): void {
  if (!session.text) return;
  const key = `${session.npcId}|${session.nodeId}|${session.text}`;
  if (st.lineKey === key) return;
  st.lineKey = key;
  st.log.push({ speaker: session.speakerName, text: session.text });
  if (st.log.length > 60) st.log.splice(0, st.log.length - 60);
}

/** Reset typewriter + selection for a freshly opened conversation. */
export function resetDialogueUi(st: DialogueUiState, session: DialogueSession): void {
  st.npcId = session.npcId;
  st.nodeId = session.nodeId;
  st.selected = 0;
  st.scroll = 0;
  st.textChars = 0;
  st.t = 0;
  st.historyOpen = false;
  st.historyOffset = 0;
  st.lineKey = "";
  recordDialogueLine(st, session);
}

/** Reset only when the session moved to another node (after picking a choice). */
export function syncDialogueUi(st: DialogueUiState, session: DialogueSession): void {
  if (st.npcId !== session.npcId || st.nodeId !== session.nodeId) {
    st.npcId = session.npcId;
    st.nodeId = session.nodeId;
    st.selected = 0;
    st.scroll = 0;
    st.textChars = 0;
    st.historyOpen = false;
    st.historyOffset = 0;
  }
  recordDialogueLine(st, session);
  if (session.choices.length > 0 && st.selected >= session.choices.length) st.selected = session.choices.length - 1;
}

export function choiceLabel(c: DialogueChoiceView): string {
  return c.tag ? `[${c.tag}] ${c.text}` : c.text;
}

export interface ChoiceLayoutItem {
  index: number;
  y: number;
  h: number;
  lines: string[];
}

export interface ChoiceLayout {
  items: ChoiceLayoutItem[];
  scroll: number;
  upMore: boolean;
  downMore: boolean;
}

/** Compute the visible slice of choices, keeping `selected` fully inside the viewport. */
export function layoutChoices(
  font: UiSheet,
  labels: string[],
  selected: number,
  scrollIn: number,
  width: number,
  viewH: number,
): ChoiceLayout {
  const allLines = labels.map((l) => wrapText(font, l, width));
  const n = labels.length;
  if (n === 0) return { items: [], scroll: 0, upMore: false, downMore: false };
  let scroll = Math.max(0, Math.min(scrollIn, n - 1));
  if (selected < scroll) scroll = selected;
  const itemH = (i: number): number => allLines[i]!.length * LINE_H + 4;

  // Advance scroll until the selected item fits in the viewport (or it is the first item).
  for (let guard = 0; guard < n; guard++) {
    let y = 0;
    let fits = true;
    for (let i = scroll; i <= selected; i++) {
      const h = itemH(i);
      if (i === selected) {
        if (y + h > viewH && scroll < selected) fits = false;
        break;
      }
      y += h;
    }
    if (fits) break;
    scroll++;
  }

  const items: ChoiceLayoutItem[] = [];
  let y = 0;
  let last = scroll - 1;
  for (let i = scroll; i < n; i++) {
    const h = itemH(i);
    if (items.length > 0 && y + h > viewH) break;
    if (y >= viewH) break;
    items.push({ index: i, y, h, lines: allLines[i]! });
    last = i;
    y += h;
  }
  return { items, scroll, upMore: scroll > 0, downMore: last < n - 1 };
}

export type DialogueUiResult = "choose" | "close" | null;

/**
 * Advance the typewriter and handle input. When the result is "choose", the
 * caller should apply `st.selected` to the session via the world runtime.
 */
export function updateDialogueUi(st: DialogueUiState, session: DialogueSession, input: Input, dt: number): DialogueUiResult {
  syncDialogueUi(st, session);
  st.t += dt;
  const full = session.text.length;
  if (st.textChars < full) st.textChars = Math.min(full, st.textChars + dt * CHAR_RATE);
  const revealed = st.textChars >= full;

  const up = input.wasActionPressed("menuUp");
  const down = input.wasActionPressed("menuDown");
  const confirm = input.wasActionPressed("confirm");
  const back = input.wasPressed("Escape");

  // Conversation log overlay (L toggles; Up/Down scroll; Esc/Enter closes the log only).
  if (input.wasPressed("KeyL")) {
    st.historyOpen = !st.historyOpen;
    st.historyOffset = 0;
    return null;
  }
  if (st.historyOpen) {
    if (up) st.historyOffset = Math.min(st.historyMax, st.historyOffset + 1);
    if (down) st.historyOffset = Math.max(0, st.historyOffset - 1);
    if (back || confirm) st.historyOpen = false;
    return null;
  }

  const choices = session.choices;
  if (choices.length === 0) {
    // Farewell node: show the line, then any confirm/escape closes it.
    if (confirm) {
      if (!revealed) st.textChars = full;
      else return "close";
    }
    if (back) return "close";
    return null;
  }

  // Number key shortcuts (1..9) pick a choice directly once text is visible.
  if (revealed) {
    for (let i = 0; i < Math.min(9, choices.length); i++) {
      if (input.wasPressed(`Digit${i + 1}`)) {
        st.selected = i;
        return "choose";
      }
    }
  }

  if (up) st.selected = (st.selected - 1 + choices.length) % choices.length;
  if (down) st.selected = (st.selected + 1) % choices.length;

  if (confirm) {
    if (!revealed) {
      st.textChars = full;
    } else {
      return "choose";
    }
  }
  if (back) return "close";
  return null;
}

interface HistoryLine {
  text: string;
  color: number;
}

function buildHistoryLines(font: UiSheet, log: DialogueLogEntry[]): HistoryLine[] {
  const out: HistoryLine[] = [];
  for (const e of log) {
    out.push({ text: e.speaker.toUpperCase(), color: COL.goldBright });
    for (const ln of wrapText(font, e.text, TEXT_W)) out.push({ text: ln, color: COL.light });
  }
  return out;
}

const HISTORY_ROWS = 17;
const HISTORY_Y = 25;

function drawDialogueHistory(fb: Framebuffer, font: UiSheet, st: DialogueUiState): void {
  drawText(fb, font, "CONVERSATION LOG", PANEL_X + PANEL_W - 10, SPEAKER_Y, { color: COL.grey, align: "right" });
  fb.fillRect(TEXT_X, 20, PANEL_W - 16, 1, pal(RAMP.GOLD, 5));
  const lines = buildHistoryLines(font, st.log);
  const maxOffset = Math.max(0, lines.length - HISTORY_ROWS);
  st.historyMax = maxOffset;
  if (st.historyOffset > maxOffset) st.historyOffset = maxOffset;
  const end = lines.length - st.historyOffset;
  const start = Math.max(0, end - HISTORY_ROWS);
  for (let i = start; i < Math.min(end, lines.length); i++) {
    const ln = lines[i]!;
    drawText(fb, font, ln.text, TEXT_X, HISTORY_Y + (i - start) * LINE_H, { color: ln.color, maxWidth: TEXT_W });
  }
  if (start > 0) drawText(fb, font, "^", PANEL_X + PANEL_W - 8, 21, { color: COL.gold, align: "right" });
  if (end < lines.length) drawText(fb, font, "v", PANEL_X + PANEL_W - 8, 178, { color: COL.gold, align: "right" });
  drawText(fb, font, "UP/DOWN SCROLL  ESC CLOSE", SCREEN_W / 2, HINT_Y, { color: COL.grey, align: "center" });
}

export function drawDialogue(fb: Framebuffer, font: UiSheet, st: DialogueUiState, session: DialogueSession, portrait?: DialoguePortrait): void {
  drawPanel(fb, PANEL_X, PANEL_Y, PANEL_W, PANEL_H);

  // Speaker banner.
  drawText(fb, font, session.speakerName.toUpperCase(), TEXT_X, SPEAKER_Y, { color: COL.goldBright });

  if (st.historyOpen) {
    drawDialogueHistory(fb, font, st);
    return;
  }

  // Typewriter body text (up to 8 lines at 37 chars per line).
  const shown = session.text.slice(0, Math.floor(st.textChars));
  const lines = wrapText(font, shown, TEXT_W);
  const maxLines = 8;
  for (let i = 0; i < Math.min(lines.length, maxLines); i++) {
    drawText(fb, font, lines[i]!, TEXT_X, TEXT_Y + i * LINE_H, { color: COL.light });
  }

  // Divider.
  fb.fillRect(TEXT_X, 96, PANEL_W - 16, 1, pal(RAMP.GOLD, 5));

  // Choices.
  fb.fillRect(6, CHOICES_Y - 2, PANEL_W - 4, CHOICES_H, pal(RAMP.GREY, 1));

  // Speaker portrait: reserved column to the left of the choice list.
  if (portrait) {
    fb.fillRect(8, 104, 44, 72, pal(RAMP.GREY, 1));
    fb.outlineRect(8, 104, 44, 72, pal(RAMP.GOLD, 4));
    fb.blitGrid(portrait.sheet.pixels, portrait.sheet.fw, portrait.sheet.fh, portrait.sheet.cols, portrait.col ?? 0, portrait.row ?? 0, 10, 111);
  }
  const listBgX = portrait ? 54 : 8;
  const listTextX = portrait ? 59 : 13;
  const listW = portrait ? 244 : PANEL_W - 22;
  const listBgW = PANEL_X + PANEL_W - listBgX;

  if (session.choices.length === 0) {
    drawText(fb, font, st.textChars < session.text.length ? "" : "[ ENTER to continue ]", portrait ? 187 : SCREEN_W / 2, CHOICES_Y + 8, { color: COL.gold, align: "center" });
  } else {
    const labels = session.choices.map(choiceLabel);
    const layout = layoutChoices(font, labels, st.selected, st.scroll, listW, CHOICES_H);
    st.scroll = layout.scroll;
    for (const it of layout.items) {
      const y = CHOICES_Y + it.y;
      const selected = it.index === st.selected;
      if (selected) {
        fb.fillRect(listBgX, y, listBgW, it.h, SELECT_BG);
        fb.fillRect(listBgX, y, listBgW, 1, SELECT_EDGE);
        fb.fillRect(listBgX, y + it.h - 1, listBgW, 1, SELECT_EDGE);
      }
      for (let li = 0; li < it.lines.length; li++) {
        drawText(fb, font, it.lines[li]!, listTextX, y + 2 + li * LINE_H, { color: selected ? COL.goldBright : COL.light });
      }
    }
    // Scroll indicators.
    if (layout.upMore) drawText(fb, font, "^", PANEL_W - 8, CHOICES_Y - 1, { color: COL.gold, align: "right" });
    if (layout.downMore) drawText(fb, font, "v", PANEL_W - 8, CHOICES_Y + CHOICES_H - 9, { color: COL.gold, align: "right" });
  }

  // Footer hint.
  const hint = session.choices.length === 0 ? "ENTER CONTINUE  L:LOG" : "UP/DOWN CHOOSE  ENTER  ESC  L:LOG";
  drawText(fb, font, hint, SCREEN_W / 2, HINT_Y, { color: COL.grey, align: "center" });
  void textWidth;
}
