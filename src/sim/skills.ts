/**
 * Six use-based skills. Skills improve through practice (effects with
 * type "practice", combat, trade, sneaking) and can be trained for gold.
 * Pure + deterministic (no RNG needed).
 */
import type { SkillId } from "./content.ts";
import { SKILL_IDS } from "./content.ts";

export const MAX_SKILL_LEVEL = 8;

/** XP needed to advance from `level` to `level + 1`. */
export function xpToNext(level: number): number {
  if (level >= MAX_SKILL_LEVEL) return Infinity;
  return 50 + level * 40;
}

export interface SkillState {
  levels: Record<SkillId, number>;
  /** Progress within the current level (0 .. xpToNext(level)). */
  xp: Record<SkillId, number>;
}

export interface SkillInfo {
  name: string;
  short: string;
  desc: string;
  /** What in-game actions practice this skill. */
  practice: string;
}

export const SKILL_INFO: Record<SkillId, SkillInfo> = {
  SKILL_SWORD_SHIELD: {
    name: "Sword & Shield",
    short: "SWORD",
    desc: "Blade work, parrying and shield discipline. Improves damage and poise.",
    practice: "Melee fighting with sword and shield",
  },
  SKILL_TWO_HANDED_AXES: {
    name: "Two-Handed Axes",
    short: "AXES",
    desc: "Heavy chopping blows that stagger foes.",
    practice: "Fighting with axes and heavy tools",
  },
  SKILL_ARCHERY: {
    name: "Archery",
    short: "BOW",
    desc: "Bow draw, aim and steady hands at range.",
    practice: "Landing bow shots",
  },
  SKILL_POLEARMS: {
    name: "Polearms & Spears",
    short: "SPEAR",
    desc: "Reach, formation discipline and the cold patience of a point held steady.",
    practice: "Fighting with spears and polearms",
  },
  SKILL_SNEAK_INFILTRATION: {
    name: "Sneak & Infiltration",
    short: "SNEAK",
    desc: "Moving unseen, picking locks and reading guarded places.",
    practice: "Sneaking past danger and infiltration routes",
  },
  SKILL_SPEECH_TRADE: {
    name: "Speech & Trade",
    short: "SPEECH",
    desc: "Persuasion, haggling and the reading of people.",
    practice: "Trading, negotiating and settling disputes",
  },
  SKILL_SURVIVAL_TRACKING: {
    name: "Survival & Tracking",
    short: "SURVIVAL",
    desc: "Reading tracks, weather and country.",
    practice: "Reading tracks and surviving the wilds",
  },
  SKILL_CRAFTING_SMITHING: {
    name: "Crafting & Smithing",
    short: "CRAFT",
    desc: "Hammer, rivet, edge and fit. Turns raw material into useful gear.",
    practice: "Smithing, repairs and crafting at a bench",
  },
  SKILL_ALCHEMY: {
    name: "Alchemy",
    short: "ALCH",
    desc: "Distilling, mixing and binding the useful parts of bitter things.",
    practice: "Brewing draughts and working alchemical recipes",
  },
  SKILL_COOKING_HERBALISM: {
    name: "Cooking & Herbalism",
    short: "COOK",
    desc: "Food, poultices and field remedies made from what the land offers.",
    practice: "Cooking meals and preparing herbal remedies",
  },
  SKILL_VEIL_MAGIC: {
    name: "Veil Magic",
    short: "VEIL",
    desc: "Discipline of the Veil: breath, shape and the cost of holding both.",
    practice: "Casting spells and studying magic",
  },
  SKILL_SCHOLARSHIP_LORE: {
    name: "Scholarship & Lore",
    short: "LORE",
    desc: "Reading, memory, old tongues and the habit of asking the right question.",
    practice: "Study, exams, reading and learned conversation",
  },
};

export function createSkillState(initial: Partial<Record<SkillId, number>> = {}): SkillState {
  const levels = {} as Record<SkillId, number>;
  const xp = {} as Record<SkillId, number>;
  for (const id of SKILL_IDS) {
    levels[id] = Math.max(0, Math.min(MAX_SKILL_LEVEL, initial[id] ?? 0));
    xp[id] = 0;
  }
  return { levels, xp };
}

export interface PracticeResult {
  leveled: boolean;
  level: number;
  gainedXp: number;
}

/** Add practice XP to a skill, levelling up as thresholds are crossed. */
export function practiceSkill(state: SkillState, id: SkillId, amount: number): PracticeResult {
  const before = state.levels[id];
  if (before >= MAX_SKILL_LEVEL) return { leveled: false, level: before, gainedXp: 0 };
  let level = before;
  let xp = state.xp[id] + Math.max(0, amount);
  while (level < MAX_SKILL_LEVEL && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level++;
  }
  if (level >= MAX_SKILL_LEVEL) xp = 0;
  state.levels[id] = level;
  state.xp[id] = xp;
  return { leveled: level > before, level, gainedXp: Math.max(0, amount) };
}

/** Raise a skill by one whole level directly (training). Returns new level. */
export function trainSkill(state: SkillState, id: SkillId): number {
  const next = Math.min(MAX_SKILL_LEVEL, state.levels[id] + 1);
  state.levels[id] = next;
  state.xp[id] = 0;
  return next;
}

/** Rough descriptive tier of a skill level. */
export function skillTier(level: number): string {
  if (level <= 0) return "Untrained";
  if (level === 1) return "Novice";
  if (level === 2) return "Apprentice";
  if (level <= 4) return "Journeyman";
  if (level <= 6) return "Adept";
  if (level <= 7) return "Expert";
  return "Master";
}

/** Fraction 0..1 toward the next level, for UI bars. */
export function skillProgress(state: SkillState, id: SkillId): number {
  const level = state.levels[id];
  if (level >= MAX_SKILL_LEVEL) return 1;
  const need = xpToNext(level);
  return need > 0 ? Math.max(0, Math.min(1, state.xp[id] / need)) : 0;
}

export function cloneSkillState(s: SkillState): SkillState {
  return {
    levels: { ...s.levels },
    xp: { ...s.xp },
  };
}
