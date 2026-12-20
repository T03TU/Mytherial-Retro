/**
 * Dynamic realms / politics overlay: active crises, player actions and realm
 * stability. Every panel uses dark backing so text stays legible.
 */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, wrapText, COL } from "../engine/video/text.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { crisisLabel, realmConditionLabel } from "../sim/politics.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";
import type { UiKeys } from "./trade.ts";

export type PoliticsTab = "crises" | "actions" | "realms";
const TABS: Array<{ id: PoliticsTab; label: string }> = [
  { id: "crises", label: "CRISES" },
  { id: "actions", label: "ACTIONS" },
  { id: "realms", label: "REALMS" },
];

export interface PoliticsUiState {
  tab: PoliticsTab;
  index: number;
  top: number;
  message: string;
  messageT: number;
  ok: boolean;
}

export function createPoliticsState(): PoliticsUiState {
  return { tab: "crises", index: 0, top: 0, message: "", messageT: 0, ok: true };
}

const VISIBLE = 7;
const LIST_Y = 38;
const ROW_H = 13;

function rowCount(wr: WorldRuntime, tab: PoliticsTab): number {
  if (tab === "crises") return wr.sim.activeCrises().length;
  if (tab === "actions") return wr.sim.politicsOptions().length;
  return wr.content.politics.realmList.length;
}

export function updatePolitics(st: PoliticsUiState, wr: WorldRuntime, keys: UiKeys, dt: number): { closed: boolean; sfx?: string } {
  if (st.messageT > 0) {
    st.messageT -= dt;
    if (st.messageT <= 0) st.message = "";
  }
  if (keys.back) return { closed: true, sfx: "menu_select" };

  const tabIdx = TABS.findIndex((t) => t.id === st.tab);
  if (keys.left || keys.right) {
    const dir = keys.right ? 1 : -1;
    st.tab = TABS[(tabIdx + dir + TABS.length) % TABS.length]!.id;
    st.index = 0;
    st.top = 0;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.tab) {
    st.tab = TABS[(tabIdx + 1) % TABS.length]!.id;
    st.index = 0;
    st.top = 0;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.pageUp || keys.pageDown) {
    const dir = keys.pageDown ? 1 : -1;
    st.tab = TABS[(tabIdx + dir + TABS.length) % TABS.length]!.id;
    st.index = 0;
    st.top = 0;
    return { closed: false, sfx: "menu_move" };
  }

  const count = rowCount(wr, st.tab);
  if (count <= 0) return { closed: false };
  st.index = Math.max(0, Math.min(count - 1, st.index));
  if (keys.up) {
    st.index = (st.index - 1 + count) % count;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.down) {
    st.index = (st.index + 1) % count;
    return { closed: false, sfx: "menu_move" };
  }

  if (keys.confirm && st.tab === "actions") {
    const options = wr.sim.politicsOptions();
    const opt = options[st.index];
    if (!opt) return { closed: false, sfx: "spell_fail" };
    if (!opt.available) {
      st.message = opt.reason ?? "That action is not available.";
      st.ok = false;
      st.messageT = 3.6;
      return { closed: false, sfx: "spell_fail" };
    }
    const res = wr.sim.performPoliticsAction(opt.id);
    const text = res.events.filter((e) => e.type === "message").map((e) => (e as { text: string }).text).join(" ") || (res.ok ? "Action taken." : (res.reason ?? "Action failed."));
    st.message = text;
    st.ok = !!res.ok && res.success !== false;
    st.messageT = 4.6;
    if (res.ok) {
      wr.refreshFromSim();
      const after = rowCount(wr, st.tab);
      if (st.index >= after) st.index = Math.max(0, after - 1);
    }
    return { closed: false, sfx: st.ok ? "menu_select" : "spell_fail" };
  }
  return { closed: false };
}

