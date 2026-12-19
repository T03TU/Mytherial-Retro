/**
 * "The Broken Truce" scenario state machine: beats, evidence, the Second
 * Spark escalation, off-screen faction events, default escalation by
 * inaction, and the four+ materially different resolutions with persistent
 * consequences (faction standing, prices, patrols, NPC relocations, wanted
 * posters and rumours).
 */
import type { Rng } from "../engine/core/rng.ts";
import type { CombatPath, OffscreenEventDef, OutcomeDef, SecondSparkDef, WorldContent } from "./content.ts";
import type { SimView } from "./conditions.ts";
import { evalCond, pickSecondSpark } from "./conditions.ts";
import { absMinutes, DAY_MINUTES } from "./clock.ts";
import type { SimEvent } from "./events.ts";
import { adjustFaction } from "./factions.ts";
import { addEvidence, addRumour, broadcastRumour, evidenceCount } from "./knowledge.ts";
import { completeQuest, startQuest } from "./quests.ts";

export const MAIN_QUEST_ID = "Q_BROKEN_TRUCE";

export interface ScenarioLogEntry {
  abs: number;
  text: string;
}

export interface ScenarioState {
  /** Index into scenario.beats (0 = Arrival, last = Aftermath). */
  beat: number;
  startedAt: number;
  /** Abs minute when the next beat was entered (for Second Spark delay). */
  beatAt: number;
  /** Abs minute at which inaction resolves as default escalation. */
  deadlineAt: number;
  outcome: string | null;
  resolvedAt: number | null;
  committed: CombatPath | null;
  /** 0..100 border tension; feeds prices and off-screen events. */
  tension: number;
  /** Additive price disruption shock (decays over game time). */
  priceShock: number;
  secondSpark: string | null;
  firedEvents: Record<string, number>;
  nextEventAt: number;
  log: ScenarioLogEntry[];
}

export function createScenarioState(content: WorldContent, nowAbs: number): ScenarioState {
  const sc = content.scenario;
  return {
    beat: 0,
    startedAt: nowAbs,
    beatAt: nowAbs,
    deadlineAt: nowAbs + sc.defaultEscalationMinute,
    outcome: null,
    resolvedAt: null,
    committed: null,
    tension: 28,
    priceShock: 0.12,
    secondSpark: null,
    firedEvents: {},
    nextEventAt: nowAbs + (sc.offscreenFirstDelayMin ?? 150),
    log: [{ abs: nowAbs, text: `The Broken Truce begins in ${sc.startDay ? "Greyford" : "Greyford"}.` }],
  };
}

export function outcomeDef(content: WorldContent, id: string | null): OutcomeDef | null {
  if (!id) return null;
  return content.scenario.outcomes.find((o) => o.id === id) ?? null;
}

