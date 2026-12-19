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
import {
  addItem,
  addGold,
  cloneCharacter,
  createCharacter,
  hasItem,
  removeItem,
  spendGold,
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
import { cloneKnowledge, createKnowledge, type KnowledgeState } from "./knowledge.ts";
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

export const WORLD_SAVE_VERSION = 2;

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

    const fresh: WorldState = {
      version: WORLD_SAVE_VERSION,
      seed: this.state?.seed ?? String(this.state?.seed ?? ""),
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
    const tick = tickScenario(this.view, this.nowAbs(), this.rng);
    events.push(...tick);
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
    const minutes = opts.fast ? this.content.scenario.fastTravelMinutes : this.content.scenario.portalTravelMinutes;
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
    };
  }

  static load(content: WorldContent, raw: unknown, fallbackSeed: string | number = "mytherial"): WorldSim {
    if (!raw || typeof raw !== "object") throw new Error("Invalid world save");
    const r = raw as Partial<WorldState>;
    if (r.version !== WORLD_SAVE_VERSION) throw new Error(`Unsupported world save version ${String(r.version)}`);
    if (!r.character || !r.character.created) throw new Error("World save has no character");
    if (!r.clock || !r.scenario) throw new Error("World save is incomplete");
    const base = emptyWorldState(content, r.seed ?? String(fallbackSeed));
    const state: WorldState = {
      version: WORLD_SAVE_VERSION,
      seed: r.seed ?? base.seed,
      character: { ...base.character, ...r.character, appearance: { ...r.character.appearance }, items: { ...r.character.items }, weapons: [...r.character.weapons], spells: [...(r.character.spells ?? [])], skills: { levels: { ...r.character.skills.levels }, xp: { ...r.character.skills.xp } } },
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
    };
    if (r.character.skills) {
      // Ensure every skill key exists even if the save predates a skill.
      for (const k of Object.keys(base.character.skills.levels) as SkillId[]) {
        if (state.character.skills.levels[k] === undefined) state.character.skills.levels[k] = base.character.skills.levels[k];
        if (state.character.skills.xp[k] === undefined) state.character.skills.xp[k] = 0;
      }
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
  };
}
