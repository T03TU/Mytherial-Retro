/**
 * Runtime level state: dynamic sector geometry (doors, lifts), switches,
 * secrets, lights/flicker and the render world. DOM-free.
 */
import { CELL_SIZE, SECTOR_EXIT, SECTOR_FLICKER, SECTOR_SECRET, SECTOR_SKY, SECTOR_WATER } from "../engine/map/types.ts";
import type { ActionDef, KeyColor, MapDef, MapSectorDef, MapWallDef, ThingDef } from "../engine/map/types.ts";
import type { RenderSector, RenderWall, RenderWorld } from "../engine/render/renderer.ts";
import type { PhysicsWorld } from "./physics.ts";
import { sectorAtPoint } from "../engine/map/grid.ts";
import { clamp } from "../engine/core/math.ts";

export const DOOR_SPEED = 230;
export const DOOR_AUTO_CLOSE = 4.5;
export const DOOR_HOLD_BLOCKED = 0.6;

export type DoorState = "closed" | "opening" | "open" | "closing";
export type MoverPhase = "idle" | "forward" | "wait" | "back" | "done";

export interface RuntimeSector extends RenderSector {
  def: MapSectorDef;
  /** Base (un-moved) heights. */
  baseFloorZ: number;
  baseCeilZ: number;
  lightBase: number;
  flags: number;
  zone: string;
  moveTag: number;
  // Door runtime
  doorState: DoorState;
  doorTimer: number;
  // Light glow
  glowSum: number;
}

export interface RuntimeWall extends RenderWall {
  def: MapWallDef;
  switchTag: number;
  altTex: string;
}

export interface RuntimeSwitch {
  wallIndex: number;
  tag: number;
  altTex: string;
  used: boolean;
  wall: RuntimeWall;
  sector: number;
}

export interface GlowSource {
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
  phase: number;
  water?: boolean;
}

export interface TriggerResult {
  triggered: boolean;
  kind: "door" | "move" | "none";
  sectors: number[];
}

export interface DoorUseResult {
  opened: boolean;
  locked: boolean;
  needKey?: KeyColor;
  notManual?: boolean;
}

export class LevelRuntime implements RenderWorld, PhysicsWorld {
  readonly map: MapDef;
  readonly gridW: number;
  readonly gridH: number;
  readonly cells: Int16Array;
  readonly sectors: RuntimeSector[];
  readonly wallsBySector: RuntimeWall[][];
  readonly wallsFlat: RuntimeWall[];
  mood: string;
  sky: string;
  /** Ambient light multiplier applied to sector base light (outdoor day/night/weather). */
  ambient = 1;
  /** Override atmosphere (day/night/weather mood, sky texture, ambient light) for world maps. */
  setAtmosphere(mood: string, sky?: string, ambient = 1): void {
    this.mood = mood;
    if (sky !== undefined) this.sky = sky;
    this.ambient = ambient;
  }
  readonly switches: RuntimeSwitch[];
  readonly movers = new Map<number, { phase: MoverPhase; waitT: number; delta: number; speed: number; wait: number; once: boolean; kind: "move_floor" | "move_ceil"; sectors: number[] }>();
  readonly secretSectors: number[];
  readonly secretFound: boolean[];
  readonly exitSectors: number[];
  readonly tagSectors = new Map<number, number[]>();
  readonly glowSources: GlowSource[] = [];
  time = 0;

