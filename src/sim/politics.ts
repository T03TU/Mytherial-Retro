/**
 * M3 dynamic kingdoms/factions (DOM-free, deterministic).
 *
 * Each realm tracks stability, unrest and tension. Crises (war, succession,
 * rebellion, conspiracy, trade disputes) arise deterministically over time and
 * expire if ignored. Players address them with skill-gated, cooldown-limited
 * actions defined in `content/world/politics.json`; outcomes shift realm
 * metrics, emit flags and can spill into faction standing and market prices.
 */
import type { Rng } from "../engine/core/rng.ts";
import type { CharacterState } from "./character.ts";
import { spendGold } from "./character.ts";
import type { FactionId, PoliticsActionDef, PoliticsOutcomeDef, RealmDef, WorldContent } from "./content.ts";
import type { SimEvent } from "./events.ts";
import { practiceSkill, SKILL_INFO } from "./skills.ts";

export const CRISIS_KINDS = ["war", "succession", "rebellion", "conspiracy", "tradeDispute"] as const;
export type CrisisKind = (typeof CRISIS_KINDS)[number];

export interface RealmState {
  stability: number;
  unrest: number;
  tension: number;
  ruler: string;
  faction: FactionId;
  flags: Record<string, true>;
  lastCrisis: CrisisKind | null;
  lastActionDay: number;
}

export interface CrisisRecord {
  id: string;
  realm: string;
  kind: CrisisKind;
  startedAt: number;
  expiresAt: number;
  resolved: boolean;
  outcome?: string;
}

