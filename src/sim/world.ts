/**
 * WorldSim — DOM-free living-world facade.
 *
 * Owns the complete persistent world state (character, clock/weather,
 * knowledge, factions, NPC states, scenario, quests, economy) and all
 * mutations from the outside world: time passing, travel, dialogue,
 * interactions, trading and training. Serializes to a versioned plain object
 * for full world save/load.
 */
import type { BackgroundDef, MerchantDef, OriginId, SkillId, WorldContent } from "./content.ts";
import type { Rng } from "../engine/core/rng.ts";
import { createRng } from "../engine/core/rng.ts";
import * as AcademySim from "./academy.ts";
import type { AcademyState } from "./academy.ts";
import * as ArenaSim from "./arena.ts";
import type { ArenaState } from "./arena.ts";
import * as CraftSim from "./crafting.ts";
import * as SpellSim from "./spells.ts";
import * as PoliticsSim from "./politics.ts";
import type { PoliticsState } from "./politics.ts";
import * as Underworld from "./underworld.ts";
import type { CrimeState, UnderworldState } from "./underworld.ts";
export type { AcademyState } from "./academy.ts";
export type { ArenaState } from "./arena.ts";
export type { CrimeState, UnderworldState } from "./underworld.ts";
export type { PoliticsState } from "./politics.ts";
import {
  addItem,
  addGold,
  cloneCharacter,
  createCharacter,
  hasItem,
  removeItem,
  spendGold,
  unlockSpell,
  unlockWeapon,
  type CharacterOptions,
  type CharacterState,
} from "./character.ts";
import { absMinutes, advanceClock, createClock, formatAbsTime, phaseAt, WEATHER_NAMES, cloneClock, type ClockEvent, type ClockState } from "./clock.ts";
import type { SimView } from "./conditions.ts";
import { evalCond, resolveText } from "./conditions.ts";
import {
  chooseDialogue,
  runMapEnterTriggers,
  startDialogue,
  useInteract,
  type DialogueResult,
  type DialogueSession,
  type InteractResult,
} from "./dialogue.ts";
import {
  buyPrice,
  createEconomyState,
  merchantBuys,
  priceFactors,
  recordSale,
  remainingStock,
  restock,
  sellPrice,
  type EconomyState,
  type PriceFactors,
} from "./economy.ts";
import type { SimEvent } from "./events.ts";
import { adjustFaction, cloneFactionState, createFactionState, type FactionState } from "./factions.ts";
import { addFlag, cloneKnowledge, createKnowledge, type KnowledgeState } from "./knowledge.ts";
import { cloneNpcStates, createNpcStates, npcsOnMap, type NpcPlacement, type NpcStates } from "./npcs.ts";
import { cloneQuests, createQuests, type QuestsState } from "./quests.ts";
import {
  createScenarioState,
  decayPriceShock,
  MAIN_QUEST_ID,
  outcomeDef,
  tickScenario,
  type ScenarioState,
} from "./scenario.ts";
import { MAX_SKILL_LEVEL, practiceSkill, SKILL_INFO, trainSkill, type SkillState } from "./skills.ts";

export const WORLD_SAVE_VERSION = 3;

export interface WorldSimState {
  nextEventAt: number;
  wars: Record<string, true>;
  crises: Record<string, number>;
}

export interface WorldState {
  version: number;
  seed: string;
  character: CharacterState;
  clock: ClockState;
  knowledge: KnowledgeState;
  factions: FactionState;
  npcStates: NpcStates;
  scenario: ScenarioState;
  quests: QuestsState;
  economy: EconomyState;
  currentMap: string;
  discoveredMaps: Record<string, true>;
  visitedLocations: Record<string, true>;
  playSeconds: number;
  kills: number;
  academy: AcademyState;
  arena: ArenaState;
  crime: CrimeState;
  underworld: UnderworldState;
  politics: PoliticsState;
  worldSim: WorldSimState;
  /** Last in-game day processed by daily subsystem ticks. */
  lastDailyDay: number;
}

export interface TradeResult {
  ok: boolean;
  reason?: string;
  gold?: number;
  events: SimEvent[];
}

export class WorldSim {
  readonly content: WorldContent;
  readonly state: WorldState;
  private rng: Rng;

  constructor(content: WorldContent, seed: number | string = "mytherial", state?: WorldState) {
    this.content = content;
    this.rng = createRng(`${seed}:world`);
    if (state) {
      this.state = state;
    } else {
      this.state = emptyWorldState(content, seed);
    }
  }

  get view(): SimView {
    const s = this.state;
    return {
      content: this.content,
      character: s.character,
      clock: s.clock,
      knowledge: s.knowledge,
      factions: s.factions,
      npcStates: s.npcStates,
      scenario: s.scenario,
      quests: s.quests,
      economy: s.economy,
      academy: s.academy,
      arena: s.arena,
      crime: s.crime,
    };
  }

  nowAbs(): number {
    return absMinutes(this.state.clock);
  }

  // -------------------------------------------------------------------------
  // Character creation
  // -------------------------------------------------------------------------

