/** Arena league overlay: bouts, tournaments, sponsor contracts and the living leaderboard. */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, wrapText, COL } from "../engine/video/text.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { styleLabel } from "../sim/arena.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";
import type { UiKeys } from "./trade.ts";

export type ArenaTab = "events" | "tournaments" | "contracts" | "ranks";
const TABS: Array<{ id: ArenaTab; label: string }> = [
  { id: "events", label: "BOUTS" },
  { id: "tournaments", label: "CUPS" },
  { id: "contracts", label: "SPONSORS" },
  { id: "ranks", label: "RANKS" },
];

export interface ArenaUiState {
  tab: ArenaTab;
  index: number;
  top: number;
  message: string;
  messageT: number;
  ok: boolean;
}

export function createArenaState(): ArenaUiState {
  return { tab: "events", index: 0, top: 0, message: "", messageT: 0, ok: true };
}

const VISIBLE = 7;
const LIST_Y = 38;
const ROW_H = 13;

function rowCount(wr: WorldRuntime, tab: ArenaTab): number {
  if (tab === "events") return wr.sim.arenaEventsAvailable().length;
  if (tab === "tournaments") return wr.sim.arenaTournaments().length;
  if (tab === "contracts") return wr.sim.arenaContracts().length;
  return wr.sim.arenaLeaderboard().length;
}

function flash(st: ArenaUiState, text: string, ok: boolean): void {
  st.message = text;
  st.ok = ok;
  st.messageT = 4.4;
}

function eventText(res: { ok: boolean; reason?: string; events: Array<{ type: string; text?: string }> }): string {
  const msgs = res.events.filter((e) => e.type === "message" && e.text).map((e) => e.text!);
  return msgs.join(" ") || (res.ok ? "The bout is settled." : (res.reason ?? "Cannot fight."));
}

