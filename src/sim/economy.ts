/**
 * Dynamic economy: prices react to scenario resolution, tension, disruption
 * shocks, faction standing, relationship and Speech & Trade skill. Merchant
 * stock depletes when bought and can be disrupted by outcomes.
 */
import type { ItemDef, MerchantDef, OutcomeDef, SkillId, WorldContent } from "./content.ts";

export interface EconomyState {
  /** Number of units sold per merchant per item. */
  sold: Record<string, Record<string, number>>;
  /** Set true when merchants restock (dawn each day). */
  lastRestockDay: number;
}

export function createEconomyState(): EconomyState {
  return { sold: {}, lastRestockDay: 1 };
}

export interface PriceFactors {
  /** Outcome price multiplier (or 1 before resolution). */
  outcomeMult: number;
  /** Scenario tension 0..100. */
  tension: number;
  /** Disruption shock 0..2 from off-screen events / sparks. */
  priceShock: number;
  /** Speech & Trade level. */
  speechLevel: number;
  /** Merchant NPC relationship -100..100. */
  rel: number;
  /** Faction standing -100..100 of merchant's faction. */
  faction: number;
  /** Extra outcome-specific disruption (items delisted). */
  tradeDisrupted: number;
}

export function priceFactors(
  content: WorldContent,
  outcome: OutcomeDef | null,
  tension: number,
  priceShock: number,
  speechLevel: number,
  npcRel: number,
  factionStanding: number,
): PriceFactors {
  return {
    outcomeMult: outcome ? outcome.priceMult : 1,
    tension,
    priceShock,
    speechLevel,
    rel: npcRel,
    faction: factionStanding,
    tradeDisrupted: outcome ? outcome.tradeDisrupted : 0,
  };
}

/** Effective buy price (gold) of an item at a merchant. */
export function buyPrice(item: ItemDef, merchant: MerchantDef, f: PriceFactors): number {
  const shared = 1 + f.tension * 0.0025 + f.priceShock * 0.22; // tension 100 => +25%, shock 1 => +22%
  const social = 1 - Math.min(0.18, f.speechLevel * 0.022) - clamp(f.rel, -100, 100) * 0.0008 - clamp(f.faction, -100, 100) * 0.0005;
  const raw = item.value * merchant.priceMult * f.outcomeMult * shared * social;
  return Math.max(1, Math.round(raw));
}

/** Gold the merchant pays for an item. */
export function sellPrice(item: ItemDef, merchant: MerchantDef, f: PriceFactors): number {
  const social = 1 + Math.min(0.25, f.speechLevel * 0.03) + clamp(f.rel, -100, 100) * 0.001;
  const pressure = 1 - f.tension * 0.0015 - f.priceShock * 0.1;
  const raw = item.value * 0.45 * f.outcomeMult * social * Math.max(0.5, pressure);
  return Math.max(1, Math.round(raw));
}

/** Does the merchant buy this item kind from the player? */
export function merchantBuys(merchant: MerchantDef, item: ItemDef): boolean {
  if (item.kind === "quest") return false;
  return item.kind === "trade" || item.kind === "trophy" || merchant.buys.includes(item.id);
}

/** Base stock of an item (0 when disrupted), before depletion. */
export function baseStock(itemId: string, merchant: MerchantDef, f: PriceFactors, content: WorldContent): number {
  const base = merchant.stock[itemId];
  if (base === undefined) return 0;
  if (base < 0) {
    // Unlimited staples are never disrupted.
    return base;
  }
  if (f.tradeDisrupted <= 0) return base;
  // Disruption removes the first N finite stock lines (ordered by value desc).
  const finite = Object.keys(merchant.stock)
    .filter((id) => (merchant.stock[id] ?? 0) > 0)
    .sort((a, b) => (content.items[b]?.value ?? 0) - (content.items[a]?.value ?? 0) || a.localeCompare(b));
  const disrupted = new Set(finite.slice(0, f.tradeDisrupted));
  return disrupted.has(itemId) ? 0 : base;
}

export function remainingStock(
  itemId: string,
  merchant: MerchantDef,
  econ: EconomyState,
  f: PriceFactors,
  content: WorldContent,
): number {
  const base = baseStock(itemId, merchant, f, content);
  if (base < 0) return -1; // unlimited
  const sold = econ.sold[merchant.id]?.[itemId] ?? 0;
  return Math.max(0, base - sold);
}

export function recordSale(econ: EconomyState, merchantId: string, itemId: string, qty = 1): void {
  let bag = econ.sold[merchantId];
  if (!bag) {
    bag = {};
    econ.sold[merchantId] = bag;
  }
  bag[itemId] = (bag[itemId] ?? 0) + qty;
}

/** Called at dawn: merchants restock depleted wares. */
export function restock(econ: EconomyState, day: number): boolean {
  if (econ.lastRestockDay === day) return false;
  econ.lastRestockDay = day;
  econ.sold = {};
  return true;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