  constructor(map: MapDef) {
    this.map = map;
    this.gridW = map.gridW;
    this.gridH = map.gridH;
    this.cells = map.cells;
    this.mood = map.mood;
    this.sky = map.sky;

    this.sectors = map.sectors.map((def) => {
      const s: RuntimeSector = {
        id: def.id,
        x: def.x,
        y: def.y,
        w: def.w,
        h: def.h,
        floorZ: def.floorZ,
        ceilZ: def.door ? def.floorZ : def.ceilZ,
        floorTex: def.floorTex,
        ceilTex: def.ceilTex,
        floorAnim: def.floorAnim,
        ceilAnim: def.ceilAnim,
        lightNow: def.light,
        sky: (def.flags & SECTOR_SKY) !== 0,
        def,
        baseFloorZ: def.floorZ,
        baseCeilZ: def.ceilZ,
        lightBase: def.light,
        flags: def.flags,
        zone: def.zone,
        moveTag: def.moveTag,
        doorState: "closed",
        doorTimer: 0,
        glowSum: 0,
      };
      return s;
    });

    // Walls: build render walls per sector from compiled defs.
    this.wallsBySector = this.sectors.map(() => []);
    this.wallsFlat = [];
    for (const def of map.walls) {
      const rw: RuntimeWall = {
        x1: def.x1,
        y1: def.y1,
        x2: def.x2,
        y2: def.y2,
        nx: def.nx,
        ny: def.ny,
        neighbor: def.neighbor,
        tex: def.tex,
        upperTex: def.upperTex,
        lowerTex: def.lowerTex,
        def,
        switchTag: def.switchTag,
        altTex: def.altTex,
      };
      this.wallsFlat.push(rw);
      this.wallsBySector[def.sector]!.push(rw);
    }

    // Switches reference walls by global index (same order as map.walls).
    this.switches = map.switches.map((sw) => ({
      wallIndex: sw.wallIndex,
      tag: sw.tag,
      altTex: sw.altTex,
      used: false,
      wall: this.wallsFlat[sw.wallIndex]!,
      sector: this.wallsFlat[sw.wallIndex]!.def.sector,
    }));

    // Secret sectors (walk-in secrets) and exit sectors.
    this.secretSectors = [];
    this.exitSectors = [];
    for (const s of this.sectors) {
      if (s.flags & SECTOR_SECRET) this.secretSectors.push(s.id);
      if (s.flags & SECTOR_EXIT) this.exitSectors.push(s.id);
    }
    this.secretFound = this.secretSectors.map(() => false);

    // Tag groups + movers.
    for (const s of this.sectors) {
      if (s.moveTag > 0) {
        const list = this.tagSectors.get(s.moveTag) ?? [];
        list.push(s.id);
        this.tagSectors.set(s.moveTag, list);
        if (!this.movers.has(s.moveTag)) {
          const act = map.actions.get(s.moveTag);
          if (act && act.kind !== "open_door") {
            this.movers.set(s.moveTag, {
              phase: "idle",
              waitT: 0,
              delta: act.delta,
              speed: act.speed,
              wait: act.wait,
              once: act.once,
              kind: act.kind,
              sectors: list,
            });
          }
        }
      }
    }
    // Also register door tags for tagSectors (for inspection).
    for (const s of this.sectors) {
      if (s.def.door && s.def.door.tag > 0) {
        const list = this.tagSectors.get(s.def.door.tag) ?? [];
        list.push(s.id);
        this.tagSectors.set(s.def.door.tag, list);
      }
    }
  }

  /** Register a light-emitting prop (torch/brazier) so nearby sectors brighten. */
  addGlowSource(src: GlowSource): void {
    this.glowSources.push(src);
    for (const s of this.sectors) {
      if (src.y < s.y - src.radius || src.y > s.y + s.h + src.radius || src.x < s.x - src.radius || src.x > s.x + s.w + src.radius) continue;
      const qx = clamp(src.x, s.x, s.x + s.w);
      const qy = clamp(src.y, s.y, s.y + s.h);
      // Vertical: glow only reaches sectors whose ceiling is within reach.
      const d = Math.hypot(src.x - qx, src.y - qy);
      const falloff = Math.max(0, 1 - d / src.radius);
      if (s.ceilZ - s.floorZ > 20) {
        // Prefer glowing whole sectors for reachable zones; dampen through walls by distance.
        s.glowSum += src.strength * falloff * falloff * 0.6;
        s.glowSum = Math.min(0.42, s.glowSum);
      }
    }
  }

