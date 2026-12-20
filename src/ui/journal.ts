/** Journal overlay: quests, hero sheet, region map and world record. */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, COL } from "../engine/video/text.ts";
import { WEAPONS } from "../game/defs.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { visibleQuests } from "../sim/quests.ts";
import { SKILL_IDS } from "../sim/content.ts";
import { SKILL_INFO, skillProgress, skillTier, xpToNext } from "../sim/skills.ts";
import type { UiKeys } from "./trade.ts";

export type JournalTab = "quests" | "hero" | "map" | "record";
const TABS: Array<{ id: JournalTab; label: string }> = [
  { id: "quests", label: "QUESTS" },
  { id: "hero", label: "HERO" },
  { id: "map", label: "MAP" },
  { id: "record", label: "RECORD" },
];

export interface JournalUiState {
  tab: JournalTab;
  scroll: number;
  mapIndex: number;
}

export interface JournalRow {
  text: string;
  color: number;
}

export function createJournalState(): JournalUiState {
  return { tab: "quests", scroll: 0, mapIndex: 0 };
}

const ROWS_Y = 42;
const ROW_H = 9;
const VISIBLE_ROWS = 16;

const FACTION_NAMES: Record<string, string> = {
  FAC_GREYFORD_GARRISON: "Greyford Garrison",
  FAC_PINEWATCH_CLAN: "Pinewatch Clan",
  FAC_MIRE_HOLLOW_BAND: "Mire Hollow Band",
  FAC_TOWNFOLK_GREYFORD: "Townfolk of Greyford",
  FAC_SESTARAN_EMPIRE: "Sestaran Empire",
  FAC_GLADIATOR_GUILDS: "Gladiator Guilds",
  FAC_MOUNTAIN_ACADEMY: "Mountain Academy",
  FAC_ORONTHOS_CITY: "Oronthos City-State",
  FAC_SARVANDI_CARAVANS: "Sarvandi Caravans",
  FAC_LANYU_GUILDS: "Lanyu Guilds",
  FAC_TSUKIMORI_SHOGUNATE: "Tsukimori Shogunate",
  FAC_COLLECTIVE_ASSEMBLY: "Collective Assembly",
  FAC_KAWEORA_VOYAGERS: "Kaweora Voyagers",
  FAC_ASH_KINDLED: "The Kindled",
};

function factionName(id: string): string {
  return FACTION_NAMES[id] ?? id.replace(/^FAC_/, "").replace(/_/g, " ").toLowerCase();
}

function standingLabel(v: number): string {
  if (v >= 30) return "Allied";
  if (v >= 10) return "Friendly";
  if (v > -10) return "Neutral";
  if (v > -30) return "Wary";
  return "Hostile";
}

export function prettyId(id: string): string {
  const s = id.replace(/^RUMOUR_/, "").replace(/^EV_/, "").replace(/^OUT_/, "").replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function wrapChars(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(" ");
    let line = "";
    for (const w of words) {
      if (line.length === 0) line = w;
      else if (line.length + 1 + w.length <= maxChars) line += " " + w;
      else {
        out.push(line);
        line = w;
      }
      while (line.length > maxChars) {
        out.push(line.slice(0, maxChars));
        line = line.slice(maxChars);
      }
    }
    out.push(line);
  }
  return out;
}

function pushWrapped(rows: JournalRow[], text: string, color: number, indent = 0, maxChars = 38): void {
  const pad = " ".repeat(indent);
  for (const line of wrapChars(text, Math.max(8, maxChars - indent))) rows.push({ text: pad + line, color });
}