export function currentBeat(content: WorldContent, s: ScenarioState) {
  return content.scenario.beats[Math.max(0, Math.min(content.scenario.beats.length - 1, s.beat))];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function logScenario(s: ScenarioState, abs: number, text: string): void {
  s.log.push({ abs, text });
  if (s.log.length > 80) s.log.splice(0, s.log.length - 80);
}

/** Advance to the next beat (one step), emitting a beat event. */
export function advanceBeat(view: SimView, nowAbs: number, events: SimEvent[]): boolean {
  const sc = view.content.scenario;
  const s = view.scenario;
  if (s.outcome) return false;
  const next = Math.min(sc.beats.length - 1, s.beat + 1);
  return setBeat(view, next, nowAbs, events);
}

export function setBeat(view: SimView, index: number, nowAbs: number, events: SimEvent[]): boolean {
  const sc = view.content.scenario;
  const s = view.scenario;
  const target = Math.max(0, Math.min(sc.beats.length - 1, index));
  if (target <= s.beat) return false;
  s.beat = target;
  s.beatAt = nowAbs;
  s.deadlineAt = nowAbs + sc.defaultEscalationMinute;
  const def = sc.beats[target];
  if (def) {
    events.push({ type: "beat", index: target, name: def.name, goal: def.goal });
    logScenario(s, nowAbs, `New objective: ${def.name} — ${def.goal}`);
    // Entering the escalation beat starts the main quest if it was hidden.
    startMainQuest(view, nowAbs);
    // Keep the main quest's journal step in lockstep with the beat index.
    const mq = view.quests[MAIN_QUEST_ID];
    if (mq) {
      if (mq.status === "hidden" || mq.status === "failed") {
        mq.status = "active";
        mq.startedAt = mq.startedAt ?? nowAbs;
      }
      mq.step = target;
    }
  }
  return true;
}

export function startMainQuest(view: SimView, nowAbs: number): void {
  const q = view.quests[MAIN_QUEST_ID];
  if (q && q.status === "hidden") startQuest(view.quests, view.content.scenario, MAIN_QUEST_ID, nowAbs);
}

/** Record a discovered evidence clue; advances Arrival -> Investigate automatically. */
export function discoverEvidence(view: SimView, id: string, nowAbs: number, events: SimEvent[]): boolean {
  const k = view.knowledge;
  if (!addEvidence(k, id)) return false;
  const def = view.content.scenario.evidence.find((e) => e.id === id);
  events.push({ type: "evidence", id, name: def?.name ?? id });
  logScenario(view.scenario, nowAbs, `Evidence: ${def?.name ?? id}`);
  if (view.scenario.beat === 0) {
    setBeat(view, 1, nowAbs, events);
    startMainQuest(view, nowAbs);
  }
  return true;
}

/**
 * Fire the Second Spark once the player has had time to investigate or has
 * gathered enough evidence. The variant depends on what the player knows.
 */
export function trySecondSpark(view: SimView, nowAbs: number, rng: Rng, events: SimEvent[]): boolean {
  const sc = view.content.scenario;
  const s = view.scenario;
  if (s.outcome || s.secondSpark) return false;
  if (s.beat < 1) return false;
  const elapsed = nowAbs - s.beatAt;
  const enoughEvidence = evidenceCount(view.knowledge) >= sc.secondSparkEvidence;
  if (elapsed < sc.secondSparkDelayMin && !enoughEvidence) return false;
  const spark: SecondSparkDef | null = pickSecondSpark(view.content, view);
  if (!spark) return false;

  s.secondSpark = spark.id;
  s.priceShock = clamp(s.priceShock + spark.priceShock, 0, 2.5);
  s.tension = clamp(s.tension + spark.tension, 0, 100);
  for (const [fac, d] of Object.entries(spark.factionDeltas)) {
    if (d) adjustFaction(view.factions, fac as keyof typeof view.factions.standing, d);
  }
  if (spark.flag) view.knowledge.flags[spark.flag] = true;
  addEvidence(view.knowledge, spark.evidence);
  const evDef = sc.evidence.find((e) => e.id === spark.evidence);
  events.push({ type: "secondSpark", id: spark.id, banner: spark.banner, name: spark.name, text: spark.text, siteLoc: spark.siteLoc });
  events.push({ type: "evidence", id: spark.evidence, name: evDef?.name ?? spark.evidence });
  if (spark.rumour) {
    addRumour(view.knowledge, spark.rumour);
    broadcastRumour(view.knowledge, view.content.npcList, spark.rumour);
  }
  logScenario(s, nowAbs, `The Second Spark: ${spark.name}. ${spark.text}`);
  // Escalation beat (index 2 when present).
  if (s.beat < 2) setBeat(view, 2, nowAbs, events);
  return true;
}

/** Commit to an approach without resolving the scenario yet. */
export function commitPath(view: SimView, path: CombatPath, nowAbs: number, events: SimEvent[]): boolean {
  const s = view.scenario;
  if (s.outcome) return false;
  s.committed = path;
  logScenario(s, nowAbs, `Committed to path: ${path}`);
  if (s.beat < 3) setBeat(view, 3, nowAbs, events);
  return true;
}

function applyOutcomeNpcChanges(view: SimView, outcome: OutcomeDef, events: SimEvent[]): void {
  for (const ch of outcome.npcChanges) {
    const st = view.npcStates.npcs[ch.npc];
    if (!st) continue;
    if (ch.state !== undefined) {
      st.state = ch.state;
      events.push({ type: "npcState", npc: ch.npc, state: ch.state });
    }
    if (ch.scheduleOverride !== undefined) st.scheduleOverride = ch.scheduleOverride;
  }
}

/** Resolve the scenario to an outcome. Applies persistent world changes. */
export function resolveOutcome(
  view: SimView,
  outcomeId: string,
  nowAbs: number,
  events: SimEvent[],
  opts: { defaulted?: boolean } = {},
): boolean {
  const content = view.content;
  const s = view.scenario;
  if (s.outcome) return false;
  const outcome = outcomeDef(content, outcomeId);
  if (!outcome) return false;

  s.outcome = outcome.id;
  s.resolvedAt = nowAbs;
  s.committed = pathForOutcome(outcome.id);
  s.tension = clamp(s.tension + outcome.tension, 0, 100);
  s.beat = content.scenario.beats.length - 1;
  s.beatAt = nowAbs;

  for (const [fac, d] of Object.entries(outcome.factionDeltas)) {
    if (d) adjustFaction(view.factions, fac as keyof typeof view.factions.standing, d);
  }

  applyOutcomeNpcChanges(view, outcome, events);

  if (outcome.rumour) {
    addRumour(view.knowledge, outcome.rumour);
    broadcastRumour(view.knowledge, content.npcList, outcome.rumour);
  }

  if (opts.defaulted) {
    events.push({ type: "defaultEscalation" });
  }
  events.push({
    type: "outcome",
    id: outcome.id,
    name: outcome.name,
    result: outcome.result,
    ambience: outcome.ambience,
    wantedPoster: outcome.wantedPoster,
    defaulted: !!opts.defaulted,
  });
  logScenario(s, nowAbs, `${outcome.name}: ${outcome.result}`);

  // Complete the main quest and fail any unresolved side quests? Side quests stay open.
  completeQuest(view.quests, content.scenario, MAIN_QUEST_ID, nowAbs);
  return true;
}

export function pathForOutcome(id: string): CombatPath | null {
  switch (id) {
    case "OUT_GARRISON_ORDER":
      return "garrison";
    case "OUT_CLAN_JUSTICE":
      return "clan";
    case "OUT_NEGOTIATED_TRUCE":
      return "truce";
    case "OUT_CHAOS_EXPLOITED":
      return "chaos";
    default:
      return null;
  }
}

export const RESOLUTION_OUTCOMES = [
  "OUT_GARRISON_ORDER",
  "OUT_CLAN_JUSTICE",
  "OUT_NEGOTIATED_TRUCE",
  "OUT_CHAOS_EXPLOITED",
] as const;

function pickOffscreenEvent(content: WorldContent, s: ScenarioState, rng: Rng): OffscreenEventDef | null {
  const pool = content.scenario.offscreenEvents.filter((e) => s.tension >= (e.minTension ?? 0));
  if (pool.length === 0) return content.scenario.offscreenEvents[0] ?? null;
  const weights = pool.map((e) => {
    const base = Math.max(0.01, e.weight ?? 1);
    return s.firedEvents[e.id] ? base * 0.4 : base;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng.next() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** Apply one off-screen faction event (also callable directly for tests). */
export function applyOffscreenEvent(view: SimView, def: OffscreenEventDef, nowAbs: number, events: SimEvent[]): void {
  const s = view.scenario;
  s.firedEvents[def.id] = (s.firedEvents[def.id] ?? 0) + 1;
  for (const [fac, d] of Object.entries(def.factions)) {
    if (d) adjustFaction(view.factions, fac as keyof typeof view.factions.standing, d);
  }
  s.tension = clamp(s.tension + def.tension, 0, 100);
  s.priceShock = clamp(s.priceShock + def.priceShock, 0, 2.5);
  if (def.rumour) {
    addRumour(view.knowledge, def.rumour);
    broadcastRumour(view.knowledge, view.content.npcList, def.rumour);
    events.push({ type: "rumour", id: def.rumour });
  }
  events.push({ type: "offscreen", id: def.id, text: def.text });
  events.push({ type: "message", text: def.text });
  logScenario(s, nowAbs, def.text);
}

export function decayPriceShock(s: ScenarioState, minutes: number): void {
  if (s.priceShock > 0 && minutes > 0) {
    s.priceShock = Math.max(0, s.priceShock - minutes * 0.0012);
  }
}

/**
 * Advance time-driven scenario logic: Second Spark, off-screen events and
 * default escalation by inaction. Returns emitted events.
 */
export function tickScenario(view: SimView, nowAbs: number, rng: Rng): SimEvent[] {
  const events: SimEvent[] = [];
  const s = view.scenario;
  const sc = view.content.scenario;

  if (s.secondSpark === null && !s.outcome && s.beat >= 1) {
    trySecondSpark(view, nowAbs, rng, events);
  }
  if (s.outcome) return events;

  let guard = 0;
  while (nowAbs >= s.nextEventAt && guard++ < 24) {
    const def = pickOffscreenEvent(view.content, s, rng);
    if (!def) break;
    applyOffscreenEvent(view, def, nowAbs, events);
    const gap = rng.int(sc.offscreenMinGapMin ?? 360, sc.offscreenMaxGapMin ?? 600);
    s.nextEventAt += Math.max(30, gap);
    if (s.outcome) break;
  }

  if (!s.outcome && nowAbs >= s.deadlineAt) {
    resolveOutcome(view, "OUT_DEFAULT_ESCALATION", nowAbs, events, { defaulted: true });
  }
  return events;
}

/** Hours/days remaining before default escalation, for HUD hints. */
export function deadlineRemainingMinutes(s: ScenarioState, nowAbs: number): number {
  return Math.max(0, s.deadlineAt - nowAbs);
}

export function dayCountdown(nowAbs: number, minutes: number): string {
  const days = minutes / DAY_MINUTES;
  if (days >= 1) {
    const whole = Math.floor(days);
    const hrs = Math.round((days - whole) * 24);
    return hrs > 0 ? `${whole}d ${hrs}h` : `${whole}d`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = Math.max(0, Math.round(minutes - hrs * 60));
  return hrs > 0 ? `${hrs}h` : `${mins}m`;
}

/** Small helper for tests: force a scenario time from the view clock. */
export function viewNow(view: SimView): number {
  return absMinutes(view.clock);
}
