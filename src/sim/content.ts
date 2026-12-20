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
  | "SKILL_POLEARMS"
  | "SKILL_SNEAK_INFILTRATION"
  | "SKILL_SPEECH_TRADE"
  | "SKILL_SURVIVAL_TRACKING"
  | "SKILL_CRAFTING_SMITHING"
  | "SKILL_ALCHEMY"
  | "SKILL_COOKING_HERBALISM"
  | "SKILL_VEIL_MAGIC"
  | "SKILL_SCHOLARSHIP_LORE";

export type FactionId =
  | "FAC_GREYFORD_GARRISON"
  | "FAC_PINEWATCH_CLAN"
  | "FAC_MIRE_HOLLOW_BAND"
  | "FAC_TOWNFOLK_GREYFORD"
  | "FAC_SESTARAN_EMPIRE"
  | "FAC_GLADIATOR_GUILDS"
  | "FAC_MOUNTAIN_ACADEMY"
  | "FAC_ORONTHOS_CITY"
  | "FAC_SARVANDI_CARAVANS"
  | "FAC_LANYU_GUILDS"
  | "FAC_TSUKIMORI_SHOGUNATE"
  | "FAC_COLLECTIVE_ASSEMBLY"
  | "FAC_KAWEORA_VOYAGERS"
  | "FAC_ASH_KINDLED";

export type OriginId =
  | "west"
  | "north"
  | "sestara"
  | "oronthos"
  | "sarvand"
  | "lanyu"
  | "tsukimori"
  | "collective"
  | "kaweora";
export type Phase = "dawn" | "day" | "evening" | "night";
export type Weather = "clear" | "rain" | "fog" | "snow";
export type CombatPath = "garrison" | "clan" | "truce" | "chaos";

export type SpellSchool =
  | "ember"
  | "light"
  | "stillness"
  | "wind"
  | "ward"
  | "sight"
  | "green"
  | "word"
  | "ash";

export const SKILL_IDS: SkillId[] = [
  "SKILL_SWORD_SHIELD",
  "SKILL_TWO_HANDED_AXES",
  "SKILL_ARCHERY",
  "SKILL_POLEARMS",
  "SKILL_SNEAK_INFILTRATION",
  "SKILL_SPEECH_TRADE",
  "SKILL_SURVIVAL_TRACKING",
  "SKILL_CRAFTING_SMITHING",
  "SKILL_ALCHEMY",
  "SKILL_COOKING_HERBALISM",
  "SKILL_VEIL_MAGIC",
  "SKILL_SCHOLARSHIP_LORE",
];

export const FACTION_IDS: FactionId[] = [
  "FAC_GREYFORD_GARRISON",
  "FAC_PINEWATCH_CLAN",
  "FAC_MIRE_HOLLOW_BAND",
  "FAC_TOWNFOLK_GREYFORD",
  "FAC_SESTARAN_EMPIRE",
  "FAC_GLADIATOR_GUILDS",
  "FAC_MOUNTAIN_ACADEMY",
  "FAC_ORONTHOS_CITY",
  "FAC_SARVANDI_CARAVANS",
  "FAC_LANYU_GUILDS",
  "FAC_TSUKIMORI_SHOGUNATE",
  "FAC_COLLECTIVE_ASSEMBLY",
  "FAC_KAWEORA_VOYAGERS",
  "FAC_ASH_KINDLED",
];

