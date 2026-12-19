/**
 * M2 world content schemas + loader/validator (DOM-free).
 *
 * All M2 living-world data is authored under content/world/*.json and parsed
 * here into a validated WorldContent object. No engine/browser APIs are used
 * so Node tests can exercise the simulation directly.
 */

export type SkillId =
  | "SKILL_SWORD_SHIELD"
  | "SKILL_TWO_HANDED_AXES"
  | "SKILL_ARCHERY"
  | "SKILL_SNEAK_INFILTRATION"
  | "SKILL_SPEECH_TRADE"
  | "SKILL_SURVIVAL_TRACKING";

export type FactionId =
  | "FAC_GREYFORD_GARRISON"
  | "FAC_PINEWATCH_CLAN"
  | "FAC_MIRE_HOLLOW_BAND"
  | "FAC_TOWNFOLK_GREYFORD";

export type OriginId = "west" | "north";
export type Phase = "dawn" | "day" | "evening" | "night";
export type Weather = "clear" | "rain" | "fog" | "snow";
export type CombatPath = "garrison" | "clan" | "truce" | "chaos";

export const SKILL_IDS: SkillId[] = [
  "SKILL_SWORD_SHIELD",
  "SKILL_TWO_HANDED_AXES",
  "SKILL_ARCHERY",
  "SKILL_SNEAK_INFILTRATION",
  "SKILL_SPEECH_TRADE",
  "SKILL_SURVIVAL_TRACKING",
];

export const FACTION_IDS: FactionId[] = [
  "FAC_GREYFORD_GARRISON",
  "FAC_PINEWATCH_CLAN",
  "FAC_MIRE_HOLLOW_BAND",
  "FAC_TOWNFOLK_GREYFORD",
];

// ---------------------------------------------------------------------------
// Conditions & effects (dialogue, interacts, triggers, entry variants)
// ---------------------------------------------------------------------------

export interface Cond {
  origin?: OriginId;
  background?: string;
  skill?: { id: SkillId; min: number };
  beatMin?: number;
  evidence?: string[];
  evidenceAny?: string[];
  notEvidence?: string[];
  evidenceCountMin?: number;
  flag?: string[];
  notFlag?: string[];
  relMin?: { npc?: string; min: number };
  factionMin?: { faction: FactionId; min: number };
  factionMax?: { faction: FactionId; max: number };
  outcome?: string;
  outcomeAny?: string[];
  notOutcome?: string[];
  item?: string;
  notItem?: string;
  goldMin?: number;
  knowsRumour?: string;
  notKnowsRumour?: string;
  questActive?: string;
  questDone?: string;
  questNotStarted?: string;
  commit?: CombatPath;
  commitNone?: boolean;
  npcState?: { npc: string; state: string };
  phase?: Phase;
  weather?: Weather;
  spell?: string;
  secondSpark?: string;
  notSecondSpark?: boolean;
  infilRoute?: string;
}

export type EffectType =
  | "evidence"
  | "flag"
  | "clearFlag"
  | "rel"
  | "faction"
  | "tension"
  | "gold"
  | "item"
  | "removeItem"
  | "rumour"
  | "practice"
  | "quest"
  | "advanceBeat"
  | "commit"
  | "resolve"
  | "combat"
  | "service"
  | "npcState"
  | "spell"
  | "message"
  | "heal"
  | "log"
  | "priceShock"
  | "npcKnowsRumour"
  | "endDialogue";

export interface Effect {
  type: EffectType;
  id?: string;
  npc?: string;
  faction?: FactionId;
  amount?: number;
  delta?: number;
  skill?: SkillId;
  xp?: number;
  action?: "start" | "step" | "complete" | "fail";
  quest?: string;
  path?: CombatPath;
  outcome?: string;
  encounter?: string;
  service?: "trade" | "train";
  merchant?: string;
  state?: string;
  text?: string;
  message?: string;
  rumour?: string;
  topic?: string;
}