  /** (Re)initialize the world for a freshly created character. */
  newCharacter(opts: CharacterOptions): SimEvent[] {
    const content = this.content;
    const sc = content.scenario;
    const char = createCharacter(content, opts);
    const bg: BackgroundDef = content.background(char.background);
    const origin = content.chargen.origins.find((o) => o.id === opts.origin);
    const clock = createClock(sc.startDay ?? 1, sc.startMinute ?? 480, "clear");
    const nowAbs = absMinutes(clock);

    const factions = createFactionState();
    for (const d of origin?.factionDeltas ?? []) adjustFaction(factions, d.faction, d.delta);
    for (const d of bg.factionDeltas) adjustFaction(factions, d.faction, d.delta);

    const initialRel: Record<string, number> = {};
    for (const r of bg.relationships) initialRel[r.npc] = (initialRel[r.npc] ?? 0) + r.delta;
    const npcStates = createNpcStates(content, initialRel);

    const knowledge = createKnowledge();
    const scenario = createScenarioState(content, nowAbs);
    const quests = createQuests(sc);
    const mainQ = quests[MAIN_QUEST_ID];
    if (mainQ) {
      mainQ.status = "active";
      mainQ.step = 0;
      mainQ.startedAt = nowAbs;
    }
    const startMap = content.maps.startMap;

    // Use the clock from this.state if the caller constructed a state; seed stays stable.
    const stateSeed = this.state.seed && this.state.seed !== "" ? this.state.seed : String(opts.name ?? "mytherial");
    const fresh: WorldState = {
      version: WORLD_SAVE_VERSION,
      seed: stateSeed,
      character: char,
      clock,
      knowledge,
      factions,
      npcStates,
      scenario,
      quests,
      economy: createEconomyState(),
      currentMap: startMap,
      discoveredMaps: { [startMap]: true },
      visitedLocations: {},
      playSeconds: 0,
      kills: 0,
      academy: AcademySim.createAcademyState(content),
      arena: ArenaSim.createArenaState(content),
      crime: Underworld.createCrimeState(),
      underworld: Underworld.createUnderworldState(),
      politics: PoliticsSim.createPoliticsState(content, nowAbs),
      worldSim: createWorldSimState(nowAbs),
      lastDailyDay: clock.day,
    };
    // Preserve seed from constructor state or set by caller.
    Object.assign(this.state, fresh);
    this.rng = createRng(`${this.state.seed}:world`);
    const events: SimEvent[] = [
      { type: "message", text: `${char.name} the ${bg.name} begins in ${content.mapInfo[startMap]?.name ?? startMap}.` },
    ];
    if (bg.lead) events.push({ type: "message", text: `Lead: ${bg.lead}` });
    return events;
  }

  // -------------------------------------------------------------------------
  // Time & travel
  // -------------------------------------------------------------------------

  /** Advance game time, tick scenario logic and restock merchants at dawn. */
  advance(minutes: number): SimEvent[] {
    const events: SimEvent[] = [];
    if (!(minutes > 0)) return events;
    const clockEvents: ClockEvent[] = advanceClock(this.state.clock, minutes, this.rng);
    for (const ce of clockEvents) {
      if (ce.type === "day") {
        if (restock(this.state.economy, ce.day)) events.push({ type: "message", text: `Day ${ce.day} dawns. Merchants restock their wares.` });
        else events.push({ type: "message", text: `Day ${ce.day} dawns.` });
      } else if (ce.type === "weather") {
        events.push({ type: "message", text: `The weather turns to ${WEATHER_NAMES[ce.weather].toLowerCase()}.` });
      } else if (ce.type === "phase") {
        const txt =
          ce.phase === "night"
            ? "Night falls over the Marches."
            : ce.phase === "dawn"
              ? "Dawn breaks pale and cold."
              : ce.phase === "evening"
                ? "Dusk settles over the Marches."
                : "Morning light returns.";
        events.push({ type: "message", text: txt });
      }
    }
    decayPriceShock(this.state.scenario, minutes);
    // Run daily subsystem ticks once per new in-game day (capped loop for huge skips).
    const nowAbs = this.nowAbs();
    const today = this.state.clock.day;
    if (this.state.lastDailyDay === undefined) this.state.lastDailyDay = today;
    let guard = 0;
    while (this.state.lastDailyDay < today && guard < 30) {
      this.state.lastDailyDay++;
      const day = this.state.lastDailyDay;
      const dayAbs = (day - 1) * AcademySim.DAY_MINUTES;
      events.push(...AcademySim.tickAcademyDay(this.content, this.state.academy, (min, max) => this.rng.int(min, max), day));
      events.push(...ArenaSim.tickArenaDay(this.content, this.state.arena, this.rng, day));
      events.push(...Underworld.tickUnderworldDay(this.content, this.state.character, this.state.underworld, this.state.crime, nowAbs, this.rng, day).events);
      events.push(...Underworld.releaseIfServed(this.state.underworld, nowAbs));
      const pol = PoliticsSim.tickPoliticsDay(this.content, this.state.politics, this.rng, Math.max(dayAbs, nowAbs), day);
      events.push(...pol.events);
      guard++;
    }
    this.state.lastDailyDay = Math.max(this.state.lastDailyDay, today);
    const tick = tickScenario(this.view, nowAbs, this.rng);
    events.push(...tick);
    events.push(...this.tickWorldSim(nowAbs));
    return events;
  }

  discoverMap(mapId: string): boolean {
    if (!this.content.mapInfo[mapId]) return false;
    if (this.state.discoveredMaps[mapId]) return false;
    this.state.discoveredMaps[mapId] = true;
    return true;
  }

  visitLocation(locId: string): void {
    const loc = this.content.locations[locId];
    if (!loc) return;
    this.state.visitedLocations[locId] = true;
    this.discoverMap(loc.map);
  }

