/**
 * M3 Colosseum gladiator league (DOM-free, deterministic).
 *
 * The league lives independently of the player: NPC fighters train daily,
 * fight background bouts, build streaks, take injuries, sign sponsors and move
 * up or down the ratings. Player bouts, tournaments and sponsor contracts use
 * the same fighter ratings and style matchups, so the board reflects a living
 * circuit rather than static numbers.
 */
import type { Rng } from "../engine/core/rng.ts";
import type { CharacterState } from "./character.ts";
import { addGold } from "./character.ts";
import type { ArenaContractDef, ArenaEventDef, ArenaFighterDef, ArenaTournamentDef, WorldContent } from "./content.ts";
import type { SimEvent } from "./events.ts";
import { practiceSkill } from "./skills.ts";

export type ArenaStyle = ArenaFighterDef["style"];

export interface ArenaFighterState {
  rating: number;
  wins: number;
  losses: number;
  streak: number;
  trained: number;
  injuredUntilDay: number;
  sponsor: string | null;
}

export interface ArenaTournamentState {
  round: number;
  eliminated: boolean;
  completed: boolean;
}

export interface ArenaResultLine {
  day: number;
  text: string;
}

export interface ArenaState {
  rank: number;
  wins: number;
  losses: number;
  fame: number;
  sponsors: string[];
  activeContract: string | null;
  lastBoutDay: number;
  fighters: Record<string, ArenaFighterState>;
  tournaments: Record<string, ArenaTournamentState>;
  /** Per-arena crowd heat 0..100 (50 = ordinary house). */
  crowd: Record<string, number>;
  results: ArenaResultLine[];
  /** Abs-minute until which the player is too hurt to fight. */
  injuryUntilAbs: number;
}

export function createArenaState(content?: WorldContent): ArenaState {
  return {
    rank: 0,
    wins: 0,
    losses: 0,
    fame: 0,
    sponsors: [],
    activeContract: null,
    lastBoutDay: 0,
    fighters: {},
    tournaments: {},
    crowd: {},
    results: [],
    injuryUntilAbs: 0,
  };
}

export function cloneArenaState(a: ArenaState, content?: WorldContent): ArenaState {
  const fighters: Record<string, ArenaFighterState> = {};
  for (const [id, f] of Object.entries(a.fighters ?? {})) fighters[id] = { ...f };
  const tournaments: Record<string, ArenaTournamentState> = {};
  for (const [id, t] of Object.entries(a.tournaments ?? {})) tournaments[id] = { ...t };
  return {
    rank: Math.max(0, Math.floor(a.rank ?? 0)),
    wins: a.wins ?? 0,
    losses: a.losses ?? 0,
    fame: a.fame ?? 0,
    sponsors: [...(a.sponsors ?? [])],
    activeContract: a.activeContract ?? null,
    lastBoutDay: a.lastBoutDay ?? 0,
    fighters,
    tournaments,
    crowd: { ...(a.crowd ?? {}) },
    results: (a.results ?? []).map((r) => ({ ...r })),
    injuryUntilAbs: a.injuryUntilAbs ?? 0,
  };
}

function baseRating(f: ArenaFighterDef): number {
  return 42 + f.rank * 7 + Math.round(f.hp / 16);
}

export function ensureFighters(content: WorldContent, state: ArenaState): void {
  for (const f of content.arena.fighterList) {
    if (!state.fighters[f.id]) {
      state.fighters[f.id] = {
        rating: baseRating(f),
        wins: 0,
        losses: 0,
        streak: 0,
        trained: 0,
        injuredUntilDay: 0,
        sponsor: f.rank >= 3 ? content.arena.contractList[0]?.id ?? null : null,
      };
    }
  }
  for (const def of content.arena.contractList) {
    if (!state.crowd[def.id]) state.crowd[def.id] = 50;
  }
  for (const ev of content.arena.eventList) if (state.crowd[ev.arena] === undefined) state.crowd[ev.arena] = 50;
}

