/** Merchant trade screen: buy/sell tabs with live prices, stock and gold. */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, wrapText, COL } from "../engine/video/text.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";

export interface TradeUiState {
  merchantId: string;
  tab: "buy" | "sell";
  index: number;
  scroll: number;
  message: string;
  messageT: number;
  messageOk: boolean;
}

export interface TradeEntry {
  itemId: string;
  name: string;
  price: number | null;
  /** Stock remaining (buy tab; -1 = unlimited) or number owned (sell tab). */
  count: number;
  desc: string;
  affordable: boolean;
}

export function createTradeState(merchantId: string): TradeUiState {
  return { merchantId, tab: "buy", index: 0, scroll: 0, message: "", messageT: 0, messageOk: true };
}

export function tradeEntries(wr: WorldRuntime, st: TradeUiState): TradeEntry[] {
  const sim = wr.sim;
  const merchant = wr.content.merchants[st.merchantId];
  if (!merchant) return [];
  const gold = sim.state.character.gold;
  const out: TradeEntry[] = [];
  if (st.tab === "buy") {
    for (const itemId of Object.keys(merchant.stock)) {
      const item = wr.content.items[itemId];
      if (!item) continue;
      const price = sim.buyPrice(merchant.id, itemId);
      const stock = sim.stockOf(merchant.id, itemId);
      out.push({
        itemId,
        name: item.name,
        price,
        count: stock,
        desc: item.desc,
        affordable: stock !== 0 && price !== null && gold >= price,
      });
    }
  } else {
    const items = sim.state.character.items;
    for (const itemId of Object.keys(items)) {
      const owned = items[itemId] ?? 0;
      if (owned <= 0) continue;
      const item = wr.content.items[itemId];
      if (!item) continue;
      const price = sim.sellPrice(merchant.id, itemId);
      if (price === null) continue;
      out.push({ itemId, name: item.name, price, count: owned, desc: item.desc, affordable: true });
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
  }
  return out;
}

export interface UiKeys {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
  tab?: boolean;
  pageUp?: boolean;
  pageDown?: boolean;
  secondary?: boolean;
}

export interface TradeUpdateResult {
  closed: boolean;
  sfx?: string;
}

const VISIBLE_ROWS = 8;

function clampTradeIndex(st: TradeUiState, len: number): void {
  if (len <= 0) {
    st.index = 0;
    st.scroll = 0;
    return;
  }
  st.index = Math.max(0, Math.min(len - 1, st.index));
  if (st.index < st.scroll) st.scroll = st.index;
  if (st.index >= st.scroll + VISIBLE_ROWS) st.scroll = st.index - VISIBLE_ROWS + 1;
  st.scroll = Math.max(0, Math.min(Math.max(0, len - VISIBLE_ROWS), st.scroll));
}

export function updateTrade(st: TradeUiState, wr: WorldRuntime, keys: UiKeys, dt: number): TradeUpdateResult {
  if (st.messageT > 0) {
    st.messageT -= dt;
    if (st.messageT <= 0) st.message = "";
  }
  if (keys.back) return { closed: true, sfx: "menu_select" };
  if (keys.tab || keys.left || keys.right) {
    st.tab = st.tab === "buy" ? "sell" : "buy";
    st.index = 0;
    st.scroll = 0;
    return { closed: false, sfx: "menu_move" };
  }
  const entries = tradeEntries(wr, st);
  if (keys.up && entries.length > 0) {
    st.index = (st.index - 1 + entries.length) % entries.length;
    clampTradeIndex(st, entries.length);
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.down && entries.length > 0) {
    st.index = (st.index + 1) % entries.length;
    clampTradeIndex(st, entries.length);
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.confirm && entries.length > 0) {
    const e = entries[st.index]!;
    const res = st.tab === "buy" ? wr.sim.buyItem(st.merchantId, e.itemId, 1) : wr.sim.sellItem(st.merchantId, e.itemId, 1);
    if (res.ok) {
      wr.refreshFromSim();
      const msgEv = res.events.find((ev) => ev.type === "message");
      st.message = msgEv && msgEv.type === "message" ? msgEv.text : st.tab === "buy" ? `Bought ${e.name}.` : `Sold ${e.name}.`;
      st.messageOk = true;
      st.messageT = 3.5;
      // Lists can shrink or vanish; re-clamp against the refreshed entries.
      clampTradeIndex(st, tradeEntries(wr, st).length);
      return { closed: false, sfx: st.tab === "buy" ? "pickup_gold" : "menu_select" };
    }
    st.message = res.reason ?? "Cannot trade that.";
    st.messageOk = false;
    st.messageT = 2.5;
    return { closed: false, sfx: "spell_fail" };
  }
  return { closed: false };
}

export function drawTrade(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: TradeUiState): void {
  fb.clear(pal(RAMP.GREY, 1));
  const merchant = wr.content.merchants[st.merchantId];
  const npc = merchant ? wr.content.npcs[merchant.npc] : undefined;

  // Header band.
  fb.fillRect(0, 0, SCREEN_W, 16, pal(RAMP.GREY, 2));
  fb.fillRect(0, 16, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, (merchant?.name ?? "Merchant").toUpperCase(), 8, 4, { color: COL.goldBright });
  drawText(fb, font, `GOLD ${wr.sim.state.character.gold}`, SCREEN_W - 8, 4, { color: COL.goldBright, align: "right" });

  // Tabs.
  const tabs: Array<{ id: "buy" | "sell"; label: string }> = [
    { id: "buy", label: "BUY" },
    { id: "sell", label: "SELL" },
  ];
  for (let i = 0; i < tabs.length; i++) {
    const tab = tabs[i]!;
    const x = 8 + i * 62;
    const active = st.tab === tab.id;
    fb.fillRect(x, 20, 56, 14, active ? SELECT_BG : pal(RAMP.GREY, 2));
    fb.outlineRect(x, 20, 56, 14, active ? SELECT_EDGE : pal(RAMP.GREY, 5));
    drawText(fb, font, tab.label, x + 28, 23, { color: active ? COL.goldBright : COL.grey, align: "center" });
  }
  if (npc) drawText(fb, font, npc.name, SCREEN_W - 8, 23, { color: COL.sand, align: "right" });

  // Entries list.
  drawPanel(fb, 6, 36, 308, 102);
  const entries = tradeEntries(wr, st);
  clampTradeIndex(st, entries.length);
  if (entries.length === 0) {
    drawText(fb, font, st.tab === "buy" ? "Nothing for sale." : "Nothing they want to buy.", SCREEN_W / 2, 82, { color: COL.grey, align: "center" });
  } else {
    const gold = wr.sim.state.character.gold;
    for (let row = 0; row < VISIBLE_ROWS; row++) {
      const idx = st.scroll + row;
      const e = entries[idx];
      if (!e) break;
      const y = 40 + row * 12;
      const selected = idx === st.index;
      if (selected) {
        fb.fillRect(9, y - 2, 302, 12, SELECT_BG);
        fb.fillRect(9, y - 2, 302, 1, SELECT_EDGE);
        fb.fillRect(9, y + 9, 302, 1, SELECT_EDGE);
      }
      const soldOut = st.tab === "buy" && e.count === 0;
      const priceColor = soldOut ? COL.dim : e.price !== null && st.tab === "buy" && gold < e.price ? COL.red : selected ? COL.goldBright : COL.gold;
      drawText(fb, font, e.name, 12, y, { color: soldOut ? COL.dim : selected ? COL.white : COL.light, maxWidth: 152 });
      let countText = "";
      if (st.tab === "buy") countText = e.count < 0 ? "unlimited" : e.count === 0 ? "sold out" : `x${e.count}`;
      else countText = `have ${e.count}`;
      drawText(fb, font, countText, 240, y, { color: soldOut ? COL.red : COL.grey, align: "right" });
      drawText(fb, font, e.price !== null ? `${e.price}g` : "-", 308, y, { color: priceColor, align: "right" });
    }
    // Scroll markers.
    if (st.scroll > 0) drawText(fb, font, "^", 311, 36, { color: COL.gold, align: "right" });
    if (st.scroll + VISIBLE_ROWS < entries.length) drawText(fb, font, "v", 311, 129, { color: COL.gold, align: "right" });
  }

  // Details panel.
  drawPanel(fb, 6, 140, 308, 40);
  const sel = entries[st.index];
  if (sel) {
    drawText(fb, font, sel.name, 12, 143, { color: COL.goldBright, maxWidth: 296 });
    const lines = wrapText(font, sel.desc, 296);
    for (let i = 0; i < Math.min(3, lines.length); i++) {
      drawText(fb, font, lines[i]!, 12, 153 + i * 8, { color: COL.light });
    }
  } else {
    drawText(fb, font, st.tab === "buy" ? "The merchant's wares are laid out on the counter." : "Your pack holds nothing they want.", 12, 154, { color: COL.grey, maxWidth: 296 });
  }

  // Feedback message + hint.
  if (st.message) drawText(fb, font, st.message, SCREEN_W / 2, 182, { color: st.messageOk ? COL.green : COL.red, align: "center", maxWidth: 312 });
  drawText(fb, font, "ENTER TRADE  TAB SWITCH  ESC LEAVE", SCREEN_W / 2, 191, { color: COL.grey, align: "center" });
}
