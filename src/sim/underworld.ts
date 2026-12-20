/**
 * M3 criminal underworld + crime state (DOM-free, deterministic).
 *
 * Gangs hold districts and pay for work through underworld jobs. Fences buy
 * any carried item for a cut, with contraband worth more and drawing heat.
 * Crime heat is tracked per district; high heat triggers an arrest and a
 * short stay in the cells. Bribes clear heat and bounty without violence.
 */
import type { Rng } from "../engine/core/rng.ts";
import type { CharacterState } from "./character.ts";
import { addGold, removeItem, spendGold } from "./character.ts";
import type { FenceDef, UnderworldJobDef, WorldContent } from "./content.ts";
import type { SimEvent } from "./events.ts";
import { practiceSkill, SKILL_INFO } from "./skills.ts";

export interface CrimeState {
  bounty: number;
  /** Per-map/district heat 0..100. */
  heat: Record<string, number>;
  infamy: number;
}

export interface UnderworldState {
  /** Gang id -> reputation (0..100). */
  gangRep: Record<string, number>;
  /** Jobs completed per id. */
  jobsDone: Record<string, number>;
  /** Abs-minute a job is next available (cooldown 6h per job). */
  jobReadyAt: Record<string, number>;
  /** Abs-minute until release from the cells. */
  jailedUntilAbs: number;
  /** Abs-minute of the next arrest sweep. */
  nextSweepAt: number;
  /** Items fenced per id. */
  fenced: Record<string, number>;
}

export function createCrimeState(): CrimeState {
  return { bounty: 0, heat: {}, infamy: 0 };
}

export function cloneCrimeState(c: CrimeState | undefined): CrimeState {
  return { bounty: Math.max(0, c?.bounty ?? 0), heat: { ...(c?.heat ?? {}) }, infamy: Math.max(0, c?.infamy ?? 0) };
}

export function createUnderworldState(): UnderworldState {
  return { gangRep: {}, jobsDone: {}, jobReadyAt: {}, jailedUntilAbs: 0, nextSweepAt: 0, fenced: {} };
}

export function cloneUnderworldState(u: UnderworldState | undefined): UnderworldState {
  return {
    gangRep: { ...(u?.gangRep ?? {}) },
    jobsDone: { ...(u?.jobsDone ?? {}) },
    jobReadyAt: { ...(u?.jobReadyAt ?? {}) },
    jailedUntilAbs: u?.jailedUntilAbs ?? 0,
    nextSweepAt: u?.nextSweepAt ?? 0,
    fenced: { ...(u?.fenced ?? {}) },
  };
}

export function ensureUnderworld(content: WorldContent, u: UnderworldState): UnderworldState {
  for (const g of content.underworld.gangList) if (u.gangRep[g.id] === undefined) u.gangRep[g.id] = 0;
  return u;
}

export function isJailed(u: UnderworldState, absNow: number): boolean {
  return u.jailedUntilAbs > absNow;
}

export function jailMinutesLeft(u: UnderworldState, absNow: number): number {
  return Math.max(0, Math.ceil(u.jailedUntilAbs - absNow));
}

export function gangRep(u: UnderworldState, gangId: string): number {
  return u.gangRep[gangId] ?? 0;
}

export function heatIn(crime: CrimeState, district: string): number {
  return crime.heat[district] ?? 0;
}

export function maxHeat(crime: CrimeState): number {
  let m = 0;
  for (const v of Object.values(crime.heat)) m = Math.max(m, v);
  return m;
}

function addHeat(crime: CrimeState, district: string, amount: number): void {
  crime.heat[district] = Math.max(0, Math.min(100, (crime.heat[district] ?? 0) + amount));
}

// ---------------------------------------------------------------------------
// Fences
// ---------------------------------------------------------------------------

export function fenceForMap(content: WorldContent, mapId: string): FenceDef | null {
  return content.underworld.fenceList.find((f) => f.map === mapId) ?? null;
}

export interface FenceOffer {
  fenceId: string;
  name: string;
  item: string;
  itemName: string;
  value: number;
  price: number;
  contraband: boolean;
  rate: number;
}