export const SPELL_SCHOOLS: SpellSchool[] = [
  "ember",
  "light",
  "stillness",
  "wind",
  "ward",
  "sight",
  "green",
  "word",
  "ash",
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
  spellSchool?: SpellSchool;
  notSpell?: string;
  notSpellSchool?: SpellSchool;
  secondSpark?: string;
  notSecondSpark?: boolean;
  infilRoute?: string;
  recipeKnown?: string;
  hasCompanion?: string;
  notHasCompanion?: string;
  arenaRankMin?: number;
  /** Minimum sanctioned arena wins (bouts + tournament rounds). */
  arenaWinsMin?: number;
  enrolled?: boolean;
  notEnrolled?: boolean;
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
  | "endDialogue"
  | "learnRecipe"
  | "craft"
  | "enrollAcademy"
  | "academyLesson"
  | "arenaBout"
  | "companion"
  | "mount"
  | "unlockTravel"
  | "crime"
  | "payBounty"
  | "dismissCompanion"
  | "setMount"
  | "academyExam"
  | "academyAssignment";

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
  service?: "trade" | "train" | "craft" | "academy" | "arena" | "spellbook" | "fence" | "politics";
  merchant?: string;
  station?: string;
  state?: string;
  text?: string;
  message?: string;
  rumour?: string;
  topic?: string;
  recipe?: string;
  spellSchool?: SpellSchool;
  companion?: string;
  mount?: string;
  travel?: string;
  bounty?: number;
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
// M3 systems: spells, recipes, arena, academy
// ---------------------------------------------------------------------------

export interface SpellDef {
  id: string;
  name: string;
  school: SpellSchool;
  desc: string;
  manaCost: number;
  /** Runtime weapon id unlocked when learned (e.g. "ember"). */
  unlockWeapon?: string;
  rank: number;
  /** Effect applied when the spell is quick-cast in the field. */
  effect?: SpellEffectDef;
}

export interface SpellEffectDef {
  kind: "damage" | "heal" | "shield" | "light" | "push" | "stun" | "stealth" | "reveal" | "drain";
  /** Primary magnitude (damage/heal/shield/stealth seconds). */
  amount?: number;
  /** Cone/area radius in world units. */
  radius?: number;
  /** Duration in seconds for light/stealth/stun/shield. */
  duration?: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  kind: "craft" | "alchemy" | "cooking" | "upgrade";
  desc: string;
  requires: Array<{ item: string; amount: number }>;
  outputs: Array<{ item: string; amount: number }>;
  skill?: SkillId;
  skillMin?: number;
  goldCost?: number;
  station?: string;
  /** Recipes every new character knows without training. */
  knownByDefault?: boolean;
  /** Upgrade recipes raise an equipment track instead of producing an item. */
  upgrade?: "melee" | "ranged" | "armor" | "focus";
}

export interface ArenaFighterDef {
  id: string;
  name: string;
  style: "shield" | "net" | "hook" | "spear" | "beast";
  home: string;
  rank: number;
  hp: number;
  damage: number;
  bounty: number;
  desc: string;
}

export interface ArenaEventDef {
  id: string;
  name: string;
  arena: string;
  tier: number;
  purse: number;
  rep: number;
  foes: string[];
  desc: string;
}

export interface ArenaContractDef {
  id: string;
  name: string;
  sponsor: string;
  minFame: number;
  /** Gold paid up front when signing. */
  advance: number;
  /** Bonus gold per sanctioned win while the contract is active. */
  perWin: number;
  desc: string;
}

export interface ArenaTournamentDef {
  id: string;
  name: string;
  arena: string;
  tier: number;
  /** One foe per round; later rounds are harder. */
  rounds: string[];
  purse: number;
  rep: number;
  desc: string;
}

export interface AcademyCourseDef {
  id: string;
  name: string;
  school: SpellSchool;
  instructor: string;
  day: number; // 1..7 (weekly weekday of the game clock)
  minute: number;
  rankReq: number;
  spell?: string;
  desc: string;
  /** Class length in game minutes (default 60). */
  durationMin?: number;
}

export interface AcademyAssignmentDef {
  id: string;
  name: string;
  desc: string;
  /** Course that must have been attended first. */
  course?: string;
  skill?: SkillId;
  skillMin?: number;
  rewardGold?: number;
  rivalRep?: number;
  /** School practice granted on completion. */
  school?: SpellSchool;
  schoolXp?: number;
  loreXp?: number;
}

export interface AcademyExamDef {
  id: string;
  name: string;
  desc: string;
  school?: SpellSchool;
  rankReq?: number;
  minLessons?: number;
  minAssignments?: number;
  skill?: SkillId;
  skillMin?: number;
  rewardGold?: number;
  /** Spell granted on a pass (also unlocks its runtime weapon if any). */
  spell?: string;
  /** School practice granted on a pass. */
  schoolXp?: number;
  loreXp?: number;
  veilsMin?: number;
}

export interface AcademyRivalDef {
  id: string;
  name: string;
  school: SpellSchool;
  /** Extra daily study progress. */
  aptitude: number;
  desc: string;
}

export interface SpellsContent { spells: SpellDef[] }
export interface RecipesContent { recipes: RecipeDef[] }
export interface ArenaContent {
  fighters: ArenaFighterDef[];
  events: ArenaEventDef[];
  contracts?: ArenaContractDef[];
  tournaments?: ArenaTournamentDef[];
}

// ---------------------------------------------------------------------------
// M3: dynamic kingdoms/factions + criminal underworld content
// ---------------------------------------------------------------------------

export interface RealmDef {
  id: string;
  name: string;
  ruler: string;
  /** Primary political faction of the realm. */
  faction: FactionId;
  /** Other factions whose standing moves with the realm. */
  factions: FactionId[];
  stability: number;
  unrest: number;
  desc: string;
}

export interface PoliticsOutcomeDef {
  stability?: number;
  unrest?: number;
  tension?: number;
  priceShock?: number;
  gold?: number;
  faction?: FactionId;
  factionDelta?: number;
  flag?: string;
  log?: string;
}

export interface PoliticsActionDef {
  id: string;
  name: string;
  desc: string;
  /** Target crisis kind: any, war, succession, rebellion, conspiracy, tradeDispute. */
  crisis?: "any" | "war" | "succession" | "rebellion" | "conspiracy" | "tradeDispute";
  skill?: SkillId;
  skillMin?: number;
  goldCost?: number;
  cooldownMin?: number;
  success: PoliticsOutcomeDef;
  fail: PoliticsOutcomeDef;
}

export interface PoliticsContent {
  realms: RealmDef[];
  actions: PoliticsActionDef[];
}

export interface GangDef {
  id: string;
  name: string;
  faction: FactionId;
  /** Home map/district where the gang is strong. */
  district: string;
  desc: string;
}

export interface FenceDef {
  id: string;
  name: string;
  gang: string;
  map: string;
  /** Fraction of item value paid (0..1). */
  rate: number;
  desc: string;
}

export interface UnderworldJobDef {
  id: string;
  name: string;
  desc: string;
  skill: SkillId;
  skillMin?: number;
  risk: number;
  rewardGold: number;
  heat: number;
  gangRep: number;
  gang?: string;
}

export interface UnderworldContent {
  gangs: GangDef[];
  fences: FenceDef[];
  jobs: UnderworldJobDef[];
  /** Item ids treated as contraband (worth more at a fence, riskier to carry). */
  contraband?: string[];
}
export interface AcademyContent {
  courses: AcademyCourseDef[];
  assignments?: AcademyAssignmentDef[];
  exams?: AcademyExamDef[];
  rivals?: AcademyRivalDef[];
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
  spells?: SpellsContent;
  recipes?: RecipesContent;
  arena?: ArenaContent;
  academy?: AcademyContent;
  politics?: PoliticsContent;
  underworld?: UnderworldContent;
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
  spells: Record<string, SpellDef>;
  spellList: SpellDef[];
  recipes: Record<string, RecipeDef>;
  recipeList: RecipeDef[];
  arena: {
    fighters: Record<string, ArenaFighterDef>;
    fighterList: ArenaFighterDef[];
    events: Record<string, ArenaEventDef>;
    eventList: ArenaEventDef[];
    contracts: Record<string, ArenaContractDef>;
    contractList: ArenaContractDef[];
    tournaments: Record<string, ArenaTournamentDef>;
    tournamentList: ArenaTournamentDef[];
  };
  academy: {
    courses: Record<string, AcademyCourseDef>;
    courseList: AcademyCourseDef[];
    assignments: Record<string, AcademyAssignmentDef>;
    assignmentList: AcademyAssignmentDef[];
    exams: Record<string, AcademyExamDef>;
    examList: AcademyExamDef[];
    rivals: Record<string, AcademyRivalDef>;
    rivalList: AcademyRivalDef[];
  };
  politics: {
    realms: Record<string, RealmDef>;
    realmList: RealmDef[];
    actions: Record<string, PoliticsActionDef>;
    actionList: PoliticsActionDef[];
  };
  underworld: {
    gangs: Record<string, GangDef>;
    gangList: GangDef[];
    fences: Record<string, FenceDef>;
    fenceList: FenceDef[];
    jobs: Record<string, UnderworldJobDef>;
    jobList: UnderworldJobDef[];
    contraband: Record<string, true>;
  };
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

  // Spells
  const spells: Record<string, SpellDef> = {};
  const spellList = raw.spells?.spells ?? [];
  for (const s of spellList) {
    if (spells[s.id]) err(`duplicate spell ${s.id}`);
    if (!SPELL_SCHOOLS.includes(s.school)) err(`spell ${s.id}: unknown school ${s.school}`);
    if (!(s.manaCost >= 0)) err(`spell ${s.id}: bad manaCost`);
    if (!Number.isInteger(s.rank) || s.rank < 1 || s.rank > 3) err(`spell ${s.id}: rank must be 1..3`);
    if (s.effect && s.effect.amount !== undefined && !(s.effect.amount > 0)) err(`spell ${s.id}: effect amount must be positive`);
    spells[s.id] = s;
  }

  // Recipes
  const recipes: Record<string, RecipeDef> = {};
  const recipeList = raw.recipes?.recipes ?? [];
  for (const r of recipeList) {
    if (recipes[r.id]) err(`duplicate recipe ${r.id}`);
    for (const req of r.requires ?? []) if (!items[req.item]) err(`recipe ${r.id}: unknown input ${req.item}`);
    for (const out of r.outputs ?? []) if (!items[out.item]) err(`recipe ${r.id}: unknown output ${out.item}`);
    if (r.skill && !SKILL_IDS.includes(r.skill)) err(`recipe ${r.id}: unknown skill ${r.skill}`);
    if (r.upgrade && !["melee", "ranged", "armor", "focus"].includes(r.upgrade)) err(`recipe ${r.id}: unknown upgrade track ${r.upgrade}`);
    if (r.upgrade && (r.outputs ?? []).length > 0) err(`recipe ${r.id}: upgrade recipes raise equipment instead of producing items`);
    recipes[r.id] = r;
  }

  // Arena
  const fighters: Record<string, ArenaFighterDef> = {};
  const fighterList = raw.arena?.fighters ?? [];
  for (const f of fighterList) {
    if (fighters[f.id]) err(`duplicate fighter ${f.id}`);
    if (!(f.hp > 0) || !(f.damage > 0)) err(`fighter ${f.id}: bad stats`);
    fighters[f.id] = f;
  }
  const arenaEvents: Record<string, ArenaEventDef> = {};
  const arenaEventList = raw.arena?.events ?? [];
  for (const e of arenaEventList) {
    if (arenaEvents[e.id]) err(`duplicate arena event ${e.id}`);
    for (const fid of e.foes ?? []) if (!fighters[fid]) err(`arena event ${e.id}: unknown fighter ${fid}`);
    if (!e.arena) err(`arena event ${e.id}: missing arena`);
    arenaEvents[e.id] = e;
  }
  const arenaContracts: Record<string, ArenaContractDef> = {};
  const contractList = raw.arena?.contracts ?? [];
  for (const c of contractList) {
    if (arenaContracts[c.id]) err(`duplicate arena contract ${c.id}`);
    arenaContracts[c.id] = c;
  }
  const arenaTournaments: Record<string, ArenaTournamentDef> = {};
  const tournamentList = raw.arena?.tournaments ?? [];
  for (const t of tournamentList) {
    if (arenaTournaments[t.id]) err(`duplicate arena tournament ${t.id}`);
    for (const fid of t.rounds ?? []) if (!fighters[fid]) err(`arena tournament ${t.id}: unknown fighter ${fid}`);
    if (!t.arena) err(`arena tournament ${t.id}: missing arena`);
    arenaTournaments[t.id] = t;
  }

  // Academy
  const courses: Record<string, AcademyCourseDef> = {};
  const courseList = raw.academy?.courses ?? [];
  for (const c of courseList) {
    if (courses[c.id]) err(`duplicate academy course ${c.id}`);
    if (!SPELL_SCHOOLS.includes(c.school)) err(`academy ${c.id}: unknown school ${c.school}`);
    if (c.spell && !spells[c.spell]) err(`academy ${c.id}: unknown spell ${c.spell}`);
    if (!Number.isInteger(c.day) || c.day < 1 || c.day > 7) err(`academy ${c.id}: day must be 1..7`);
    if (!Number.isFinite(c.minute) || c.minute < 0 || c.minute >= 1440) err(`academy ${c.id}: minute must be 0..1439`);
    courses[c.id] = c;
  }
  const assignments: Record<string, AcademyAssignmentDef> = {};
  const assignmentList = raw.academy?.assignments ?? [];
  for (const a of assignmentList) {
    if (assignments[a.id]) err(`duplicate academy assignment ${a.id}`);
    if (a.course && !courses[a.course]) err(`academy assignment ${a.id}: unknown course ${a.course}`);
    if (a.skill && !SKILL_IDS.includes(a.skill)) err(`academy assignment ${a.id}: unknown skill ${a.skill}`);
    assignments[a.id] = a;
  }
  const exams: Record<string, AcademyExamDef> = {};
  const examList = raw.academy?.exams ?? [];
  for (const e of examList) {
    if (exams[e.id]) err(`duplicate academy exam ${e.id}`);
    if (e.school && !SPELL_SCHOOLS.includes(e.school)) err(`academy exam ${e.id}: unknown school ${e.school}`);
    if (e.skill && !SKILL_IDS.includes(e.skill)) err(`academy exam ${e.id}: unknown skill ${e.skill}`);
    if (e.spell && !spells[e.spell]) err(`academy exam ${e.id}: unknown spell ${e.spell}`);
    exams[e.id] = e;
  }
  const rivals: Record<string, AcademyRivalDef> = {};
  const rivalList = raw.academy?.rivals ?? [];
  for (const r of rivalList) {
    if (rivals[r.id]) err(`duplicate academy rival ${r.id}`);
    if (!SPELL_SCHOOLS.includes(r.school)) err(`academy rival ${r.id}: unknown school ${r.school}`);
    rivals[r.id] = r;
  }

  // Politics
  const realms: Record<string, RealmDef> = {};
  const realmList = raw.politics?.realms ?? [];
  for (const r of realmList) {
    if (realms[r.id]) err(`duplicate realm ${r.id}`);
    if (!FACTION_IDS.includes(r.faction)) err(`realm ${r.id}: unknown faction ${r.faction}`);
    for (const f of r.factions ?? []) if (!FACTION_IDS.includes(f)) err(`realm ${r.id}: unknown faction ${f}`);
    realms[r.id] = r;
  }
  const politicsActions: Record<string, PoliticsActionDef> = {};
  const actionList = raw.politics?.actions ?? [];
  for (const a of actionList) {
    if (politicsActions[a.id]) err(`duplicate politics action ${a.id}`);
    if (a.skill && !SKILL_IDS.includes(a.skill)) err(`politics action ${a.id}: unknown skill ${a.skill}`);
    politicsActions[a.id] = a;
  }

  // Underworld
  const gangs: Record<string, GangDef> = {};
  const gangList = raw.underworld?.gangs ?? [];
  for (const g of gangList) {
    if (gangs[g.id]) err(`duplicate gang ${g.id}`);
    if (!FACTION_IDS.includes(g.faction)) err(`gang ${g.id}: unknown faction ${g.faction}`);
    gangs[g.id] = g;
  }
  const fences: Record<string, FenceDef> = {};
  const fenceList = raw.underworld?.fences ?? [];
  for (const f of fenceList) {
    if (fences[f.id]) err(`duplicate fence ${f.id}`);
    if (!gangs[f.gang]) err(`fence ${f.id}: unknown gang ${f.gang}`);
    if (!mapInfo[f.map]) err(`fence ${f.id}: unknown map ${f.map}`);
    fences[f.id] = f;
  }
  const jobs: Record<string, UnderworldJobDef> = {};
  const jobList = raw.underworld?.jobs ?? [];
  for (const j of jobList) {
    if (jobs[j.id]) err(`duplicate underworld job ${j.id}`);
    if (!SKILL_IDS.includes(j.skill)) err(`underworld job ${j.id}: unknown skill ${j.skill}`);
    if (j.gang && !gangs[j.gang]) err(`underworld job ${j.id}: unknown gang ${j.gang}`);
    jobs[j.id] = j;
  }
  const contraband: Record<string, true> = {};
  for (const id of raw.underworld?.contraband ?? []) {
    if (!items[id]) err(`underworld contraband: unknown item ${id}`);
    contraband[id] = true;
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
    spells,
    spellList,
    recipes,
    recipeList,
    arena: {
      fighters,
      fighterList,
      events: arenaEvents,
      eventList: arenaEventList,
      contracts: arenaContracts,
      contractList,
      tournaments: arenaTournaments,
      tournamentList,
    },
    academy: { courses, courseList, assignments, assignmentList, exams, examList, rivals, rivalList },
    politics: { realms, realmList, actions: politicsActions, actionList },
    underworld: { gangs, gangList, fences, fenceList, jobs, jobList, contraband },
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
