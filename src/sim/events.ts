/**
 * Simulation event records emitted by effects and scenario ticks. Runtime
 * translates these into audio, banners, combat encounters, service screens
 * and HUD messages.
 */
import type { SkillId } from "./content.ts";

export type SimEvent =
  | { type: "message"; text: string }
  | { type: "skill"; skill: SkillId; level: number }
  | { type: "evidence"; id: string; name: string }
  | { type: "beat"; index: number; name: string; goal: string }
  | { type: "secondSpark"; id: string; banner: string; name: string; text: string; siteLoc: string }
  | {
      type: "outcome";
      id: string;
      name: string;
      result: string;
      ambience: string;
      wantedPoster: string;
      defaulted?: boolean;
    }
  | { type: "combat"; encounter?: string; npc?: string }
  | { type: "service"; service: "trade" | "train" | "craft" | "academy" | "arena" | "spellbook" | "fence" | "politics"; merchant?: string; npc?: string; station?: string }
  | { type: "heal" }
  | { type: "rumour"; id: string }
  | { type: "offscreen"; id: string; text: string }
  | { type: "npcState"; npc: string; state: string }
  | { type: "defaultEscalation" };