export function fighterRating(content: WorldContent, state: ArenaState, id: string): number {
  ensureFighters(content, state);
  const f = content.arena.fighters[id];
  const st = state.fighters[id];
  if (!f || !st) return 0;
  return st.rating;
}

const COUNTERS: Record<ArenaStyle, ArenaStyle[]> = {
  shield: ["hook"],
  hook: ["net"],
  net: ["spear"],
  spear: ["shield"],
  beast: ["shield", "spear"],
};

export function styleCounters(a: ArenaStyle, b: ArenaStyle): number {
  return (COUNTERS[a] ?? []).includes(b) ? 1 : 0;
}

export function styleLabel(style: ArenaStyle): string {
  switch (style) {
    case "shield":
      return "Shield";
    case "net":
      return "Net & Trident";
    case "hook":
      return "Hook-Blade";
    case "spear":
      return "Spear";
    case "beast":
      return "Beast-Fighter";
  }
}

export interface PlayerArenaProfile {
  power: number;
  style: ArenaStyle;
  styleName: string;
}

/** Derive the player's sand profile from combat skills, upgrades, companion and fame. */
export function playerArenaProfile(char: CharacterState, content: WorldContent, state: ArenaState): PlayerArenaProfile {
  const sk = char.skills.levels;
  const sword = sk.SKILL_SWORD_SHIELD ?? 0;
  const axe = sk.SKILL_TWO_HANDED_AXES ?? 0;
  const pole = sk.SKILL_POLEARMS ?? 0;
  const arch = sk.SKILL_ARCHERY ?? 0;
  const sneak = sk.SKILL_SNEAK_INFILTRATION ?? 0;
  const ranked: Array<[number, ArenaStyle]> = [
    [pole, "spear"],
    [axe, "hook"],
    [sword, "shield"],
    [arch + sneak, "net"],
  ];
  ranked.sort((a, b) => b[0] - a[0]);
  const best = ranked[0]!;
  const second = ranked[1]?.[0] ?? 0;
  const eq = char.equipment ?? { melee: 0, ranged: 0, armor: 0, focus: 0 };
  const bestEquip = best[1] === "net" ? eq.ranged : best[1] === "hook" ? eq.melee : eq.melee + eq.armor * 0.25;
  const companion = (char.companions?.length ?? 0) > 0 ? 1.6 : 0;
  const power = best[0] * 1.8 + second * 0.6 + bestEquip * 1.0 + companion + state.rank * 2 + state.fame / 30;
  void content;
  return { power, style: best[1], styleName: styleLabel(best[1]) };
}

function foePower(content: WorldContent, state: ArenaState, fighterIds: string[]): { power: number; style: ArenaStyle | null } {
  let power = 0;
  let style: ArenaStyle | null = null;
  for (const id of fighterIds) {
    const f = content.arena.fighters[id];
    const st = state.fighters[id];
    if (!f || !st) continue;
    power += f.rank * 2.4 + st.rating / 14 + f.hp / 80;
    if (!style) style = f.style;
  }
  return { power, style };
}

function crowdHeat(state: ArenaState, arena: string): number {
  return state.crowd[arena] ?? 50;
}

function bumpCrowd(state: ArenaState, arena: string, delta: number): void {
  state.crowd[arena] = Math.max(0, Math.min(100, Math.round((state.crowd[arena] ?? 50) + delta)));
}

export interface ArenaBoutResult {
  ok: boolean;
  reason?: string;
  won?: boolean;
  events: SimEvent[];
  purse?: number;
  fame?: number;
}

function checkCanFight(state: ArenaState, nowAbs: number): string | null {
  if (state.injuryUntilAbs && nowAbs < state.injuryUntilAbs) {
    const mins = Math.ceil(state.injuryUntilAbs - nowAbs);
    return `Too hurt to fight (healer needs ${mins} min).`;
  }
  return null;
}

