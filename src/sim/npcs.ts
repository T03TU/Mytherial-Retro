/**
 * Living-world NPC state: relationship, schedule overrides, and current
 * life-state (alive, hiding, gone, hostile, dead). Placement resolves the
 * phase/weather schedule to a location id; runtime maps that to a cell.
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

/** Can the player talk to this NPC in their current state? */
export function canTalk(npcState: NpcRuntimeState | undefined): boolean {
  if (!npcState) return true;
  return npcState.state === "alive";
}

/** Is the NPC physically present on the map? */
export function isPresent(npcState: NpcRuntimeState | undefined): boolean {
  if (!npcState) return true;
  return npcState.state === "alive" || npcState.state === "hostile";
}

/**
 * Resolve which location id an NPC occupies at a given clock/weather, or
 * null if they are not currently in the world. Weather overrides take
 * priority over the ordinary phase schedule.
 */
export function resolveNpcLocation(npc: NpcDef, state: NpcRuntimeState | undefined, clock: ClockState): string | null {
  const st = state ?? { state: "alive", rel: 0, met: false };
  if (st.state === "dead" || st.state === "gone" || st.state === "fleeing" || st.state === "missing") return null;
  if (st.scheduleOverride !== undefined) return st.scheduleOverride;
  if (st.state === "hiding") return npc.schedule.night ?? npc.home;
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