  /** Change current map; portal travel advances the clock. */
  travelTo(mapId: string, opts: { fast?: boolean } = {}): SimEvent[] {
    if (!this.content.mapInfo[mapId] || mapId === this.state.currentMap) return [];
    const from = this.state.currentMap;
    let minutes = opts.fast ? this.content.scenario.fastTravelMinutes : this.content.scenario.portalTravelMinutes;
    if (this.state.character.activeMount) minutes = Math.max(10, Math.floor(minutes * 0.7));
    this.state.currentMap = mapId;
    this.state.discoveredMaps[mapId] = true;
    const events: SimEvent[] = [];
    events.push({
      type: "message",
      text: `Travelled from ${this.content.mapInfo[from]?.name ?? from} to ${this.content.mapInfo[mapId]?.name ?? mapId}.`,
    });
    events.push(...this.advance(minutes));
    events.push(...this.mapEnterEvents(mapId));
    return events;
  }

  mapEnterEvents(mapId: string = this.state.currentMap): SimEvent[] {
    return runMapEnterTriggers(this.view, mapId, this.nowAbs(), this.rng);
  }

  // -------------------------------------------------------------------------
  // NPC placement
  // -------------------------------------------------------------------------

  npcsHere(mapId: string = this.state.currentMap): NpcPlacement[] {
    return npcsOnMap(this.content, this.state.npcStates, this.state.clock, mapId);
  }

  // -------------------------------------------------------------------------
  // Dialogue, interactions
  // -------------------------------------------------------------------------

  startDialogue(npcId: string): DialogueResult | null {
    return startDialogue(this.view, npcId, this.nowAbs(), this.rng);
  }

  chooseDialogue(session: DialogueSession, choiceIndex: number): SimEvent[] {
    return chooseDialogue(this.view, session, choiceIndex, this.nowAbs(), this.rng);
  }

  useInteract(id: string): InteractResult | null {
    return useInteract(this.view, id, this.nowAbs(), this.rng);
  }

  /** Resolve the text of a dialogue/interact spec against live state. */
  text(spec: Parameters<typeof resolveText>[0]): string {
    return resolveText(spec, this.view);
  }

  cond(cond: Parameters<typeof evalCond>[0]): boolean {
    return evalCond(cond, this.view);
  }

  // -------------------------------------------------------------------------
  // Trade & training
  // -------------------------------------------------------------------------

  merchantFactors(merchant: MerchantDef): PriceFactors {
    const s = this.state;
    const npcState = s.npcStates.npcs[merchant.npc];
    const npc = this.content.npcs[merchant.npc];
    const outcome = outcomeDef(this.content, s.scenario.outcome);
    const faction = npc ? (s.factions.standing[npc.faction] ?? 0) : 0;
    return priceFactors(
      this.content,
      outcome,
      s.scenario.tension,
      s.scenario.priceShock,
      s.character.skills.levels.SKILL_SPEECH_TRADE ?? 0,
      npcState?.rel ?? 0,
      faction,
    );
  }

  buyPrice(merchantId: string, itemId: string): number | null {
    const merchant = this.content.merchants[merchantId];
    const item = this.content.items[itemId];
    if (!merchant || !item) return null;
    return buyPrice(item, merchant, this.merchantFactors(merchant));
  }

  sellPrice(merchantId: string, itemId: string): number | null {
    const merchant = this.content.merchants[merchantId];
    const item = this.content.items[itemId];
    if (!merchant || !item || !merchantBuys(merchant, item)) return null;
    return sellPrice(item, merchant, this.merchantFactors(merchant));
  }

  stockOf(merchantId: string, itemId: string): number {
    const merchant = this.content.merchants[merchantId];
    if (!merchant) return 0;
    return remainingStock(itemId, merchant, this.state.economy, this.merchantFactors(merchant), this.content);
  }

  buyItem(merchantId: string, itemId: string, qty = 1): TradeResult {
    const events: SimEvent[] = [];
    const merchant = this.content.merchants[merchantId];
    const item = this.content.items[itemId];
    if (!merchant || !item) return { ok: false, reason: "Not for sale.", events };
    const q = Math.max(1, Math.floor(qty));
    const f = this.merchantFactors(merchant);
    const stock = remainingStock(itemId, merchant, this.state.economy, f, this.content);
    if (stock >= 0 && stock < q) return { ok: false, reason: "Out of stock.", events };
    const unit = buyPrice(item, merchant, f);
    const total = unit * q;
    if (this.state.character.gold < total) return { ok: false, reason: "Not enough gold.", events };

    spendGold(this.state.character, total);
    const char = this.state.character;
    if (item.playerEffect === "arrows") {
      char.arrows += (item.playerEffectAmount ?? 10) * q;
    } else if (item.playerEffect === "armor") {
      char.armor += (item.playerEffectAmount ?? 1) * q;
    } else {
      addItem(char, itemId, q);
    }
    recordSale(this.state.economy, merchantId, itemId, q);

    const res = practiceSkill(char.skills, "SKILL_SPEECH_TRADE", 6 * q);
    if (res.leveled) {
      events.push({ type: "skill", skill: "SKILL_SPEECH_TRADE", level: res.level });
      events.push({ type: "message", text: `${SKILL_INFO.SKILL_SPEECH_TRADE.name} increased to ${res.level}.` });
    }
    events.push({ type: "message", text: `Bought ${item.name}${q > 1 ? ` x${q}` : ""} for ${total} gold.` });
    return { ok: true, gold: total, events };
  }