/** Price a fence pays for one item, including gang rep and contraband bonus. */
export function fencePrice(
  content: WorldContent,
  uw: UnderworldState,
  crime: CrimeState,
  mapId: string,
  itemId: string,
): FenceOffer | null {
  const fence = fenceForMap(content, mapId);
  const item = content.items[itemId];
  if (!fence || !item) return null;
  if ((fence.rate ?? 0) <= 0) return null;
  const rep = gangRep(uw, fence.gang);
  const contraband = !!content.underworld.contraband[itemId];
  // Warm relations with the fence's gang improve the cut slightly; heat hurts it.
  const repBonus = 1 + Math.min(0.2, rep * 0.015);
  const heatPenalty = 1 - Math.min(0.15, maxHeat(crime) * 0.004);
  const contrabandMult = contraband ? 1.18 : 1;
  const price = Math.max(1, Math.round(item.value * fence.rate * repBonus * heatPenalty * contrabandMult));
  return { fenceId: fence.id, name: fence.name, item: itemId, itemName: item.name, value: item.value, price, contraband, rate: fence.rate };
}

export interface FenceSellResult {
  ok: boolean;
  reason?: string;
  gold?: number;
  events: SimEvent[];
}

export function sellToFence(
  content: WorldContent,
  char: CharacterState,
  uw: UnderworldState,
  crime: CrimeState,
  mapId: string,
  itemId: string,
  qty = 1,
  absNow = 0,
): FenceSellResult {
  const events: SimEvent[] = [];
  if (isJailed(uw, absNow)) return { ok: false, reason: "You are in the cells.", events };
  const offer = fencePrice(content, uw, crime, mapId, itemId);
  if (!offer) return { ok: false, reason: "No fence here will take that.", events };
  const q = Math.max(1, Math.floor(qty));
  if ((char.items[itemId] ?? 0) < q) return { ok: false, reason: "You do not carry that many.", events };
  const fence = content.underworld.fences[offer.fenceId]!;
  removeItem(char, itemId, q);
  const total = offer.price * q;
  addGold(char, total);
  uw.fenced[itemId] = (uw.fenced[itemId] ?? 0) + q;
  uw.gangRep[fence.gang] = Math.min(100, gangRep(uw, fence.gang) + (offer.contraband ? 2 : 1));
  char.skills; // speech/trade practiced below
  const pr = practiceSkill(char.skills, "SKILL_SPEECH_TRADE", 6 + (offer.contraband ? 4 : 0));
  if (pr.leveled) events.push({ type: "skill", skill: "SKILL_SPEECH_TRADE", level: pr.level });
  if (offer.contraband) {
    addHeat(crime, mapId, 2);
    crime.infamy += 1;
    events.push({ type: "message", text: `Fenced contraband ${offer.itemName} x${q} for ${total}g. Heat +2 in ${mapId}.` });
  } else {
    events.push({ type: "message", text: `Fenced ${offer.itemName} x${q} for ${total}g.` });
  }
  return { ok: true, gold: total, events };
}

// ---------------------------------------------------------------------------
// Underworld jobs
// ---------------------------------------------------------------------------

export interface UnderworldJobOption {
  id: string;
  name: string;
  desc: string;
  gang?: string;
  skill: string;
  skillMin: number;
  risk: number;
  rewardGold: number;
  heat: number;
  gangRep: number;
  available: boolean;
  reason?: string;
  cooldownMin?: number;
}

export function underworldJobOptions(
  content: WorldContent,
  char: CharacterState,
  uw: UnderworldState,
  absNow: number,
): UnderworldJobOption[] {
  ensureUnderworld(content, uw);
  return content.underworld.jobList.map((j) => {
    const base: UnderworldJobOption = {
      id: j.id,
      name: j.name,
      desc: j.desc,
      gang: j.gang,
      skill: SKILL_INFO[j.skill].short,
      skillMin: j.skillMin ?? 0,
      risk: j.risk,
      rewardGold: j.rewardGold,
      heat: j.heat,
      gangRep: j.gangRep,
      available: true,
    };
    if (isJailed(uw, absNow)) return { ...base, available: false, reason: `In the cells (${jailMinutesLeft(uw, absNow)} min)` };
    const ready = uw.jobReadyAt[j.id] ?? 0;
    if (absNow < ready) return { ...base, available: false, reason: `Lying low (${Math.ceil(ready - absNow)} min)`, cooldownMin: Math.ceil(ready - absNow) };
    if ((char.skills.levels[j.skill] ?? 0) < (j.skillMin ?? 0)) {
      return { ...base, available: false, reason: `Needs ${SKILL_INFO[j.skill].short} ${j.skillMin ?? 0}` };
    }
    return base;
  });
}

