/**
 * WorldRuntime — bridges the persistent WorldSim to the map-based GameRuntime.
 *
 * Responsibilities (all DOM-free so Node tests can drive it):
 *  - loading maps and placing the player at spawn points / portals
 *  - placing world NPCs, outcome patrols and outcome hostiles
 *  - interaction focus (NPC / interact / portal) and the Use key hook
 *  - dialogue sessions, service requests (trade / train) and combat encounters
 *  - day/night + weather atmosphere (mood + sky)
 *  - character <-> player mirroring (gold, arrows, weapons, armor)
 *  - full world save/load (v2 wrapper around runtime SaveData + WorldState)
 */
import { CELL_SIZE } from "../engine/map/types.ts";
import type { MapDef } from "../engine/map/types.ts";
import { PLAYER, WEAPONS } from "./defs.ts";
import { GameRuntime } from "./runtime.ts";
import type { Enemy, NpcBillboard, PlayerInput, SaveData } from "./runtime.ts";
import type { M1Text } from "./m1text.ts";
import type { MapInfoDef, OutcomeDef, WorldContent } from "../sim/content.ts";
import type { CharacterOptions } from "../sim/character.ts";
import { WorldSim } from "../sim/world.ts";
import type { WorldState } from "../sim/world.ts";
import type { SimEvent } from "../sim/events.ts";
import type { DialogueSession, InteractResult } from "../sim/dialogue.ts";
import { outdoorLight, outdoorMood, phaseName, phaseAt, WEATHER_NAMES } from "../sim/clock.ts";
import { currentBeat, deadlineRemainingMinutes, dayCountdown, outcomeDef } from "../sim/scenario.ts";

export interface WorldSaveV3 {
  version: 3;
  runtime: SaveData;
  world: WorldState;
  curMap: string;
}
/** Legacy alias; v3 saves also use this shape. */
export type WorldSaveV2 = WorldSaveV3;

export interface RenderNpc {
  id: string;
  /** Present for talkable world NPCs placed from the living-world sim. */
  npcId?: string;
  name: string;
  sprite: string;
  x: number;
  y: number;
  z: number;
  locationId: string;
  talkable: boolean;
}

export type WorldFocus =
  | { kind: "npc"; id: string; label: string; prompt: string; x: number; y: number }
  | { kind: "interact"; id: string; label: string; prompt: string; x: number; y: number }
  | { kind: "ladder"; id: string; label: string; prompt: string; x: number; y: number }
  | { kind: "portal"; id: string; label: string; prompt: string; x: number; y: number };

export interface ReadingPanel {
  speaker: string;
  text: string;
  /** Seconds remaining before auto-dismiss. */
  t: number;
}

export interface ServiceRequest {
  service: "trade" | "train" | "craft" | "academy" | "arena" | "spellbook" | "fence" | "politics";
  merchant?: string;
  npc?: string;
  station?: string;
}

/** Named combat encounters triggered by dialogue effects. */
export const ENCOUNTERS: Record<string, string[]> = {
  cass_guard: ["bandit", "bandit", "bruiser"],
  garrick_duel: ["soldier"],
  torvald_warband: ["raider", "raider", "bruiser"],
  jenny_ambush: ["bandit", "raider"],
};

const LOC_OFFSETS: Array<[number, number]> = [
  [0, 0],
  [22, 9],
  [-22, 9],
  [11, -20],
  [-12, -20],
  [22, -12],
  [-22, -12],
  [0, 22],
];

const SPAWN_RING: Array<[number, number]> = [
  [0, 0],
  [48, 0],
  [-48, 0],
  [0, 48],
  [0, -48],
  [40, 40],
  [-40, 40],
  [40, -40],
  [-40, -40],
  [88, 0],
  [-88, 0],
  [0, 88],
  [0, -88],
  [76, 52],
  [-76, 52],
  [76, -52],
  [-76, -52],
];

function isWorldSave(raw: unknown): raw is WorldSaveV3 {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as { version?: number; runtime?: unknown; world?: unknown; curMap?: unknown };
  return (r.version === 2 || r.version === 3) && !!r.runtime && !!r.world && typeof r.curMap === "string";
}

export class WorldRuntime {
  readonly content: WorldContent;
  readonly maps: Record<string, MapDef>;
  readonly text: M1Text;
  readonly seed: string | number;
  sim: WorldSim;
  runtime: GameRuntime;
  currentMapId: string;

