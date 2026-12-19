/**
 * Knowledge model: the player's discovered evidence, flags and rumours, plus
 * what each NPC has been told. NPCs only comment on what they know.
 */
import type { FactionId, NpcDef } from "./content.ts";

export interface KnowledgeState {
  /** Discovered evidence ids (scenario clues). */
  evidence: Record<string, true>;
  /** Scripted flags (met markers, once-choices, unlocks). */
  flags: Record<string, true>;
  /** Rumours the player has heard. */
  rumours: Record<string, true>;
  /** npcId -> rumour/evidence ids that NPC has been told or overheard. */
  npcKnowledge: Record<string, Record<string, true>>;
  /** Named counters (e.g. bribes, favours). */
  counters: Record<string, number>;
}

export function createKnowledge(): KnowledgeState {
  return { evidence: {}, flags: {}, rumours: {}, npcKnowledge: {}, counters: {} };
}

export function addEvidence(k: KnowledgeState, id: string): boolean {
  if (k.evidence[id]) return false;
  k.evidence[id] = true;
  return true;
}

export function evidenceCount(k: KnowledgeState): number {
  return Object.keys(k.evidence).length;
}

export function hasEvidence(k: KnowledgeState, id: string): boolean {
  return !!k.evidence[id];
}

export function addFlag(k: KnowledgeState, id: string): boolean {
  if (k.flags[id]) return false;
  k.flags[id] = true;
  return true;
}

export function hasFlag(k: KnowledgeState, id: string): boolean {
  return !!k.flags[id];
}

export function clearFlag(k: KnowledgeState, id: string): void {
  delete k.flags[id];
}

export function addRumour(k: KnowledgeState, id: string): boolean {
  if (k.rumours[id]) return false;
  k.rumours[id] = true;
  return true;
}

export function hasRumour(k: KnowledgeState, id: string): boolean {
  return !!k.rumours[id];
}

export function addCounter(k: KnowledgeState, id: string, delta: number): number {
  k.counters[id] = (k.counters[id] ?? 0) + delta;
  return k.counters[id];
}

/** Tell a specific NPC a rumour/tag. */
export function tellNpc(k: KnowledgeState, npcId: string, rumour: string): boolean {
  let bag = k.npcKnowledge[npcId];
  if (!bag) {
    bag = {};
    k.npcKnowledge[npcId] = bag;
  }
  if (bag[rumour]) return false;
  bag[rumour] = true;
  return true;
}

/** Does an NPC know a rumour? Tagged in their core knowledge or told directly. */
export function npcKnows(k: KnowledgeState, npc: NpcDef, rumour: string): boolean {
  if (npc.knowledgeTags.includes(rumour)) return true;
  return !!k.npcKnowledge[npc.id]?.[rumour];
}

/**
 * Spread a rumour to every NPC of a faction (off-screen gossip / public news).
 * Returns the ids of NPCs who newly learned it.
 */
export function broadcastRumour(
  k: KnowledgeState,
  npcs: NpcDef[],
  rumour: string,
  faction?: FactionId,
): string[] {
  const learned: string[] = [];
  for (const npc of npcs) {
    if (faction && npc.faction !== faction) continue;
    if (npc.knowledgeTags.includes(rumour)) continue;
    if (tellNpc(k, npc.id, rumour)) learned.push(npc.id);
  }
  return learned;
}

export function cloneKnowledge(k: KnowledgeState): KnowledgeState {
  const npcKnowledge: Record<string, Record<string, true>> = {};
  for (const [npc, bag] of Object.entries(k.npcKnowledge)) npcKnowledge[npc] = { ...bag };
  return {
    evidence: { ...k.evidence },
    flags: { ...k.flags },
    rumours: { ...k.rumours },
    npcKnowledge,
    counters: { ...k.counters },
  };
}