  sellItem(merchantId: string, itemId: string, qty = 1): TradeResult {
    const events: SimEvent[] = [];
    const merchant = this.content.merchants[merchantId];
    const item = this.content.items[itemId];
    if (!merchant || !item) return { ok: false, reason: "Not wanted.", events };
    if (!merchantBuys(merchant, item)) return { ok: false, reason: "They will not buy that.", events };
    const q = Math.max(1, Math.floor(qty));
    if (!hasItem(this.state.character, itemId) || (this.state.character.items[itemId] ?? 0) < q) {
      return { ok: false, reason: "You do not have that many.", events };
    }
    const f = this.merchantFactors(merchant);
    const total = sellPrice(item, merchant, f) * q;
    removeItem(this.state.character, itemId, q);
    addGold(this.state.character, total);
    const res = practiceSkill(this.state.character.skills, "SKILL_SPEECH_TRADE", 5 * q);
    if (res.leveled) {
      events.push({ type: "skill", skill: "SKILL_SPEECH_TRADE", level: res.level });
      events.push({ type: "message", text: `${SKILL_INFO.SKILL_SPEECH_TRADE.name} increased to ${res.level}.` });
    }
    events.push({ type: "message", text: `Sold ${item.name}${q > 1 ? ` x${q}` : ""} for ${total} gold.` });
    return { ok: true, gold: total, events };
  }

  /** Training offers for an NPC (empty if they do not train or are unavailable). */
  trainingOffers(npcId: string): Array<{ skill: SkillId; level: number; cost: number; maxed: boolean }> {
    const npc = this.content.npcs[npcId];
    if (!npc?.trains) return [];
    const st = this.state.npcStates.npcs[npcId];
    if (st && st.state !== "alive") return [];
    return npc.trains.skills.map((sk) => {
      const level = this.state.character.skills.levels[sk] ?? 0;
      return { skill: sk, level, cost: npc.trains!.fee, maxed: level >= Math.min(MAX_SKILL_LEVEL, npc.trains!.maxLevel) };
    });
  }

  train(npcId: string, skill: SkillId): TradeResult {
    const events: SimEvent[] = [];
    const npc = this.content.npcs[npcId];
    if (!npc?.trains) return { ok: false, reason: "They have nothing to teach.", events };
    if (!npc.trains.skills.includes(skill)) return { ok: false, reason: "They do not teach that.", events };
    const st = this.state.npcStates.npcs[npcId];
    if (st && st.state !== "alive") return { ok: false, reason: "They are not available.", events };
    const level = this.state.character.skills.levels[skill] ?? 0;
    if (level >= Math.min(MAX_SKILL_LEVEL, npc.trains.maxLevel)) return { ok: false, reason: "You have learned all they can teach.", events };
    const fee = npc.trains.fee;
    if (this.state.character.gold < fee) return { ok: false, reason: "Not enough gold.", events };
    spendGold(this.state.character, fee);
    const next = trainSkill(this.state.character.skills, skill);
    events.push({ type: "skill", skill, level: next });
    events.push({ type: "message", text: `Trained ${SKILL_INFO[skill].short} to Lv ${next} (-${fee}g).` });
    return { ok: true, gold: fee, events };
  }

  // -------------------------------------------------------------------------
  // M3 systems (crafting / spells / academy / arena)
  // -------------------------------------------------------------------------

  knownRecipes(): string[] {
    return this.state.character.recipes ?? [];
  }

  canCraft(recipeId: string, station?: string): { ok: boolean; reason?: string } {
    return CraftSim.canCraftRecipe(this.content, this.state.character, recipeId, station);
  }

  craft(recipeId: string, station?: string): ReturnType<typeof CraftSim.craftRecipe> {
    return CraftSim.craftRecipe(this.content, this.state.character, recipeId, station);
  }

  learnRecipe(id: string): boolean {
    if (!this.content.recipes[id]) return false;
    return CraftSim.learnRecipeFor(this.state.character, id);
  }

  learnSpell(spellId: string): { ok: boolean; reason?: string; events: SimEvent[] } {
    const res = SpellSim.learnSpell(this.state.character, this.content, spellId);
    if (res.ok) addFlag(this.state.knowledge, `spell:${spellId}`);
    return res;
  }

  /** Validate a field cast and apply school practice/mastery scaling. Runtime spends mana. */
  prepareCast(spellId: string) {
    return SpellSim.prepareCast(this.state.character, this.content, spellId);
  }

  schoolRank(school: import("./content.ts").SpellSchool): number {
    return SpellSim.schoolRank(this.state.character, school);
  }

  /** Spells with a field effect the character knows, in content order. */
  knownFieldSpells() {
    return SpellSim.knownFieldSpells(this.state.character, this.content);
  }

  // --- Academy -------------------------------------------------------------

  enrollAcademy(): SimEvent[] {
    const events = AcademySim.enrollAcademy(this.state.academy);
    if (this.state.academy.enrolled) addFlag(this.state.knowledge, "academy_enrolled");
    return events;
  }

  academySchedule(): Array<{
    course: import("./content.ts").AcademyCourseDef;
    timing: AcademySim.CourseTiming;
    schedule: string;
    attended: boolean;
    locked: boolean;
  }> {
    const abs = this.nowAbs();
    return this.content.academy.courseList.map((course) => ({
      course,
      timing: AcademySim.courseTiming(course, abs),
      schedule: AcademySim.courseScheduleLabel(course),
      attended: !!this.state.academy.lessonsAttended[course.id],
      locked: this.state.academy.rank < course.rankReq,
    }));
  }

