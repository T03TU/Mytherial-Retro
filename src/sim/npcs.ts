/**
 * Living-world NPC state: relationship, schedule overrides, and current
 * life-state (alive, hiding, gone, hostile, dead). Placement resolves the
 * phase/weather schedule to a location id; runtime maps that to a cell.
 * Each day is somewhat different via a deterministic RNG keyed on the NPC's
 * id and the in-game day, giving the illusion of roaming without breaking
 * saves or tests.
 */
import type { ClockState } from "./clock.ts";
import { phaseAt } from "./clock.ts";
import type { FactionId, LocationDef, NpcDef, WorldContent } from "./content.ts";

export type NpcLifeState = "alive" | "hiding" | "gone" | "hostile" | "dead" | "fleeing" | "missing";

export interface NpcRuntimeState {
  /** Life state; only "alive" (and sometimes "hostile" at home) is present. */
  state: string;
  /** If set (string), overrides the phase schedule. null = explicitly removed. */
  scheduleOverride?: string | null;
  /** Relationship toward the player, -100..100. */
  rel: number;
  /** Has the player spoken with them at least once. */
  met: boolean;
}

export interface NpcStates {
  npcs: Record<string, NpcRuntimeState>;
}

export function createNpcStates(content: WorldContent, initialRel: Record<string, number> = {}): NpcStates {
  const npcs: Record<string, NpcRuntimeState> = {};
  for (const npc of content.npcList) {
    npcs[npc.id] = { state: "alive", rel: initialRel[npc.id] ?? 0, met: false };
  }
  return { npcs };
}

export function ensureNpcState(states: NpcStates, npcId: string): NpcRuntimeState {
  let s = states.npcs[npcId];
  if (!s) {
    s = { state: "alive", rel: 0, met: false };
    states.npcs[npcId] = s;
  }
  return s;
}

export function adjustRel(states: NpcStates, npcId: string, delta: number): number {
  const s = ensureNpcState(states, npcId);
  s.rel = Math.max(-100, Math.min(100, s.rel + delta));
  return s.rel;
}

export function npcRel(states: NpcStates, npcId: string): number {
  return states.npcs[npcId]?.rel ?? 0;
}

export function canTalk(npcState: NpcRuntimeState | undefined): boolean {
  if (!npcState) return true;
  return npcState.state === "alive";
}

export function isPresent(npcState: NpcRuntimeState | undefined): boolean {
  if (!npcState) return true;
  return npcState.state === "alive" || npcState.state === "hostile";
}

/**
 * Resolve which location id an NPC occupies at a given clock/weather, or
 * null if they are not currently in the world. Weather overrides take
 * priority over the ordinary phase schedule.  Each day is somewhat different
 * via a deterministic RNG keyed on the NPC's id and the in-game day, giving
 * the illusion of roaming without breaking saves or tests.
 */
export function resolveNpcLocation(npc: NpcDef, state: NpcRuntimeState | undefined, clock: ClockState): string | null {
  const st = state ?? { state: "alive", rel: 0, met: false };
  if (st.state === "dead" || st.state === "gone" || st.state === "fleeing" || st.state === "missing") return null;
  if (st.scheduleOverride !== undefined) return st.scheduleOverride;
  if (st.state === "hiding") return npc.schedule.night ?? npc.home;
  // deterministic daily variation (opt-in via NPC definition)
  // The NPC definition may optionally include:
  //   scheduleVariationChance: number  (probability [0..1] per in-game day)
  //   scheduleVariationLocations: Record<Phase, string[]>  (alternate locations per phase)
  // Access via bracket notation with as any cast since the imported NpcDef
  // type may not include these fields.
  const npcAny: any = npc;
  const vc: number = (npcAny["scheduleVariationChance"] ?? 0);
  if (vc > 0) {
    // deterministic RNG: 0..99 from npc id + day
    let h = 0;
    for (let i = 0; i < Math.max(1, npc.id.length + String(clock.day).length); i++) {
      h = ((h * 31 + npcAny.id.charCodeAt(i % npcAny.id.length)) ^ (clock.day + i * 7)) & 0xFFFFFFFF;
    }
    const rngVal = (h >>> 0) % 100;
    if (rngVal < vc * 100) {
      // pick an alternate location for this phase
      const phase = phaseAt(clock.minute);
      const alternates = npcAny["scheduleVariationLocations"]?.[phase];
      if (alternates && alternates.length > 0) {
        const idx = rngVal % alternates.length;
        return alternates[idx];
      }
      // fallback: go home instead of the scheduled location
      return npc.home;
    }
  }
  // normal resolution without variation
  const weatherLoc = npc.weatherLoc?.[clock.weather];
  if (weatherLoc) return weatherLoc;
  const phase = phaseAt(clock.minute);
  return npc.schedule[phase] ?? npc.schedule.day ?? npc.home;
}

export interface NpcPlacement {
  npc: NpcDef;
  npcState: NpcRuntimeState;
  location: LocationDef;
  locationId: string;
}

/** All present NPCs whose resolved location lies on `mapId`. */
export function npcsOnMap(
  content: WorldContent,
  states: NpcStates,
  clock: ClockState,
  mapId: string,
): NpcPlacement[] {
  const out: NpcPlacement[] = [];
  for (const npc of content.npcList) {
    const st = ensureNpcState(states, npc.id);
    if (!isPresent(st)) continue;
    const locId = resolveNpcLocation(npc, st, clock);
    if (!locId) continue;
    const loc = content.locations[locId];
    if (!loc || loc.map !== mapId) continue;
    out.push({ npc, npcState: st, location: loc, locationId: locId });
  }
  return out;
}

/** NPCs of a faction who could plausibly hear news (used for rumour spread). */
export function factionNpcs(content: WorldContent, faction: FactionId): NpcDef[] {
  return content.npcList.filter((n) => n.faction === faction);
}

export function cloneNpcStates(s: NpcStates): NpcStates {
  const npcs: Record<string, NpcRuntimeState> = {};
  for (const [id, st] of Object.entries(s.npcs)) npcs[id] = { ...st };
  return { npcs };
}