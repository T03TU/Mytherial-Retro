/**
 * Underworld fence overlay: sell carried goods for a cut, take underworld jobs,
 * and manage heat/bounty in the local district. Dark panels keep text readable.
 */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, wrapText, COL } from "../engine/video/text.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { fenceForMap, bribeCost } from "../sim/underworld.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";
import type { UiKeys } from "./trade.ts";

export type FenceTab = "sell" | "jobs" | "heat";
const TABS: Array<{ id: FenceTab; label: string }> = [
  { id: "sell", label: "SELL" },
  { id: "jobs", label: "JOBS" },
  { id: "heat", label: "HEAT" },
];

export interface FenceUiState {
  tab: FenceTab;
  index: number;
  top: number;
  message: string;
  messageT: number;
  ok: boolean;
}

export function createFenceState(): FenceUiState {
  return { tab: "sell", index: 0, top: 0, message: "", messageT: 0, ok: true };
}

const VISIBLE = 7;
const LIST_Y = 38;
const ROW_H = 13;

function rowCount(wr: WorldRuntime, tab: FenceTab): number {
  if (tab === "sell") return wr.sim.fenceInventory().length;
  if (tab === "jobs") return wr.sim.underworldJobs().length;
  return 2; // bribe, pay bounty
}

function flash(st: FenceUiState, text: string, ok: boolean): void {
  st.message = text;
  st.ok = ok;
  st.messageT = 4.2;
}

export function updateFence(st: FenceUiState, wr: WorldRuntime, keys: UiKeys, dt: number): { closed: boolean; sfx?: string } {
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

  if (keys.confirm) {
    if (st.tab === "sell") {
      const inv = wr.sim.fenceInventory();
      const row = inv[st.index];
      if (!row) return { closed: false, sfx: "spell_fail" };
      const res = wr.sim.sellToFence(row.itemId, 1);
      const text = res.events.find((e) => e.type === "message")?.text ?? (res.ok ? "Sold." : (res.reason ?? "The fence shakes his head."));
      flash(st, text, !!res.ok);
      if (res.ok) {
        wr.refreshFromSim();
        const after = rowCount(wr, st.tab);
        if (st.index >= after) st.index = Math.max(0, after - 1);
      }
      return { closed: false, sfx: res.ok ? "pickup_gold" : "spell_fail" };
    }
    if (st.tab === "jobs") {
      const jobs = wr.sim.underworldJobs();
      const job = jobs[st.index];
      if (!job) return { closed: false, sfx: "spell_fail" };
      const res = wr.sim.workJob(job.id);
      const text = res.events.find((e) => e.type === "message")?.text ?? (res.ok ? "Job done." : (res.reason ?? "Cannot take that job."));
      flash(st, text, !!res.ok && res.success !== false);
      if (res.ok) wr.refreshFromSim();
      return { closed: false, sfx: res.ok && res.success !== false ? "pickup_gold" : "spell_fail" };
    }
    // Heat tab.
    if (st.index === 0) {
      const res = wr.sim.bribe();
      const text = res.events.find((e) => e.type === "message")?.text ?? (res.ok ? "A palm is greased." : (res.reason ?? "No one will take the bribe."));
      flash(st, text, !!res.ok);
      if (res.ok) wr.refreshFromSim();
      return { closed: false, sfx: res.ok ? "pickup_gold" : "spell_fail" };
    }
    const res = wr.sim.payBounty();
    const text = res.events.find((e) => e.type === "message")?.text ?? (res.ok ? "Bounty cleared." : (res.reason ?? "No bounty to clear."));
    flash(st, text, !!res.ok);
    if (res.ok) wr.refreshFromSim();
    return { closed: false, sfx: res.ok ? "pickup_gold" : "spell_fail" };
  }
  return { closed: false };
}