  sectorAtPoint(x: number, y: number): number {
    return sectorAtPoint(this, x, y);
  }

  sectorAtCell(cx: number, cy: number): number {
    if (cx < 0 || cy < 0 || cx >= this.gridW || cy >= this.gridH) return -1;
    return this.cells[cy * this.gridW + cx]!;
  }

  get doorSectors(): number[] {
    const out: number[] = [];
    for (const s of this.sectors) if (s.def.door) out.push(s.id);
    return out;
  }

  // ---- doors -------------------------------------------------------------

  openDoor(sid: number, permanent: boolean): boolean {
    const s = this.sectors[sid];
    if (!s || !s.def.door) return false;
    if (s.doorState === "open" || s.doorState === "opening") {
      if (permanent) s.doorTimer = -1;
      return true;
    }
    s.doorState = "opening";
    s.doorTimer = permanent ? -1 : 0;
    return true;
  }

  /** Player-initiated use of a door. */
  useDoor(sid: number, hasKey: (k: KeyColor) => boolean): DoorUseResult {
    const s = this.sectors[sid];
    if (!s || !s.def.door) return { opened: false, locked: false };
    const d = s.def.door;
    if (!d.manual) return { opened: false, locked: false, notManual: true };
    if (d.key && !hasKey(d.key)) return { opened: false, locked: true, needKey: d.key };
    if (s.doorState === "closing" || s.doorState === "closed") {
      s.doorState = "opening";
      s.doorTimer = DOOR_AUTO_CLOSE;
      return { opened: true, locked: false };
    }
    return { opened: false, locked: false };
  }

  // ---- tag actions -------------------------------------------------------

  triggerTag(tag: number, permanent = true): TriggerResult {
    const act: ActionDef | undefined = this.map.actions.get(tag);
    if (!act) return { triggered: false, kind: "none", sectors: [] };
    if (act.kind === "open_door") {
      const ids = (this.tagSectors.get(tag) ?? []).filter((sid) => this.sectors[sid]!.def.door);
      let any = false;
      for (const sid of ids) {
        const s = this.sectors[sid]!;
        if (s.doorState === "closed" || s.doorState === "closing") {
          this.openDoor(sid, permanent);
          any = true;
        }
      }
      return { triggered: any, kind: "door", sectors: ids };
    }
    const mv = this.movers.get(tag);
    if (!mv) return { triggered: false, kind: "none", sectors: [] };
    if (mv.phase !== "idle") return { triggered: false, kind: "none", sectors: mv.sectors };
    mv.phase = "forward";
    return { triggered: true, kind: "move", sectors: mv.sectors };
  }

  useSwitch(sw: RuntimeSwitch): TriggerResult {
    if (sw.used) return { triggered: false, kind: "none", sectors: [] };
    const act = this.map.actions.get(sw.tag);
    const isMover = act !== undefined && act.kind !== "open_door";
    const res = this.triggerTag(sw.tag, true);
    if (!res.triggered) return res;
    sw.wall.tex = sw.altTex;
    // One-shot triggers (doors, permanent movers) latch; cyclic movers leave their
    // switch re-usable and reset it when the mover returns to rest.
    if (!isMover) sw.used = true;
    return res;
  }

  /** Reset switches bound to a cyclic mover so the lift can be called again. */
  private resetMoverSwitches(tag: number): void {
    for (const sw of this.switches) {
      if (sw.tag !== tag) continue;
      sw.used = false;
      sw.wall.tex = sw.wall.def.tex;
    }
  }

  // ---- secrets -----------------------------------------------------------

  /** Mark a secret sector as found; returns its 1-based index or 0 if not new. */
  enterSecret(sid: number): number {
    const i = this.secretSectors.indexOf(sid);
    if (i < 0 || this.secretFound[i]) return 0;
    this.secretFound[i] = true;
    return i + 1;
  }

  get secretsFoundCount(): number {
    return this.secretFound.reduce((n, f) => n + (f ? 1 : 0), 0);
  }

  isExitSector(sid: number): boolean {
    return this.exitSectors.includes(sid);
  }