  attendCourse(courseId: string): { ok: boolean; reason?: string; events: SimEvent[] } {
    return AcademySim.attendCourse(this.content, this.state.character, this.state.academy, courseId, this.nowAbs(), this.state.currentMap);
  }

  submitAcademyAssignment(assignmentId: string): { ok: boolean; reason?: string; events: SimEvent[] } {
    return AcademySim.submitAssignment(this.content, this.state.character, this.state.academy, assignmentId);
  }

  takeAcademyExam(examId: string): { ok: boolean; reason?: string; events: SimEvent[] } {
    return AcademySim.takeExam(this.content, this.state.character, this.state.academy, examId);
  }

  selfStudyAcademy(): { ok: boolean; reason?: string; events: SimEvent[] } {
    return AcademySim.selfStudy(this.content, this.state.character, this.state.academy);
  }

  academyAssignments() {
    return AcademySim.availableAssignments(this.content, this.state.academy);
  }

  academyExams() {
    return AcademySim.availableExams(this.content, this.state.academy);
  }

  academyStandings() {
    return AcademySim.academyStandings(this.content, this.state.character, this.state.academy);
  }

  // --- Arena league --------------------------------------------------------

  arenaEventsAvailable() {
    return ArenaSim.arenaEventsAvailable(this.content, this.state.character, this.state.arena, this.nowAbs());
  }

  fightArena(eventId: string): { ok: boolean; reason?: string; events: SimEvent[]; won?: boolean; purse?: number; fame?: number } {
    const res = ArenaSim.fightArenaEvent(this.content, this.state.character, this.state.arena, eventId, this.rng, this.nowAbs());
    if (res.ok && res.events.length === 0) res.events.push({ type: "message", text: res.won ? "You win the bout." : "You lose the bout." });
    return res;
  }

  arenaTournaments() {
    return ArenaSim.tournamentOptions(this.content, this.state.arena);
  }

  fightArenaTournament(tournamentId: string) {
    return ArenaSim.fightTournamentRound(this.content, this.state.character, this.state.arena, tournamentId, this.rng, this.nowAbs());
  }

  arenaContracts() {
    return ArenaSim.contractOptions(this.content, this.state.arena);
  }

  signArenaContract(contractId: string) {
    return ArenaSim.signArenaContract(this.content, this.state.character, this.state.arena, contractId);
  }

  dropArenaContract(): SimEvent[] {
    return ArenaSim.dropArenaContract(this.state.arena);
  }

  arenaLeaderboard() {
    return ArenaSim.arenaLeaderboard(this.content, this.state.arena, this.state.clock.day);
  }

  // --- Companions, mounts & travel ----------------------------------------

  activeCompanions(): string[] {
    return [...(this.state.character.companions ?? [])];
  }

  recruitCompanion(npcId: string): { ok: boolean; reason?: string; events: SimEvent[] } {
    const events: SimEvent[] = [];
    const npc = this.content.npcs[npcId];
    if (!npc) return { ok: false, reason: "No such companion.", events };
    const st = this.state.npcStates.npcs[npcId];
    if (st && st.state !== "alive") return { ok: false, reason: "They are not available.", events };
    const c = (this.state.character.companions ??= []);
    if (c.includes(npcId)) return { ok: false, reason: "Already with you.", events };
    if (c.length >= 1) return { ok: false, reason: "You already travel with a companion.", events };
    c.push(npcId);
    events.push({ type: "message", text: `${npc.name} will travel with you.` });
    return { ok: true, events };
  }

  dismissCompanion(npcId: string): SimEvent[] {
    const c = this.state.character.companions ?? [];
    const i = c.indexOf(npcId);
    if (i < 0) return [];
    c.splice(i, 1);
    return [{ type: "message", text: `${this.content.npcs[npcId]?.name ?? npcId} stays behind.` }];
  }

  /** Mount ids owned via travel unlocks/items; accepts any id in travel or item id. */
  setMount(mountId: string | null): SimEvent[] {
    if (mountId === null) {
      this.state.character.activeMount = null;
      return [{ type: "message", text: "You travel on foot." }];
    }
    const owned = this.ownsMount(mountId);
    if (!owned) return [{ type: "message", text: "You do not have that mount." }];
    this.state.character.activeMount = mountId;
    return [{ type: "message", text: `Mounted: ${this.content.items[mountId]?.name ?? mountId}. Travel is faster.` }];
  }

  ownsMount(mountId: string): boolean {
    const c = this.state.character;
    return (c.mounts ?? []).includes(mountId) || (c.travel ?? []).includes(`mount:${mountId}`);
  }

  /** Travel mode unlocks that affect field traversal (boat / swim / ladder). */
  hasTravelMode(mode: string): boolean {
    return (this.state.character.travel ?? []).includes(mode);
  }

  // --- Crime, underworld & fences -----------------------------------------

  payBounty(): { ok: boolean; reason?: string; events: SimEvent[] } {
    const res = Underworld.clearBounty(this.state.character, this.state.crime);
    return { ok: res.ok, reason: res.reason, events: res.events };
  }

  bribe(): { ok: boolean; reason?: string; cost?: number; events: SimEvent[] } {
    return Underworld.payBribe(this.state.character, this.state.crime, this.rng);
  }

