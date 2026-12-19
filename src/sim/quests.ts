/**
 * Quest log state. Quests are data-driven from scenario.quests (main scenario
 * steps + relationship side quests).
 */
import type { QuestDef, ScenarioContent } from "./content.ts";

export type QuestStatus = "hidden" | "active" | "done" | "failed";

export interface QuestEntry {
  status: QuestStatus;
  /** Index of the current step while active; equals last step when done. */
  step: number;
  startedAt?: number;
  completedAt?: number;
}

export type QuestsState = Record<string, QuestEntry>;

export function createQuestEntry(def: QuestDef): QuestEntry {
  return { status: def.hidden ? "hidden" : "active", step: 0 };
}

export function createQuests(scenario: ScenarioContent): QuestsState {
  const q: QuestsState = {};
  for (const def of scenario.quests) q[def.id] = createQuestEntry(def);
  return q;
}

export function questDef(scenario: ScenarioContent, id: string): QuestDef | undefined {
  return scenario.quests.find((q) => q.id === id);
}

function ensure(state: QuestsState, scenario: ScenarioContent, id: string): QuestEntry | null {
  const def = questDef(scenario, id);
  if (!def) return null;
  let e = state[id];
  if (!e) {
    e = createQuestEntry(def);
    state[id] = e;
  }
  return e;
}

export function startQuest(state: QuestsState, scenario: ScenarioContent, id: string, nowAbs: number): boolean {
  const def = questDef(scenario, id);
  const e = ensure(state, scenario, id);
  if (!def || !e) return false;
  if (e.status === "active" || e.status === "done") return false;
  e.status = "active";
  e.step = 0;
  e.startedAt = nowAbs;
  return true;
}

export function stepQuest(state: QuestsState, scenario: ScenarioContent, id: string, delta = 1): boolean {
  const def = questDef(scenario, id);
  const e = ensure(state, scenario, id);
  if (!def || !e || e.status !== "active") return false;
  const last = def.steps.length - 1;
  const next = Math.min(last, e.step + delta);
  if (next === e.step) return false;
  e.step = next;
  return true;
}

export function completeQuest(state: QuestsState, scenario: ScenarioContent, id: string, nowAbs: number): boolean {
  const def = questDef(scenario, id);
  const e = ensure(state, scenario, id);
  if (!def || !e) return false;
  if (e.status === "done") return false;
  e.status = "done";
  e.step = Math.max(0, def.steps.length - 1);
  e.completedAt = nowAbs;
  return true;
}

export function failQuest(state: QuestsState, scenario: ScenarioContent, id: string): boolean {
  const e = state[id];
  if (!e || e.status !== "active") return false;
  e.status = "failed";
  return true;
}

export function questActive(state: QuestsState, scenario: ScenarioContent, id: string): boolean {
  return state[id]?.status === "active" && !!questDef(scenario, id);
}

export function questDone(state: QuestsState, scenario: ScenarioContent, id: string): boolean {
  return state[id]?.status === "done";
}

export function questNotStarted(state: QuestsState, id: string): boolean {
  const e = state[id];
  return !e || e.status === "hidden";
}

export interface QuestView {
  id: string;
  def: QuestDef;
  entry: QuestEntry;
  currentStepText: string;
}

/** Quests visible in the journal, main first then active side quests. */
export function visibleQuests(state: QuestsState, scenario: ScenarioContent): QuestView[] {
  const out: QuestView[] = [];
  for (const def of scenario.quests) {
    const entry = state[def.id];
    if (!entry || entry.status === "hidden") continue;
    const step = Math.max(0, Math.min(def.steps.length - 1, entry.step));
    out.push({ id: def.id, def, entry, currentStepText: def.steps[step] ?? "" });
  }
  out.sort((a, b) => {
    const rank = (s: QuestStatus) => (s === "active" ? 0 : s === "failed" ? 1 : 2);
    const d = rank(a.entry.status) - rank(b.entry.status);
    if (d !== 0) return d;
    if (a.def.type !== b.def.type) return a.def.type === "main" ? -1 : 1;
    return 0;
  });
  return out;
}

export function cloneQuests(q: QuestsState): QuestsState {
  const out: QuestsState = {};
  for (const [id, e] of Object.entries(q)) out[id] = { ...e };
  return out;
}