  // ---- per-tick update ---------------------------------------------------

  update(dt: number, isBlocked: (sid: number) => boolean): void {
    this.time += dt;
    const t = this.time;

    // Doors.
    for (const s of this.sectors) {
      const d = s.def.door;
      if (!d) continue;
      const speed = DOOR_SPEED * dt;
      if (s.doorState === "opening") {
        s.ceilZ += speed;
        if (s.ceilZ >= d.openCeilZ) {
          s.ceilZ = d.openCeilZ;
          s.doorState = "open";
          if (s.doorTimer > 0) s.doorTimer = DOOR_AUTO_CLOSE;
        }
      } else if (s.doorState === "open") {
        if (s.doorTimer > 0) {
          s.doorTimer -= dt;
          if (s.doorTimer <= 0) {
            if (isBlocked(s.id)) s.doorTimer = DOOR_HOLD_BLOCKED;
            else s.doorState = "closing";
          }
        }
      } else if (s.doorState === "closing") {
        if (isBlocked(s.id)) {
          s.doorState = "opening";
        } else {
          s.ceilZ -= speed;
          if (s.ceilZ <= s.floorZ) {
            s.ceilZ = s.floorZ;
            s.doorState = "closed";
            s.doorTimer = 0;
          }
        }
      }
    }

    // Movers (lifts / rising platforms / ceiling movers).
    for (const [tag, mv] of this.movers) {
      if (mv.phase === "idle" || mv.phase === "done") continue;
      const act = this.map.actions.get(tag);
      if (!act || act.kind === "open_door") continue;
      const step = mv.speed * dt;
      if (mv.phase === "forward") {
        let allAt = true;
        for (const sid of mv.sectors) {
          const s = this.sectors[sid]!;
          const cur = mv.kind === "move_floor" ? s.floorZ : s.ceilZ;
          const goal = (mv.kind === "move_floor" ? s.baseFloorZ : s.baseCeilZ) + mv.delta;
          const next = cur < goal ? Math.min(goal, cur + step) : Math.max(goal, cur - step);
          if (next !== goal) allAt = false;
          if (mv.kind === "move_floor") s.floorZ = next;
          else s.ceilZ = next;
        }
        if (allAt) {
          if (mv.once) mv.phase = "done";
          else if (mv.wait > 0) {
            mv.phase = "wait";
            mv.waitT = mv.wait;
          } else mv.phase = "back";
        }
      } else if (mv.phase === "wait") {
        mv.waitT -= dt;
        if (mv.waitT <= 0) mv.phase = "back";
      } else if (mv.phase === "back") {
        let allAt = true;
        for (const sid of mv.sectors) {
          const s = this.sectors[sid]!;
          const cur = mv.kind === "move_floor" ? s.floorZ : s.ceilZ;
          const goal = mv.kind === "move_floor" ? s.baseFloorZ : s.baseCeilZ;
          const next = cur < goal ? Math.min(goal, cur + step) : Math.max(goal, cur - step);
          if (next !== goal) allAt = false;
          if (mv.kind === "move_floor") s.floorZ = next;
          else s.ceilZ = next;
        }
        if (allAt) {
          mv.phase = "idle";
          this.resetMoverSwitches(tag);
        }
      }
    }

    // Lights: base + torch/brazier glow, optional flicker.
    for (const s of this.sectors) {
      let l = s.lightBase * this.ambient;
      if (s.glowSum > 0) {
        const gfl = 0.86 + 0.14 * Math.sin(t * 9.3 + s.id * 1.37) * Math.sin(t * 5.1 + s.id * 0.71);
        l += s.glowSum * gfl;
      }
      if (s.flags & SECTOR_FLICKER) {
        const fl = 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(t * 11 + s.id * 2.1)) * (0.6 + 0.4 * Math.sin(t * 6.3 + s.id));
        l *= fl;
      }
      s.lightNow = clamp(l, 0.04, 1.0);
    }
  }
}