  jailMinutesLeft(): number {
    return Underworld.jailMinutesLeft(this.state.underworld, this.nowAbs());
  }

  underworldJobs() {
    return Underworld.underworldJobOptions(this.content, this.state.character, this.state.underworld, this.nowAbs());
  }

  workJob(jobId: string) {
    return Underworld.workUnderworldJob(
      this.content,
      this.state.character,
      this.state.underworld,
      this.state.crime,
      jobId,
      this.nowAbs(),
      this.state.currentMap,
      this.rng,
    );
  }

  fenceOffer(itemId: string) {
    return Underworld.fencePrice(this.content, this.state.underworld, this.state.crime, this.state.currentMap, itemId);
  }

  /** Items the player carries that the local fence will buy. */
  fenceInventory(): Array<{ itemId: string; count: number; offer: Underworld.FenceOffer }> {
    const out: Array<{ itemId: string; count: number; offer: Underworld.FenceOffer }> = [];
    for (const [itemId, count] of Object.entries(this.state.character.items)) {
      if (!count || count <= 0) continue;
      const offer = this.fenceOffer(itemId);
      if (offer) out.push({ itemId, count, offer });
    }
    out.sort((a, b) => b.offer.price * b.count - a.offer.price * a.count);
    return out;
  }

  sellToFence(itemId: string, qty = 1) {
    return Underworld.sellToFence(this.content, this.state.character, this.state.underworld, this.state.crime, this.state.currentMap, itemId, qty, this.nowAbs());
  }

  // --- Dynamic realms / politics -------------------------------------------

  politicsOptions() {
    return PoliticsSim.availablePoliticsActions(this.content, this.state.character, this.state.politics, this.nowAbs());
  }

  activeCrises() {
    return PoliticsSim.activeCrises(this.state.politics);
  }

  performPoliticsAction(actionId: string) {
    const res = PoliticsSim.performPoliticsAction(this.content, this.state.character, this.state.politics, actionId, this.nowAbs(), this.rng);
    if (res.ok && res.applied) {
      const a = res.applied;
      if (a.faction && a.factionDelta) adjustFaction(this.state.factions, a.faction, a.factionDelta);
      if (a.tensionDelta) this.state.scenario.tension = Math.max(0, Math.min(100, this.state.scenario.tension + a.tensionDelta));
      if (a.priceShockDelta) this.state.scenario.priceShock = Math.max(-0.5, Math.min(1, this.state.scenario.priceShock + a.priceShockDelta));
      if (a.flag) addFlag(this.state.knowledge, a.flag);
    }
    return res;
  }

  // --- Spell learning from content hooks -----------------------------------

  /** Used by dialogue/test helpers to learn a spell bypassing school prerequisites. */
  learnSpellDirect(spellId: string): boolean {
    if (!this.content.spells[spellId]) return false;
    const ok = this.state.character.spells.includes(spellId) ? false : (SpellSim.learnSpell(this.state.character, this.content, spellId, true).ok);
    if (ok) addFlag(this.state.knowledge, `spell:${spellId}`);
    return ok;
  }

  private tickWorldSim(nowAbs: number): SimEvent[] {
    const events: SimEvent[] = [];
    const ws = this.state.worldSim ?? (this.state.worldSim = createWorldSimState(nowAbs));
    if (nowAbs < ws.nextEventAt) return events;
    ws.nextEventAt = nowAbs + this.rng.int(240, 720); // 4-12 hours

    // Decay crime heat/bounty slowly.
    if (this.state.crime.bounty > 0) {
      const decay = this.rng.int(1, 3);
      this.state.crime.bounty = Math.max(0, this.state.crime.bounty - decay);
      if (this.state.crime.bounty === 0) events.push({ type: "message", text: "Rumour: your old bounty has been forgotten." });
    }
    for (const k of Object.keys(this.state.crime.heat)) {
      this.state.crime.heat[k] = Math.max(0, (this.state.crime.heat[k] ?? 0) - 1);
      if (this.state.crime.heat[k] === 0) delete this.state.crime.heat[k];
    }

    // Dynamic faction/world events (M3 lightweight simulation).
    const pool: Array<{ id: string; text: string; tension?: number; priceShock?: number; factions?: Array<[import("./content.ts").FactionId, number]>; war?: string; crisis?: string }> = [
      { id: "trade_dispute", text: "Trade dispute flares on the Saffron Road; prices wobble.", tension: 2, priceShock: 0.04, factions: [["FAC_SARVANDI_CARAVANS", -2], ["FAC_SESTARAN_EMPIRE", -1]] },
      { id: "border_skirmish", text: "Border skirmish reported near the Marches. Patrols double.", tension: 4, priceShock: 0.03, factions: [["FAC_GREYFORD_GARRISON", 2], ["FAC_PINEWATCH_CLAN", -2]] },
      { id: "succession_rumour", text: "Succession rumours unsettle a distant court.", tension: 2, priceShock: 0.02, factions: [["FAC_SESTARAN_EMPIRE", -1], ["FAC_LANYU_GUILDS", -1]], crisis: "succession" },
      { id: "rebellion_whispers", text: "Whispers of rebellion spread among the toll villages.", tension: 3, priceShock: 0.02, factions: [["FAC_COLLECTIVE_ASSEMBLY", 2], ["FAC_SESTARAN_EMPIRE", -2]], crisis: "rebellion" },
      { id: "conspiracy_uncovered", text: "A conspiracy is uncovered in a city guildhall; trust thins.", tension: 2, factions: [["FAC_LANYU_GUILDS", -2], ["FAC_MOUNTAIN_ACADEMY", 1]], crisis: "conspiracy" },
      { id: "war_rumour", text: "War drums are heard far south. Mercenaries smell coin.", tension: 5, priceShock: 0.05, factions: [["FAC_SESTARAN_EMPIRE", -2], ["FAC_ORONTHOS_CITY", 2]], war: "south_war" },
      { id: "arena_festival", text: "Arena festival draws crowds and coin to the ring.", tension: -1, priceShock: -0.01, factions: [["FAC_GLADIATOR_GUILDS", 2]] },
      { id: "academy_dispatch", text: "The Mountain Academy dispatches wardens to calm veil-signs.", tension: -2, factions: [["FAC_MOUNTAIN_ACADEMY", 2]] },
      { id: "caravan_arrival", text: "A caravan arrives safely; supplies loosen prices.", tension: -1, priceShock: -0.03, factions: [["FAC_SARVANDI_CARAVANS", 2], ["FAC_TOWNFOLK_GREYFORD", 1]] },
    ];
    const pick = pool[this.rng.int(0, pool.length - 1)]!;
    this.state.scenario.tension = Math.max(0, Math.min(100, this.state.scenario.tension + (pick.tension ?? 0)));
    this.state.scenario.priceShock = Math.max(0, this.state.scenario.priceShock + (pick.priceShock ?? 0));
    for (const [fac, delta] of pick.factions ?? []) adjustFaction(this.state.factions, fac, delta);
    if (pick.war) ws.wars[pick.war] = true;
    if (pick.crisis) ws.crises[pick.crisis] = (ws.crises[pick.crisis] ?? 0) + 1;
    addFlag(this.state.knowledge, `world_event:${pick.id}`);
    events.push({ type: "message", text: pick.text });
    events.push({ type: "offscreen", id: `world_${pick.id}`, text: pick.text });
    return events;
  }

