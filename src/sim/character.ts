/**
 * Player character: origin, background kit, appearance and inventory.
 */
import type { BackgroundDef, OriginId, SkillId, WorldContent } from "./content.ts";
import { createSkillState, type SkillState } from "./skills.ts";
import { cloneSchoolState, createSchoolState, type SchoolState } from "./spells.ts";
import { defaultKnownRecipes, defaultUpgrades, ensureUpgrades, type EquipmentUpgrades } from "./crafting.ts";

export interface AppearanceState {
  gender: string;
  face: string;
  hair: string;
  skin: string;
  build: string;
}

export interface CharacterState {
  name: string;
  origin: OriginId;
  background: string;
  appearance: AppearanceState;
  gold: number;
  items: Record<string, number>;
  /** Weapon ids available in the weapon wheel (sword/axe/bow/ember/heal). */
  weapons: string[];
  /** Magic the character has learned (e.g. "ember" from the Old Barrow). */
  spells: string[];
  arrows: number;
  /** Flat damage reduction from kit/gambeson. */
  armor: number;
  skills: SkillState;
  lead: string;
  created: boolean;
  /** M3: known recipe ids. */
  recipes: string[];
  /** M3: companion NPC ids currently following the player. */
  companions: string[];
  /** M3: owned mount ids / tokens. */
  mounts: string[];
  /** M3: active mount id, or null. */
  activeMount: string | null;
  /** M3: unlocked travel modes/keys (boat, swim, ladder, etc.). */
  travel: string[];
  /** M3: per-school spell mastery (rank + xp). */
  schools: SchoolState;
  /** M3: crafted equipment upgrade tiers (melee/ranged/armor/focus, 0..3). */
  equipment: EquipmentUpgrades;
}

export interface CharacterOptions {
  name?: string;
  origin: OriginId;
  background: string;
  appearance?: Partial<AppearanceState>;
}

export function defaultAppearance(): AppearanceState {
  return { gender: "woman", face: "weathered", hair: "cropped", skin: "russet", build: "lithe" };
}

export function createCharacter(content: WorldContent, opts: CharacterOptions): CharacterState {
  const bg: BackgroundDef = content.background(opts.background);
  if (bg.origin !== opts.origin) {
    throw new Error(`Background ${bg.id} does not belong to origin ${opts.origin}`);
  }
  const name = (opts.name ?? "").trim().slice(0, 18) || "Wanderer";
  const skills: SkillState = createSkillState();
  for (const sk of bg.skills) skills.levels[sk] = Math.max(1, skills.levels[sk]);
  const items: Record<string, number> = {};
  for (const id of bg.items) items[id] = (items[id] ?? 0) + 1;
  // Arrows: hunters start with a fuller quiver.
  const arrows = bg.arrows > 0 ? bg.arrows : 18;
  const weapons = Array.from(new Set([...bg.unlockWeapons, "heal"]));
  return {
    name,
    origin: opts.origin,
    background: bg.id,
    appearance: { ...defaultAppearance(), ...(opts.appearance ?? {}) },
    gold: Math.max(0, bg.gold),
    items,
    weapons,
    spells: [],
    arrows,
    armor: Math.max(0, bg.armor),
    skills,
    lead: bg.lead,
    created: true,
    recipes: defaultKnownRecipes(content),
    companions: [],
    mounts: [],
    activeMount: null,
    travel: [],
    schools: createSchoolState(),
    equipment: defaultUpgrades(),
  };
}

export function addItem(char: CharacterState, id: string, n = 1): void {
  const next = (char.items[id] ?? 0) + n;
  if (next <= 0) delete char.items[id];
  else char.items[id] = next;
}

export function removeItem(char: CharacterState, id: string, n = 1): boolean {
  const have = char.items[id] ?? 0;
  if (have < n) return false;
  addItem(char, id, -n);
  return true;
}

export function itemCount(char: CharacterState, id: string): number {
  return char.items[id] ?? 0;
}

export function hasItem(char: CharacterState, id: string): boolean {
  return (char.items[id] ?? 0) > 0;
}

export function addGold(char: CharacterState, n: number): number {
  char.gold = Math.max(0, char.gold + n);
  return char.gold;
}

export function spendGold(char: CharacterState, n: number): boolean {
  if (n < 0 || char.gold < n) return false;
  char.gold -= n;
  return true;
}

export function unlockWeapon(char: CharacterState, id: string): boolean {
  if (char.weapons.includes(id)) return false;
  char.weapons.push(id);
  return true;
}

export function unlockSpell(char: CharacterState, id: string): boolean {
  if (char.spells.includes(id)) return false;
  char.spells.push(id);
  return true;
}

export function hasSpell(char: CharacterState, id: string): boolean {
  return char.spells.includes(id);
}

/** Weapon ids ordered by canonical slot order (sword, axe, bow, ember, heal). */
export const WEAPON_ORDER = ["sword", "axe", "bow", "ember", "heal"];

export function orderedWeapons(char: CharacterState): string[] {
  return WEAPON_ORDER.filter((w) => char.weapons.includes(w));
}

export function cloneCharacter(c: CharacterState): CharacterState {
  return {
    ...c,
    appearance: { ...c.appearance },
    items: { ...c.items },
    weapons: [...c.weapons],
    spells: [...c.spells],
    skills: { levels: { ...c.skills.levels }, xp: { ...c.skills.xp } },
    recipes: [...(c.recipes ?? [])],
    companions: [...(c.companions ?? [])],
    mounts: [...(c.mounts ?? [])],
    travel: [...(c.travel ?? [])],
    activeMount: c.activeMount ?? null,
    schools: cloneSchoolState(c.schools),
    equipment: { ...ensureUpgrades(c) },
  };
}

/** Starting skill list helper for UI. */
export function backgroundSkills(content: WorldContent, bgId: string): SkillId[] {
  return content.background(bgId).skills;
}