export function journalRows(wr: WorldRuntime, tab: Exclude<JournalTab, "map">): JournalRow[] {
  const rows: JournalRow[] = [];
  const sim = wr.sim;
  if (tab === "quests") {
    const quests = visibleQuests(sim.state.quests, wr.content.scenario);
    if (quests.length === 0) {
      rows.push({ text: "No active quests.", color: COL.grey });
      return rows;
    }
    for (const q of quests) {
      const statusColor = q.entry.status === "active" ? COL.goldBright : q.entry.status === "done" ? COL.green : COL.red;
      rows.push({ text: `${q.def.type === "main" ? "MAIN" : "SIDE"} - ${q.def.name}`, color: statusColor });
      const stepNo = Math.min(q.def.steps.length, q.entry.step + 1);
      rows.push({ text: `  ${q.entry.status.toUpperCase()} - step ${stepNo}/${q.def.steps.length}`, color: COL.grey });
      pushWrapped(rows, q.currentStepText, q.entry.status === "done" ? COL.dim : COL.light, 2);
      if (q.entry.status === "active") pushWrapped(rows, q.def.summary, COL.grey, 0);
      rows.push({ text: "", color: COL.light });
    }
    return rows;
  }

  if (tab === "hero") {
    const c = sim.state.character;
    const origin = wr.content.chargen.origins.find((o) => o.id === c.origin);
    const bg = wr.content.chargen.backgrounds.find((b) => b.id === c.background);
    rows.push({ text: `${c.name}`, color: COL.goldBright });
    rows.push({ text: `  ${bg?.name ?? c.background} of the ${origin?.name ?? c.origin}`, color: COL.sand });
    rows.push({
      text: `  ${prettyId(c.appearance.gender)}, ${prettyId(c.appearance.build)}, ${prettyId(c.appearance.hair)} hair`,
      color: COL.grey,
    });
    rows.push({ text: `  Skin: ${prettyId(c.appearance.skin)}  Face: ${prettyId(c.appearance.face)}`, color: COL.grey });
    rows.push({ text: `GOLD ${c.gold}   ARROWS ${c.arrows}`, color: COL.light });
    rows.push({ text: `HEALTH ${Math.ceil(wr.runtime.player.health)}   ARMOR ${c.armor}`, color: COL.light });
    rows.push({ text: "", color: COL.light });
    rows.push({ text: "SKILLS", color: COL.goldBright });
    for (const sk of SKILL_IDS) {
      const lv = c.skills.levels[sk] ?? 0;
      const info = SKILL_INFO[sk];
      rows.push({ text: `${info.name}`, color: COL.light });
      const pct = Math.round(skillProgress(c.skills, sk) * 100);
      const bars = Math.round(skillProgress(c.skills, sk) * 10);
      const barText = lv >= 8 ? "MASTERED" : `${"#".repeat(bars)}${"-".repeat(10 - bars)} ${pct}%`;
      const nextText = lv >= 8 ? "" : ` (${c.skills.xp[sk] ?? 0}/${xpToNext(lv)})`;
      rows.push({ text: `  Lv ${lv} ${skillTier(lv)} ${barText}${nextText}`, color: COL.grey });
    }
    rows.push({ text: "", color: COL.light });
    rows.push({ text: "WEAPONS & SPELLS", color: COL.goldBright });
    const wnames = WEAPONS.filter((w) => c.weapons.includes(w.id)).map((w) => w.name);
    pushWrapped(rows, wnames.join(", ") || "None", COL.light, 2);
    rows.push({ text: `Spells: ${c.spells.length > 0 ? c.spells.map((s) => (s === "ember" ? "Ember Bolt" : s)).join(", ") : "None"}`, color: COL.sky });
    rows.push({ text: `Recipes: ${(c.recipes ?? []).length > 0 ? (c.recipes ?? []).map((r)=>wr.content.recipes[r]?.name ?? r).join(", ") : "None"}`, color: COL.sand });
    rows.push({ text: `Companions: ${(c.companions ?? []).length > 0 ? (c.companions ?? []).join(", ") : "None"}  Mount: ${c.activeMount ?? "none"}`, color: COL.light });
    rows.push({ text: "", color: COL.light });
    rows.push({ text: "PACK", color: COL.goldBright });
    const itemIds = Object.keys(c.items).filter((id) => (c.items[id] ?? 0) > 0);
    if (itemIds.length === 0) rows.push({ text: "  (empty)", color: COL.grey });
    for (const id of itemIds) {
      const it = wr.content.items[id];
      rows.push({ text: `  ${it?.name ?? prettyId(id)} x${c.items[id]}`, color: COL.light });
    }
    return rows;
  }

  // RECORD
  const sc = sim.state.scenario;
  rows.push({ text: `THE BROKEN TRUCE`, color: COL.goldBright });
  if (sc.outcome) {
    const out = wr.outcome;
    rows.push({ text: `Outcome: ${out?.name ?? prettyId(sc.outcome)}`, color: COL.green });
    if (out) {
      pushWrapped(rows, out.result, COL.light);
      pushWrapped(rows, out.ambience, COL.sand);
    }
    if (out?.wantedPoster) pushWrapped(rows, out.wantedPoster, COL.redBright);
  } else {
    pushWrapped(rows, wr.objectiveGoal, COL.light);
    rows.push({ text: `Tension ${Math.round(sc.tension)}%   Deadline ${wr.deadlineText}`, color: COL.sand });
  }
  if (sc.secondSpark) {
    const spark = wr.content.scenario.secondSparks[sc.secondSpark] ?? Object.values(wr.content.scenario.secondSparks).find((s) => s.id === sc.secondSpark);
    rows.push({ text: `Second Spark: ${spark?.name ?? prettyId(sc.secondSpark)}`, color: COL.gold });
  }
  rows.push({ text: "", color: COL.light });

  rows.push({ text: "STANDING", color: COL.goldBright });
  for (const [fac, val] of Object.entries(sim.state.factions.standing)) {
    const color = val >= 10 ? COL.green : val <= -10 ? COL.red : COL.grey;
    rows.push({ text: `  ${factionName(fac)}: ${val > 0 ? "+" : ""}${val} (${standingLabel(val)})`, color });
  }
  rows.push({ text: "", color: COL.light });

  rows.push({ text: `EVIDENCE (${Object.keys(sim.state.knowledge.evidence).length})`, color: COL.goldBright });
  const evIds = Object.keys(sim.state.knowledge.evidence);
  if (evIds.length === 0) rows.push({ text: "  None yet.", color: COL.grey });
  for (const id of evIds) {
    const def = wr.content.scenario.evidence.find((e) => e.id === id);
    rows.push({ text: `  ${def?.name ?? prettyId(id)}`, color: COL.light });
    if (def?.desc) pushWrapped(rows, def.desc, COL.grey, 4);
  }
  rows.push({ text: "", color: COL.light });

  rows.push({ text: `RUMOURS (${Object.keys(sim.state.knowledge.rumours).length})`, color: COL.goldBright });
  const rumIds = Object.keys(sim.state.knowledge.rumours);
  if (rumIds.length === 0) rows.push({ text: "  Nothing heard yet.", color: COL.grey });
  for (const id of rumIds) rows.push({ text: `  ${prettyId(id)}`, color: COL.sand });
  rows.push({ text: "", color: COL.light });

  rows.push({ text: "ACADEMY / ARENA", color: COL.goldBright });
  const ac = sim.state.academy;
  const ar = sim.state.arena;
  rows.push({ text: `  Academy: ${ac.enrolled ? "Enrolled" : "Not enrolled"}  Rank ${ac.rank}  Lessons ${Object.keys(ac.lessonsAttended).length}`, color: COL.light });
  rows.push({ text: `  Arena: Rank ${ar.rank}  W${ar.wins} L${ar.losses}  Fame ${ar.fame}`, color: COL.light });
  rows.push({ text: `  Bounty: ${sim.state.crime.bounty}g  Infamy ${sim.state.crime.infamy}`, color: sim.state.crime.bounty > 0 ? COL.red : COL.grey });
  const ws = sim.state.worldSim;
  if (ws) {
    const wars = Object.keys(ws.wars ?? {}).length;
    const crises = Object.entries(ws.crises ?? {}).map(([k,v])=>`${k}(${v})`).join(", ");
    rows.push({ text: `  World: wars ${wars}  crises ${crises || "none"}`, color: COL.sand });
  }
  rows.push({ text: "", color: COL.light });

  rows.push({ text: "CHRONICLE", color: COL.goldBright });
  const log = sc.log.slice(-14);
  if (log.length === 0) rows.push({ text: "  Nothing recorded yet.", color: COL.grey });
  for (const entry of log) pushWrapped(rows, prettyIdTime(entry.abs) + " " + entry.text, COL.grey, 0);
  return rows;
}