export interface TextVariant {
  cond?: Cond;
  text: string;
}

export type TextSpec = string | TextVariant[];

export interface DialogueChoice {
  text: TextSpec;
  /** Target node id. Omitted, "$end" or "end" ends the conversation after effects. */
  next?: string;
  cond?: Cond;
  effects?: Effect[];
  /** Once this flag is set, the choice is hidden. */
  once?: string;
  /** Optional short action hint for the UI (e.g. "TRADE", "TRAIN"). */
  tag?: string;
}

export interface DialogueNode {
  speaker?: string;
  text: TextSpec;
  choices?: DialogueChoice[];
  /** Effects applied once when the node is first entered in a session. */
  effects?: Effect[];
}

export interface NpcDialogue {
  entry: Array<{ cond?: Cond; node: string }>;
  nodes: Record<string, DialogueNode>;
}

// ---------------------------------------------------------------------------
// Character creation
// ---------------------------------------------------------------------------

export interface AppearanceOption {
  id: string;
  name: string;
}

export interface BackgroundDef {
  id: string;
  origin: OriginId;
  name: string;
  desc: string;
  kitText: string;
  items: string[];
  gold: number;
  /** Weapon ids (from game defs: sword/axe/bow/ember/heal) unlocked at start. */
  unlockWeapons: string[];
  arrows: number;
  armor: number;
  skills: SkillId[];
  relationships: Array<{ npc: string; delta: number }>;
  factionDeltas: Array<{ faction: FactionId; delta: number }>;
  lead: string;
  leadHint: string;
}

export interface OriginDef {
  id: OriginId;
  culture: string;
  name: string;
  desc: string;
  intro: string;
  factionDeltas: Array<{ faction: FactionId; delta: number }>;
}

export interface ChargenContent {
  appearance: {
    faces: AppearanceOption[];
    hairs: AppearanceOption[];
    skins: AppearanceOption[];
    builds: AppearanceOption[];
    genders: AppearanceOption[];
  };
  origins: OriginDef[];
  backgrounds: BackgroundDef[];
}

// ---------------------------------------------------------------------------
// Items & merchants
// ---------------------------------------------------------------------------

export type ItemKind = "gear" | "trade" | "food" | "quest" | "trophy";

export interface ItemDef {
  id: string;
  name: string;
  desc: string;
  value: number;
  kind: ItemKind;
  /** If set, buying applies this effect to the live player instead of inventory. */
  playerEffect?: "arrows" | "armor" | "mana" | "heal";
  playerEffectAmount?: number;
}

export interface EconomyContent {
  merchants: MerchantDef[];
}

export interface MerchantDef {
  id: string;
  npc: string;
  name: string;
  stock: Record<string, number>;
  /** Item ids the merchant will buy from the player (in addition to kind=trade/trophy). */
  buys: string[];
  priceMult: number;
}

// ---------------------------------------------------------------------------
// Locations & NPCs
// ---------------------------------------------------------------------------

export interface LocationDef {
  id: string;
  name: string;
  map: string;
  /** Cell coordinates following the map compiler convention (cell centre = (c+0.5)*64). */
  cx: number;
  cy: number;
  /** Facing angle in degrees (270 = north). */
  angle: number;
  outdoor?: boolean;
}

export interface LocationsContent {
  locations: LocationDef[];
}

export interface NpcDef {
  id: string;
  name: string;
  shortName: string;
  role: string;
  origin: string;
  faction: FactionId;
  sprite: string;
  personality: string[];
  values: string[];
  home: string;
  schedule: Partial<Record<Phase, string>>;
  /** Weather overrides: when this weather is active the NPC relocates. */
  weatherLoc?: Partial<Record<Weather, string>>;
  knowledgeTags: string[];
  social: string[];
  core?: boolean;
  merchant?: string;
  trains?: { skills: SkillId[]; maxLevel: number; fee: number };
  desc: string;
}

export interface NpcsContent {
  npcs: NpcDef[];
}

