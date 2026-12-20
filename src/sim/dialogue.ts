/**
 * Dialogue sessions + effect application. All content is authored in
 * content/world/dialogues.json, interacts.json and scenario.json; effects are
 * the single mutation path from narrative into world state.
 */
import type { DialogueChoice, DialogueNode, Effect, NpcDialogue, TextSpec } from "./content.ts";
import type { SimView } from "./conditions.ts";
import { evalCond, resolveText } from "./conditions.ts";
import { addGold, addItem, removeItem, unlockSpell, unlockWeapon } from "./character.ts";
import type { Rng } from "../engine/core/rng.ts";
import type { SimEvent } from "./events.ts";
import { adjustFaction } from "./factions.ts";
import { addCounter, addFlag, addRumour, clearFlag, tellNpc } from "./knowledge.ts";
import { adjustRel, canTalk, ensureNpcState } from "./npcs.ts";
import { completeQuest, failQuest, startQuest, stepQuest } from "./quests.ts";
import {
  advanceBeat,
  commitPath,
  discoverEvidence,
  logScenario,
  resolveOutcome,
  trySecondSpark,
} from "./scenario.ts";
import { practiceSkill, SKILL_INFO } from "./skills.ts";
import * as AcademySim from "./academy.ts";
import type { AcademyState } from "./academy.ts";
import { practiceSchool } from "./spells.ts";

export interface EffectContext {
  view: SimView;
  rng: Rng;
  nowAbs: number;
  events: SimEvent[];
}