function prettyIdTime(abs: number): string {
  const day = Math.floor(abs / 1440) + 1;
  const m = ((Math.floor(abs) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `[D${day} ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}]`;
}

function drawLine(fb: Framebuffer, x0: number, y0: number, x1: number, y1: number, color: number): void {
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (let guard = 0; guard < 400; guard++) {
    fb.pixel(x, y, color);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

export const mapBoxPos = (wx: number, wy: number): { x: number; y: number } => ({
  x: Math.round(26 + wx * 2.6),
  y: Math.round(48 + wy * 0.78),
});

export function updateJournal(st: JournalUiState, wr: WorldRuntime, keys: UiKeys, closePressed: boolean): boolean {
  if (closePressed || keys.back) return true;
  const tabIdx = TABS.findIndex((t) => t.id === st.tab);
  if (keys.left) {
    st.tab = TABS[(tabIdx - 1 + TABS.length) % TABS.length]!.id;
    st.scroll = 0;
  } else if (keys.right) {
    st.tab = TABS[(tabIdx + 1) % TABS.length]!.id;
    st.scroll = 0;
  }
  if (st.tab === "map") {
    const maps = wr.content.maps.maps;
    if (keys.up) st.mapIndex = (st.mapIndex - 1 + maps.length) % maps.length;
    if (keys.down) st.mapIndex = (st.mapIndex + 1) % maps.length;
    return false;
  }
  const rows = journalRows(wr, st.tab);
  const maxScroll = Math.max(0, rows.length - VISIBLE_ROWS);
  if (keys.up) st.scroll = Math.max(0, st.scroll - 1);
  if (keys.down) st.scroll = Math.min(maxScroll, st.scroll + 1);
  if (keys.pageUp) st.scroll = Math.max(0, st.scroll - VISIBLE_ROWS);
  if (keys.pageDown) st.scroll = Math.min(maxScroll, st.scroll + VISIBLE_ROWS);
  st.scroll = Math.max(0, Math.min(maxScroll, st.scroll));
  return false;
}

export function drawJournal(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: JournalUiState): void {
  fb.fillRect(0, 0, SCREEN_W, 200, pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 17, pal(RAMP.GREY, 2));
  fb.fillRect(0, 17, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, "JOURNAL", 8, 4, { color: COL.goldBright });
  drawText(fb, font, wr.timeText.toUpperCase(), SCREEN_W - 8, 4, { color: COL.sand, align: "right" });

  // Tabs.
  for (let i = 0; i < TABS.length; i++) {
    const t = TABS[i]!;
    const x = 6 + i * 66;
    const active = st.tab === t.id;
    fb.fillRect(x, 21, 62, 14, active ? pal(RAMP.NAVY, 3) : pal(RAMP.GREY, 2));
    fb.outlineRect(x, 21, 62, 14, active ? pal(RAMP.GOLD, 8) : pal(RAMP.GREY, 5));
    drawText(fb, font, t.label, x + 31, 24, { color: active ? COL.goldBright : COL.grey, align: "center" });
  }

  if (st.tab === "map") {
    drawMapTab(fb, font, wr, st);
  } else {
    const rows = journalRows(wr, st.tab);
    const maxScroll = Math.max(0, rows.length - VISIBLE_ROWS);
    st.scroll = Math.max(0, Math.min(maxScroll, st.scroll));
    for (let i = 0; i < VISIBLE_ROWS; i++) {
      const r = rows[st.scroll + i];
      if (!r) break;
      if (r.text.length > 0) drawText(fb, font, r.text, 8, ROWS_Y + i * ROW_H, { color: r.color, maxWidth: 304 });
    }
    if (st.scroll > 0) drawText(fb, font, "^", 313, ROWS_Y + 1, { color: COL.gold, align: "right" });
    if (st.scroll < maxScroll) drawText(fb, font, "v", 313, ROWS_Y + (VISIBLE_ROWS - 1) * ROW_H, { color: COL.gold, align: "right" });
  }

  // Footer.
  fb.fillRect(0, 189, SCREEN_W, 11, pal(RAMP.GREY, 2));
  fb.fillRect(0, 189, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  const hint =
    st.tab === "map"
      ? "LEFT/RIGHT TAB  ENTER TRAVEL  ESC"
      : "LEFT/RIGHT TAB  UP/DOWN  ESC";
  drawText(fb, font, hint, SCREEN_W / 2, 191, { color: COL.grey, align: "center" });
}

function drawMapTab(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: JournalUiState): void {
  const maps = wr.content.maps.maps;
  fb.fillRect(6, 40, 308, 86, pal(RAMP.GREY, 0));
  fb.outlineRect(6, 40, 308, 86, pal(RAMP.GREY, 5));

  // Links first (under the boxes).
  for (const m of maps) {
    const a = mapBoxPos(m.wx, m.wy);
    for (const linkId of m.links) {
      if (linkId <= m.id) continue;
      const other = maps.find((x) => x.id === linkId);
      if (!other) continue;
      const b = mapBoxPos(other.wx, other.wy);
      const bothKnown = !!wr.sim.state.discoveredMaps[m.id] && !!wr.sim.state.discoveredMaps[other.id];
      drawLine(fb, a.x, a.y, b.x, b.y, pal(RAMP.GREY, bothKnown ? 7 : 4));
    }
  }
  // Boxes.
  for (const m of maps) {
    const pos = mapBoxPos(m.wx, m.wy);
    const known = !!wr.sim.state.discoveredMaps[m.id];
    const cur = m.id === wr.currentMapId;
    const selected = maps[st.mapIndex]?.id === m.id;
    const x = pos.x - 20;
    const y = pos.y - 8;
    fb.fillRect(x, y, 40, 16, known ? pal(RAMP.NAVY, cur ? 4 : 2) : pal(RAMP.GREY, 1));
    fb.outlineRect(x, y, 40, 16, selected ? pal(RAMP.GOLD, 12) : known ? pal(RAMP.GOLD, 7) : pal(RAMP.GREY, 5));
    const code = known ? m.name.split(" ")[0]!.slice(0, 3).toUpperCase() : "???";
    drawText(fb, font, code, pos.x, pos.y - 4, { color: known ? (cur ? COL.goldBright : COL.light) : COL.dim, align: "center" });
  }

  // Details for the selected map.
  const sel = maps[st.mapIndex] ?? maps[0]!;
  const known = !!wr.sim.state.discoveredMaps[sel.id];
  const dy = 130;
  fb.fillRect(6, dy - 2, 308, 1, pal(RAMP.GOLD, 5));
  drawText(fb, font, known ? sel.name.toUpperCase().slice(0, 20) : "UNCHARTED", 10, dy + 2, { color: COL.goldBright });
  const status = sel.id === wr.currentMapId ? "You are here" : known ? "Visited" : "Undiscovered";
  drawText(fb, font, status, SCREEN_W - 8, dy + 2, { color: sel.id === wr.currentMapId || known ? COL.sand : COL.dim, align: "right" });
  drawText(fb, font, known ? sel.region.slice(0, 36) : "The Greyford Marches", 10, dy + 11, { color: COL.grey, maxWidth: 300 });
  const desc = known ? sel.desc : "Travel the roads and portals of the Marches to chart this place.";
  const descLines = wrapChars(desc, 38);
  let y = dy + 20;
  for (let i = 0; i < Math.min(1, descLines.length); i++) {
    let line = descLines[i]!;
    if (descLines.length > 1) line = line.slice(0, 36) + "..";
    drawText(fb, font, line, 10, y, { color: COL.light });
    y += 9;
  }
  if (known) {
    const links = sel.links
      .map((id) => wr.content.mapInfo[id]?.name ?? id)
      .filter((n) => n.length > 0);
    let lead = `Leads to: ${links.join(", ")}`;
    if (lead.length > 44) lead = lead.slice(0, 42) + "..";
    drawText(fb, font, lead, 10, dy + 30, { color: COL.grey, maxWidth: 300 });
    // Street/area labels for navigation.
    const locs = wr.content.locationList.filter((l) => l.map === sel.id).map((l) => l.name);
    const uniq: string[] = [];
    for (const n of locs) if (!uniq.includes(n)) uniq.push(n);
    let streets = `Areas: ${uniq.slice(0, 4).join(", ")}`;
    if (uniq.length > 4) streets += ", ...";
    if (streets.length > 46) streets = streets.slice(0, 44) + "..";
    drawText(fb, font, streets, 10, dy + 39, { color: COL.sand, maxWidth: 300 });
    drawText(fb, font, "Tip: press M in-game for local street map.", 10, dy + 48, { color: COL.dim, maxWidth: 300 });
  }
}