function applyPlayerWin(content: WorldContent, char: CharacterState, state: ArenaState, ev: { arena: string; purse: number; rep: number }, fighters: string[], events: SimEvent[]): void {
  const contract = state.activeContract ? content.arena.contracts[state.activeContract] : undefined;
  const purse = ev.purse + (contract?.perWin ?? 0);
  state.wins++;
  state.fame += ev.rep;
  state.rank = Math.max(state.rank, Math.min(6, ev.rep >= 25 ? 3 : ev.rep >= 12 ? 2 : 1));
  state.lastBoutDay = Math.max(state.lastBoutDay + 1, 1);
  addGold(char, purse);
  practiceSkill(char.skills, "SKILL_SWORD_SHIELD", 12);
  practiceSkill(char.skills, "SKILL_POLEARMS", 0);
  bumpCrowd(state, ev.arena, 5);
  // The defeated NPC fighters lose a little rating and their streak.
  for (const id of fighters) {
    const st = state.fighters[id];
    if (st) {
      st.losses++;
      st.streak = 0;
      st.rating = Math.max(25, st.rating - 1.2);
    }
  }
  events.push({ type: "message", text: `Victory in ${ev.arena}! Purse +${purse}g, fame +${ev.rep}.` });
  if (contract) events.push({ type: "message", text: `${contract.name} adds +${contract.perWin}g to the purse.` });
  for (const c of content.arena.contractList) {
    if (state.fame >= c.minFame && !state.sponsors.includes(c.id)) {
      state.sponsors.push(c.id);
      events.push({ type: "message", text: `Sponsor interest: ${c.name} (${c.sponsor}).` });
    }
  }
}

function applyPlayerLoss(state: ArenaState, ev: { arena: string; rep: number }, fighters: string[], nowAbs: number, events: SimEvent[]): void {
  state.losses++;
  state.fame = Math.max(0, state.fame - 1);
  bumpCrowd(state, ev.arena, -3);
  for (const id of fighters) {
    const st = state.fighters[id];
    if (st) {
      st.wins++;
      st.streak++;
      st.rating = Math.min(100, st.rating + 1.6);
    }
  }
  // Losses can leave a mark; one in four puts the player on the healer's bench.
  if (state.lastBoutDay % 4 === 0) {
    state.injuryUntilAbs = Math.max(state.injuryUntilAbs, nowAbs + 360);
    events.push({ type: "message", text: "Defeated. The arena healer keeps you off the sand for six hours." });
  } else {
    events.push({ type: "message", text: "Defeated. The crowd remembers, and so does the board." });
  }
}

function turnOfBout(
  char: CharacterState,
  content: WorldContent,
  state: ArenaState,
  rng: Rng,
  fighterIds: string[],
  arena: string,
  tier: number,
  purse: number,
  rep: number,
  nowAbs: number,
): { won: boolean; events: SimEvent[] } {
  const player = playerArenaProfile(char, content, state);
  const foe = foePower(content, state, fighterIds);
  let pwr = player.power;
  let fwr = foe.power + (tier - 1) * 1.2;
  if (foe.style) {
    if (styleCounters(player.style, foe.style)) pwr += 1.2;
    if (styleCounters(foe.style, player.style)) fwr += 1.2;
  }
  pwr += ((crowdHeat(state, arena) - 50) / 50) * 0.8;
  const roll = rng.int(0, 8);
  const won = pwr + roll >= fwr;
  const events: SimEvent[] = [];
  if (won) applyPlayerWin(content, char, state, { arena, purse, rep }, fighterIds, events);
  else applyPlayerLoss(state, { arena, rep }, fighterIds, nowAbs, events);
  return { won, events };
}

export interface ArenaEventOption {
  id: string;
  name: string;
  arena: string;
  tier: number;
  purse: number;
  rep: number;
  desc: string;
  locked: boolean;
  reason?: string;
  foes: string[];
  crowd: number;
}

export function arenaEventsAvailable(content: WorldContent, char: CharacterState, state: ArenaState, nowAbs = 0): ArenaEventOption[] {
  ensureFighters(content, state);
  return content.arena.eventList.map((e) => {
    const locked = state.rank + 1 < e.tier;
    const injury = checkCanFight(state, nowAbs);
    return {
      id: e.id,
      name: e.name,
      arena: e.arena,
      tier: e.tier,
      purse: e.purse,
      rep: e.rep,
      desc: e.desc,
      locked,
      reason: locked ? `Rank ${e.tier - 1}+ required.` : injury ?? undefined,
      foes: e.foes,
      crowd: crowdHeat(state, e.arena),
    };
  });
}