function num(v: number | undefined, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

/** Apply a single authored effect to the world view. */
export function applyEffect(ef: Effect, ctx: EffectContext): void {
  const { view, nowAbs, events } = ctx;
  const { character, knowledge, factions, npcStates, scenario, content } = view;
  const id = ef.id ?? "";
  switch (ef.type) {
    case "evidence":
      if (id) discoverEvidence(view, id, nowAbs, events);
      break;
    case "flag":
      if (id) addFlag(knowledge, id);
      break;
    case "clearFlag":
      if (id) clearFlag(knowledge, id);
      break;
    case "rel":
      if (ef.npc) adjustRel(npcStates, ef.npc, num(ef.delta ?? ef.amount, 0));
      break;
    case "faction":
      if (ef.faction) adjustFaction(factions, ef.faction, num(ef.delta ?? ef.amount, 0));
      break;
    case "tension":
      scenario.tension = Math.max(0, Math.min(100, scenario.tension + num(ef.delta ?? ef.amount, 0)));
      break;
    case "priceShock":
      scenario.priceShock = Math.max(0, Math.min(2.5, scenario.priceShock + num(ef.delta ?? ef.amount, 0)));
      break;
    case "gold": {
      const amt = num(ef.amount, 0);
      addGold(character, amt);
      if (amt !== 0) events.push({ type: "message", text: amt > 0 ? `+${amt} gold` : `${amt} gold` });
      break;
    }
    case "item":
      if (id) {
        addItem(character, id, num(ef.amount, 1));
        const it = content.items[id];
        events.push({ type: "message", text: `Received ${it?.name ?? id}${num(ef.amount, 1) > 1 ? ` x${ef.amount}` : ""}` });
      }
      break;
    case "removeItem":
      if (id) removeItem(character, id, num(ef.amount, 1));
      break;
    case "rumour":
  {
      const rid = ef.rumour ?? id;
      if (rid) {
        addRumour(knowledge, rid);
        if (ef.faction) {
          for (const npc of content.npcList) if (npc.faction === ef.faction) tellNpc(knowledge, npc.id, rid);
        }
        if (ef.npc) tellNpc(knowledge, ef.npc, rid);
        events.push({ type: "rumour", id: rid });
      }
      break;
  }
    case "npcKnowsRumour":
      if (ef.npc) tellNpc(knowledge, ef.npc, ef.rumour ?? id);
      break;
    case "practice": {
      if (!ef.skill) break;
      const res = practiceSkill(character.skills, ef.skill, num(ef.xp, 20));
      if (res.leveled) {
        events.push({ type: "skill", skill: ef.skill, level: res.level });
        events.push({
          type: "message",
          text: `${SKILL_INFO[ef.skill].name} increased to ${res.level} (${res.level === 1 ? "Novice" : "improved"})`,
        });
      }
      break;
    }
    case "quest": {
      const qid = ef.quest ?? id;
      const action = ef.action ?? "start";
      if (!qid) break;
      if (action === "start") startQuest(view.quests, content.scenario, qid, nowAbs);
      else if (action === "step") stepQuest(view.quests, content.scenario, qid, num(ef.amount, 1));
      else if (action === "complete") completeQuest(view.quests, content.scenario, qid, nowAbs);
      else if (action === "fail") failQuest(view.quests, content.scenario, qid);
      break;
    }
    case "advanceBeat": {
      const steps = Math.max(1, Math.floor(num(ef.amount ?? ef.delta, 1)));
      for (let i = 0; i < steps; i++) advanceBeat(view, nowAbs, events);
      break;
    }
    case "commit":
      if (ef.path) commitPath(view, ef.path, nowAbs, events);
      break;
    case "resolve":
      resolveOutcome(view, ef.outcome ?? id, nowAbs, events);
      break;
    case "combat":
      events.push({ type: "combat", encounter: ef.encounter, npc: ef.npc });
      break;
    case "service": {
      const service = ef.service ?? "trade";
      let merchant = ef.merchant;
      if (!merchant && ef.npc) merchant = content.npcs[ef.npc]?.merchant;
      events.push({ type: "service", service, merchant, npc: ef.npc, station: ef.station });
      break;
    }
    case "learnRecipe":
      if (id && !(character.recipes ?? []).includes(id)) {
        (character.recipes ??= []).push(id);
        const r = content.recipes[id];
        events.push({ type: "message", text: `Recipe learned: ${r?.name ?? id}` });
      }
      break;
    case "craft":
      // Actual crafting is performed via sim.craft(); this effect is a no-op marker.
      if (ef.message) events.push({ type: "message", text: ef.message });
      break;
    case "enrollAcademy":
      if (view.academy) {
        events.push(...AcademySim.enrollAcademy(view.academy as AcademyState));
        addFlag(knowledge, "academy_enrolled");
      }
      break;
    case "academyLesson": {
      const lid = id ?? ef.quest ?? "";
      if (lid && view.academy) {
        (view.academy as AcademyState).lessonsAttended[lid] = true;
        const course = content.academy.courses[lid];
        if (course) {
          const pr = practiceSchool(character, course.school, 30);
          if (pr.rankUp) events.push({ type: "message", text: `${course.school} school advanced to rank ${pr.rank}.` });
        }
      }
      if (ef.skill) {
        const res = practiceSkill(character.skills, ef.skill, num(ef.xp, 25));
        if (res.leveled) events.push({ type: "skill", skill: ef.skill, level: res.level });
      }
      if (id && ef.type === "academyLesson" && ef.action === undefined && content.spells[id]) {
        const fresh = unlockSpell(character, id);
        const sp = content.spells[id];
        if (sp?.unlockWeapon) unlockWeapon(character, sp.unlockWeapon);
        if (fresh) events.push({ type: "message", text: `Spell learned: ${sp?.name ?? id}` });
      }
      if (ef.text) events.push({ type: "message", text: ef.text });
      break;
    }
    case "arenaBout":
      events.push({ type: "message", text: ef.text ?? "The arena crowd roars." });
      break;
    case "companion":
      if (ef.companion) {
        const c = character.companions ??= [];
        if (!c.includes(ef.companion)) {
          c.push(ef.companion);
          events.push({ type: "message", text: `${content.npcs[ef.companion]?.name ?? ef.companion} joins you.` });
        }
      }
      break;
    case "mount":
      if (ef.mount) {
        const m = character.mounts ??= [];
        if (!m.includes(ef.mount)) m.push(ef.mount);
        character.activeMount = ef.mount;
        events.push({ type: "message", text: `Mount acquired: ${ef.mount}.` });
      }
      break;
    case "unlockTravel": {
      const mode = ef.travel ?? id;
      if (mode) {
        const t = character.travel ??= [];
        if (!t.includes(mode)) t.push(mode);
        events.push({ type: "message", text: `Travel unlocked: ${mode}.` });
      }
      break;
    }
    case "crime": {
      if (view.crime) {
        view.crime.bounty = Math.max(0, view.crime.bounty + num(ef.bounty ?? ef.amount, 0));
        if (ef.faction) view.crime.heat[ef.faction] = (view.crime.heat[ef.faction] ?? 0) + num(ef.delta, 0);
        if ((ef.bounty ?? ef.amount ?? 0) !== 0) events.push({ type: "message", text: `Bounty ${view.crime.bounty}g.` });
      }
      break;
    }
    case "payBounty": {
      const b = view.crime?.bounty ?? 0;
      if (b > 0 && view.crime) {
        if (character.gold >= b) { character.gold -= b; view.crime.bounty = 0; view.crime.heat = {}; events.push({ type: "message", text: `Bounty cleared for ${b}g.` }); }
        else events.push({ type: "message", text: `You need ${b}g to clear your bounty.` });
      } else {
        events.push({ type: "message", text: "No bounty to pay." });
      }
      break;
    }
    case "dismissCompanion": {
      const cid = ef.companion ?? id;
      if (cid) {
        const arr = character.companions ?? [];
        const i = arr.indexOf(cid);
        if (i >= 0) arr.splice(i, 1);
        events.push({ type: "message", text: "Companion dismissed." });
      }
      break;
    }
    case "setMount": {
      character.activeMount = ef.mount ?? null;
      events.push({ type: "message", text: ef.mount ? `Mounted: ${ef.mount}.` : "You travel on foot." });
      break;
    }
    case "academyExam": {
      const examId = id ?? "exam";
      if (view.academy) {
        const res = AcademySim.takeExam(content, character, view.academy as AcademyState, examId);
        if (res.ok) events.push(...res.events);
        else events.push({ type: "message", text: res.reason ?? "Exam failed." });
      }
      break;
    }
    case "academyAssignment": {
      const aid = id ?? "assignment";
      if (view.academy) {
        const res = AcademySim.submitAssignment(content, character, view.academy as AcademyState, aid);
        if (res.ok) events.push(...res.events);
        else events.push({ type: "message", text: res.reason ?? "Assignment not accepted." });
      }
      break;
    }
    case "npcState":
      if (ef.npc && ef.state) {
        ensureNpcState(npcStates, ef.npc).state = ef.state;
        events.push({ type: "npcState", npc: ef.npc, state: ef.state });
      }
      break;
    case "spell":
      if (id) {
        const fresh = unlockSpell(character, id);
        // Spells backed by a weapon (e.g. ember) also unlock that weapon slot.
        unlockWeapon(character, id);
        if (fresh) {
          events.push({ type: "message", text: `Spell learned: ${id === "ember" ? "Ember Bolt" : id}` });
        }
      }
      break;
    case "message":
      if (ef.text) events.push({ type: "message", text: ef.text });
      break;
    case "heal":
      events.push({ type: "heal" });
      break;
    case "log":
      if (ef.text) logScenario(scenario, nowAbs, ef.text);
      break;
    case "endDialogue":
      // Handled by the dialogue flow.
      break;
    default: {
      // Exhaustiveness guard for authored content.
      const never: never = ef.type;
      void never;
    }
  }
}

/** Apply a batch of effects, then give the Second Spark a chance to fire. */
export function applyEffects(effects: Effect[] | undefined, ctx: EffectContext): void {
  if (effects) for (const ef of effects) applyEffect(ef, ctx);
  trySecondSpark(ctx.view, ctx.nowAbs, ctx.rng, ctx.events);
}

// ---------------------------------------------------------------------------
// Dialogue sessions
// ---------------------------------------------------------------------------

export interface DialogueChoiceView {
  /** Index passed back to chooseDialogue. */
  index: number;
  text: string;
  tag?: string;
}

export interface DialogueSession {
  npcId: string;
  nodeId: string;
  speakerName: string;
  text: string;
  choices: DialogueChoiceView[];
  done: boolean;
  entered: Record<string, true>;
  /** Hidden runtime list matching choice view indices. */
  pending: DialogueChoice[];
}

export interface DialogueResult {
  session: DialogueSession;
  events: SimEvent[];
}

function ensureDialogue(content: SimView["content"], npcId: string): NpcDialogue | null {
  return content.dialogues[npcId] ?? null;
}

function enterNode(
  view: SimView,
  dlg: NpcDialogue,
  session: DialogueSession,
  nodeId: string,
  nowAbs: number,
  rng: Rng,
  events: SimEvent[],
): void {
  const node: DialogueNode | undefined = dlg.nodes[nodeId];
  if (!node) {
    session.text = "";
    session.choices = [];
    session.pending = [];
    session.done = true;
    return;
  }
  const ctx: EffectContext = { view, rng, nowAbs, events };
  session.nodeId = nodeId;
  if (!session.entered[nodeId]) {
    session.entered[nodeId] = true;
    if (node.effects && node.effects.length > 0) applyEffects(node.effects, ctx);
  }
  session.text = resolveText(node.text, view);
  session.pending = [];
  session.choices = [];
  const list = node.choices ?? [];
  for (const ch of list) {
    if (ch.once && view.knowledge.flags[ch.once]) continue;
    if (!evalCond(ch.cond, view)) continue;
    const text = resolveText(ch.text, view);
    if (!text) continue;
    session.pending.push(ch);
  }
  session.choices = session.pending.map((ch, i) => ({ index: i, text: resolveText(ch.text, view), tag: ch.tag }));
  session.done = session.choices.length === 0;
}

/** Begin a conversation with an NPC. Returns null if they have nothing to say. */
export function startDialogue(view: SimView, npcId: string, nowAbs: number, rng: Rng): DialogueResult | null {
  const npc = view.content.npcs[npcId];
  const dlg = ensureDialogue(view.content, npcId);
  if (!npc || !dlg) return null;
  const st = ensureNpcState(view.npcStates, npcId);
  if (!canTalk(st)) return null;

  let entryNode: string | null = null;
  for (const e of dlg.entry) {
    if (evalCond(e.cond, view)) {
      entryNode = e.node;
      break;
    }
  }
  if (!entryNode) return null;

  const events: SimEvent[] = [];
  const session: DialogueSession = {
    npcId,
    nodeId: entryNode,
    speakerName: npc.name,
    text: "",
    choices: [],
    done: false,
    entered: {},
    pending: [],
  };
  if (!st.met) {
    st.met = true;
    addFlag(view.knowledge, `met:${npcId}`);
  }
  enterNode(view, dlg, session, entryNode, nowAbs, rng, events);
  return { session, events };
}

/** Pick a visible choice. Returns emitted events and updates the session in place. */
export function chooseDialogue(view: SimView, session: DialogueSession, choiceIndex: number, nowAbs: number, rng: Rng): SimEvent[] {
  const events: SimEvent[] = [];
  if (session.done) return events;
  const dlg = ensureDialogue(view.content, session.npcId);
  const ch = session.pending[choiceIndex];
  if (!dlg || !ch) return events;

  if (ch.once) addFlag(view.knowledge, ch.once);
  const ctx: EffectContext = { view, rng, nowAbs, events };
  const effects = ch.effects ?? [];
  // Effects first (so service/combat notifications fire), then check endings.
  let endExplicit = false;
  for (const ef of effects) {
    if (ef.type === "endDialogue") {
      endExplicit = true;
      continue;
    }
    applyEffect(ef, ctx);
  }
  trySecondSpark(view, nowAbs, rng, events);
  const combatStarted = events.some((e) => e.type === "combat");

  const next = ch.next;
  if (endExplicit || combatStarted || !next || next === "$end" || next === "end") {
    session.done = true;
    session.pending = [];
    session.choices = [];
    return events;
  }
  enterNode(view, dlg, session, next, nowAbs, rng, events);
  return events;
}

// ---------------------------------------------------------------------------
// World interactions (evidence spots, notice boards, caches)
// ---------------------------------------------------------------------------

export interface InteractResult {
  text: string;
  speaker: string;
  events: SimEvent[];
  /** True when effects ran this call. */
  consumed: boolean;
}

export function interactFlag(id: string): string {
  return `interact:${id}`;
}

/** Use a placed investigation interaction. Returns null for unknown ids. */
export function useInteract(view: SimView, id: string, nowAbs: number, rng: Rng): InteractResult | null {
  const def = view.content.interacts[id];
  if (!def) return null;
  const flag = interactFlag(id);
  const events: SimEvent[] = [];

  if (def.once && view.knowledge.flags[flag]) {
    const text = def.repeatText ?? resolveText(def.text, view);
    return { text, speaker: def.speaker, events, consumed: false };
  }
  if (!evalCond(def.cond, view)) {
    const fallback = def.elseText ?? (typeof def.text === "string" ? def.text : "");
    return { text: typeof fallback === "string" ? fallback : resolveText(fallback, view), speaker: def.speaker, events, consumed: false };
  }

  const ctx: EffectContext = { view, rng, nowAbs, events };
  applyEffects(def.effects, ctx);
  if (def.once) addFlag(view.knowledge, flag);
  addCounter(view.knowledge, "interactions", 1);
  const text = resolveText(def.text, view) || def.elseText || "";
  return { text, speaker: def.speaker, events, consumed: true };
}

/** Run a trigger by id. Returns emitted events ([] if it did not fire). */
export function runTrigger(view: SimView, id: string, nowAbs: number, rng: Rng): SimEvent[] {
  const def = view.content.triggers[id];
  if (!def) return [];
  const flag = `trigger:${id}`;
  if (def.once && view.knowledge.flags[flag]) return [];
  if (!evalCond(def.cond, view)) return [];
  const events: SimEvent[] = [];
  const ctx: EffectContext = { view, rng, nowAbs, events };
  applyEffects(def.effects, ctx);
  if (def.once) addFlag(view.knowledge, flag);
  if (def.message) events.push({ type: "message", text: def.message });
  return events;
}

/** Fire all onEnter triggers configured for a map. */
export function runMapEnterTriggers(view: SimView, mapId: string, nowAbs: number, rng: Rng): SimEvent[] {
  const events: SimEvent[] = [];
  for (const [id, def] of Object.entries(view.content.triggers)) {
    if (def.onEnter && def.map === mapId) events.push(...runTrigger(view, id, nowAbs, rng));
  }
  return events;
}

export type { TextSpec };