  // -------------------------------------------------------------------------
  // Save / load
  // -------------------------------------------------------------------------

  serialize(): WorldState {
    const s = this.state;
    return {
      version: WORLD_SAVE_VERSION,
      seed: s.seed,
      character: cloneCharacter(s.character),
      clock: cloneClock(s.clock),
      knowledge: cloneKnowledge(s.knowledge),
      factions: cloneFactionState(s.factions),
      npcStates: cloneNpcStates(s.npcStates),
      scenario: { ...s.scenario, firedEvents: { ...s.scenario.firedEvents }, log: s.scenario.log.map((l) => ({ ...l })) },
      quests: cloneQuests(s.quests),
      economy: { sold: Object.fromEntries(Object.entries(s.economy.sold).map(([k, v]) => [k, { ...v }])), lastRestockDay: s.economy.lastRestockDay },
      currentMap: s.currentMap,
      discoveredMaps: { ...s.discoveredMaps },
      visitedLocations: { ...s.visitedLocations },
      playSeconds: s.playSeconds,
      kills: s.kills,
      academy: AcademySim.cloneAcademyState(s.academy ?? AcademySim.createAcademyState(this.content), this.content),
      arena: ArenaSim.cloneArenaState(s.arena ?? ArenaSim.createArenaState(this.content), this.content),
      crime: Underworld.cloneCrimeState(s.crime ?? Underworld.createCrimeState()),
      underworld: Underworld.cloneUnderworldState(s.underworld ?? Underworld.createUnderworldState()),
      politics: PoliticsSim.clonePoliticsState(this.content, s.politics, this.nowAbs()),
      worldSim: cloneWorldSimState(s.worldSim ?? createWorldSimState(absMinutes(s.clock))),
      lastDailyDay: s.lastDailyDay ?? s.clock.day,
    };
  }