export function drawFence(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: FenceUiState): void {
  const sim = wr.sim;
  const crime = sim.state.crime;
  const mapId = sim.state.currentMap;
  const fence = fenceForMap(wr.content, mapId);
  const mapHeat = crime.heat[mapId] ?? 0;

  fb.clear(pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 16, pal(RAMP.GREY, 2));
  fb.fillRect(0, 16, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, fence ? fence.name.toUpperCase() : "UNDERWORLD", 8, 4, { color: COL.goldBright, maxWidth: 150 });
  drawText(fb, font, `${sim.state.character.gold}g  HEAT ${mapHeat}  BOUNTY ${crime.bounty}g`, SCREEN_W - 6, 4, {
    color: crime.bounty > 0 || mapHeat >= 20 ? COL.red : COL.sand,
    align: "right",
  });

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

  if (st.tab === "sell") {
    const inv = sim.fenceInventory();
    if (inv.length === 0) {
      drawText(fb, font, "Nothing you carry interests the fence.", 160, 74, { color: COL.grey, align: "center", maxWidth: 290 });
    } else {
      st.index = Math.max(0, Math.min(inv.length - 1, st.index));
      if (st.index < st.top) st.top = st.index;
      if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
      st.top = Math.max(0, Math.min(Math.max(0, inv.length - VISIBLE), st.top));
      for (let r = 0; r < Math.min(VISIBLE, inv.length); r++) {
        const i = st.top + r;
        const row = inv[i]!;
        const y = LIST_Y + r * ROW_H;
        const sel = i === st.index;
        if (sel) {
          fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
          fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
        }
        const name = `${row.offer.itemName} x${row.count}`;
        drawText(fb, font, name, 13, y, { color: sel ? COL.white : COL.light, maxWidth: 168 });
        const tag = row.offer.contraband ? "HOT " : "";
        drawText(fb, font, `${tag}${row.offer.price}g each`, 306, y, {
          color: row.offer.contraband ? COL.red : COL.gold,
          align: "right",
        });
      }
      if (st.top > 0) drawText(fb, font, "^", 300, 34, { color: COL.grey, align: "right" });
      if (st.top + VISIBLE < inv.length) drawText(fb, font, "v", 300, 118, { color: COL.grey, align: "right" });
    }
  } else if (st.tab === "jobs") {
    const jobs = sim.underworldJobs();
    st.index = Math.max(0, Math.min(jobs.length - 1, st.index));
    if (st.index < st.top) st.top = st.index;
    if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
    st.top = Math.max(0, Math.min(Math.max(0, jobs.length - VISIBLE), st.top));
    for (let r = 0; r < Math.min(VISIBLE, jobs.length); r++) {
      const i = st.top + r;
      const j = jobs[i]!;
      const y = LIST_Y + r * ROW_H;
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
      }
      drawText(fb, font, j.name, 13, y, { color: sel ? COL.white : j.available ? COL.light : COL.dim, maxWidth: 184 });
      drawText(fb, font, j.available ? `${j.rewardGold}g  ${j.skill} ${j.skillMin}` : "LOCKED", 306, y, {
        color: j.available ? COL.gold : COL.red,
        align: "right",
      });
    }
  } else {
    const jail = sim.jailMinutesLeft();
    const rows: Array<{ label: string; value: string; ok: boolean }> = [
      { label: "Bribe officials", value: `${bribeCost(crime)}g`, ok: bribeCost(crime) > 0 && sim.state.character.gold >= bribeCost(crime) },
      { label: "Pay off bounty", value: crime.bounty > 0 ? `${crime.bounty}g` : "none", ok: crime.bounty > 0 && sim.state.character.gold >= crime.bounty },
    ];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      const y = LIST_Y + i * ROW_H;
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
      }
      drawText(fb, font, row.label, 13, y, { color: sel ? COL.white : row.ok ? COL.light : COL.dim });
      drawText(fb, font, row.value, 306, y, { color: row.ok ? COL.gold : COL.grey, align: "right" });
    }
    const status = jail > 0
      ? `In the cells: ${jail} min left.`
      : `District heat ${mapHeat}/100. Heat draws watch sweeps.`;
    drawText(fb, font, status, 13, 80, { color: jail > 0 ? COL.red : COL.grey, maxWidth: 292 });
    const gang = fence ? wr.content.underworld.gangs[fence.gang] : undefined;
    if (fence) {
      drawText(fb, font, `${gang?.name ?? "Fence"}: buys at ${Math.round((fence.rate ?? 0) * 100)}% value. Contraband pays +18% and adds heat.`, 13, 94, {
        color: COL.sand,
        maxWidth: 292,
      });
    }
  }

  // Detail / message panel.
  drawPanel(fb, 6, 134, 308, 46);
  let detail = "";
  if (st.tab === "sell") {
    const row = sim.fenceInventory()[st.index];
    detail = row ? `${row.offer.itemName}: ${row.offer.price}g each (${row.offer.contraband ? "contraband" : "goods"}). ENTER sells 1.` : "No goods to fence here.";
  } else if (st.tab === "jobs") {
    const j = sim.underworldJobs()[st.index];
    detail = j ? `${j.desc} ${j.available ? "" : `(${j.reason ?? "Unavailable"})`}` : "No work offered.";
  } else {
    detail = "Bribes halve heat and can clear bounty; paying a bounty clears it outright.";
  }
  const lines = wrapText(font, detail, 298).slice(0, 2);
  for (let i = 0; i < lines.length; i++) drawText(fb, font, lines[i]!, 11, 139 + i * 11, { color: i === 0 ? COL.light : COL.sand, maxWidth: 298 });

  if (st.message) {
    fb.fillRect(8, 183, 304, 10, pal(RAMP.GREY, 0));
    drawText(fb, font, st.message, SCREEN_W / 2, 184, { color: st.ok ? COL.green : COL.red, align: "center", maxWidth: 300 });
  }
  drawText(fb, font, "LEFT/RIGHT TAB  ENTER ACT  ESC LEAVE", SCREEN_W / 2, 193, { color: COL.grey, align: "center" });
}
