/**
 * M3 spell schools: nine schools, per-school mastery ranks (0..5), spell
 * learning and quick-cast definitions. Pure + deterministic so both the field
 * runtime and Academy/exam tests share exactly the same progression rules.
 */
import type { CharacterState } from "./character.ts";
import { unlockSpell, unlockWeapon } from "./character.ts";
import type { SpellDef, SpellEffectDef, SpellSchool, WorldContent } from "./content.ts";
import { SPELL_SCHOOLS } from "./content.ts";
import type { SimEvent } from "./events.ts";

export const MAX_SCHOOL_RANK = 5;

export interface SchoolProgress {
  rank: number;
  xp: number;
}

export type SchoolState = Record<SpellSchool, SchoolProgress>;

export function schoolXpToNext(rank: number): number {
  if (rank >= MAX_SCHOOL_RANK) return Infinity;
  return 30 + rank * 45;
}

export function createSchoolState(): SchoolState {
  const out = {} as SchoolState;
  for (const s of SPELL_SCHOOLS) out[s] = { rank: 0, xp: 0 };
  return out;
}

export function cloneSchoolState(s: SchoolState | undefined): SchoolState {
  const out = createSchoolState();
  if (!s) return out;
  for (const school of SPELL_SCHOOLS) {
    const p = s[school];
    if (!p) continue;
    out[school] = { rank: Math.max(0, Math.min(MAX_SCHOOL_RANK, Math.floor(p.rank ?? 0))), xp: Math.max(0, p.xp ?? 0) };
  }
  return out;
}

export function ensureSchools(c: CharacterState): SchoolState {
  c.schools ??= createSchoolState();
  for (const s of SPELL_SCHOOLS) {
    if (!c.schools[s]) c.schools[s] = { rank: 0, xp: 0 };
  }
  return c.schools;
}

export interface SchoolPracticeResult {
  rankUp: boolean;
  rank: number;
  gainedXp: number;
}

export function practiceSchool(c: CharacterState, school: SpellSchool, amount: number): SchoolPracticeResult {
  const schools = ensureSchools(c);
  const st = schools[school];
  const before = st.rank;
  if (before >= MAX_SCHOOL_RANK) return { rankUp: false, rank: before, gainedXp: 0 };
  let gains = Math.max(0, amount);
  st.xp += gains;
  while (st.rank < MAX_SCHOOL_RANK && st.xp >= schoolXpToNext(st.rank)) {
    st.xp -= schoolXpToNext(st.rank);
    st.rank++;
  }
  if (st.rank >= MAX_SCHOOL_RANK) st.xp = 0;
  return { rankUp: st.rank > before, rank: st.rank, gainedXp: gains };
}

export function schoolRank(c: CharacterState, school: SpellSchool): number {
  return ensureSchools(c)[school].rank;
}

/** Minimum school rank required before learning a spell of rank R (R-1). */
export function spellSchoolRequirement(spell: SpellDef): number {
  return Math.max(0, (spell.rank ?? 1) - 1);
}

export function canLearnSpell(c: CharacterState, content: WorldContent, spellId: string, bypassReq = false): { ok: boolean; reason?: string } {
  const sp = content.spells[spellId];
  if (!sp) return { ok: false, reason: "Unknown spell." };
  if (c.spells.includes(spellId)) return { ok: false, reason: "Already learned." };
  if (!bypassReq && schoolRank(c, sp.school) < spellSchoolRequirement(sp)) {
    return { ok: false, reason: `Needs ${sp.school} school rank ${spellSchoolRequirement(sp)}.` };
  }
  return { ok: true };
}

export interface LearnSpellResult {
  ok: boolean;
  reason?: string;
  events: SimEvent[];
}

/** Learn a spell: unlocks it (and any runtime weapon it backs) and grants a little school practice. */
export function learnSpell(c: CharacterState, content: WorldContent, spellId: string, bypassReq = false): LearnSpellResult {
  const sp = content.spells[spellId];
  const check = canLearnSpell(c, content, spellId, bypassReq);
  if (!check.ok) return { ok: false, reason: check.reason, events: [] };
  unlockSpell(c, spellId);
  if (sp!.unlockWeapon) unlockWeapon(c, sp!.unlockWeapon);
  const events: SimEvent[] = [{ type: "message", text: `Learned spell: ${sp!.name} (${sp!.school}).` }];
  const res = practiceSchool(c, sp!.school, 8 + sp!.rank * 4);
  if (res.rankUp) events.push({ type: "message", text: `${sp!.school[0]!.toUpperCase()}${sp!.school.slice(1)} school advanced to rank ${res.rank}.` });
  return { ok: true, events };
}

/** Human-readable school name for UI. */
export function schoolName(school: SpellSchool): string {
  return school[0]!.toUpperCase() + school.slice(1);
}

export interface CastResult {
  ok: boolean;
  reason?: string;
  events: SimEvent[];
  spell?: SpellDef;
  effect?: SpellEffectDef;
  manaCost?: number;
}

/**
 * Validate and resolve a quick-cast. Mana itself lives on the runtime player;
 * the caller checks/spends `manaCost`. This applies practice + school mastery
 * and returns the effect payload the runtime should execute.
 */
export function prepareCast(c: CharacterState, content: WorldContent, spellId: string): CastResult {
  const sp = content.spells[spellId];
  if (!sp) return { ok: false, reason: "Unknown spell.", events: [] };
  if (!c.spells.includes(spellId)) return { ok: false, reason: "Spell not learned.", events: [] };
  if (!sp.effect) return { ok: false, reason: "That spell has no field effect.", events: [] };
  const events: SimEvent[] = [];
  const gained = 5 + sp.rank * 3;
  const res = practiceSchool(c, sp.school, gained);
  if (res.rankUp) events.push({ type: "message", text: `${schoolName(sp.school)} school advanced to rank ${res.rank}!` });
  // Mastery adds a small deterministic bonus to damage/heal/shield magnitudes.
  const mastery = schoolRank(c, sp.school);
  const scaled: SpellEffectDef = { ...sp.effect };
  if (scaled.amount !== undefined && (scaled.kind === "damage" || scaled.kind === "heal" || scaled.kind === "shield")) {
    scaled.amount = Math.round(scaled.amount * (1 + mastery * 0.08));
  }
  return { ok: true, events, spell: sp, effect: scaled, manaCost: sp.manaCost };
}

/** Spells known by the character that have a field effect, in content order. */
export function knownFieldSpells(c: CharacterState, content: WorldContent): SpellDef[] {
  return content.spellList.filter((s) => c.spells.includes(s.id) && !!s.effect);
}

/** Every spell belonging to a school (UI/Academy listings). */
export function spellsOfSchool(content: WorldContent, school: SpellSchool): SpellDef[] {
  return content.spellList.filter((s) => s.school === school);
}

/** Coarse mastery tier label for UI. */
export function schoolRankLabel(rank: number): string {
  if (rank <= 0) return "Uninitiated";
  if (rank === 1) return "Initiate";
  if (rank === 2) return "Adept";
  if (rank === 3) return "Adept II";
  if (rank === 4) return "Master";
  return "Archmaster";
}