  static load(content: WorldContent, raw: unknown, fallbackSeed: string | number = "mytherial"): WorldSim {
    if (!raw || typeof raw !== "object") throw new Error("Invalid world save");
    const r = raw as Partial<WorldState> & { version?: number };
    if (r.version !== WORLD_SAVE_VERSION && r.version !== 2) throw new Error(`Unsupported world save version ${String(r.version)}`);
    if (!r.character || !r.character.created) throw new Error("World save has no character");
    if (!r.clock || !r.scenario) throw new Error("World save is incomplete");
    const base = emptyWorldState(content, r.seed ?? String(fallbackSeed));
    const rc = r.character as Partial<CharacterState>;
    const state: WorldState = {
      version: WORLD_SAVE_VERSION,
      seed: r.seed ?? base.seed,
      character: {
        ...base.character,
        ...rc,
        appearance: { ...base.character.appearance, ...(rc.appearance ?? {}) },
        items: { ...(rc.items ?? {}) },
        weapons: [...(rc.weapons ?? base.character.weapons)],
        spells: [...(rc.spells ?? [])],
        skills: { levels: { ...base.character.skills.levels, ...(rc.skills?.levels ?? {}) }, xp: { ...base.character.skills.xp, ...(rc.skills?.xp ?? {}) } },
        recipes: [...(rc.recipes ?? base.character.recipes ?? [])],
        companions: [...(rc.companions ?? [])],
        mounts: [...(rc.mounts ?? [])],
        activeMount: rc.activeMount ?? null,
        travel: [...(rc.travel ?? [])],
        schools: SpellSim.cloneSchoolState(rc.schools),
        equipment: (() => {
          const e = { ...(base.character.equipment ?? { melee: 0, ranged: 0, armor: 0, focus: 0 }) };
          for (const k of ["melee", "ranged", "armor", "focus"] as const) {
            e[k] = Math.max(0, Math.min(CraftSim.MAX_UPGRADE_TIER, Math.floor(rc.equipment?.[k] ?? e[k] ?? 0)));
          }
          return e;
        })(),
      },
      clock: { ...base.clock, ...r.clock },
      knowledge: { ...base.knowledge, ...r.knowledge, evidence: { ...r.knowledge?.evidence }, flags: { ...r.knowledge?.flags }, rumours: { ...r.knowledge?.rumours }, npcKnowledge: { ...r.knowledge?.npcKnowledge }, counters: { ...r.knowledge?.counters } } as KnowledgeState,
      factions: { standing: { ...base.factions.standing, ...r.factions?.standing } } as FactionState,
      npcStates: { npcs: { ...base.npcStates.npcs, ...r.npcStates?.npcs } } as NpcStates,
      scenario: { ...base.scenario, ...r.scenario, firedEvents: { ...r.scenario.firedEvents }, log: (r.scenario.log ?? base.scenario.log).map((l) => ({ ...l })) },
      quests: { ...base.quests, ...r.quests } as QuestsState,
      economy: { sold: { ...r.economy?.sold }, lastRestockDay: r.economy?.lastRestockDay ?? 1 },
      currentMap: content.mapInfo[r.currentMap ?? ""] ? r.currentMap! : content.maps.startMap,
      discoveredMaps: { ...(r.discoveredMaps ?? { [content.maps.startMap]: true }) },
      visitedLocations: { ...(r.visitedLocations ?? {}) },
      playSeconds: r.playSeconds ?? 0,
      kills: r.kills ?? 0,
      academy: AcademySim.cloneAcademyState({ ...AcademySim.createAcademyState(content), ...(r.academy ?? {}) } as AcademyState, content),
      arena: ArenaSim.cloneArenaState({ ...ArenaSim.createArenaState(content), ...(r.arena ?? {}) } as ArenaState, content),
      crime: Underworld.cloneCrimeState({ ...Underworld.createCrimeState(), ...(r.crime ?? {}) }),
      underworld: Underworld.ensureUnderworld(content, Underworld.cloneUnderworldState(r.underworld)),
      politics: PoliticsSim.clonePoliticsState(content, r.politics, absMinutes(r.clock ?? base.clock)),
      worldSim: { ...createWorldSimState(absMinutes(base.clock)), ...(r.worldSim ?? {}), wars: { ...((r.worldSim as WorldSimState | undefined)?.wars ?? {}) }, crises: { ...((r.worldSim as WorldSimState | undefined)?.crises ?? {}) } },
      lastDailyDay: r.lastDailyDay ?? r.clock.day,
    };
    // Ensure every skill key exists even if the save predates a skill.
    for (const k of Object.keys(base.character.skills.levels) as SkillId[]) {
      if (state.character.skills.levels[k] === undefined) state.character.skills.levels[k] = base.character.skills.levels[k];
      if (state.character.skills.xp[k] === undefined) state.character.skills.xp[k] = 0;
    }
    void (null as unknown as SkillState);
    return new WorldSim(content, state.seed, state);
  }

  /** Absolute time label for UI/tests. */
  timeLabel(): string {
    return formatAbsTime(this.nowAbs());
  }

  phase() {
    return phaseAt(this.state.clock.minute);
  }
}

function createWorldSimState(nowAbs = 0): WorldSimState {
  return { nextEventAt: nowAbs + 360, wars: {}, crises: {} };
}
function cloneWorldSimState(w: WorldSimState): WorldSimState {
  return { nextEventAt: w.nextEventAt, wars: { ...w.wars }, crises: { ...w.crises } };
}
function emptyWorldState(content: WorldContent, seed: number | string): WorldState {
  const firstOrigin: OriginId = content.chargen.origins[0]?.id ?? "west";
  const bg = content.chargen.backgrounds.find((b) => b.origin === firstOrigin) ?? content.chargen.backgrounds[0];
  const clock = createClock(content.scenario.startDay ?? 1, content.scenario.startMinute ?? 480, "clear");
  const nowAbs = absMinutes(clock);
  const baseChar = createCharacter(content, {
    name: "Wanderer",
    origin: firstOrigin,
    background: bg?.id ?? "",
  });
  baseChar.created = false;
  const startMap = content.maps.startMap;
  return {
    version: WORLD_SAVE_VERSION,
    seed: String(seed),
    character: baseChar,
    clock,
    knowledge: createKnowledge(),
    factions: createFactionState(),
    npcStates: createNpcStates(content),
    scenario: createScenarioState(content, nowAbs),
    quests: createQuests(content.scenario),
    economy: createEconomyState(),
    currentMap: startMap,
    discoveredMaps: { [startMap]: true },
    visitedLocations: {},
    playSeconds: 0,
    kills: 0,
    academy: AcademySim.createAcademyState(content),
    arena: ArenaSim.createArenaState(content),
    crime: Underworld.createCrimeState(),
    underworld: Underworld.createUnderworldState(),
    politics: PoliticsSim.createPoliticsState(content, nowAbs),
    worldSim: createWorldSimState(nowAbs),
    lastDailyDay: clock.day,
  };
}