export interface PoliticsState {
  realms: Record<string, RealmState>;
  crises: CrisisRecord[];
  cooldowns: Record<string, number>;
  nextCrisisAt: number;
  log: Array<{ abs: number; text: string }>;
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function createPoliticsState(content: WorldContent, nowAbs = 0): PoliticsState {
  const realms: Record<string, RealmState> = {};
  for (const r of content.politics.realmList) {
    realms[r.id] = {
      stability: clamp100(r.stability),
      unrest: clamp100(r.unrest),
      tension: 0,
      ruler: r.ruler,
      faction: r.faction,
      flags: {},
      lastCrisis: null,
      lastActionDay: 0,
    };
  }
  return {
    realms,
    crises: [],
    cooldowns: {},
    nextCrisisAt: nowAbs + 480,
    log: [],
  };
}

/** Ensure every content realm exists on a (possibly migrated) state. */
export function ensurePoliticsState(content: WorldContent, state: PoliticsState, nowAbs = 0): PoliticsState {
  for (const r of content.politics.realmList) {
    if (!state.realms[r.id]) {
      state.realms[r.id] = {
        stability: clamp100(r.stability),
        unrest: clamp100(r.unrest),
        tension: 0,
        ruler: r.ruler,
        faction: r.faction,
        flags: {},
        lastCrisis: null,
        lastActionDay: 0,
      };
    }
  }
  if (!Array.isArray(state.crises)) state.crises = [];
  if (!state.cooldowns) state.cooldowns = {};
  if (!state.log) state.log = [];
  if (!(state.nextCrisisAt > 0)) state.nextCrisisAt = nowAbs + 480;
  return state;
}

export function clonePoliticsState(content: WorldContent, s: PoliticsState | undefined, nowAbs = 0): PoliticsState {
  const base = createPoliticsState(content, nowAbs);
  if (!s) return base;
  const out: PoliticsState = {
    realms: {},
    crises: (s.crises ?? []).map((c) => ({ ...c })),
    cooldowns: { ...(s.cooldowns ?? {}) },
    nextCrisisAt: s.nextCrisisAt ?? base.nextCrisisAt,
    log: (s.log ?? []).map((l) => ({ ...l })),
  };
  for (const r of content.politics.realmList) {
    const cur = s.realms?.[r.id];
    if (!cur) {
      out.realms[r.id] = base.realms[r.id]!;
      continue;
    }
    out.realms[r.id] = {
      stability: clamp100(cur.stability ?? r.stability),
      unrest: clamp100(cur.unrest ?? r.unrest),
      tension: clamp100(cur.tension ?? 0),
      ruler: cur.ruler ?? r.ruler,
      faction: cur.faction ?? r.faction,
      flags: { ...(cur.flags ?? {}) },
      lastCrisis: cur.lastCrisis ?? null,
      lastActionDay: cur.lastActionDay ?? 0,
    };
  }
  return out;
}

export function activeCrises(state: PoliticsState): CrisisRecord[] {
  return state.crises.filter((c) => !c.resolved);
}

export function realmState(content: WorldContent, state: PoliticsState, realmId: string): RealmState | null {
  return state.realms[realmId] ?? null;
}

/** Current condition label for UI/journal. */
export function realmConditionLabel(r: RealmState): string {
  if (r.unrest >= 65 || r.stability <= 30) return "Turbulent";
  if (r.unrest >= 45 || r.stability <= 45) return "Uneasy";
  if (r.stability >= 75 && r.unrest <= 20) return "Steady";
  return "Watchful";
}

export function crisisLabel(kind: CrisisKind): string {
  switch (kind) {
    case "war":
      return "War";
    case "succession":
      return "Succession";
    case "rebellion":
      return "Rebellion";
    case "conspiracy":
      return "Conspiracy";
    case "tradeDispute":
      return "Trade Dispute";
  }
}

export interface PoliticsOption {
  id: string;
  name: string;
  desc: string;
  crisis: string;
  skill?: string;
  skillMin?: number;
  goldCost: number;
  cooldownMin: number;
  available: boolean;
  reason?: string;
  remainingMin?: number;
}

export function availablePoliticsActions(
  content: WorldContent,
  char: CharacterState,
  state: PoliticsState,
  absNow: number,
): PoliticsOption[] {
  return content.politics.actionList.map((a) => {
    const base: PoliticsOption = {
      id: a.id,
      name: a.name,
      desc: a.desc,
      crisis: a.crisis ?? "any",
      skill: a.skill ? SKILL_INFO[a.skill].short : undefined,
      skillMin: a.skillMin,
      goldCost: a.goldCost ?? 0,
      cooldownMin: a.cooldownMin ?? 720,
      available: true,
    };
    const cd = state.cooldowns[a.id] ?? 0;
    if (absNow < cd) {
      return { ...base, available: false, reason: `Ready in ${Math.ceil(cd - absNow)} min`, remainingMin: Math.ceil(cd - absNow) };
    }
    if (a.skill && (char.skills.levels[a.skill] ?? 0) < (a.skillMin ?? 0)) {
      return { ...base, available: false, reason: `Needs ${SKILL_INFO[a.skill].short} ${a.skillMin ?? 0}` };
    }
    if ((a.goldCost ?? 0) > char.gold) {
      return { ...base, available: false, reason: `Needs ${a.goldCost}g` };
    }
    if (a.crisis && a.crisis !== "any" && !state.crises.some((c) => !c.resolved && c.kind === a.crisis)) {
      return { ...base, available: false, reason: `No active ${crisisLabel(a.crisis).toLowerCase()}` };
    }
    if (!a.crisis || a.crisis === "any") {
      if (!state.crises.some((c) => !c.resolved) && !content.politics.realmList.some((r) => (state.realms[r.id]?.unrest ?? 0) >= 35)) {
        return { ...base, available: false, reason: "The realms are quiet" };
      }
    }
    return base;
  });
}

export interface PoliticsOutcomeApplied {
  realm: string;
  success: boolean;
  stabilityDelta: number;
  unrestDelta: number;
  tensionDelta: number;
  priceShockDelta: number;
  priceShockConsequence?: number;
  faction?: FactionId;
  factionDelta: number;
  flag?: string;
}

export interface PoliticsResult {
  ok: boolean;
  reason?: string;
  success?: boolean;
  events: SimEvent[];
  applied?: PoliticsOutcomeApplied;
}

function pickRealmForCrisis(content: WorldContent, state: PoliticsState, kind: CrisisKind, rng: Rng): RealmDef {
  const realms = content.politics.realmList.filter((r) => r.factions.length > 0);
  // Restive realms are somewhat more likely to boil over into internal crises.
  const weighted: RealmDef[] = [];
  for (const r of realms) {
    const st = state.realms[r.id];
    let w = 1;
    if (st) {
      if (kind === "rebellion" || kind === "succession" || kind === "conspiracy") w += Math.floor(st.unrest / 25);
      if (kind === "tradeDispute" && (r.id === "sarvand" || r.id === "marches")) w += 2;
      if (kind === "war" && (r.id === "sestara" || r.id === "marches" || r.id === "oronthos")) w += 2;
    }
    for (let i = 0; i < w; i++) weighted.push(r);
  }
  return weighted[rng.int(0, weighted.length - 1)]!;
}

export interface PoliticsTickResult {
  events: SimEvent[];
  newCrises: CrisisRecord[];
  expired: CrisisRecord[];
}

/** Daily realm drift + deterministic crisis generation/expiry. */
export function tickPoliticsDay(
  content: WorldContent,
  state: PoliticsState,
  rng: Rng,
  absNow: number,
  day: number,
): PoliticsTickResult {
  ensurePoliticsState(content, state, absNow);
  const events: SimEvent[] = [];
  const newCrises: CrisisRecord[] = [];
  const expired: CrisisRecord[] = [];

  for (const def of content.politics.realmList) {
    const r = state.realms[def.id]!;
    // Unrest erodes stability; calm lets both settle toward equilibrium.
    const drift = rng.int(-2, 2);
    r.stability = clamp100(r.stability + drift - (r.unrest >= 60 ? 2 : 0));
    r.unrest = clamp100(r.unrest + (r.stability < 40 ? 1 : 0) + rng.int(-1, 1));
    r.tension = clamp100(r.tension * 0.8);
  }

  // Expire unaddressed crises.
  for (const c of state.crises) {
    if (c.resolved) continue;
    if (absNow >= c.expiresAt) {
      c.resolved = true;
      c.outcome = "expired";
      const r = state.realms[c.realm];
      if (r) {
        r.stability = clamp100(r.stability - 5);
        r.unrest = clamp100(r.unrest + 6);
        r.lastCrisis = c.kind;
      }
      expired.push(c);
      const text = `Crisis ignored: the ${crisisLabel(c.kind).toLowerCase()} in ${content.politics.realms[c.realm]?.name ?? c.realm} deepens.`;
      state.log.unshift({ abs: absNow, text });
      if (state.log.length > 20) state.log.length = 20;
      events.push({ type: "message", text });
    }
  }

  // Spawn a new crisis on schedule (cap active crises at 3).
  const active = activeCrises(state);
  if (absNow >= state.nextCrisisAt && active.length < 3) {
    const kind = CRISIS_KINDS[rng.int(0, CRISIS_KINDS.length - 1)]!;
    const realm = pickRealmForCrisis(content, state, kind, rng);
    const rs = state.realms[realm.id]!;
    const id = `crisis_${day}_${realm.id}_${kind}`;
    const duration = rng.int(2160, 4320); // 1.5-3 days
    const rec: CrisisRecord = {
      id,
      realm: realm.id,
      kind,
      startedAt: absNow,
      expiresAt: absNow + duration,
      resolved: false,
    };
    state.crises.push(rec);
    newCrises.push(rec);
    rs.lastCrisis = kind;
    rs.tension = clamp100(rs.tension + 15);
    rs.unrest = clamp100(rs.unrest + (kind === "rebellion" ? 8 : 4));
    rs.stability = clamp100(rs.stability - (kind === "war" ? 6 : 4));
    state.nextCrisisAt = absNow + rng.int(600, 1140);
    const text = `${crisisLabel(kind)} stirs in ${realm.name}: ${realm.desc}`;
    state.log.unshift({ abs: absNow, text });
    if (state.log.length > 20) state.log.length = 20;
    events.push({ type: "message", text });
    events.push({ type: "offscreen", id, text });
  }

  return { events, newCrises, expired };
}

function applyOutcome(rs: RealmState, o: PoliticsOutcomeDef): void {
  if (o.stability !== undefined) rs.stability = clamp100(rs.stability + o.stability);
  if (o.unrest !== undefined) rs.unrest = clamp100(rs.unrest + o.unrest);
  if (o.tension !== undefined) rs.tension = clamp100(rs.tension + o.tension);
  if (o.flag) rs.flags[o.flag] = true;
}

/** Attempt a realm action. Successful actions resolve the targeted crisis. */
export function performPoliticsAction(
  content: WorldContent,
  char: CharacterState,
  state: PoliticsState,
  actionId: string,
  absNow: number,
  rng: Rng,
): PoliticsResult {
  const def: PoliticsActionDef | undefined = content.politics.actions[actionId];
  if (!def) return { ok: false, reason: "Unknown action.", events: [] };
  ensurePoliticsState(content, state, absNow);
  const readyAt = state.cooldowns[actionId] ?? 0;
  if (absNow < readyAt) return { ok: false, reason: `Still on cooldown (${Math.ceil(readyAt - absNow)} min).`, events: [] };
  if (def.skill && (char.skills.levels[def.skill] ?? 0) < (def.skillMin ?? 0)) {
    return { ok: false, reason: `Needs ${SKILL_INFO[def.skill].short} ${def.skillMin ?? 0}.`, events: [] };
  }
  if ((def.goldCost ?? 0) > char.gold) return { ok: false, reason: `Needs ${def.goldCost}g.`, events: [] };

  const matching = state.crises.find((c) => !c.resolved && (def.crisis === "any" || !def.crisis || c.kind === def.crisis));
  let realmDef: RealmDef | undefined;
  if (matching) {
    realmDef = content.politics.realms[matching.realm];
  } else if (def.crisis === "any" || !def.crisis) {
    // Pick the most restive realm if there is no formal crisis.
    let best: RealmDef | undefined;
    let bestUnrest = 35;
    for (const r of content.politics.realmList) {
      const st = state.realms[r.id];
      if (st && st.unrest >= bestUnrest) {
        bestUnrest = st.unrest;
        best = r;
      }
    }
    realmDef = best;
  }
  if (!realmDef) {
    return { ok: false, reason: `No active ${def.crisis && def.crisis !== "any" ? crisisLabel(def.crisis).toLowerCase() : "crisis"} to address.`, events: [] };
  }
  const rs = state.realms[realmDef.id]!;
  if ((def.goldCost ?? 0) > 0) spendGold(char, def.goldCost ?? 0);
  state.cooldowns[actionId] = absNow + (def.cooldownMin ?? 720);

  const skill = def.skill ? (char.skills.levels[def.skill] ?? 0) : 0;
  let chance = 0.55 + skill * 0.055 + (rs.stability - rs.unrest) / 400 - (rs.tension / 500);
  if (matching) chance += 0.08;
  chance = Math.max(0.15, Math.min(0.92, chance));
  const success = rng.chance(chance);
  const out = success ? def.success : def.fail;

  applyOutcome(rs, out);
  if (matching && success) {
    matching.resolved = true;
    matching.outcome = actionId;
    rs.lastActionDay = Math.floor(absNow / 1440) + 1;
  } else if (matching && !success) {
    // A failed attempt leaves the crisis simmering but raises tension.
    matching.expiresAt += 360;
  }
  const text = out.log ?? (success ? `${def.name} succeeds.` : `${def.name} fails.`);
  state.log.unshift({ abs: absNow, text });
  if (state.log.length > 20) state.log.length = 20;
  if (def.skill) practiceSkill(char.skills, def.skill, success ? 22 : 10);

  const events: SimEvent[] = [{ type: "message", text }];
  // Compute consequence based on action ID (no dependency on action definition type).
  let priceShockConsequence = 0;
  if (actionId === "garrison_relief") priceShockConsequence = -0.1;
  if (actionId === "scout_frontier") priceShockConsequence = -0.05;
  const applied: PoliticsOutcomeApplied = {
    realm: realmDef.id,
    success,
    stabilityDelta: out.stability ?? 0,
    unrestDelta: out.unrest ?? 0,
    tensionDelta: out.tension ?? 0,
    priceShockDelta: out.priceShock ?? 0,
    priceShockConsequence,
    faction: realmDef.faction,
    factionDelta: out.factionDelta ?? 0,
    flag: out.flag,
  };
  return { ok: true, success, events, applied };
}