export interface UnderworldJobResult {
  ok: boolean;
  reason?: string;
  success?: boolean;
  events: SimEvent[];
}

export function workUnderworldJob(
  content: WorldContent,
  char: CharacterState,
  uw: UnderworldState,
  crime: CrimeState,
  jobId: string,
  absNow: number,
  district: string,
  rng: Rng,
): UnderworldJobResult {
  ensureUnderworld(content, uw);
  const job: UnderworldJobDef | undefined = content.underworld.jobs[jobId];
  if (!job) return { ok: false, reason: "Unknown job.", events: [] };
  if (isJailed(uw, absNow)) return { ok: false, reason: "You are in the cells.", events: [] };
  const ready = uw.jobReadyAt[jobId] ?? 0;
  if (absNow < ready) return { ok: false, reason: `Lying low for ${Math.ceil(ready - absNow)} more min.`, events: [] };
  const level = char.skills.levels[job.skill] ?? 0;
  if (level < (job.skillMin ?? 0)) return { ok: false, reason: `Needs ${SKILL_INFO[job.skill].short} ${job.skillMin ?? 0}.`, events: [] };

  const localHeat = heatIn(crime, district);
  const chance = Math.max(0.12, Math.min(0.94, 0.72 - job.risk - localHeat * 0.006 + level * 0.035));
  const success = rng.chance(chance);
  uw.jobReadyAt[jobId] = absNow + 360; // six hours before the same job is safe again
  const events: SimEvent[] = [];
  const gangId = job.gang;
  if (success) {
    addGold(char, job.rewardGold);
    uw.jobsDone[jobId] = (uw.jobsDone[jobId] ?? 0) + 1;
    crime.infamy += 1;
    addHeat(crime, district, job.heat);
    if (gangId) {
      uw.gangRep[gangId] = Math.min(100, gangRep(uw, gangId) + job.gangRep);
      char.skills; // gang reputation updated
    }
    events.push({ type: "message", text: `${job.name}: +${job.rewardGold}g, heat +${job.heat}${gangId ? `, ${content.underworld.gangs[gangId]?.name ?? gangId} rep +${job.gangRep}` : ""}.` });
  } else {
    crime.bounty += 10 + Math.round(job.risk * 30);
    addHeat(crime, district, job.heat + 2);
    crime.infamy = Math.max(0, crime.infamy - 1);
    events.push({ type: "message", text: `${job.name} went wrong. Bounty +${10 + Math.round(job.risk * 30)}g, heat +${job.heat + 2}.` });
  }
  const pr = practiceSkill(char.skills, job.skill, success ? 20 : 10);
  if (pr.leveled) events.push({ type: "skill", skill: job.skill, level: pr.level });
  return { ok: true, success, events };
}

// ---------------------------------------------------------------------------
// Bribes, arrest and daily decay
// ---------------------------------------------------------------------------

export function bribeCost(crime: CrimeState): number {
  const heat = maxHeat(crime);
  if (crime.bounty <= 0 && heat <= 0) return 0;
  return Math.max(8, Math.round(crime.bounty * 0.6 + heat * 2));
}