export function drawPolitics(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: PoliticsUiState): void {
  const sim = wr.sim;
  const pol = sim.state.politics;

  fb.clear(pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 16, pal(RAMP.GREY, 2));
  fb.fillRect(0, 16, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, "REALMS & CRISES", 8, 4, { color: COL.goldBright });
  drawText(fb, font, `${sim.timeLabel()}  ${sim.state.character.gold}g`, SCREEN_W - 6, 4, { color: COL.sand, align: "right" });

  // Tabs.
  fb.fillRect(4, 20, 312, 14, pal(RAMP.GREY, 0));
  for (let i = 0; i < TABS.length; i++) {
    const t = TABS[i]!;
    const x = 8 + i * 104;
    const sel = t.id === st.tab;
    if (sel) {
      fb.fillRect(x, 21, 100, 12, SELECT_BG);
      fb.outlineRect(x, 21, 100, 12, SELECT_EDGE);
    }
    drawText(fb, font, t.label, x + 50, 23, { color: sel ? COL.goldBright : COL.grey, align: "center" });
  }

  drawPanel(fb, 6, 34, 308, 96);

  if (st.tab === "crises") {
    const crises = sim.activeCrises();
    if (crises.length === 0) {
      drawText(fb, font, "No realm is in open crisis.", 160, 66, { color: COL.light, align: "center" });
      drawText(fb, font, "Unrest still simmers; watch the Realms tab.", 160, 82, { color: COL.grey, align: "center", maxWidth: 292 });
    } else {
      for (let r = 0; r < Math.min(VISIBLE, crises.length); r++) {
        const c = crises[r]!;
        const y = LIST_Y + r * ROW_H;
        const realm = wr.content.politics.realms[c.realm];
        const left = Math.max(0, Math.ceil(c.expiresAt - sim.nowAbs()));
        const sel = r === st.index;
        if (sel) {
          fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
          fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
        }
        drawText(fb, font, `${crisisLabel(c.kind)}: ${realm?.name ?? c.realm}`, 13, y, { color: sel ? COL.white : COL.red, maxWidth: 206 });
        drawText(fb, font, `${Math.floor(left / 60)}h ${left % 60}m`, 306, y, { color: COL.sand, align: "right" });
      }
    }
  } else if (st.tab === "actions") {
    const options = sim.politicsOptions();
    st.index = Math.max(0, Math.min(options.length - 1, st.index));
    if (st.index < st.top) st.top = st.index;
    if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
    st.top = Math.max(0, Math.min(Math.max(0, options.length - VISIBLE), st.top));
    for (let r = 0; r < Math.min(VISIBLE, options.length); r++) {
      const i = st.top + r;
      const opt = options[i]!;
      const y = LIST_Y + r * ROW_H;
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
      }
      const color = !opt.available ? COL.dim : sel ? COL.white : COL.light;
      drawText(fb, font, opt.name, 13, y, { color, maxWidth: 194 });
      const tag = !opt.available ? "LOCKED" : opt.goldCost > 0 ? `${opt.goldCost}g` : opt.crisis === "any" ? "OPEN" : opt.crisis.toUpperCase();
      drawText(fb, font, tag, 306, y, { color: !opt.available ? COL.red : opt.goldCost > 0 ? COL.gold : COL.sky, align: "right" });
    }
    if (st.top > 0) drawText(fb, font, "^", 300, 34, { color: COL.grey, align: "right" });
    if (st.top + VISIBLE < options.length) drawText(fb, font, "v", 300, 118, { color: COL.grey, align: "right" });
  } else {
    const realms = wr.content.politics.realmList;
    st.index = Math.max(0, Math.min(realms.length - 1, st.index));
    if (st.index < st.top) st.top = st.index;
    if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
    st.top = Math.max(0, Math.min(Math.max(0, realms.length - VISIBLE), st.top));
    for (let r = 0; r < Math.min(VISIBLE, realms.length); r++) {
      const i = st.top + r;
      const def = realms[i]!;
      const rs = pol.realms[def.id];
      if (!rs) continue;
      const y = LIST_Y + r * ROW_H;
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
      }
      const cond = realmConditionLabel(rs);
      drawText(fb, font, def.name, 13, y, { color: sel ? COL.white : COL.light, maxWidth: 148 });
      drawText(fb, font, `${cond} S${rs.stability} U${rs.unrest}`, 306, y, {
        color: rs.unrest >= 45 || rs.stability <= 45 ? COL.red : cond === "Steady" ? COL.green : COL.sand,
        align: "right",
      });
    }
    if (st.top > 0) drawText(fb, font, "^", 300, 34, { color: COL.grey, align: "right" });
    if (st.top + VISIBLE < realms.length) drawText(fb, font, "v", 300, 118, { color: COL.grey, align: "right" });
  }

  // Details.
  drawPanel(fb, 6, 134, 308, 46);
  let detail = "";
  if (st.tab === "crises") {
    const c = sim.activeCrises()[st.index];
    const realm = c ? wr.content.politics.realms[c.realm] : undefined;
    detail = c
      ? `${crisisLabel(c.kind)} in ${realm?.name ?? c.realm}: ${realm?.desc ?? ""} Address it from the ACTIONS tab before it expires.`
      : "Crises arise as realms drift; ignoring one deepens unrest and erodes stability.";
  } else if (st.tab === "actions") {
    const opt = sim.politicsOptions()[st.index];
    detail = opt ? `${opt.desc} [${opt.available ? "Ready" : (opt.reason ?? "Locked")}]` : "No actions defined.";
  } else {
    const def = wr.content.politics.realmList[st.index];
    const rs = def ? pol.realms[def.id] : undefined;
    detail = def && rs
      ? `${rs.ruler}. Stability ${rs.stability}, unrest ${rs.unrest}, tension ${rs.tension}. ${def.desc}`
      : "No realm selected.";
  }
  const lines = wrapText(font, detail, 298).slice(0, 3);
  for (let i = 0; i < lines.length; i++) drawText(fb, font, lines[i]!, 11, 139 + i * 11, { color: i === 0 ? COL.light : COL.sand, maxWidth: 298 });

  if (st.message) {
    fb.fillRect(8, 183, 304, 10, pal(RAMP.GREY, 0));
    drawText(fb, font, st.message, SCREEN_W / 2, 184, { color: st.ok ? COL.green : COL.red, align: "center", maxWidth: 300 });
  }
  drawText(fb, font, "LEFT/RIGHT TAB  ENTER ACT  ESC LEAVE", SCREEN_W / 2, 193, { color: COL.grey, align: "center" });
}
