/**
 * Parses the M2 content bundle from raw text files. Browser code imports the
 * JSON via Vite `?raw`; Node tests read from disk. Keeping this DOM-free lets
 * both paths share the same validation.
 */
import type { RawWorldContent, WorldContent } from "./content.ts";
import { buildWorldContent } from "./content.ts";

export const WORLD_FILES = [
  "chargen",
  "items",
  "economy",
  "locations",
  "npcs",
  "scenario",
  "interacts",
  "maps",
  "dialogues",
  "spells",
  "recipes",
  "arena",
  "academy",
  "politics",
  "underworld",
] as const;

export type WorldFileName = (typeof WORLD_FILES)[number];

export function parseWorldContent(texts: Partial<Record<WorldFileName, string>>): WorldContent {
  const parsed: Record<string, unknown> = {};
  for (const name of WORLD_FILES) {
    const text = texts[name];
    if (text === undefined) throw new Error(`World content missing file: ${name}.json`);
    try {
      parsed[name] = JSON.parse(text);
    } catch (e) {
      throw new Error(`World content ${name}.json is not valid JSON: ${(e as Error).message}`);
    }
  }
  const raw: RawWorldContent = {
    chargen: parsed.chargen as RawWorldContent["chargen"],
    items: parsed.items as RawWorldContent["items"],
    economy: parsed.economy as RawWorldContent["economy"],
    locations: parsed.locations as RawWorldContent["locations"],
    npcs: parsed.npcs as RawWorldContent["npcs"],
    scenario: parsed.scenario as RawWorldContent["scenario"],
    dialogues: parsed.dialogues as RawWorldContent["dialogues"],
    interacts: parsed.interacts as RawWorldContent["interacts"],
    maps: parsed.maps as RawWorldContent["maps"],
    spells: (parsed.spells as RawWorldContent["spells"]) ?? { spells: [] },
    recipes: (parsed.recipes as RawWorldContent["recipes"]) ?? { recipes: [] },
    arena: (parsed.arena as RawWorldContent["arena"]) ?? { fighters: [], events: [] },
    academy: (parsed.academy as RawWorldContent["academy"]) ?? { courses: [] },
    politics: (parsed.politics as RawWorldContent["politics"]) ?? { realms: [], actions: [] },
    underworld: (parsed.underworld as RawWorldContent["underworld"]) ?? { gangs: [], fences: [], jobs: [] },
  };
  return buildWorldContent(raw);
}
