/** Crafting overlay: recipes, station requirement, materials and upgrade tracks. */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, drawWrapped, wrapText, COL } from "../engine/video/text.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { SKILL_INFO } from "../sim/skills.ts";
import { stationLabel } from "../sim/crafting.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";
import type { UiKeys } from "./trade.ts";

export interface CraftUiState {
  index: number;
  /** First visible row (scroll window). */
  top: number;
  station: string;
  message: string;
  messageT: number;
  ok: boolean;
}

export function createCraftState(station = ""): CraftUiState {
  return { index: 0, top: 0, station, message: "", messageT: 0, ok: true };
}

const VISIBLE = 8;
const ROW_H = 12;
const LIST_Y = 24;

export function updateCraft(st: CraftUiState, wr: WorldRuntime, keys: UiKeys, dt: number): { closed: boolean; sfx?: string } {
  if (st.messageT > 0) {
    st.messageT -= dt;
    if (st.messageT <= 0) st.message = "";
  }
  if (keys.back) return { closed: true, sfx: "menu_select" };
  const list = wr.content.recipeList;
  if (list.length === 0) return { closed: keys.confirm };
  st.index = Math.max(0, Math.min(list.length - 1, st.index));
  if (keys.up) {
    st.index = (st.index - 1 + list.length) % list.length;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.down) {
    st.index = (st.index + 1) % list.length;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.confirm) {
    const r = list[st.index]!;
    const res = wr.sim.craft(r.id, st.station);
    st.message = res.ok ? (res.events.find((e) => e.type === "message")?.text ?? `Crafted ${r.name}.`) : (res.reason ?? "Cannot craft.");
    st.ok = !!res.ok;
    st.messageT = 3.2;
    if (res.ok) wr.refreshFromSim();
    return { closed: false, sfx: res.ok ? "pickup_gold" : "spell_fail" };
  }
  return { closed: false };
}

export function drawCraft(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: CraftUiState): void {
  fb.clear(pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 16, pal(RAMP.GREY, 2));
  fb.fillRect(0, 16, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, "CRAFTING", 8, 4, { color: COL.goldBright });
  drawText(fb, font, `GOLD ${wr.sim.state.character.gold}`, SCREEN_W - 8, 4, { color: COL.goldBright, align: "right" });

  const list = wr.content.recipeList;
  const max = Math.min(VISIBLE, list.length);
  st.index = Math.max(0, Math.min(list.length - 1, st.index));
  // Keep the selection inside the scroll window.
  if (st.index < st.top) st.top = st.index;
  if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
  st.top = Math.max(0, Math.min(Math.max(0, list.length - VISIBLE), st.top));

  drawPanel(fb, 6, 20, 308, 108);
  for (let row = 0; row < max; row++) {
    const i = st.top + row;
    const r = list[i];
    if (!r) break;
    const y = LIST_Y + row * ROW_H;
    const sel = i === st.index;
    if (sel) {
      fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
      fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
    }
    const can = wr.sim.canCraft(r.id, st.station).ok;
    const known = wr.sim.knownRecipes().includes(r.id) || !!r.knownByDefault;
    drawText(fb, font, r.name, 12, y, { color: sel ? COL.white : !known ? COL.dim : can ? COL.light : COL.grey, maxWidth: 196 });
    const tag = !known ? "UNKNOWN" : r.upgrade ? `UP ${r.upgrade.slice(0, 3).toUpperCase()} T${wr.sim.state.character.equipment?.[r.upgrade] ?? 0}` : r.kind.toUpperCase();
    drawText(fb, font, tag, 308, y, { color: !known ? COL.dim : can ? COL.gold : COL.grey, align: "right" });
  }
  // Scroll hints.
  if (st.top > 0) drawText(fb, font, "^", 306, 22, { color: COL.grey, align: "right" });
  if (st.top + VISIBLE < list.length) drawText(fb, font, "v", 306, 118, { color: COL.grey, align: "right" });

  drawPanel(fb, 6, 132, 308, 52);
  const r = list[st.index];
  if (r) {
    const descLines = wrapText(font, r.desc, 296).slice(0, 1);
    drawText(fb, font, descLines[0] ?? "", 12, 136, { color: COL.light, maxWidth: 296 });
    const req = r.requires.map((x) => `${x.amount}x ${wr.content.items[x.item]?.name ?? x.item}`).join(", ");
    drawText(fb, font, `Needs: ${req}`, 12, 148, { color: COL.sand, maxWidth: 296 });
    const outs = r.upgrade
      ? `Upgrade: ${r.upgrade} tier ${wr.sim.state.character.equipment?.[r.upgrade] ?? 0} -> ${Math.min(3, (wr.sim.state.character.equipment?.[r.upgrade] ?? 0) + 1)}`
      : `Makes: ${r.outputs.map((x) => `${x.amount}x ${wr.content.items[x.item]?.name ?? x.item}`).join(", ")}`;
    const sk = r.skill ? `  ${SKILL_INFO[r.skill].short} ${r.skillMin ?? 1}` : "";
    const cost = r.goldCost ? `  ${r.goldCost}g` : "";
    drawText(fb, font, `${outs}${sk}${cost}`, 12, 160, { color: COL.grey, maxWidth: 296 });
    const check = wr.sim.canCraft(r.id, st.station);
    drawText(fb, font, check.ok ? `Ready at the ${stationLabel(st.station || r.station)}.` : (check.reason ?? "Cannot craft."), 12, 172, {
      color: check.ok ? COL.green : COL.red,
      maxWidth: 296,
    });
  }

  if (st.message) {
    fb.fillRect(8, 185, 304, 10, pal(RAMP.GREY, 0));
    drawText(fb, font, st.message, SCREEN_W / 2, 186, { color: st.ok ? COL.green : COL.red, align: "center", maxWidth: 300 });
  }
  drawText(fb, font, `STATION: ${stationLabel(st.station).toUpperCase()}   ENTER CRAFT   ESC LEAVE`, SCREEN_W / 2, 192, { color: COL.grey, align: "center" });
}