export function fightArenaEvent(
  content: WorldContent,
  char: CharacterState,
  state: ArenaState,
  eventId: string,
  rng: Rng,
  nowAbs = 0,
): ArenaBoutResult {
  const ev = content.arena.events[eventId];
  if (!ev) return { ok: false, reason: "Unknown bout.", events: [] };
  ensureFighters(content, state);
  if (state.rank + 1 < ev.tier) return { ok: false, reason: "Rank too low for this bout.", events: [] };
  const hurt = checkCanFight(state, nowAbs);
  if (hurt) return { ok: false, reason: hurt, events: [] };
  state.lastBoutDay++;
  const res = turnOfBout(char, content, state, rng, ev.foes, ev.arena, ev.tier, ev.purse, ev.rep, nowAbs);
  // Player bouts are worth a line on the board too.
  const resultText = `${char.name || "A challenger"} ${res.won ? "defeated" : "fell to"} ${ev.foes.map((id) => content.arena.fighters[id]?.name ?? id).join(" & ")} at ${ev.arena}.`;
  state.results.unshift({ day: state.lastBoutDay, text: resultText });
  if (state.results.length > 14) state.results.length = 14;
  return { ok: true, won: res.won, events: res.events, purse: res.won ? ev.purse : 0, fame: res.won ? ev.rep : 0 };
}

// ---------------------------------------------------------------------------
// Tournaments
// ---------------------------------------------------------------------------

export interface TournamentOption {
  id: string;
  name: string;
  arena: string;
  tier: number;
  purse: number;
  rep: number;
  desc: string;
  rounds: string[];
  locked: boolean;
  round: number;
  completed: boolean;
  eliminated: boolean;
}

export function tournamentOptions(content: WorldContent, state: ArenaState): TournamentOption[] {
  ensureFighters(content, state);
  return content.arena.tournamentList.map((t) => {
    const ts = state.tournaments[t.id] ?? { round: 0, eliminated: false, completed: false };
    return {
      id: t.id,
      name: t.name,
      arena: t.arena,
      tier: t.tier,
      purse: t.purse,
      rep: t.rep,
      desc: t.desc,
      rounds: t.rounds,
      locked: state.rank + 1 < t.tier,
      round: ts.round,
      completed: ts.completed,
      eliminated: ts.eliminated,
    };
  });
}

