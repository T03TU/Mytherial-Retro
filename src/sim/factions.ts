/**
 * Faction standing (-100..100) for the four border powers.
 */
import type { FactionId } from "./content.ts";
import { FACTION_IDS } from "./content.ts";

export interface FactionState {
  standing: Record<FactionId, number>;
}

export interface FactionInfo {
  name: string;
  short: string;
  desc: string;
}

export const FACTION_INFO: Record<FactionId, FactionInfo> = {
  FAC_GREYFORD_GARRISON: {
    name: "Greyford Garrison",
    short: "GARRISON",
    desc: "Captain Elric Vane's soldiers and quartermasters holding the western road.",
  },
  FAC_PINEWATCH_CLAN: {
    name: "Pinewatch Clan",
    short: "PINEWATCH",
    desc: "Northern hill-clan hunters and their envoy Hrold Fenrick.",
  },
  FAC_MIRE_HOLLOW_BAND: {
    name: "Mire Hollow Band",
    short: "MIRE BAND",
    desc: "Deserters, smugglers and raiders hiding in the Mire Cave.",
  },
  FAC_TOWNFOLK_GREYFORD: {
    name: "Townfolk of Greyford",
    short: "TOWNFOLK",
    desc: "Traders, crafters and villagers who endure whoever holds the road.",
  },
};

export function createFactionState(initial: Partial<Record<FactionId, number>> = {}): FactionState {
  const standing = {} as Record<FactionId, number>;
  for (const id of FACTION_IDS) standing[id] = clampStanding(initial[id] ?? 0);
  return { standing };
}

export function clampStanding(v: number): number {
  return Math.max(-100, Math.min(100, Math.round(v)));
}

export function adjustFaction(state: FactionState, id: FactionId, delta: number): number {
  state.standing[id] = clampStanding((state.standing[id] ?? 0) + delta);
  return state.standing[id];
}

export type StandingTier = "hated" | "hostile" | "cold" | "neutral" | "warm" | "trusted";

export function standingTier(v: number): StandingTier {
  if (v <= -50) return "hated";
  if (v <= -20) return "hostile";
  if (v < 0) return "cold";
  if (v < 20) return "neutral";
  if (v < 50) return "warm";
  return "trusted";
}

export const STANDING_LABELS: Record<StandingTier, string> = {
  hated: "Hated",
  hostile: "Hostile",
  cold: "Cold",
  neutral: "Neutral",
  warm: "Warm",
  trusted: "Trusted",
};

/** Relationship standing (-100..100) tier for individual NPCs. */
export function relTier(v: number): "hostile" | "wary" | "neutral" | "friendly" | "trusted" {
  if (v <= -30) return "hostile";
  if (v < -5) return "wary";
  if (v < 15) return "neutral";
  if (v < 40) return "friendly";
  return "trusted";
}

export const REL_LABELS: Record<ReturnType<typeof relTier>, string> = {
  hostile: "Hostile",
  wary: "Wary",
  neutral: "Neutral",
  friendly: "Friendly",
  trusted: "Trusted",
};

export function cloneFactionState(s: FactionState): FactionState {
  return { standing: { ...s.standing } };
}
