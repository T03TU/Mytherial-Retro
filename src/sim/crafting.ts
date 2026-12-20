/**
 * M3 crafting, alchemy, cooking and equipment upgrades (DOM-free, deterministic).
 *
 * Recipes are data-driven (`content/world/recipes.json`). A recipe must be known
 * (either `knownByDefault` or learned through `learnRecipe` / dialogue), needs
 * the right station (`camp`, `bench`, `forge`) and sufficient materials/skill.
 * Upgrade recipes raise an equipment track (melee/ranged/armor/focus, max tier 3).
 */
import type { CharacterState } from "./character.ts";
import { addGold, addItem, removeItem, spendGold } from "./character.ts";
import type { RecipeDef, WorldContent } from "./content.ts";
import type { SimEvent } from "./events.ts";
import { practiceSkill, SKILL_INFO } from "./skills.ts";

export const MAX_UPGRADE_TIER = 3;

export interface EquipmentUpgrades {
  melee: number;
  ranged: number;
  armor: number;
  focus: number;
}

export function defaultUpgrades(): EquipmentUpgrades {
  return { melee: 0, ranged: 0, armor: 0, focus: 0 };
}

export function ensureUpgrades(c: CharacterState): EquipmentUpgrades {
  c.equipment ??= defaultUpgrades();
  for (const k of ["melee", "ranged", "armor", "focus"] as const) {
    c.equipment[k] = Math.max(0, Math.min(MAX_UPGRADE_TIER, Math.floor(c.equipment[k] ?? 0)));
  }
  return c.equipment;
}

export function recipeKnown(c: CharacterState, recipe: RecipeDef): boolean {
  return !!recipe.knownByDefault || (c.recipes ?? []).includes(recipe.id);
}

export function stationLabel(station: string | undefined): string {
  if (!station) return "anywhere";
  if (station === "camp") return "camp fire";
  if (station === "bench") return "workbench";
  if (station === "forge") return "forge";
  return station;
}

export interface CraftCheck {
  ok: boolean;
  reason?: string;
}

export function canCraftRecipe(content: WorldContent, c: CharacterState, recipeId: string, station?: string): CraftCheck {
  const r = content.recipes[recipeId];
  if (!r) return { ok: false, reason: "Unknown recipe." };
  if (!recipeKnown(c, r)) {
    return { ok: false, reason: r.upgrade ? `Recipe not learned: ${r.name}.` : "Recipe not learned yet." };
  }
  if (r.station && station !== r.station) {
    return { ok: false, reason: `Requires a ${stationLabel(r.station)} (${r.station}).` };
  }
  const levels = c.skills.levels;
  if (r.skill && (levels[r.skill] ?? 0) < (r.skillMin ?? 0)) {
    return { ok: false, reason: `Needs ${SKILL_INFO[r.skill].short} ${r.skillMin ?? 0}.` };
  }
  if (r.upgrade) {
    const up = ensureUpgrades(c);
    if ((up[r.upgrade] ?? 0) >= MAX_UPGRADE_TIER) {
      return { ok: false, reason: `${r.upgrade} is already masterwork (tier ${MAX_UPGRADE_TIER}).` };
    }
  }
  if ((r.goldCost ?? 0) > c.gold) return { ok: false, reason: `Needs ${r.goldCost}g.` };
  for (const req of r.requires) {
    if ((c.items[req.item] ?? 0) < req.amount) {
      const name = content.items[req.item]?.name ?? req.item;
      return { ok: false, reason: `Missing ${req.amount}x ${name}.` };
    }
  }
  return { ok: true };
}

export interface CraftResult {
  ok: boolean;
  reason?: string;
  events: SimEvent[];
  /** Upgrade track raised, when an upgrade recipe succeeds. */
  upgraded?: keyof EquipmentUpgrades;
  tier?: number;
  outputs?: Array<{ item: string; amount: number }>;
}

export function craftRecipe(content: WorldContent, c: CharacterState, recipeId: string, station?: string): CraftResult {
  const r = content.recipes[recipeId];
  if (!r) return { ok: false, reason: "Unknown recipe.", events: [] };
  const check = canCraftRecipe(content, c, recipeId, station);
  if (!check.ok) return { ok: false, reason: check.reason, events: [] };
  const events: SimEvent[] = [];
  for (const req of r.requires) removeItem(c, req.item, req.amount);
  if ((r.goldCost ?? 0) > 0) spendGold(c, r.goldCost ?? 0);

  const out: Array<{ item: string; amount: number }> = [];
  if (r.upgrade) {
    const up = ensureUpgrades(c);
    up[r.upgrade] = Math.min(MAX_UPGRADE_TIER, (up[r.upgrade] ?? 0) + 1);
    events.push({ type: "message", text: `Upgraded ${r.upgrade} to tier ${up[r.upgrade]}.` });
  } else {
    // A seasoned crafter squeezes one extra portion from every batch at skill 5+.
    const level = r.skill ? (c.skills.levels[r.skill] ?? 0) : 0;
    const bonus = level >= 5 ? 1 : 0;
    for (const o of r.outputs) {
      const amount = o.amount + bonus;
      const item = content.items[o.item];
      if (item?.playerEffect === "arrows") c.arrows += (item.playerEffectAmount ?? 10) * amount;
      else addItem(c, o.item, amount);
      out.push({ item: o.item, amount });
      events.push({ type: "message", text: `Crafted ${item?.name ?? o.item} x${amount}.` });
    }
  }
  if (r.skill) {
    const res = practiceSkill(c.skills, r.skill, 18 + (r.skillMin ?? 0) * 4);
    if (res.leveled) events.push({ type: "skill", skill: r.skill, level: res.level });
  }
  return { ok: true, events, upgraded: r.upgrade, tier: r.upgrade ? ensureUpgrades(c)[r.upgrade] : undefined, outputs: out };
}

export function learnRecipeFor(c: CharacterState, recipeId: string): boolean {
  c.recipes ??= [];
  if (c.recipes.includes(recipeId)) return false;
  c.recipes.push(recipeId);
  return true;
}

/** Recipes a new character knows without training. */
export function defaultKnownRecipes(content: WorldContent): string[] {
  return content.recipeList.filter((r) => r.knownByDefault).map((r) => r.id);
}

/** Repair a character's recipe list (adds any new knownByDefault recipes). */
export function syncDefaultRecipes(content: WorldContent, c: CharacterState): void {
  c.recipes ??= [];
  for (const id of defaultKnownRecipes(content)) if (!c.recipes.includes(id)) c.recipes.push(id);
}

/** Convenience for tests/tools: total upgrade power multiplied into damage. */
export function upgradeMultiplier(tier: number): number {
  return 1 + Math.max(0, Math.min(MAX_UPGRADE_TIER, tier)) * 0.15;
}

/** Armor upgrade tier adds flat armor points. */
export function upgradeArmorBonus(tier: number): number {
  return Math.max(0, Math.min(MAX_UPGRADE_TIER, tier)) * 2;
}

/** Spending helper used by upgrade tests/tools. */
export function canAfford(c: CharacterState, amount: number): boolean {
  return c.gold >= amount;
}

/** Exposed for UI: add gold wrapper kept here for symmetry with crafting rewards. */
export function grantCraftGold(c: CharacterState, amount: number): void {
  addGold(c, amount);
}