// ---------------------------------------------------------------------------
// Scenario
// ---------------------------------------------------------------------------

export interface BeatDef {
  id: string;
  name: string;
  goal: string;
}

export interface EvidenceDef {
  id: string;
  name: string;
  desc: string;
}

export interface OutcomeDef {
  id: string;
  name: string;
  result: string;
  ambience: string;
  factionDeltas: Partial<Record<FactionId, number>>;
  tension: number;
  priceMult: number;
  tradeDisrupted: number;
  wantedPoster: string;
  npcChanges: Array<{ npc: string; state?: string; scheduleOverride?: string | null }>;
  patrols: Array<{ map: string; loc: string; sprite: string; label: string }>;
  hostileSpawns: Array<{ map: string; loc: string; kind: string }>;
  rumour: string;
  /** Extra day-minutes of travel (0 default). */
  travelNote?: string;
}

export interface SecondSparkDef {
  id: string;
  name: string;
  text: string;
  banner: string;
  tension: number;
  flag: string;
  evidence: string;
  factionDeltas: Partial<Record<FactionId, number>>;
  priceShock: number;
  siteLoc: string;
  rumour: string;
  /** Chosen when this condition passes (otherwise "default" is used). */
  cond?: Cond;
}

export interface OffscreenEventDef {
  id: string;
  text: string;
  rumour: string;
  topic: string;
  factions: Partial<Record<FactionId, number>>;
  tension: number;
  priceShock: number;
  minTension?: number;
  weight?: number;
}

export interface QuestDef {
  id: string;
  name: string;
  type: string;
  summary: string;
  steps: string[];
  /** Hidden until started (default true except main). */
  hidden?: boolean;
}

export interface ScenarioContent {
  id: string;
  name: string;
  summary: string;
  beats: BeatDef[];
  outcomes: OutcomeDef[];
  evidence: EvidenceDef[];
  secondSparks: Record<string, SecondSparkDef>;
  offscreenEvents: OffscreenEventDef[];
  quests: QuestDef[];
  /** Game minutes after arrival at which inaction causes default escalation. */
  defaultEscalationMinute: number;
  /** Minutes after beat 2 before the second spark fires (unless evidence forces it earlier). */
  secondSparkDelayMin: number;
  /** Evidence count that forces the second spark early. */
  secondSparkEvidence: number;
  /** Starting date/time: day 1, startMinute (08:00 = 480). */
  startDay: number;
  startMinute: number;
  /** Game minutes per real second while playing. */
  minutesPerSecond: number;
  /** Travel minutes between maps (walking through a portal). */
  portalTravelMinutes: number;
  /** Travel minutes for world-map fast travel. */
  fastTravelMinutes: number;
  /** Abs-minute delay after character creation before the first off-screen event. */
  offscreenFirstDelayMin?: number;
  /** Min/max gap in minutes between off-screen events. */
  offscreenMinGapMin?: number;
  offscreenMaxGapMin?: number;
}

// ---------------------------------------------------------------------------
// Interacts & triggers (evidence spots, notice boards, pickups...)
// ---------------------------------------------------------------------------

export interface InteractDef {
  id: string;
  speaker: string;
  text: TextSpec;
  cond?: Cond;
  once?: boolean;
  effects?: Effect[];
  /** Shown when the interact has already been used (once=true). */
  repeatText?: string;
  /** Shown when cond fails. Falls back to text if absent. */
  elseText?: string;
  /** Prompt override for the HUD. */
  prompt?: string;
}

export interface TriggerDef {
  id: string;
  cond?: Cond;
  once?: boolean;
  effects?: Effect[];
  message?: string;
  /** If set, auto-fires when the player enters this map. */
  map?: string;
  onEnter?: boolean;
}

export interface InteractsContent {
  interacts: Record<string, InteractDef>;
  triggers: Record<string, TriggerDef>;
}

// ---------------------------------------------------------------------------
// Maps registry (for the world map / travel)
// ---------------------------------------------------------------------------