export function payBribe(char: CharacterState, crime: CrimeState, rng?: Rng): { ok: boolean; reason?: string; cost?: number; events: SimEvent[] } {
  const cost = bribeCost(crime);
  if (cost <= 0) return { ok: false, reason: "No heat or bounty to bribe away.", events: [] };
  if (char.gold < cost) return { ok: false, reason: `Needs ${cost}g.`, events: [] };
  spendGold(char, cost);
  const bribeTook = rng ? rng.chance(0.82) : true;
  if (!bribeTook) {
    return { ok: true, cost, events: [{ type: "message", text: `The clerk pockets ${cost}g and keeps your name on the list.` }] };
  }
  const before = crime.bounty;
  crime.bounty = 0;
  for (const k of Object.keys(crime.heat)) crime.heat[k] = Math.max(0, Math.floor((crime.heat[k] ?? 0) / 2));
  return { ok: true, cost, events: [{ type: "message", text: `Bribery costs ${cost}g; ${before > 0 ? `a ${before}g bounty and ` : ""}most of the heat vanish.` }] };
}

/** Clear bounty outright (surrender/pay at a magistrate). */
export function clearBounty(char: CharacterState, crime: CrimeState): { ok: boolean; reason?: string; cost?: number; events: SimEvent[] } {
  const b = crime.bounty;
  if (b <= 0) return { ok: false, reason: "No bounty to pay.", events: [] };
  if (char.gold < b) return { ok: false, reason: "Not enough gold.", events: [] };
  spendGold(char, b);
  crime.bounty = 0;
  for (const k of Object.keys(crime.heat)) crime.heat[k] = 0;
  return { ok: true, cost: b, events: [{ type: "message", text: `Bounty of ${b}g cleared. The watch forgets your face.` }] };
}

export interface UnderworldTickResult {
  events: SimEvent[];
  arrested: boolean;
}

/** Daily crime heat decay and watch sweeps. */
export function tickUnderworldDay(
  content: WorldContent,
  char: CharacterState,
  uw: UnderworldState,
  crime: CrimeState,
  absNow: number,
  rng: Rng,
  day: number,
): UnderworldTickResult {
  ensureUnderworld(content, uw);
  const events: SimEvent[] = [];
  let arrested = false;

  // Slow decay of bounty and heat while lying low in the cells or in town.
  if (crime.bounty > 0) {
    const decay = 1 + Math.floor(crime.infamy / 10);
    crime.bounty = Math.max(0, crime.bounty - decay);
  }
  for (const k of Object.keys(crime.heat)) {
    crime.heat[k] = Math.max(0, (crime.heat[k] ?? 0) - 3);
    if (crime.heat[k] <= 0) delete crime.heat[k];
  }
  void content;

  // Watch sweep every few days: extremes of heat or bounty mean a cell.
  if (!isJailed(uw, absNow) && (maxHeat(crime) >= 26 || crime.bounty >= 110)) {
    uw.jailedUntilAbs = absNow + 12 * 60; // 12 in-game hours
    uw.nextSweepAt = absNow + 3 * 1440;
    crime.bounty = Math.max(0, crime.bounty - 20);
    const fine = Math.min(char.gold, Math.max(5, Math.round(char.gold * 0.15)));
    if (fine > 0) spendGold(char, fine);
    for (const k of Object.keys(crime.heat)) crime.heat[k] = Math.max(0, (crime.heat[k] ?? 0) - 12);
    arrested = true;
    events.push({ type: "message", text: `The watch arrests you (Day ${day}). ${Math.round((uw.jailedUntilAbs - absNow) / 60)}h in the cells and a ${fine}g fine.` });
    events.push({ type: "offscreen", id: `arrest_${day}`, text: "Arrested by the district watch." });
  }

  // A small chance of a gang dispute headline.
  if (rng.chance(0.25) && content.underworld.gangList.length >= 2) {
    const a = rng.pick(content.underworld.gangList);
    const b = rng.pick(content.underworld.gangList);
    if (a.id !== b.id) {
      events.push({ type: "message", text: `Word in the alleys: ${a.name} and ${b.name} are feuding over turf.` });
      events.push({ type: "offscreen", id: `gang_feud_${day}`, text: `${a.name} vs ${b.name}` });
    }
  }
  return { events, arrested };
}

/** Release from the cells when time is served. */
export function releaseIfServed(uw: UnderworldState, absNow: number): SimEvent[] {
  if (uw.jailedUntilAbs > 0 && absNow >= uw.jailedUntilAbs) {
    uw.jailedUntilAbs = 0;
    return [{ type: "message", text: "The cell door opens. You are free to walk the streets again." }];
  }
  return [];
}