export function fightTournamentRound(
  content: WorldContent,
  char: CharacterState,
  state: ArenaState,
  tournamentId: string,
  rng: Rng,
  nowAbs = 0,
): ArenaBoutResult & { round?: number; completed?: boolean; champion?: boolean } {
  const t: ArenaTournamentDef | undefined = content.arena.tournaments[tournamentId];
  if (!t) return { ok: false, reason: "Unknown tournament.", events: [] };
  ensureFighters(content, state);
  if (state.rank + 1 < t.tier) return { ok: false, reason: "Rank too low for this tournament.", events: [] };
  const hurt = checkCanFight(state, nowAbs);
  if (hurt) return { ok: false, reason: hurt, events: [] };
  let ts = state.tournaments[t.id];
  if (!ts || (ts.completed && ts.eliminated)) ts = state.tournaments[t.id] = { round: 0, eliminated: false, completed: false };
  if (ts.completed) return { ok: false, reason: "Tournament already won. Champion!", events: [] };
  const fighterId = t.rounds[ts.round];
  if (!fighterId) return { ok: false, reason: "Tournament bracket is complete.", events: [] };
  state.lastBoutDay++;
  const roundPurse = Math.round(t.purse / Math.max(1, t.rounds.length));
  const res = turnOfBout(
    char,
    content,
    state,
    rng,
    [fighterId],
    t.arena,
    t.tier + Math.floor(ts.round / 2),
    roundPurse,
    Math.max(1, Math.round(t.rep / t.rounds.length)),
    nowAbs,
  );
  const events = res.events;
  const last = ts.round + 1 >= t.rounds.length;
  if (res.won && last) {
    ts.completed = true;
    ts.eliminated = false;
    const bonus = t.purse - roundPurse * (t.rounds.length - 1);
    addGold(char, bonus);
    state.fame += t.rep;
    state.rank = Math.max(state.rank, t.tier >= 3 ? 3 : 2);
    for (const c of content.arena.contractList) {
      if (state.fame >= c.minFame && !state.sponsors.includes(c.id)) state.sponsors.push(c.id);
    }
    events.push({ type: "message", text: `Tournament champion: ${t.name}! Prize +${bonus}g, fame +${t.rep}.` });
    state.results.unshift({ day: state.lastBoutDay, text: `${char.name || "A challenger"} won the ${t.name}.` });
  } else if (!res.won) {
    ts.eliminated = true;
    ts.completed = true;
    ts.round = 0;
    events.push({ type: "message", text: `Eliminated from ${t.name}. The bracket resets for another try.` });
  } else {
    ts.round++;
    events.push({ type: "message", text: `Advanced to round ${ts.round + 1}/${t.rounds.length} of ${t.name}.` });
  }
  if (state.results.length > 14) state.results.length = 14;
  return {
    ok: true,
    won: res.won,
    events,
    purse: res.won ? roundPurse : 0,
    round: ts.round,
    completed: ts.completed,
    champion: ts.completed && !ts.eliminated,
  };
}

// ---------------------------------------------------------------------------
// Sponsor contracts
// ---------------------------------------------------------------------------

export interface ContractOption {
  id: string;
  name: string;
  sponsor: string;
  advance: number;
  perWin: number;
  desc: string;
  eligible: boolean;
  active: boolean;
  reason?: string;
}

export function contractOptions(content: WorldContent, state: ArenaState): ContractOption[] {
  return content.arena.contractList.map((c) => ({
    id: c.id,
    name: c.name,
    sponsor: c.sponsor,
    advance: c.advance,
    perWin: c.perWin,
    desc: c.desc,
    eligible: state.fame >= c.minFame && (state.activeContract === null || state.activeContract === c.id),
    active: state.activeContract === c.id,
    reason: state.fame < c.minFame ? `Needs ${c.minFame} fame` : state.activeContract && state.activeContract !== c.id ? "Another contract is active" : undefined,
  }));
}

export function signArenaContract(content: WorldContent, char: CharacterState, state: ArenaState, contractId: string): { ok: boolean; reason?: string; events: SimEvent[] } {
  const c: ArenaContractDef | undefined = content.arena.contracts[contractId];
  if (!c) return { ok: false, reason: "Unknown contract.", events: [] };
  if (state.activeContract === contractId) return { ok: false, reason: "Already signed.", events: [] };
  if (state.activeContract) return { ok: false, reason: "Finish or drop the current contract first.", events: [] };
  if (state.fame < c.minFame) return { ok: false, reason: `Needs ${c.minFame} fame.`, events: [] };
  state.activeContract = contractId;
  addGold(char, c.advance);
  if (!state.sponsors.includes(contractId)) state.sponsors.push(contractId);
  return { ok: true, events: [{ type: "message", text: `Signed ${c.name}. Advance +${c.advance}g; +${c.perWin}g per sanctioned win.` }] };
}

export function dropArenaContract(state: ArenaState): SimEvent[] {
  if (!state.activeContract) return [];
  state.activeContract = null;
  return [{ type: "message", text: "Arena contract dropped." }];
}

// ---------------------------------------------------------------------------
// Independent daily league simulation
// ---------------------------------------------------------------------------