export interface MapInfoDef {
  id: string;
  name: string;
  region: string;
  outdoor: boolean;
  discovered?: boolean;
  /** World-map schematic position (0..100). */
  wx: number;
  wy: number;
  links: string[];
  desc: string;
}

export interface MapsContent {
  maps: MapInfoDef[];
  startMap: string;
  startSpawn: string;
}

// ---------------------------------------------------------------------------
// Assembled content
// ---------------------------------------------------------------------------

export interface RawWorldContent {
  chargen: ChargenContent;
  items: { items: ItemDef[] };
  economy: EconomyContent;
  locations: LocationsContent;
  npcs: NpcsContent;
  scenario: ScenarioContent;
  dialogues: Record<string, NpcDialogue>;
  interacts: InteractsContent;
  maps: MapsContent;
}

export interface WorldContent {
  raw: RawWorldContent;
  chargen: ChargenContent;
  items: Record<string, ItemDef>;
  itemList: ItemDef[];
  merchants: Record<string, MerchantDef>;
  locations: Record<string, LocationDef>;
  locationList: LocationDef[];
  npcs: Record<string, NpcDef>;
  npcList: NpcDef[];
  scenario: ScenarioContent;
  dialogues: Record<string, NpcDialogue>;
  interacts: Record<string, InteractDef>;
  triggers: Record<string, TriggerDef>;
  maps: MapsContent;
  mapInfo: Record<string, MapInfoDef>;
  background(id: string): BackgroundDef;
}

function fail(msg: string): never {
  throw new Error(`World content error: ${msg}`);
}

