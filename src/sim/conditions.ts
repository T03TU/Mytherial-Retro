/**
 * Condition evaluation and variant text resolution. Every dialogue line,
 * choice and interaction is gated on what the character actually knows:
 * background, skills, evidence, rumours, relationship, faction standing,
 * scenario beat/outcome, time of day and weather.
 */
import type { Cond, SecondSparkDef, TextSpec, WorldContent } from "./content.ts";
import type { CharacterState } from "./character.ts";
import type { ClockState } from "./clock.ts";
import { phaseAt } from "./clock.ts";
import type { EconomyState } from "./economy.ts";
import type { FactionState } from "./factions.ts";
import type { KnowledgeState } from "./knowledge.ts";
import type { NpcStates } from "./npcs.ts";
import type { QuestsState } from "./quests.ts";
import type { ScenarioState } from "./scenario.ts";

/** Read-only-ish view of the whole simulation passed to rules and text. */
export interface SimView {
  content: WorldContent;
  character: CharacterState;
  clock: ClockState;
  knowledge: KnowledgeState;
  factions: FactionState;
  npcStates: NpcStates;
  scenario: ScenarioState;
  quests: QuestsState;
  economy: EconomyState;
  academy?: { enrolled: boolean; rank: number; lessonsAttended: Record<string, true>; assignmentsDone: Record<string, true>; examsPassed: Record<string, true>; rivalRep: number };
  arena?: { rank: number; wins: number; losses: number; fame: number; sponsors: string[]; activeContract: string | null; lastBoutDay: number };
  crime?: { bounty: number; heat: Record<string, number>; infamy: number };
}

export function evalCond(cond: Cond | undefined, view: SimView): boolean {
  if (!cond) return true;
  const { content, character, clock, knowledge, factions, npcStates, scenario, quests } = view;

  if (cond.origin && character.origin !== cond.origin) return false;
  if (cond.background && character.background !== cond.background) return false;
  if (cond.skill && (character.skills.levels[cond.skill.id] ?? 0) < cond.skill.min) return false;
  if (cond.beatMin !== undefined && scenario.beat < cond.beatMin) return false;

  if (cond.evidence) for (const id of cond.evidence) if (!knowledge.evidence[id]) return false;
  if (cond.evidenceAny && !cond.evidenceAny.some((id) => !!knowledge.evidence[id])) return false;
  if (cond.notEvidence) for (const id of cond.notEvidence) if (knowledge.evidence[id]) return false;
  if (cond.evidenceCountMin !== undefined && Object.keys(knowledge.evidence).length < cond.evidenceCountMin) return false;

  if (cond.flag) for (const id of cond.flag) if (!knowledge.flags[id]) return false;
  if (cond.notFlag) for (const id of cond.notFlag) if (knowledge.flags[id]) return false;

  if (cond.relMin) {
    if (cond.relMin.npc) {
      if ((npcStates.npcs[cond.relMin.npc]?.rel ?? 0) < cond.relMin.min) return false;
    } else {
      const any = Object.values(npcStates.npcs).some((s) => s.rel >= cond.relMin!.min);
      if (!any) return false;
    }
  }
  if (cond.factionMin && (factions.standing[cond.factionMin.faction] ?? 0) < cond.factionMin.min) return false;
  if (cond.factionMax && (factions.standing[cond.factionMax.faction] ?? 0) > cond.factionMax.max) return false;

  if (cond.outcome && scenario.outcome !== cond.outcome) return false;
  if (cond.outcomeAny && (!scenario.outcome || !cond.outcomeAny.includes(scenario.outcome))) return false;
  if (cond.notOutcome && scenario.outcome && cond.notOutcome.includes(scenario.outcome)) return false;

  if (cond.item && !(character.items[cond.item] > 0)) return false;
  if (cond.notItem && (character.items[cond.notItem] ?? 0) > 0) return false;
  if (cond.goldMin !== undefined && character.gold < cond.goldMin) return false;

  if (cond.knowsRumour && !knowledge.rumours[cond.knowsRumour]) return false;
  if (cond.notKnowsRumour && knowledge.rumours[cond.notKnowsRumour]) return false;

  if (cond.questActive && quests[cond.questActive]?.status !== "active") return false;
  if (cond.questDone && quests[cond.questDone]?.status !== "done") return false;
  if (cond.questNotStarted) {
    const st = quests[cond.questNotStarted]?.status;
    if (st !== undefined && st !== "hidden") return false;
  }

  if (cond.commit && scenario.committed !== cond.commit) return false;
  if (cond.commitNone && scenario.committed !== null) return false;
  if (cond.npcState) {
    const st = npcStates.npcs[cond.npcState.npc]?.state ?? "alive";
    if (st !== cond.npcState.state) return false;
  }
  if (cond.phase && phaseAt(clock.minute) !== cond.phase) return false;
  if (cond.weather && clock.weather !== cond.weather) return false;

  if (cond.spell && !character.spells.includes(cond.spell)) return false;
  if (cond.notSpell && character.spells.includes(cond.notSpell)) return false;
  if (cond.spellSchool) {
    const has = (character.spells ?? []).some((id) => content.spells[id]?.school === cond.spellSchool);
    if (!has) return false;
  }
  if (cond.notSpellSchool) {
    const has = (character.spells ?? []).some((id) => content.spells[id]?.school === cond.notSpellSchool);
    if (has) return false;
  }
  if (cond.secondSpark && scenario.secondSpark !== cond.secondSpark) return false;
  if (cond.notSecondSpark && scenario.secondSpark !== null) return false;
  if (cond.infilRoute && !knowledge.flags[cond.infilRoute]) return false;
  if (cond.recipeKnown && !(character.recipes ?? []).includes(cond.recipeKnown)) return false;
  if (cond.hasCompanion && !(character.companions ?? []).includes(cond.hasCompanion)) return false;
  if (cond.notHasCompanion && (character.companions ?? []).includes(cond.notHasCompanion)) return false;
  if (cond.arenaRankMin !== undefined && ((view as unknown as { arena?: { rank: number } }).arena?.rank ?? 0) < cond.arenaRankMin) return false;
  if (cond.arenaWinsMin !== undefined && (view.arena?.wins ?? 0) < cond.arenaWinsMin) return false;
  if (cond.enrolled !== undefined) {
    const enrolled = !!(view as unknown as { academy?: { enrolled: boolean } }).academy?.enrolled;
    if (enrolled !== cond.enrolled) return false;
  }
  if (cond.notEnrolled) {
    const enrolled = !!(view as unknown as { academy?: { enrolled: boolean } }).academy?.enrolled;
    if (enrolled) return false;
  }

  // Keep content reference used for future faction-gated lines.
  void content;
  return true;
}

/** Resolve a TextSpec to the first passing variant, or "" when none pass. */
export function resolveText(spec: TextSpec | undefined, view: SimView): string {
  if (spec === undefined) return "";
  if (typeof spec === "string") return spec;
  for (const variant of spec) {
    if (evalCond(variant.cond, view)) return variant.text;
  }
  return "";
}

/** Select the active second-spark variant given current evidence/knowledge. */
export function pickSecondSpark(content: WorldContent, view: SimView): SecondSparkDef | null {
  const sparks = content.scenario.secondSparks ?? {};
  for (const [id, spark] of Object.entries(sparks)) {
    if (id === "default") continue;
    if (evalCond(spark.cond, view)) return spark;
  }
  return sparks["default"] ?? Object.values(sparks)[0] ?? null;
}