export function tickArenaDay(content: WorldContent, state: ArenaState, rng: Rng, day: number): SimEvent[] {
  ensureFighters(content, state);
  const events: SimEvent[] = [];
  const active: ArenaFighterDef[] = [];
  for (const f of content.arena.fighterList) {
    const st = state.fighters[f.id]!;
    if (st.injuredUntilDay > day) continue;
    st.trained++;
    // Training builds rating slowly; veterans gain ground more slowly.
    if (st.trained % 4 === 0) st.rating = Math.min(100, st.rating + rng.range(0.4, 1.3));
    if (st.trained % 24 === 0) {
      st.rating = Math.min(100, st.rating + 2);
      if (rng.chance(0.35) && !st.sponsor) {
        const c = rng.pick(content.arena.contractList);
        if (c) st.sponsor = c.id;
      }
    }
    active.push(f);
  }
  // Two background bouts per day between fit fighters.
  const bouts = Math.min(2, Math.floor(active.length / 2));
  const used = new Set<string>();
  let headline = "";
  for (let b = 0; b < bouts; b++) {
    const pool = active.filter((f) => !used.has(f.id));
    if (pool.length < 2) break;
    const a = pool[rng.int(0, pool.length - 1)]!;
    used.add(a.id);
    const rest = pool.filter((f) => f.id !== a.id);
    const c = rest[rng.int(0, rest.length - 1)]!;
    used.add(c.id);
    const sa = state.fighters[a.id]!;
    const sc = state.fighters[c.id]!;
    const pa = sa.rating + styleCounters(a.style, c.style) * 4 + rng.int(0, 10);
    const pc = sc.rating + styleCounters(c.style, a.style) * 4 + rng.int(0, 10);
    const win = pa >= pc ? a : c;
    const lose = win === a ? c : a;
    const sw = state.fighters[win.id]!;
    const sl = state.fighters[lose.id]!;
    sw.wins++;
    sw.streak++;
    sw.rating = Math.min(100, sw.rating + rng.range(1.0, 2.6));
    sl.losses++;
    sl.streak = 0;
    sl.rating = Math.max(20, sl.rating - rng.range(0.5, 1.8));
    if (rng.chance(0.14)) {
      sl.injuredUntilDay = day + rng.int(1, 3);
      sl.rating = Math.max(20, sl.rating - 2);
    }
    if (sw.streak >= 3 && !sw.sponsor && content.arena.contractList.length > 0) {
      sw.sponsor = rng.pick(content.arena.contractList).id;
    }
    if (sw.streak >= 4) {
      const c2 = content.arena.contractList[0]!;
      state.sponsors.push(c2.id);
    }
    const arena = rng.pick(["marvona", "sestara", "vessara"]);
    bumpCrowd(state, arena, win === a ? 1 : 2);
    const line = `${win.name} bested ${lose.name} in ${arena} (Day ${day}).`;
    state.results.unshift({ day, text: line });
    headline = line;
    events.push({ type: "offscreen", id: `arena_bout_${day}_${b}`, text: line });
  }
  if (state.results.length > 14) state.results.length = 14;
  // Slow crowd drift back to ordinary heat.
  for (const arena of Object.keys(state.crowd)) {
    const h = state.crowd[arena]!;
    state.crowd[arena] = h > 50 ? Math.max(50, h - 1) : Math.min(50, h + 1);
  }
  if (headline && day % 2 === 0) events.push({ type: "message", text: `Arena wire: ${headline}` });
  void content;
  return events;
}

export interface ArenaLeaderRow {
  id: string;
  name: string;
  style: ArenaStyle;
  rating: number;
  wins: number;
  losses: number;
  streak: number;
  injured: boolean;
  sponsor: string | null;
}

export function arenaLeaderboard(content: WorldContent, state: ArenaState, day = 0): ArenaLeaderRow[] {
  ensureFighters(content, state);
  return content.arena.fighterList
    .map((f) => {
      const st = state.fighters[f.id]!;
      return {
        id: f.id,
        name: f.name,
        style: f.style,
        rating: st.rating,
        wins: st.wins,
        losses: st.losses,
        streak: st.streak,
        injured: st.injuredUntilDay > day,
        sponsor: st.sponsor,
      };
    })
    .sort((a, b) => b.rating - a.rating);
}