/** Parse + validate all raw M2 content JSON objects into a WorldContent index. */
export function buildWorldContent(raw: RawWorldContent): WorldContent {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);

  // Items.
  const items: Record<string, ItemDef> = {};
  for (const it of raw.items?.items ?? []) {
    if (items[it.id]) err(`duplicate item id ${it.id}`);
    items[it.id] = it;
  }

  // Backgrounds.
  const backgrounds = raw.chargen?.backgrounds ?? [];
  const bgById: Record<string, BackgroundDef> = {};
  for (const bg of backgrounds) {
    if (bgById[bg.id]) err(`duplicate background ${bg.id}`);
    bgById[bg.id] = bg;
    for (const sk of bg.skills) if (!SKILL_IDS.includes(sk)) err(`background ${bg.id}: unknown skill ${sk}`);
    for (const itemId of bg.items) if (!items[itemId]) err(`background ${bg.id}: unknown item ${itemId}`);
  }
  for (const o of raw.chargen?.origins ?? []) {
    if (!backgrounds.some((b) => b.origin === o.id)) err(`origin ${o.id} has no backgrounds`);
  }

  // Merchants.
  const merchants: Record<string, MerchantDef> = {};
  for (const m of raw.economy?.merchants ?? []) {
    if (merchants[m.id]) err(`duplicate merchant ${m.id}`);
    merchants[m.id] = m;
    for (const id of Object.keys(m.stock)) if (!items[id]) err(`merchant ${m.id}: unknown stock item ${id}`);
    for (const id of m.buys) if (!items[id]) err(`merchant ${m.id}: unknown buy item ${id}`);
  }

  // Locations.
  const locations: Record<string, LocationDef> = {};
  const locationList: LocationDef[] = [];
  for (const loc of raw.locations?.locations ?? []) {
    if (locations[loc.id]) err(`duplicate location ${loc.id}`);
    locations[loc.id] = loc;
    locationList.push(loc);
  }

  // NPCs.
  const npcs: Record<string, NpcDef> = {};
  const npcList: NpcDef[] = [];
  for (const n of raw.npcs?.npcs ?? []) {
    if (npcs[n.id]) err(`duplicate npc ${n.id}`);
    npcs[n.id] = n;
    npcList.push(n);
    if (!FACTION_IDS.includes(n.faction)) err(`npc ${n.id}: unknown faction ${n.faction}`);
    if (!locations[n.home]) err(`npc ${n.id}: unknown home location ${n.home}`);
    for (const ph of ["dawn", "day", "evening", "night"] as Phase[]) {
      const loc = n.schedule[ph];
      if (loc && !locations[loc]) err(`npc ${n.id}: unknown ${ph} location ${loc}`);
    }
    if (!n.schedule.day) err(`npc ${n.id}: missing day schedule`);
    for (const loc of Object.values(n.weatherLoc ?? {})) {
      if (loc && !locations[loc]) err(`npc ${n.id}: unknown weather location ${loc}`);
    }
    for (const s of n.social) if (!npcs[s] && !raw.npcs.npcs.some((x) => x.id === s)) err(`npc ${n.id}: social link to unknown npc ${s}`);
    if (n.merchant && !merchants[n.merchant]) err(`npc ${n.id}: unknown merchant ${n.merchant}`);
    if (n.trains) for (const sk of n.trains.skills) if (!SKILL_IDS.includes(sk)) err(`npc ${n.id}: trains unknown skill ${sk}`);
  }
  // Second pass: social links referencing later NPCs.
  const npcIds = new Set(raw.npcs?.npcs.map((n) => n.id) ?? []);
  // (re-check social links now that every id is known)
  const socialErrs: string[] = [];
  for (const n of raw.npcs?.npcs ?? []) {
    for (const s of n.social) if (!npcIds.has(s)) socialErrs.push(`npc ${n.id}: social link to unknown npc ${s}`);
  }
  // Remove earlier false errors for forward social links: rebuild cleanly.
  for (let i = errors.length - 1; i >= 0; i--) {
    if (errors[i]!.includes("social link to unknown npc")) errors.splice(i, 1);
  }
  errors.push(...socialErrs);
  for (const n of raw.npcs?.npcs ?? []) {
    if (n.merchant && merchants[n.merchant] && merchants[n.merchant]!.npc !== n.id) err(`merchant ${n.merchant} does not point back to ${n.id}`);
  }

  // Scenario.
  const sc = raw.scenario;
  if (!sc) fail("missing scenario");
  const outcomeIds = new Set(sc.outcomes.map((o) => o.id));
  const evidenceIds = new Set(sc.evidence.map((e) => e.id));
  for (const o of sc.outcomes) {
    for (const p of o.patrols) {
      if (!locations[p.loc]) err(`outcome ${o.id}: unknown patrol location ${p.loc}`);
      const loc = locations[p.loc];
      if (loc && raw.maps?.maps && !raw.maps.maps.some((m) => m.id === loc.map)) err(`outcome ${o.id}: patrol location on unknown map ${loc.map}`);
    }
    for (const h of o.hostileSpawns) {
      if (!locations[h.loc]) err(`outcome ${o.id}: unknown hostile spawn location ${h.loc}`);
    }
    for (const ch of o.npcChanges) {
      if (!npcIds.has(ch.npc)) err(`outcome ${o.id}: unknown npc ${ch.npc}`);
      if (ch.scheduleOverride && !locations[ch.scheduleOverride]) err(`outcome ${o.id}: unknown schedule location ${ch.scheduleOverride}`);
    }
  }
  for (const [k, ss] of Object.entries(sc.secondSparks ?? {})) {
    if (!locations[ss.siteLoc]) err(`secondSpark ${k}: unknown site location ${ss.siteLoc}`);
    if (!evidenceIds.has(ss.evidence)) err(`secondSpark ${k}: unknown evidence ${ss.evidence}`);
  }
  for (const q of sc.quests ?? []) {
    if (!q.id || !q.steps || q.steps.length === 0) err(`quest ${q.id}: needs steps`);
  }

  // Dialogue references (soft validation of nodes/effects).
  for (const [npcId, dlg] of Object.entries(raw.dialogues ?? {})) {
    if (!npcIds.has(npcId)) err(`dialogue for unknown npc ${npcId}`);
    const nodeIds = new Set(Object.keys(dlg.nodes));
    for (const [nodeId, node] of Object.entries(dlg.nodes)) {
      for (const ch of node.choices ?? []) {
        if (ch.next && ch.next !== "$end" && ch.next !== "end" && !nodeIds.has(ch.next)) {
          err(`dialogue ${npcId}.${nodeId}: unknown next node ${ch.next}`);
        }
        for (const ef of ch.effects ?? []) validateEffect(ef, `dialogue ${npcId}.${nodeId}`, err, npcIds, outcomeIds, merchants);
      }
      for (const ef of node.effects ?? []) validateEffect(ef, `dialogue ${npcId}.${nodeId}`, err, npcIds, outcomeIds, merchants);
    }
    for (const e of dlg.entry) {
      if (!nodeIds.has(e.node)) err(`dialogue ${npcId}: unknown entry node ${e.node}`);
    }
  }

  // Interacts & triggers.
  for (const [id, it] of Object.entries(raw.interacts?.interacts ?? {})) {
    for (const ef of it.effects ?? []) validateEffect(ef, `interact ${id}`, err, npcIds, outcomeIds, merchants);
  }
  for (const [id, tr] of Object.entries(raw.interacts?.triggers ?? {})) {
    for (const ef of tr.effects ?? []) validateEffect(ef, `trigger ${id}`, err, npcIds, outcomeIds, merchants);
  }

  // Maps.
  if (!raw.maps?.maps?.length) err("maps registry is empty");
  const mapInfo: Record<string, MapInfoDef> = {};
  for (const m of raw.maps?.maps ?? []) {
    mapInfo[m.id] = m;
    for (const l of m.links) if (!raw.maps.maps.some((x) => x.id === l)) err(`map ${m.id}: link to unknown map ${l}`);
  }
  if (raw.maps && !raw.maps.maps.some((m) => m.id === raw.maps.startMap)) err(`start map ${raw.maps.startMap} missing`);
  for (const [id, loc] of Object.entries(locations)) {
    if (raw.maps?.maps?.length && !raw.maps.maps.some((m) => m.id === loc.map)) err(`location ${id}: unknown map ${loc.map}`);
  }

  if (errors.length > 0) fail(errors.slice(0, 30).join("\n  "));

  return {
    raw,
    chargen: raw.chargen,
    items,
    itemList: raw.items.items,
    merchants,
    locations,
    locationList,
    npcs,
    npcList,
    scenario: sc,
    dialogues: raw.dialogues ?? {},
    interacts: raw.interacts?.interacts ?? {},
    triggers: raw.interacts?.triggers ?? {},
    maps: raw.maps,
    mapInfo,
    background(id: string): BackgroundDef {
      const bg = bgById[id];
      if (!bg) fail(`unknown background ${id}`);
      return bg;
    },
  };
}

function validateEffect(
  ef: Effect,
  where: string,
  err: (m: string) => void,
  npcIds: Set<string>,
  outcomeIds: Set<string>,
  merchants: Record<string, MerchantDef>,
): void {
  if (!ef || typeof ef.type !== "string") {
    err(`${where}: effect without type`);
    return;
  }
  if (ef.type === "rel" && ef.npc && !npcIds.has(ef.npc)) err(`${where}: rel effect references unknown npc ${ef.npc}`);
  if (ef.type === "npcState" && (!ef.npc || !npcIds.has(ef.npc))) err(`${where}: npcState references unknown npc ${ef.npc}`);
  if (ef.type === "faction" && ef.faction && !FACTION_IDS.includes(ef.faction)) err(`${where}: unknown faction ${ef.faction}`);
  if (ef.type === "resolve" && ef.outcome && !outcomeIds.has(ef.outcome)) err(`${where}: resolve unknown outcome ${ef.outcome}`);
  if (ef.type === "service" && ef.merchant && !merchants[ef.merchant]) err(`${where}: service references unknown merchant ${ef.merchant}`);
}