  /** Present world NPCs + outcome patrols on the current map. */
  npcs: RenderNpc[] = [];
  focus: WorldFocus | null = null;
  dialogue: DialogueSession | null = null;
  reading: ReadingPanel | null = null;
  lastService: ServiceRequest | null = null;

  private hostileKey = "";
  private activeEncounter: { encounter: string; npc?: string; ids: Set<number> } | null = null;
  private appliedSimArmor = 0;
  private companionId: string | null = null;
  private companionPos: { x: number; y: number } | null = null;
  private companionAttackT = 0;

  constructor(content: WorldContent, maps: Record<string, MapDef>, text: M1Text, sim?: WorldSim, seed: string | number = "mytherial") {
    this.content = content;
    this.maps = maps;
    this.text = text;
    this.sim = sim ?? new WorldSim(content, seed);
    this.seed = this.sim.state.seed || seed;
    this.currentMapId = this.content.mapInfo[this.sim.state.currentMap] ? this.sim.state.currentMap : this.content.maps.startMap;
    this.runtime = this.buildRuntime(this.currentMapId);
    this.currentMapId = this.sim.state.currentMap;
    this.appliedSimArmor = this.sim.state.character.armor;
    this.applyAtmosphere(this.runtime);
    if (this.sim.state.character.created) {
      this.positionAtSpawn(this.runtime, this.content.maps.startSpawn);
      this.refreshNpcs();
      this.spawnOutcomeHostiles();
    }
    this.updateFocus();
  }

  // -------------------------------------------------------------------------
  // Getters for HUD / UI
  // -------------------------------------------------------------------------

  get mapInfo(): MapInfoDef {
    return this.content.mapInfo[this.currentMapId] ?? this.content.maps.maps[0]!;
  }

  get mapTitle(): string {
    return this.runtime.level.map.title || this.mapInfo.name;
  }

  get regionName(): string {
    return this.mapInfo.region;
  }

  get timeText(): string {
    return this.sim.timeLabel();
  }

  get phaseText(): string {
    return phaseName(phaseAt(this.sim.state.clock.minute));
  }

  get weatherText(): string {
    return WEATHER_NAMES[this.sim.state.clock.weather];
  }

  get objectiveName(): string {
    return currentBeat(this.content, this.sim.state.scenario).name;
  }

  get objectiveGoal(): string {
    return currentBeat(this.content, this.sim.state.scenario).goal;
  }

  get deadlineText(): string {
    if (this.sim.state.scenario.outcome) return "";
    return dayCountdown(this.sim.nowAbs(), deadlineRemainingMinutes(this.sim.state.scenario, this.sim.nowAbs()));
  }

  get outcome(): OutcomeDef | null {
    return outcomeDef(this.content, this.sim.state.scenario.outcome);
  }

  get wantedPoster(): string | null {
    return this.outcome?.wantedPoster ?? null;
  }

  get inDialogue(): boolean {
    return this.dialogue !== null;
  }