export function updateArena(st: ArenaUiState, wr: WorldRuntime, keys: UiKeys, dt: number): { closed: boolean; sfx?: string } {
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
  if (keys.tab || keys.pageDown) {
    st.tab = TABS[(tabIdx + 1) % TABS.length]!.id;
    st.index = 0;
    st.top = 0;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.pageUp) {
    st.tab = TABS[(tabIdx - 1 + TABS.length) % TABS.length]!.id;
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

  if (keys.confirm) {
    if (st.tab === "events") {
      const ev = wr.sim.arenaEventsAvailable()[st.index];
      if (!ev) return { closed: false, sfx: "spell_fail" };
      const res = wr.sim.fightArena(ev.id);
      const txt = eventText(res);
      flash(st, txt, !!res.ok && (res.won ?? true));
      if (res.ok) wr.refreshFromSim();
      return { closed: false, sfx: res.ok ? (res.won ? "pickup_gold" : "spell_fail") : "spell_fail" };
    }
    if (st.tab === "tournaments") {
      const t = wr.sim.arenaTournaments()[st.index];
      if (!t) return { closed: false, sfx: "spell_fail" };
      const res = wr.sim.fightArenaTournament(t.id);
      const txt = eventText(res) + (res.champion ? " Champion!" : "");
      flash(st, txt, !!res.ok && (res.won ?? true));
      if (res.ok) wr.refreshFromSim();
      return { closed: false, sfx: res.ok ? (res.won ? "pickup_gold" : "spell_fail") : "spell_fail" };
    }
    if (st.tab === "contracts") {
      const c = wr.sim.arenaContracts()[st.index];
      if (!c) return { closed: false, sfx: "spell_fail" };
      if (c.active) {
        const evs = wr.sim.dropArenaContract();
        flash(st, evs.find((e) => e.type === "message")?.text ?? "Contract dropped.", false);
        wr.refreshFromSim();
        return { closed: false, sfx: "menu_select" };
      }
      const res = wr.sim.signArenaContract(c.id);
      flash(st, res.events.find((e) => e.type === "message")?.text ?? (res.ok ? "Contract signed." : (res.reason ?? "Cannot sign.")), !!res.ok);
      if (res.ok) wr.refreshFromSim();
      return { closed: false, sfx: res.ok ? "pickup_gold" : "spell_fail" };
    }
  }
  return { closed: false };
}

export function drawArena(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: ArenaUiState): void {
  const sim = wr.sim;
  const a = sim.state.arena;

  fb.clear(pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 16, pal(RAMP.GREY, 2));
  fb.fillRect(0, 16, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, "ARENA LEAGUE", 8, 4, { color: COL.goldBright });
  drawText(fb, font, `RANK ${a.rank + 1}  W${a.wins} L${a.losses}  FAME ${a.fame}`, SCREEN_W - 6, 4, { color: COL.sand, align: "right" });

  // Tabs.
  fb.fillRect(4, 20, 312, 14, pal(RAMP.GREY, 0));
  for (let i = 0; i < TABS.length; i++) {
    const t = TABS[i]!;
    const x = 6 + i * 78;
    const sel = t.id === st.tab;
    if (sel) {
      fb.fillRect(x, 21, 74, 12, SELECT_BG);
      fb.outlineRect(x, 21, 74, 12, SELECT_EDGE);
    }
    drawText(fb, font, t.label, x + 37, 23, { color: sel ? COL.goldBright : COL.grey, align: "center" });
  }

  drawPanel(fb, 6, 34, 308, 96);

  if (st.tab === "events") {
    const list = sim.arenaEventsAvailable();
    st.index = Math.max(0, Math.min(list.length - 1, st.index));
    if (st.index < st.top) st.top = st.index;
    if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
    st.top = Math.max(0, Math.min(Math.max(0, list.length - VISIBLE), st.top));
    for (let r = 0; r < Math.min(VISIBLE, list.length); r++) {
      const i = st.top + r;
      const e = list[i]!;
      const y = LIST_Y + r * ROW_H;
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
      }
      const bad = e.locked || !!e.reason;
      drawText(fb, font, e.name, 13, y, { color: sel ? COL.white : bad ? COL.dim : COL.light, maxWidth: 216 });
      drawText(fb, font, e.locked ? `TIER ${e.tier}` : `${e.purse}g`, 306, y, { color: bad ? COL.red : COL.gold, align: "right" });
    }
    if (st.top > 0) drawText(fb, font, "^", 300, 34, { color: COL.grey, align: "right" });
    if (st.top + VISIBLE < list.length) drawText(fb, font, "v", 300, 118, { color: COL.grey, align: "right" });
  } else if (st.tab === "tournaments") {
    const list = sim.arenaTournaments();
    st.index = Math.max(0, Math.min(list.length - 1, st.index));
    for (let i = 0; i < list.length; i++) {
      const t = list[i]!;
      const y = LIST_Y + i * (ROW_H + 8);
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H + 6, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H + 6, SELECT_EDGE);
      }
      drawText(fb, font, t.name, 13, y, { color: sel ? COL.white : t.locked ? COL.dim : COL.light, maxWidth: 196 });
      const state = t.locked ? `TIER ${t.tier}` : t.completed ? (t.eliminated ? "RESET" : "CHAMPION") : `ROUND ${t.round + 1}/${t.rounds.length}`;
      drawText(fb, font, state, 306, y, { color: t.locked ? COL.red : t.completed && !t.eliminated ? COL.green : COL.gold, align: "right" });
      drawText(fb, font, `${t.arena.toUpperCase()}  purse ${t.purse}g  fame ${t.rep}`, 13, y + 11, { color: COL.grey, maxWidth: 286 });
    }
  } else if (st.tab === "contracts") {
    const list = sim.arenaContracts();
    st.index = Math.max(0, Math.min(list.length - 1, st.index));
    for (let i = 0; i < list.length; i++) {
      const c = list[i]!;
      const y = LIST_Y + i * (ROW_H + 7);
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H + 5, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H + 5, SELECT_EDGE);
      }
      drawText(fb, font, c.name, 13, y, { color: sel ? COL.white : c.eligible ? COL.light : COL.dim, maxWidth: 196 });
      drawText(fb, font, c.active ? "ACTIVE" : c.eligible ? `${c.advance}g +${c.perWin}/win` : "LOCKED", 306, y, {
        color: c.active ? COL.green : c.eligible ? COL.gold : COL.red,
        align: "right",
      });
      drawText(fb, font, c.sponsor.replace(/^FAC_/, "").replace(/_/g, " "), 13, y + 10, { color: COL.grey, maxWidth: 286 });
    }
  } else {
    const rows = sim.arenaLeaderboard();
    st.index = Math.max(0, Math.min(rows.length - 1, st.index));
    if (st.index < st.top) st.top = st.index;
    if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
    st.top = Math.max(0, Math.min(Math.max(0, rows.length - VISIBLE), st.top));
    for (let r = 0; r < Math.min(VISIBLE, rows.length); r++) {
      const i = st.top + r;
      const f = rows[i]!;
      const y = LIST_Y + r * ROW_H;
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
      }
      drawText(fb, font, `${i + 1}. ${f.name}`, 13, y, { color: sel ? COL.white : f.injured ? COL.dim : COL.light, maxWidth: 176 });
      drawText(fb, font, `${styleLabel(f.style)}  ${Math.round(f.rating)}  ${f.wins}-${f.losses}`, 306, y, {
        color: f.injured ? COL.red : COL.sand,
        align: "right",
      });
    }
    if (st.top > 0) drawText(fb, font, "^", 300, 34, { color: COL.grey, align: "right" });
    if (st.top + VISIBLE < rows.length) drawText(fb, font, "v", 300, 118, { color: COL.grey, align: "right" });
  }

  // Detail.
  drawPanel(fb, 6, 134, 308, 46);
  let detail = "";
  if (st.tab === "events") {
    const e = sim.arenaEventsAvailable()[st.index];
    detail = e ? `${e.desc} Arena: ${e.arena}. Crowd ${e.crowd}. ${e.reason ? `[${e.reason}]` : ""}` : "No bouts posted.";
  } else if (st.tab === "tournaments") {
    const t = sim.arenaTournaments()[st.index];
    detail = t
      ? `${t.desc} Next: ${t.rounds[Math.min(t.round, t.rounds.length - 1)] ?? "-"}${t.locked ? ` [Rank ${t.tier - 1}+ needed]` : ""}`
      : "No tournaments posted.";
  } else if (st.tab === "contracts") {
    const c = sim.arenaContracts()[st.index];
    detail = c
      ? `${c.desc} ${c.active ? "ENTER drops this contract." : !c.eligible ? `[${c.reason ?? "Locked"}]` : "ENTER signs: collect advance now."}`
      : "No sponsors.";
  } else {
    const f = sim.arenaLeaderboard()[st.index];
    detail = f
      ? `${f.name}: ${styleLabel(f.style)}, rating ${Math.round(f.rating)}, streak ${f.streak}${f.injured ? ", injured" : ""}${f.sponsor ? `, sponsored by ${f.sponsor}` : ""}. Latest: ${a.results[0]?.text ?? "no bouts yet"}.`
      : "No fighters ranked.";
  }
  const lines = wrapText(font, detail, 298).slice(0, 3);
  for (let i = 0; i < lines.length; i++) drawText(fb, font, lines[i]!, 11, 139 + i * 11, { color: i === 0 ? COL.light : COL.sand, maxWidth: 298 });

  if (st.message) {
    fb.fillRect(8, 183, 304, 10, pal(RAMP.GREY, 0));
    drawText(fb, font, st.message, SCREEN_W / 2, 184, { color: st.ok ? COL.green : COL.red, align: "center", maxWidth: 300 });
  }
  drawText(fb, font, "LEFT/RIGHT TAB  ENTER FIGHT  ESC LEAVE", SCREEN_W / 2, 193, { color: COL.grey, align: "center" });
}