  /** Nearest named location label on the current map (for HUD/navigation). */
  nearbyLocationName(maxDist = 220): string {
    const p = this.runtime.player;
    let best = "";
    let bestD = maxDist * maxDist;
    for (const loc of this.content.locationList) {
      if (loc.map !== this.currentMapId) continue;
      const dx = p.x - (loc.cx + 0.5) * 64;
      const dy = p.y - (loc.cy + 0.5) * 64;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) { bestD = d2; best = loc.name; }
    }
    return best || this.mapInfo.name;
  }

  /** Location names on current map for map overlay labels. */
  currentMapLocationNames(): string[] {
    return this.content.locationList.filter((l) => l.map === this.currentMapId).map((l) => l.name);
  }

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  /** Start a fresh character and world on the scenario's start map. */
  newCharacter(opts: CharacterOptions): SimEvent[] {
    const events = this.sim.newCharacter(opts);
    this.currentMapId = this.sim.state.currentMap;
    this.dialogue = null;
    this.reading = null;
    this.lastService = null;
    this.activeEncounter = null;
    this.hostileKey = "";
    this.loadMap(this.currentMapId, this.content.maps.startSpawn, true);
    const enter = this.sim.mapEnterEvents(this.currentMapId);
    events.push(...enter);
    this.processEvents(events);
    return events;
  }

  private buildRuntime(mapId: string): GameRuntime {
    const def = this.maps[mapId] ?? this.maps[this.content.maps.startMap];
    if (!def) throw new Error(`World map definition missing: ${mapId}`);
    const rt = new GameRuntime(def, this.text, `${String(this.seed)}:${mapId}:${Math.floor(this.sim.nowAbs())}`);
    rt.onUse = () => this.handleUse();
    rt.onEnemyKilled = (e) => this.handleEnemyKilled(e);
    return rt;
  }

  private positionAtSpawn(rt: GameRuntime, spawnId?: string): void {
    const sp = spawnId ? rt.findSpawnPoint(spawnId) : undefined;
    if (sp) {
      rt.placePlayerAt(sp.x, sp.y, sp.angle);
      return;
    }
    const map = rt.level.map;
    rt.placePlayerAt(map.start.x, map.start.y, map.start.angle);
  }

  private captureCarried(): { health: number; armor: number; mana: number; curWeapon: number } {
    const p = this.runtime.player;
    return { health: p.health, armor: p.armor, mana: p.mana, curWeapon: p.curWeapon };
  }

  private loadMap(mapId: string, spawnId?: string, fresh = false): void {
    const actualId = this.maps[mapId] ? mapId : this.content.maps.startMap;
    const carried = fresh ? null : this.captureCarried();
    const rt = this.buildRuntime(actualId);
    this.runtime = rt;
    this.currentMapId = actualId;
    this.dialogue = null;
    this.reading = null;
    this.focus = null;
    this.activeEncounter = null;
    this.hostileKey = "";
    this.companionId = null;
    this.companionPos = null;
    this.companionAttackT = 0;
    const c = this.sim.state.character;
    if (carried) {
      rt.player.health = carried.health;
      rt.player.armor = carried.armor;
      rt.player.mana = carried.mana;
      rt.player.curWeapon = carried.curWeapon;
    } else {
      rt.player.health = PLAYER.maxHealth;
      rt.player.mana = PLAYER.maxMana;
      rt.player.armor = Math.min(PLAYER.maxArmor, Math.round(c.armor * 20));
      rt.player.curWeapon = 0;
    }
    this.appliedSimArmor = c.armor;
    rt.player.gold = c.gold;
    rt.player.arrows = Math.min(PLAYER.maxArrows, c.arrows);
    rt.applyWeaponIds(c.weapons);
    this.syncTravelToRuntime();
    this.positionAtSpawn(rt, spawnId);
    this.applyAtmosphere(rt);
    this.refreshNpcs();
    this.spawnOutcomeHostiles();
    this.updateFocus();
  }

  // -------------------------------------------------------------------------
  // Per-frame update
  // -------------------------------------------------------------------------

  update(dt: number, input: PlayerInput): void {
    const rt = this.runtime;
    if (rt.status === "playing") {
      this.syncCharacterFromPlayer();
      this.sim.state.playSeconds += dt;
      const ev = this.sim.advance(dt * this.content.scenario.minutesPerSecond);
      if (ev.length > 0) this.processEvents(ev);
    }
    this.applyAtmosphere(this.runtime);
    this.syncTravelToRuntime();
    this.runtime.update(dt, input);
    if (this.runtime.status === "playing") {
      this.syncCharacterFromPlayer();
      this.updateCompanion(dt);
    }
    if (this.reading) {
      this.reading.t -= dt;
      if (this.reading.t <= 0) this.reading = null;
    }
    this.updateFocus();
  }

  /** Mirror mount / swim / boat unlocks into the live runtime. */
  private syncTravelToRuntime(): void {
    const rt = this.runtime;
    const c = this.sim.state.character;
    rt.mountSpeedMul = c.activeMount ? 1.4 : 1;
    rt.canSwim = this.sim.hasTravelMode("swim");
    rt.hasBoat = this.sim.hasTravelMode("boat");
  }

  /** Field follower: tracks the active companion billboard and lets it strike nearby enemies. */
  private updateCompanion(dt: number): void {
    const rt = this.runtime;
    const compId = this.sim.activeCompanions()[0];
    if (!compId) {
      if (this.companionId) {
        this.companionId = null;
        this.companionPos = null;
        this.refreshNpcs();
      }
      return;
    }
    if (compId !== this.companionId) {
      this.companionId = compId;
      this.companionPos = null;
      this.refreshNpcs();
    }
    const p = rt.player;
    let pos = this.companionPos;
    if (!pos) {
      pos = {
        x: p.x - Math.cos(p.yaw) * 46 - Math.sin(p.yaw) * 28,
        y: p.y - Math.sin(p.yaw) * 46 + Math.cos(p.yaw) * 28,
      };
      this.companionPos = pos;
    }
    const targetX = p.x - Math.cos(p.yaw) * 46 - Math.sin(p.yaw) * 28;
    const targetY = p.y - Math.sin(p.yaw) * 46 + Math.cos(p.yaw) * 28;
    const dx = targetX - pos.x;
    const dy = targetY - pos.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 520) {
      pos.x = targetX;
      pos.y = targetY;
    } else if (dist > 8) {
      const speed = Math.min(430, 70 + dist * 4);
      const step = Math.min(dist, speed * dt);
      pos.x += (dx / dist) * step;
      pos.y += (dy / dist) * step;
    }
    const bb = rt.npcs.find((n) => n.id === `companion:${compId}`);
    if (bb) {
      bb.x = pos.x;
      bb.y = pos.y;
      bb.z = this.floorZAt(rt, pos.x, pos.y);
    }
    this.companionAttackT = Math.max(0, this.companionAttackT - dt);
    if (rt.status === "playing" && this.companionAttackT <= 0) {
      let nearest: (typeof rt.enemies)[number] | undefined;
      let bestD = 168;
      for (const e of rt.enemies) {
        if (e.state === "die" || e.state === "dead") continue;
        const d = Math.hypot(e.x - pos.x, e.y - pos.y);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }
      if (nearest) {
        rt.damageEnemy(nearest, 8, pos.x, pos.y);
        rt.combatHeat = Math.max(rt.combatHeat, 4);
        this.companionAttackT = 1.1;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Character mirroring
  // -------------------------------------------------------------------------

  /** Pull runtime player changes (gold, arrows, weapon pickups) into the sim character. */
  syncCharacterFromPlayer(): void {
    const c = this.sim.state.character;
    if (!c.created) return;
    const p = this.runtime.player;
    c.gold = Math.max(0, Math.floor(p.gold));
    c.arrows = Math.max(0, Math.min(PLAYER.maxArrows, Math.floor(p.arrows)));
    for (let i = 0; i < WEAPONS.length; i++) {
      const id = WEAPONS[i]!.id;
      if (id === "heal") continue;
      if (p.weapons[i] && !c.weapons.includes(id)) c.weapons.push(id);
    }
  }

  /** Push sim changes (trade, training, dialogue rewards, spell unlocks) into the runtime player. */
  refreshFromSim(): void {
    this.pushSimToPlayer();
    this.syncTravelToRuntime();
    this.refreshNpcs();
    this.updateFocus();
  }

  private pushSimToPlayer(): void {
    const c = this.sim.state.character;
    if (!c.created) return;
    const p = this.runtime.player;
    p.gold = Math.max(0, Math.floor(c.gold));
    p.arrows = Math.min(PLAYER.maxArrows, Math.max(0, Math.floor(c.arrows)));
    this.runtime.applyWeaponIds(c.weapons);
    if (c.armor > this.appliedSimArmor) {
      p.armor = Math.min(PLAYER.maxArmor, p.armor + Math.round((c.armor - this.appliedSimArmor) * 20));
    }
    this.appliedSimArmor = c.armor;
  }

  // -------------------------------------------------------------------------
  // Atmosphere + NPC placement
  // -------------------------------------------------------------------------

  private applyAtmosphere(rt: GameRuntime): void {
    const info = this.mapInfo;
    const map = rt.level.map;
    if (info?.outdoor) {
      rt.level.setAtmosphere(outdoorMood(this.sim.state.clock), map.sky || "sky_marches", outdoorLight(this.sim.state.clock));
    } else {
      rt.level.setAtmosphere(map.mood, map.sky, 1);
    }
  }

  private floorZAt(rt: GameRuntime, x: number, y: number): number {
    const sid = rt.level.sectorAtPoint(x, y);
    return sid >= 0 ? rt.level.sectors[sid]!.floorZ : 0;
  }

  /** Rebuild the present NPC / patrol list for the current map, phase, weather and outcome. */
  refreshNpcs(): void {
    const rt = this.runtime;
    const mapId = this.currentMapId;
    const list: RenderNpc[] = [];
    const perLoc = new Map<string, number>();
    for (const pl of this.sim.npcsHere(mapId)) {
      const idx = perLoc.get(pl.locationId) ?? 0;
      perLoc.set(pl.locationId, idx + 1);
      const off = LOC_OFFSETS[idx % LOC_OFFSETS.length]!;
      const x = (pl.location.cx + 0.5) * CELL_SIZE + off[0];
      const y = (pl.location.cy + 0.5) * CELL_SIZE + off[1];
      list.push({
        id: `npc:${pl.npc.id}`,
        npcId: pl.npc.id,
        name: pl.npc.name,
        sprite: pl.npc.sprite,
        x,
        y,
        z: this.floorZAt(rt, x, y),
        locationId: pl.locationId,
        talkable: pl.npcState.state === "alive",
      });
    }
    const outcome = this.outcome;
    if (outcome) {
      let pi = 0;
      for (const pat of outcome.patrols) {
        if (pat.map !== mapId) continue;
        const loc = this.content.locations[pat.loc];
        if (!loc) continue;
        const off = LOC_OFFSETS[(perLoc.get(pat.loc) ?? 0) + pi] ?? LOC_OFFSETS[0]!;
        const x = (loc.cx + 0.5) * CELL_SIZE + off[0];
        const y = (loc.cy + 0.5) * CELL_SIZE + off[1];
        pi++;
        list.push({
          id: `patrol:${pat.label}:${pat.loc}:${pi}`,
          name: pat.label,
          sprite: pat.sprite,
          x,
          y,
          z: this.floorZAt(rt, x, y),
          locationId: pat.loc,
          talkable: false,
        });
      }
    }
    this.npcs = list;
    const billboards: NpcBillboard[] = list.map((n) => ({
      id: n.id,
      name: n.name,
      sprite: n.sprite,
      x: n.x,
      y: n.y,
      z: n.z,
      light: n.talkable ? 0.92 : 0.88,
    }));
    rt.npcs = billboards;
    // Active companion follower billboard.
    const compId = this.sim.activeCompanions()[0];
    const compDef = compId ? this.content.npcs[compId] : undefined;
    if (compId && compDef) {
      const p = rt.player;
      if (this.companionId !== compId || !this.companionPos) {
        this.companionId = compId;
        this.companionPos = {
          x: p.x - Math.cos(p.yaw) * 46 - Math.sin(p.yaw) * 28,
          y: p.y - Math.sin(p.yaw) * 46 + Math.cos(p.yaw) * 28,
        };
      }
      const cp = this.companionPos;
      rt.npcs.push({
        id: `companion:${compId}`,
        name: compDef.name,
        sprite: compDef.sprite,
        x: cp.x,
        y: cp.y,
        z: this.floorZAt(rt, cp.x, cp.y),
        light: 0.92,
      });
    } else {
      this.companionId = null;
      this.companionPos = null;
    }
  }

  /** Spawn persistent hostile enemies declared by the resolved outcome for the current map (once per map load/outcome). */
  private spawnOutcomeHostiles(): void {
    const outcome = this.outcome;
    const key = `${this.currentMapId}:${this.sim.state.scenario.outcome ?? ""}`;
    if (key === this.hostileKey) return;
    this.hostileKey = key;
    if (!outcome) return;
    const rt = this.runtime;
    let i = 0;
    for (const h of outcome.hostileSpawns) {
      if (h.map !== this.currentMapId) continue;
      const loc = this.content.locations[h.loc];
      if (!loc) continue;
      const cx = (loc.cx + 0.5) * CELL_SIZE;
      const cy = (loc.cy + 0.5) * CELL_SIZE;
      const spot = this.pickSpawnSpot(rt, cx, cy, i++);
      rt.spawnEnemyAt(h.kind as Parameters<GameRuntime["spawnEnemyAt"]>[0], spot.x, spot.y, { fromMap: true, alerted: false });
    }
  }

  private pickSpawnSpot(rt: GameRuntime, cx: number, cy: number, index: number): { x: number; y: number } {
    for (let k = 0; k < SPAWN_RING.length; k++) {
      const [ox, oy] = SPAWN_RING[(k + index * 3) % SPAWN_RING.length]!;
      const x = cx + ox;
      const y = cy + oy;
      if (x < 24 || y < 24 || x > rt.level.gridW * CELL_SIZE - 24 || y > rt.level.gridH * CELL_SIZE - 24) continue;
      const sid = rt.level.sectorAtPoint(x, y);
      if (sid < 0) continue;
      const s = rt.level.sectors[sid]!;
      if (s.ceilZ - s.floorZ < 44) continue;
      if (Math.hypot(x - rt.player.x, y - rt.player.y) < 44) continue;
      return { x, y };
    }
    return { x: cx, y: cy };
  }

  // -------------------------------------------------------------------------
  // Travel
  // -------------------------------------------------------------------------

  /** Portal travel: advances world time, enters the map and fires entry triggers. */
  travel(mapId: string, spawnId?: string): SimEvent[] {
    const from = this.currentMapId;
    if (!this.maps[mapId] || mapId === from) return [];
    this.syncCharacterFromPlayer();
    const events = this.sim.travelTo(mapId);
    if (this.sim.state.currentMap !== mapId) return events;
    this.loadMap(mapId, spawnId ?? `from_${from}`);
    this.processEvents(events);
    return events;
  }

  /** World-map travel to an already discovered map. */
  fastTravel(mapId: string): boolean {
    if (mapId === this.currentMapId) return false;
    if (!this.maps[mapId] || !this.sim.state.discoveredMaps[mapId]) return false;
    const from = this.currentMapId;
    this.syncCharacterFromPlayer();
    const events = this.sim.travelTo(mapId, { fast: true });
    if (this.sim.state.currentMap !== mapId) return false;
    this.loadMap(mapId, `from_${from}`);
    this.processEvents(events);
    return true;
  }

  // -------------------------------------------------------------------------
  // Focus + use
  // -------------------------------------------------------------------------

  updateFocus(): void {
    const rt = this.runtime;
    const p = rt.player;
    if (p.dead || rt.status !== "playing" || this.dialogue) {
      this.focus = null;
      return;
    }
    const fx = Math.cos(p.yaw);
    const fy = Math.sin(p.yaw);
    let best: { score: number; focus: WorldFocus } | null = null;
    const consider = (
      kind: WorldFocus["kind"],
      id: string,
      label: string,
      prompt: string,
      x: number,
      y: number,
      maxDist: number,
      minDot: number,
    ): void => {
      const dx = x - p.x;
      const dy = y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > maxDist) return;
      const dot = d > 0.01 ? (dx * fx + dy * fy) / d : 1;
      if (d > 26 && dot < minDot) return;
      const score = d + (1 - dot) * 36;
      if (!best || score < best.score) {
        best = { score, focus: { kind, id, label, prompt, x, y } };
      }
    };
    for (const n of this.npcs) {
      if (!n.talkable || !n.npcId) continue;
      consider("npc", n.npcId, n.name, `Talk to ${n.name}`, n.x, n.y, 96, 0.1);
    }
    for (const ip of rt.interactPoints) {
      const def = this.content.interacts[ip.id];
      consider("interact", ip.id, ip.id, def?.prompt ?? "Inspect", ip.x, ip.y, PLAYER.useRange + 14, 0.1);
    }
    for (const l of rt.ladders) {
      consider("ladder", l.spawn, "Ladder", "Climb the ladder", l.x, l.y, PLAYER.useRange + 14, 0.1);
    }
    for (const portal of rt.portals) {
      const info = this.content.mapInfo[portal.to];
      const toName = info?.name ?? portal.to;
      consider("portal", `${portal.to}:${portal.spawn}`, toName, `Travel to ${toName}`, portal.x, portal.y, 78, 0.2);
    }
    this.focus = best ? (best as { score: number; focus: WorldFocus }).focus : null;
  }

  /** Use-key hook from GameRuntime.tryUse when no door/switch consumed the press. */
  private handleUse(): void {
    if (this.dialogue) return;
    this.updateFocus();
    const rt = this.runtime;
    const f = this.focus;
    if (!f) return;
    if (f.kind === "npc") {
      this.talkTo(f.id);
    } else if (f.kind === "interact") {
      this.useInteract(f.id);
    } else if (f.kind === "ladder") {
      const l = rt.ladders.find((x) => x.spawn === f.id);
      const sp = l ? rt.findSpawnPoint(l.spawn) : undefined;
      if (sp) {
        rt.placePlayerAt(sp.x, sp.y, sp.angle);
        this.companionPos = null;
        rt.addMessage("You climb the ladder.", 2.4);
        this.playSfx("door_open", 0.55, 1.25);
      }
    } else {
      const idx = f.id.indexOf(":");
      const to = idx >= 0 ? f.id.slice(0, idx) : f.id;
      const spawn = idx >= 0 ? f.id.slice(idx + 1) : undefined;
      this.playSfx("door_open", 0.7, 1.1);
      this.travel(to, spawn);
    }
  }

  // -------------------------------------------------------------------------
  // Dialogue + interactions
  // -------------------------------------------------------------------------

  talkTo(npcId: string): DialogueSession | null {
    this.syncCharacterFromPlayer();
    const res = this.sim.startDialogue(npcId);
    if (!res) {
      this.runtime.addMessage("They have nothing to say.", 2.2);
      this.dialogue = null;
      return null;
    }
    this.dialogue = res.session;
    this.reading = null;
    this.processEvents(res.events);
    return res.session;
  }

  /** Choose a visible choice in the active dialogue. Returns emitted events. */
  chooseDialogue(choiceIndex: number): SimEvent[] {
    const session = this.dialogue;
    if (!session) return [];
    this.syncCharacterFromPlayer();
    const events = this.sim.chooseDialogue(session, choiceIndex);
    this.dialogue = session.done ? null : session;
    this.processEvents(events);
    return events;
  }

  /** Close the active dialogue early (e.g. Escape). */
  closeDialogue(): void {
    this.dialogue = null;
  }

  useInteract(id: string): InteractResult | null {
    this.syncCharacterFromPlayer();
    const res = this.sim.useInteract(id);
    if (!res) return null;
    this.reading = { speaker: res.speaker, text: res.text, t: 11 };
    this.processEvents(res.events);
    return res;
  }

  // -------------------------------------------------------------------------
  // Combat encounters
  // -------------------------------------------------------------------------

  private startEncounter(encounter?: string, npc?: string): void {
    const kinds = (encounter && ENCOUNTERS[encounter]) || ["bandit"];
    const rt = this.runtime;
    const p = rt.player;
    const npcPlacement = npc ? this.npcs.find((n) => n.npcId === npc) : undefined;
    const cx = npcPlacement ? npcPlacement.x : p.x + Math.cos(p.yaw) * 110;
    const cy = npcPlacement ? npcPlacement.y : p.y + Math.sin(p.yaw) * 110;
    const ids = new Set<number>();
    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i]!;
      const spot = this.pickSpawnSpot(rt, cx, cy, i);
      const angle = Math.atan2(p.y - spot.y, p.x - spot.x);
      const e = rt.spawnEnemyAt(kind as Parameters<GameRuntime["spawnEnemyAt"]>[0], spot.x, spot.y, {
        alerted: true,
        fromMap: false,
        angle,
      });
      ids.add(e.id);
    }
    this.activeEncounter = { encounter: encounter ?? "ambush", npc, ids };
    rt.combatHeat = Math.max(rt.combatHeat, 8);
    rt.addMessage(npc ? `${npcPlacement?.name ?? npc} draws steel — fight!` : "Ambush! Steel rings in the dark.", 3.2);
    this.playSfx("bandit_alert", 0.8, 1.0);
  }

  private handleEnemyKilled(e: Enemy): void {
    this.sim.state.kills += 1;
    const enc = this.activeEncounter;
    if (!enc || !enc.ids.has(e.id)) return;
    enc.ids.delete(e.id);
    if (enc.ids.size > 0) return;
    this.activeEncounter = null;
    this.runtime.addMessage("The last of them falls.", 3.0);
    if (enc.npc) {
      const st = this.sim.state.npcStates.npcs[enc.npc];
      if (st) st.state = "dead";
      this.sim.state.knowledge.flags[`killed:${enc.npc}`] = true;
      this.runtime.addMessage(`${this.content.npcs[enc.npc]?.name ?? enc.npc} is dead.`, 3.4);
      this.refreshNpcs();
    }
    this.updateFocus();
  }

  // -------------------------------------------------------------------------
  // Sim events -> runtime feedback
  // -------------------------------------------------------------------------

  private playSfx(name: string, gain = 0.8, pitch = 1): void {
    this.runtime.sfxQueue.push({ name, gain, pan: 0, pitch });
  }

  processEvents(events: SimEvent[]): void {
    if (events.length === 0) return;
    const rt = this.runtime;
    let refresh = false;
    for (const ev of events) {
      switch (ev.type) {
        case "message":
          rt.addMessage(ev.text, 4.2);
          break;
        case "skill":
          break;
        case "evidence":
          rt.addMessage(`Evidence recorded: ${ev.name}.`, 4.6);
          this.playSfx("pickup_key", 0.7, 1.25);
          break;
        case "beat":
          rt.setBanner(ev.name.toUpperCase(), 3.2);
          rt.addMessage(`Objective: ${ev.goal}`, 5);
          this.playSfx("menu_select", 0.7);
          break;
        case "secondSpark":
          rt.setBanner(ev.banner || "THE SECOND SPARK", 4);
          rt.addMessage(ev.text, 6.5);
          this.playSfx("warden_roar", 0.45, 1.15);
          refresh = true;
          break;
        case "outcome":
          rt.setBanner(ev.name.toUpperCase(), 4.5);
          rt.addMessage(ev.result, 7);
          rt.addMessage(ev.ambience, 7);
          this.playSfx("level_exit", 0.8);
          refresh = true;
          break;
        case "combat":
          this.startEncounter(ev.encounter, ev.npc);
          refresh = true;
          break;
        case "service":
          this.lastService = { service: ev.service, merchant: ev.merchant, npc: ev.npc, station: ev.station };
          break;
        case "heal": {
          const before = rt.player.health;
          rt.healPlayer(45);
          const gained = Math.round(rt.player.health - before);
          rt.addMessage(gained > 0 ? `Warm light mends ${gained} health.` : "A brief warmth passes through you.", 3.2);
          break;
        }
        case "npcState":
          refresh = true;
          break;
        case "defaultEscalation":
          rt.setBanner("THE BORDER BURNS", 3.5);
          break;
        case "rumour":
        case "offscreen":
          break;
      }
    }
    // A defeated named NPC stays dead even if an outcome tries to move or restore them.
    for (const id of Object.keys(this.sim.state.npcStates.npcs)) {
      if (this.sim.state.knowledge.flags[`killed:${id}`]) this.sim.state.npcStates.npcs[id]!.state = "dead";
    }
    this.pushSimToPlayer();
    if (refresh) {
      this.refreshNpcs();
      if (events.some((e) => e.type === "outcome" || e.type === "secondSpark")) this.spawnOutcomeHostiles();
    }
    this.updateFocus();
  }

  // -------------------------------------------------------------------------
  // Save / load (v2 world save)
  // -------------------------------------------------------------------------

  serializeWorld(savedAt = Date.now()): WorldSaveV3 {
    this.syncCharacterFromPlayer();
    return {
      version: 3,
      runtime: this.runtime.serialize(savedAt),
      world: this.sim.serialize(),
      curMap: this.currentMapId,
    };
  }

  /** True when the raw JSON looks like a v2/v3 world save (vs. an M1 runtime save). */
  static isWorldSave(raw: unknown): raw is WorldSaveV3 {
    return isWorldSave(raw);
  }

  static loadWorld(
    content: WorldContent,
    maps: Record<string, MapDef>,
    text: M1Text,
    raw: unknown,
    fallbackSeed: string | number = "mytherial",
  ): WorldRuntime {
    if (!isWorldSave(raw)) throw new Error("Not a Mytherial world save");
    if (!maps[raw.curMap] && !maps[raw.world.currentMap]) throw new Error("Save references a missing map");
    const sim = WorldSim.load(content, raw.world, fallbackSeed);
    const mapId = maps[raw.curMap] ? raw.curMap : sim.state.currentMap;
    if (!maps[mapId]) throw new Error(`Save map missing: ${mapId}`);
    sim.state.currentMap = mapId;
    const wt = new WorldRuntime(content, maps, text, sim, sim.state.seed);
    const rt = wt.buildRuntime(mapId);
    if (!rt.loadState(raw.runtime)) throw new Error("Save runtime state is incompatible");
    wt.runtime = rt;
    wt.currentMapId = mapId;
    wt.dialogue = null;
    wt.reading = null;
    wt.lastService = null;
    wt.activeEncounter = null;
    wt.companionId = null;
    wt.companionPos = null;
    wt.companionAttackT = 0;
    wt.appliedSimArmor = sim.state.character.armor;
    wt.hostileKey = `${mapId}:${sim.state.scenario.outcome ?? ""}`;
    wt.syncTravelToRuntime();
    wt.applyAtmosphere(rt);
    wt.refreshNpcs();
    wt.updateFocus();
    return wt;
  }
}
