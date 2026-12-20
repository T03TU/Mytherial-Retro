/**
 * Game runtime: player controller, weapons, enemies/AI, projectiles, pickups,
 * FX and level flow. DOM-free (audio/visual output is surfaced as events).
 */
import { clamp, wrapAngle, turnToward } from "../engine/core/math.ts";
import { createRng } from "../engine/core/rng.ts";
import type { Rng } from "../engine/core/rng.ts";
import type { MapDef, KeyColor } from "../engine/map/types.ts";
import { SECTOR_WATER } from "../engine/map/types.ts";
import { hasLineOfSight, findPath } from "../engine/map/grid.ts";
import type { ArtAtlas, SpriteSheet } from "../engine/video/image.ts";
import { animFrame } from "../engine/video/image.ts";
import { spriteRotationRow } from "../engine/render/renderer.ts";
import type { Camera, RenderSprite } from "../engine/render/renderer.ts";
import {
  PLAYER,
  WEAPONS,
  ENEMIES,
  STARTING_WEAPONS,
  rollDamage,
  applyArmor,
  splashFalloff,
  applyPickup,
} from "./defs.ts";
import type { EnemyDef, WeaponDef } from "./defs.ts";
import { LevelRuntime } from "./level.ts";
import type { DoorState, MoverPhase } from "./level.ts";
import { moveCircle, bodyOverlapsCell } from "./physics.ts";
import type { M1Text } from "./m1text.ts";

export type EnemyKind = EnemyDef["kind"];
export type EnemyState = "idle" | "chase" | "attack" | "pain" | "die" | "dead";
export type AttackKind = "melee" | "cast" | "slam" | "volley" | "summon";

export const PICKUP_KINDS = new Set([
  "potion_health",
  "mana_crystal",
  "arrows_bundle",
  "gold_pile",
  "key_gold",
  "key_iron",
  "tome_heal",
  "armor_chain",
  "weapon_axe",
  "weapon_bow",
]);
export const PROP_KINDS = new Set(["torch", "brazier", "barrel", "bones", "chest"]);

export interface PlayerInput {
  forward: boolean;
  back: boolean;
  strafeLeft: boolean;
  strafeRight: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  /** Radians to add to yaw this tick (mouse look). */
  lookYaw: number;
  /** Radians to add to pitch this tick (mouse look). */
  lookPitch: number;
  run: boolean;
  walk: boolean;
  /** Pressed edge: jump. */
  jump: boolean;
  crouch: boolean;
  /** Pressed edge: use / interact. */
  use: boolean;
  /** Held: attack. */
  attack: boolean;
  /** Pressed slot 0..4, or -1. */
  slot: number;
  slotNext: boolean;
  slotPrev: boolean;
}

export function createEmptyInput(): PlayerInput {
  return {
    forward: false,
    back: false,
    strafeLeft: false,
    strafeRight: false,
    turnLeft: false,
    turnRight: false,
    lookYaw: 0,
    lookPitch: 0,
    run: false,
    walk: false,
    jump: false,
    crouch: false,
    use: false,
    attack: false,
    slot: -1,
    slotNext: false,
    slotPrev: false,
  };
}

export interface SfxEvent {
  name: string;
  gain: number;
  pan: number;
  pitch: number;
}

export interface PlayerState {
  x: number;
  y: number;
  /** Feet height. */
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  onGround: boolean;
  crouch: boolean;
  inWater: boolean;
  health: number;
  armor: number;
  mana: number;
  gold: number;
  arrows: number;
  keys: { gold: boolean; iron: boolean };
  weapons: boolean[];
  curWeapon: number;
  attackTimer: number;
  attackAnimT: number;
  attackAnimDur: number;
  pendingHit: number;
  pendingWeapon: number;
  dead: boolean;
  bobPhase: number;
  bobAmt: number;
  bobRun: boolean;
  stepAcc: number;
  faceMood: "idle" | "hurt" | "attack" | "pickup" | "dead";
  faceT: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  angle: number;
  hp: number;
  maxHp: number;
  state: EnemyState;
  stateT: number;
  animT: number;
  alerted: boolean;
  cooldown: number;
  attackKind: AttackKind | null;
  attackFired: boolean;
  attackHitDelay: number;
  lastSeenX: number;
  lastSeenY: number;
  lostSightT: number;
  path: Array<{ x: number; y: number }> | null;
  pathIdx: number;
  pathTimer: number;
  stuckT: number;
  bossPhase: number;
  volleyTimer: number;
  summonTimer: number;
  ambush: boolean;
  fromMap: boolean;
  wakeDelay: number;
}

export interface EnemyRuntime extends Enemy {
  def: EnemyDef;
}

export interface NpcBillboard {
  /** Stable id (npc id or patrol id). */
  id: string;
  name: string;
  sprite: string;
  x: number;
  y: number;
  z: number;
  light?: number;
}

export interface WorldSpawnPoint {
  id: string;
  x: number;
  y: number;
  angle: number;
}

export interface WorldPortal {
  x: number;
  y: number;
  to: string;
  spawn: string;
  angle: number;
}

export interface WorldInteract {
  id: string;
  x: number;
  y: number;
  angle: number;
}

/** A climbable ladder: using it places the player at the named spawn point on the same map. */
export interface WorldLadder {
  x: number;
  y: number;
  /** Spawn point id to arrive at (on this map). */
  spawn: string;
  angle: number;
}

export interface Projectile {
  id: number;
  owner: "player" | "enemy";
  kind: "arrow" | "fireball" | "darkbolt" | "boss_fire";
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  damage: number;
  splashRadius: number;
  splashDamage: number;
  life: number;
  dead: boolean;
  animT: number;
  light: number;
  worldW: number;
  worldH: number;
}

export interface Pickup {
  id: number;
  kind: string;
  x: number;
  y: number;
  z: number;
  amount: number;
  taken: boolean;
  float: boolean;
}

export interface Prop {
  kind: string;
  x: number;
  y: number;
  z: number;
  angle: number;
  glow: boolean;
  light: number;
}

export interface Fx {
  kind: "ember_burst" | "heal_glow";
  x: number;
  y: number;
  z: number;
  t: number;
  life: number;
  w: number;
  h: number;
}

export interface Message {
  text: string;
  t: number;
  dur: number;
}

export interface RunStats {
  kills: number;
  totalEnemies: number;
  items: number;
  totalItems: number;
  secrets: number;
  totalSecrets: number;
  timeSeconds: number;
  par: number;
  gold: number;
}

export type RunStatus = "playing" | "dead" | "complete";

export interface SaveData {
  version: number;
  mapName: string;
  savedAt: number;
  summary: string;
  time: number;
  status: RunStatus;
  statusT: number;
  player: PlayerState;
  enemies: Array<Omit<EnemyRuntime, "def">>;
  pickupsTaken: boolean[];
  sectors: Array<{ floorZ: number; ceilZ: number; doorState: DoorState; doorTimer: number }>;
  switchesUsed: boolean[];
  secretFound: boolean[];
  movers: Array<{ tag: number; phase: MoverPhase; waitT: number }>;
  bossActive: boolean;
  bossDead: boolean;
  combatHeat: number;
  stats: RunStats;
  nextId: number;
  hintCooldown: number;
}

const TAU = Math.PI * 2;

function makePlayer(): PlayerState {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    onGround: true,
    crouch: false,
    inWater: false,
    health: PLAYER.maxHealth,
    armor: 0,
    mana: PLAYER.maxMana,
    gold: 0,
    arrows: 0,
    keys: { gold: false, iron: false },
    weapons: [...STARTING_WEAPONS],
    curWeapon: 0,
    attackTimer: 0,
    attackAnimT: -1,
    attackAnimDur: 0,
    pendingHit: 0,
    pendingWeapon: 0,
    dead: false,
    bobPhase: 0,
    bobAmt: 0,
    bobRun: false,
    stepAcc: 0,
    faceMood: "idle",
    faceT: 0,
  };
}

export class GameRuntime {
  readonly text: M1Text;
  readonly level: LevelRuntime;
  readonly player: PlayerState;
  enemies: EnemyRuntime[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  props: Prop[] = [];
  fx: Fx[] = [];
  messages: Message[] = [];
  banner: { text: string; t: number; dur: number } | null = null;
  sfxQueue: SfxEvent[] = [];
  flash: { kind: "pain" | "gold" | "heal"; t: number } | null = null;
  status: RunStatus = "playing";
  statusT = 0;
  time = 0;
  stats: RunStats;
  boss: EnemyRuntime | null = null;
  bossActive = false;
  bossDead = false;
  requiresBossDead = false;
  combatHeat = 0;
  musicRequest = "dungeon";
  hintCooldown = 0;
  /** World-map metadata parsed from things (spawn_point / portal / interact). */
  spawnPoints: WorldSpawnPoint[] = [];
  portals: WorldPortal[] = [];
  interactPoints: WorldInteract[] = [];
  /** World NPC/patrol billboards (positioned by WorldRuntime). */
  npcs: NpcBillboard[] = [];
  /** Climbable ladders parsed from `ladder` map things. */
  ladders: WorldLadder[] = [];
  /** Field traversal modifiers mirrored from the WorldSim. */
  mountSpeedMul = 1;
  canSwim = false;
  hasBoat = false;
  /** Throttle for the "water too deep" hint. */
  private deepWaterHint = 0;
  /** Called at the end of tryUse when no door/switch consumed the press. */
  onUse: (() => void) | null = null;
  /** Called whenever an enemy is killed (for world kill tracking / encounters). */
  onEnemyKilled: ((e: Enemy) => void) | null = null;
  private rng: Rng;
  private nextId = 1;

  constructor(map: MapDef, text: M1Text, seed: number | string = "ashen_crypt") {
    this.text = text;
    this.level = new LevelRuntime(map);
    this.player = makePlayer();
    this.rng = createRng(seed);
    this.stats = {
      kills: 0,
      totalEnemies: 0,
      items: 0,
      totalItems: 0,
      secrets: 0,
      totalSecrets: 0,
      timeSeconds: 0,
      par: map.parSeconds,
      gold: 0,
    };
    this.initFromMap();
  }

  // ---- setup -------------------------------------------------------------

  private initFromMap(): void {
    const map = this.level.map;
    const p = this.player;
    p.x = map.start.x;
    p.y = map.start.y;
    p.yaw = map.start.angle;
    p.pitch = 0;
    const sid = this.level.sectorAtPoint(p.x, p.y);
    p.z = sid >= 0 ? this.level.sectors[sid]!.floorZ : 0;

    for (const t of map.things) {
      if (t.kind === "spawn_point") {
        this.spawnPoints.push({ id: t.props.id ?? "", x: t.x, y: t.y, angle: t.angle });
      } else if (t.kind === "portal") {
        this.portals.push({ x: t.x, y: t.y, to: t.props.to ?? "", spawn: t.props.spawn ?? "", angle: t.angle });
      } else if (t.kind === "interact") {
        this.interactPoints.push({ id: t.props.id ?? "", x: t.x, y: t.y, angle: t.angle });
      } else if (t.kind === "ladder") {
        this.ladders.push({ x: t.x, y: t.y, spawn: t.props.spawn ?? t.props.to ?? "", angle: t.angle });
      } else if (t.kind in ENEMIES) {
        const e = this.spawnEnemy(t.kind as EnemyKind, t.x, t.y, t.z, {
          ambush: t.props.ambush === "1" || t.props.ambush === "true",
          fromMap: true,
          angle: t.props.angle !== undefined || true ? t.angle : 0,
        });
        if (e.def.boss) {
          this.boss = e;
          this.requiresBossDead = true;
        }
      } else if (PICKUP_KINDS.has(t.kind)) {
        const amount = t.props.amount !== undefined ? Number(t.props.amount) || 0 : 0;
        this.pickups.push({
          id: this.nextId++,
          kind: t.kind,
          x: t.x,
          y: t.y,
          z: t.z,
          amount,
          taken: false,
          float: t.kind === "mana_crystal" || t.kind === "tome_heal" || t.kind === "key_gold" || t.kind === "key_iron" || t.kind === "armor_chain",
        });
      } else if (PROP_KINDS.has(t.kind)) {
        const glow = t.kind === "torch" || t.kind === "brazier";
        this.props.push({ kind: t.kind, x: t.x, y: t.y, z: t.z, angle: t.angle, glow, light: glow ? 1.0 : 0.92 });
      }
    }
    // Register glow sources after level sector geometry exists.
    for (const pr of this.props) {
      if (!pr.glow) continue;
      const isBrazier = pr.kind === "brazier";
      this.level.addGlowSource({
        x: pr.x,
        y: pr.y,
        z: pr.z + 30,
        radius: isBrazier ? 230 : 170,
        strength: isBrazier ? 0.22 : 0.15,
        phase: this.rng.next() * TAU,
      });
    }
    this.stats.totalEnemies = this.enemies.filter((e) => e.fromMap).length;
    this.stats.totalItems = this.pickups.length;
    this.stats.totalSecrets = this.level.secretSectors.length;
    this.musicRequest = "dungeon";
  }

  private spawnEnemy(kind: EnemyKind, x: number, y: number, z: number, opts?: { ambush?: boolean; fromMap?: boolean; alerted?: boolean; angle?: number }): EnemyRuntime {
    const def = ENEMIES[kind];
    const e: EnemyRuntime = {
      id: this.nextId++,
      kind,
      def,
      x,
      y,
      z,
      angle: opts?.angle ?? this.rng.next() * TAU,
      hp: def.hp,
      maxHp: def.hp,
      state: "idle",
      stateT: 0,
      animT: this.rng.next() * 2,
      alerted: false,
      cooldown: 0.2 + this.rng.next() * 0.5,
      attackKind: null,
      attackFired: false,
      attackHitDelay: 0,
      lastSeenX: x,
      lastSeenY: y,
      lostSightT: 0,
      path: null,
      pathIdx: 0,
      pathTimer: 0,
      stuckT: 0,
      bossPhase: 1,
      volleyTimer: 2.2,
      summonTimer: 9,
      ambush: opts?.ambush ?? false,
      fromMap: opts?.fromMap ?? false,
      wakeDelay: 0,
    };
    this.enemies.push(e);
    if (opts?.alerted) {
      e.alerted = true;
      e.state = "chase";
    }
    return e;
  }

  // ---- world hooks -------------------------------------------------------

  /** Spawn an enemy at world coordinates (floor height resolved from the map). */
  spawnEnemyAt(kind: EnemyKind, x: number, y: number, opts?: { ambush?: boolean; fromMap?: boolean; alerted?: boolean; angle?: number }): EnemyRuntime {
    const sid = this.level.sectorAtPoint(x, y);
    const z = sid >= 0 ? this.level.sectors[sid]!.floorZ : 0;
    return this.spawnEnemy(kind, x, y, z, opts);
  }

  /** Teleport the player to a world position/facing. */
  placePlayerAt(x: number, y: number, yaw?: number, pitch = 0): void {
    const p = this.player;
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.onGround = true;
    p.crouch = false;
    if (yaw !== undefined) p.yaw = yaw;
    p.pitch = pitch;
    const sid = this.level.sectorAtPoint(x, y);
    p.z = sid >= 0 ? this.level.sectors[sid]!.floorZ : 0;
  }

  /** Apply unlocked weapon ids (sim CharacterState.weapons ids) to the runtime weapon slots. */
  applyWeaponIds(weaponIds: readonly string[]): void {
    const p = this.player;
    const slots = WEAPONS.map((w) => weaponIds.includes(w.id));
    slots[4] = true; // Healing Light is always available to a living character.
    p.weapons = slots;
    if (!p.weapons[p.curWeapon]) {
      const first = p.weapons.findIndex(Boolean);
      p.curWeapon = first >= 0 ? first : 0;
    }
  }

  /** Restore player health (interact/dialogue heal effects). */
  healPlayer(amount: number): void {
    const p = this.player;
    if (p.dead) return;
    const before = p.health;
    p.health = Math.min(PLAYER.maxHealth, p.health + amount);
    if (p.health > before) {
      this.flash = { kind: "heal", t: 0.3 };
      p.faceMood = "pickup";
      p.faceT = 0.6;
    }
  }

  findSpawnPoint(id: string): WorldSpawnPoint | undefined {
    return this.spawnPoints.find((s) => s.id === id);
  }

  /** Remove all live encounter enemies (keeps world map enemies if fromMap filter is set). */
  clearEnemies(onlyNonMap = false): void {
    this.enemies = onlyNonMap ? this.enemies.filter((e) => e.fromMap) : [];
  }

  // ---- helpers -----------------------------------------------------------

  private sfx(name: string, x?: number, y?: number, gain = 1, pitch = 1): void {
    const p = this.player;
    let g = gain;
    let pan = 0;
    if (x !== undefined && y !== undefined) {
      const dx = x - p.x;
      const dy = y - p.y;
      const d = Math.hypot(dx, dy);
      g *= clamp(1 - d / 1150, 0.05, 1);
      if (d > 1) {
        const rx = -Math.sin(p.yaw);
        const ry = Math.cos(p.yaw);
        pan = clamp((dx * rx + dy * ry) / Math.max(d, 90), -1, 1);
      }
    }
    this.sfxQueue.push({ name, gain: g, pan, pitch });
  }

  addMessage(text: string, dur = 4): void {
    this.messages.push({ text, t: 0, dur });
    if (this.messages.length > 5) this.messages.shift();
  }

  setBanner(text: string, dur = 3): void {
    this.banner = { text, t: 0, dur };
  }

  private eyeZ(): number {
    return this.player.crouch ? PLAYER.crouchEye : PLAYER.eye;
  }

  private playerHeight(): number {
    return this.player.crouch ? PLAYER.crouchHeight : PLAYER.height;
  }

  getCamera(): Camera {
    const p = this.player;
    const bob = p.onGround ? Math.sin(p.bobPhase * 2) * PLAYER.bobAmp * p.bobAmt * (p.bobRun ? 1.3 : 0.8) : 0;
    return { x: p.x, y: p.y, z: p.z + this.eyeZ() + bob, yaw: p.yaw, pitch: p.pitch };
  }

  /** Current weapon view sprite sheet + column for the HUD/view overlay. */
  getWeaponView(): { sheet: string; col: number } {
    const def = WEAPONS[this.player.curWeapon]!;
    if (this.player.attackAnimT >= 0) {
      const idx = Math.min(def.attackColCount - 1, Math.floor(this.player.attackAnimT * def.attackFps));
      return { sheet: def.uiSheet, col: 1 + idx };
    }
    return { sheet: def.uiSheet, col: 0 };
  }

  /** Attack cycle progress for weapon sway/bob (0 idle, 0..1 attack). */
  getAttackProgress(): number {
    const p = this.player;
    if (p.attackAnimT < 0 || p.attackAnimDur <= 0) return -1;
    return clamp(p.attackAnimT / p.attackAnimDur, 0, 1);
  }

  // ---- main update -------------------------------------------------------

  update(dt: number, input: PlayerInput): void {
    // Messaging/FX timers always advance (even on death/results).
    for (const m of this.messages) m.t += dt;
    while (this.messages.length > 0 && this.messages[0]!.t >= this.messages[0]!.dur) this.messages.shift();
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t >= this.banner.dur) this.banner = null;
    }
    if (this.flash) {
      this.flash.t -= dt;
      if (this.flash.t <= 0) this.flash = null;
    }
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.life);

    if (this.status !== "playing") {
      this.statusT += dt;
      if (this.status === "dead") {
        // Let projectiles finish and corpses settle, but stop player/enemy actions.
        this.updateProjectiles(dt);
      }
      this.musicRequest = this.computeMusic();
      return;
    }

    this.time += dt;
    this.combatHeat = Math.max(0, this.combatHeat - dt);
    this.hintCooldown = Math.max(0, this.hintCooldown - dt);
    this.deepWaterHint = Math.max(0, this.deepWaterHint - dt);

    this.level.update(dt, (sid) => this.isDoorBlocked(sid));
    this.updatePlayer(dt, input);
    this.updateEnemies(dt);
    this.separateEnemies();
    this.updateProjectiles(dt);
    this.musicRequest = this.computeMusic();
  }

  private isDoorBlocked(sid: number): boolean {
    const s = this.level.sectors[sid];
    if (!s) return false;
    const p = this.player;
    if (!p.dead && bodyOverlapsCell({ x: p.x, y: p.y, radius: PLAYER.radius + 1 }, s.def.cellX, s.def.cellY)) return true;
    for (const e of this.enemies) {
      if (e.state === "die" || e.state === "dead") continue;
      if (bodyOverlapsCell({ x: e.x, y: e.y, radius: e.def.radius }, s.def.cellX, s.def.cellY)) return true;
    }
    return false;
  }

  private computeMusic(): string {
    if (this.status === "dead") return "none";
    if (this.boss && this.bossActive && this.boss.state !== "die" && this.boss.state !== "dead") return "boss";
    if (this.combatHeat > 0) return "combat";
    return "dungeon";
  }

  // ---- player ------------------------------------------------------------

  private updatePlayer(dt: number, input: PlayerInput): void {
    const p = this.player;
    const level = this.level;

    // Face mood timer.
    if (p.faceT > 0) {
      p.faceT -= dt;
      if (p.faceT <= 0 && p.faceMood !== "dead") p.faceMood = "idle";
    }

    // Look.
    p.yaw = wrapAngle(p.yaw + input.lookYaw + ((input.turnRight ? 1 : 0) - (input.turnLeft ? 1 : 0)) * PLAYER.arrowTurnSpeed * dt);
    p.pitch = clamp(p.pitch + input.lookPitch, -PLAYER.pitchLimit, PLAYER.pitchLimit);

    // Crouch / water.
    const sidBefore = level.sectorAtPoint(p.x, p.y);
    const inWater = sidBefore >= 0 && (level.sectors[sidBefore]!.flags & SECTOR_WATER) !== 0;
    p.inWater = inWater;
    p.crouch = input.crouch && p.onGround;

    // Movement wish direction.
    const fx = Math.cos(p.yaw);
    const fy = Math.sin(p.yaw);
    const rx = -fy;
    const ry = fx;
    let wx = 0;
    let wy = 0;
    if (input.forward) {
      wx += fx;
      wy += fy;
    }
    if (input.back) {
      wx -= fx;
      wy -= fy;
    }
    if (input.strafeRight) {
      wx += rx;
      wy += ry;
    }
    if (input.strafeLeft) {
      wx -= rx;
      wy -= ry;
    }
    const wl = Math.hypot(wx, wy);
    if (wl > 0) {
      wx /= wl;
      wy /= wl;
    }
    let maxSpeed: number = input.run && !input.walk ? PLAYER.runSpeed : PLAYER.walkSpeed;
    if (p.crouch) maxSpeed = PLAYER.crouchSpeed;
    if (inWater) {
      // Boats make water travel viable; swimming skill alone is slower but possible.
      const waterMul = this.hasBoat ? Math.max(PLAYER.waterFactor, 0.78) : (this.canSwim ? Math.max(PLAYER.waterFactor, 0.62) : PLAYER.waterFactor);
      maxSpeed *= waterMul;
    } else if (!p.crouch) {
      maxSpeed *= this.mountSpeedMul;
    }
    const accel = p.onGround ? PLAYER.accel : PLAYER.airAccel;
    if (wl > 0) {
      p.vx += (wx * maxSpeed - p.vx) * Math.min(1, accel * dt);
      p.vy += (wy * maxSpeed - p.vy) * Math.min(1, accel * dt);
      p.bobRun = input.run && !input.walk && !p.crouch;
    } else if (p.onGround) {
      const fr = Math.max(0, 1 - PLAYER.friction * dt);
      p.vx *= fr;
      p.vy *= fr;
    }

    const height = this.playerHeight();
    const prevX = p.x;
    const prevY = p.y;
    const moved = moveCircle(level, p.x, p.y, PLAYER.radius, p.z, height, PLAYER.stepUp, p.vx * dt, p.vy * dt);
    let nextX = moved.x;
    let nextY = moved.y;
    // Deep water (floor at or below -32) blocks wading unless the player can swim or has a boat.
    if (!this.canSwim && !this.hasBoat) {
      const triedSid = level.sectorAtPoint(nextX, nextY);
      if (triedSid >= 0) {
        const tried = level.sectors[triedSid]!;
        const nowDeep = (tried.flags & SECTOR_WATER) !== 0 && tried.floorZ <= -32;
        const wasDeep = sidBefore >= 0 && (level.sectors[sidBefore]!.flags & SECTOR_WATER) !== 0 && level.sectors[sidBefore]!.floorZ <= -32;
        if (nowDeep && !wasDeep) {
          nextX = prevX;
          nextY = prevY;
          p.vx *= 0.15;
          p.vy *= 0.15;
          if (this.deepWaterHint <= 0 && wl > 0) {
            this.deepWaterHint = 3.2;
            this.addMessage("The water drops away too deep to wade. Learn to swim or find a boat.", 3.4);
          }
        }
      }
    }
    p.x = nextX;
    p.y = nextY;

    // Jump / gravity / floor following.
    const sid = level.sectorAtPoint(p.x, p.y);
    if (input.jump && p.onGround && !p.crouch && !inWater) {
      p.vz = PLAYER.jumpVel;
      p.onGround = false;
    }
    if (sid >= 0) {
      const f = level.sectors[sid]!.floorZ;
      if (p.onGround) {
        if (f >= p.z) p.z = f; // stepped up (collision limits rise to stepUp)
        else if (p.z - f <= PLAYER.stepUp + 0.01) p.z = f; // stepped down
        else {
          p.onGround = false;
          p.vz = 0;
        }
      }
      if (!p.onGround) {
        p.vz -= PLAYER.gravity * dt;
        p.z += p.vz * dt;
        if (p.z <= f) {
          p.z = f;
          p.vz = 0;
          p.onGround = true;
        }
      }
    } else if (p.onGround) {
      p.onGround = false;
    }

    // Head bob + footsteps.
    const speed2d = Math.hypot(p.vx, p.vy);
    const moving = p.onGround && speed2d > 25;
    if (moving) {
      p.bobPhase += dt * PLAYER.bobFreq * (0.55 + 0.45 * Math.min(1, speed2d / PLAYER.runSpeed));
      p.bobAmt = Math.min(1, p.bobAmt + dt * 6);
      p.stepAcc += speed2d * dt;
      if (p.stepAcc >= 56) {
        p.stepAcc = 0;
        this.sfx(inWater ? "footstep_water" : "footstep_stone", undefined, undefined, inWater ? 0.8 : 0.65, 0.92 + this.rng.next() * 0.16);
      }
    } else {
      p.bobAmt = Math.max(0, p.bobAmt - dt * 5);
    }

    // Secret sectors + exit.
    if (sid >= 0) {
      const s = level.sectors[sid]!;
      const secretIdx = level.enterSecret(sid);
      if (secretIdx > 0) {
        this.stats.secrets = level.secretsFoundCount;
        const msg = this.text.secretMessages[(secretIdx - 1) % Math.max(1, this.text.secretMessages.length)] ?? "Secret found!";
        this.addMessage(msg, 4.5);
        this.sfx("secret_found", undefined, undefined, 0.9);
        this.flash = { kind: "gold", t: 0.25 };
        p.faceMood = "pickup";
        p.faceT = 0.7;
      }
      if (s.flags & 2) {
        // SECTOR_EXIT
        if (this.requiresBossDead && !this.bossDead) {
          if (this.hintCooldown <= 0) {
            this.hintCooldown = 3;
            this.addMessage("A wall of ember heat seals the way. The Warden must fall first.");
          }
        } else {
          this.completeLevel();
          return;
        }
      }
    }

    // Pickups.
    this.collectPickups();

    // Use / interact.
    if (input.use) this.tryUse();

    // Weapon selection.
    if (input.slot >= 0 && input.slot < WEAPONS.length) this.selectWeapon(input.slot);
    if (input.slotNext || input.slotPrev) {
      const dir = input.slotNext ? 1 : -1;
      for (let k = 1; k <= WEAPONS.length; k++) {
        const idx = (p.curWeapon + dir * k + WEAPONS.length * k) % WEAPONS.length;
        if (p.weapons[idx]) {
          this.selectWeapon(idx);
          break;
        }
      }
    }

    // Attack timers + pending strike.
    if (p.attackTimer > 0) p.attackTimer -= dt;
    if (p.pendingHit > 0) {
      p.pendingHit -= dt;
      if (p.pendingHit <= 0) {
        p.pendingHit = 0;
        const def = WEAPONS[p.pendingWeapon];
        if (def) this.executeHit(def);
      }
    }
    if (p.attackAnimT >= 0) {
      p.attackAnimT += dt;
      if (p.attackAnimT > p.attackAnimDur) p.attackAnimT = -1;
    }
    if (input.attack && p.attackTimer <= 0) this.tryAttack();
  }

  private selectWeapon(idx: number): void {
    const p = this.player;
    if (idx === p.curWeapon) return;
    if (!p.weapons[idx]) {
      this.addMessage("You have not found that weapon yet.");
      this.sfx("spell_fail", undefined, undefined, 0.5);
      return;
    }
    p.curWeapon = idx;
    p.pendingHit = 0;
    p.attackAnimT = -1;
    p.attackTimer = Math.max(p.attackTimer, 0.14);
    p.faceMood = "idle";
    p.faceT = 0;
  }

  private tryAttack(): void {
    const p = this.player;
    const def = WEAPONS[p.curWeapon]!;
    if (!p.weapons[p.curWeapon]) return;
    if (def.id === "bow") {
      if (p.arrows < (def.ammoCost ?? 1)) {
        this.addMessage("Out of arrows.");
        this.sfx("spell_fail", undefined, undefined, 0.55);
        p.attackTimer = 0.4;
        return;
      }
      p.arrows -= def.ammoCost ?? 1;
    } else if (def.id === "ember") {
      if (p.mana < (def.ammoCost ?? 0)) {
        this.addMessage("Not enough mana.");
        this.sfx("spell_fail", undefined, undefined, 0.55);
        p.attackTimer = 0.4;
        return;
      }
      p.mana -= def.ammoCost ?? 0;
    } else if (def.id === "heal") {
      if (p.health >= PLAYER.maxHealth) {
        this.addMessage("You are already at full health.");
        p.attackTimer = 0.35;
        return;
      }
      if (p.mana < (def.ammoCost ?? 0)) {
        this.addMessage("Not enough mana.");
        this.sfx("spell_fail", undefined, undefined, 0.55);
        p.attackTimer = 0.4;
        return;
      }
      p.mana -= def.ammoCost ?? 0;
    }
    p.attackTimer = def.cooldown;
    p.attackAnimT = 0;
    p.attackAnimDur = def.animSeconds;
    p.pendingHit = def.hitDelay;
    p.pendingWeapon = p.curWeapon;
    p.faceMood = "attack";
    p.faceT = 0.45;
    if (def.soundStart) this.sfx(def.soundStart, undefined, undefined, 0.95);
  }

  private executeHit(def: WeaponDef): void {
    const p = this.player;
    if (def.kind === "melee") {
      this.strikeMelee(def);
    } else if (def.kind === "projectile") {
      this.releaseProjectile(def);
    } else if (def.kind === "self") {
      const heal = def.heal ?? 25;
      const before = p.health;
      p.health = Math.min(PLAYER.maxHealth, p.health + heal);
      const gained = p.health - before;
      this.fx.push({ kind: "heal_glow", x: p.x, y: p.y, z: p.z, t: 0, life: 4 / 10 + 0.06, w: 36, h: 52 });
      this.flash = { kind: "heal", t: 0.3 };
      p.faceMood = "pickup";
      p.faceT = 0.6;
      if (gained > 0) this.addMessage(`Healing Light restores ${Math.round(gained)} health.`, 2.2);
    }
  }

  private rayHitsWall(x: number, y: number, z: number, dx: number, dy: number, maxDist: number, step = 8): boolean {
    for (let d = step; d <= maxDist; d += step) {
      const px = x + dx * d;
      const py = y + dy * d;
      const sid = this.level.sectorAtPoint(px, py);
      if (sid < 0) return true;
      const s = this.level.sectors[sid]!;
      if (z < s.floorZ || z > s.ceilZ) return true;
    }
    return false;
  }

  private strikeMelee(w: WeaponDef): void {
    const p = this.player;
    const eye = p.z + this.eyeZ();
    const fx = Math.cos(p.yaw);
    const fy = Math.sin(p.yaw);
    const range = w.range ?? 60;
    const arc = w.arc ?? 0.8;
    const candidates: Array<{ e: EnemyRuntime; d: number }> = [];
    for (const e of this.enemies) {
      if (e.state === "die" || e.state === "dead") continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.def.radius) continue;
      const ang = Math.abs(wrapAngle(Math.atan2(dy, dx) - p.yaw));
      if (d > e.def.radius + 20 && ang > arc) continue;
      if (!hasLineOfSight(this.level, p.x, p.y, e.x, e.y, eye, e.z + e.def.aimZ, 2)) continue;
      candidates.push({ e, d });
    }
    candidates.sort((a, b) => a.d - b.d);
    const hits = w.cleave ? candidates : candidates.slice(0, w.maxTargets ?? 1);
    if (hits.length === 0) {
      if (this.rayHitsWall(p.x, p.y, eye, fx, fy, range - 6, 8) && w.soundWall) {
        this.sfx(w.soundWall, undefined, undefined, 0.8, 0.95 + this.rng.next() * 0.1);
      }
      return;
    }
    let first = true;
    for (const h of hits) {
      let dmg = rollDamage(w.damageMin, w.damageMax, this.rng.next());
      // Mounted charge: a small melee bonus when fighting from horseback on solid ground.
      if (this.mountSpeedMul > 1 && p.onGround && !p.inWater && !p.crouch) dmg = Math.round(dmg * 1.15);
      this.damageEnemy(h.e, dmg, p.x, p.y);
      if (first && w.soundHit) {
        this.sfx(w.soundHit, h.e.x, h.e.y, 0.95, 0.95 + this.rng.next() * 0.1);
        first = false;
      }
    }
  }

  private releaseProjectile(w: WeaponDef): void {
    const p = this.player;
    const speed = w.projectileSpeed ?? 500;
    const cp = Math.cos(p.pitch);
    const sp = Math.sin(p.pitch);
    const fx = Math.cos(p.yaw);
    const fy = Math.sin(p.yaw);
    const isBow = w.id === "bow";
    const dmg = rollDamage(w.damageMin, w.damageMax, this.rng.next());
    this.projectiles.push({
      id: this.nextId++,
      owner: "player",
      kind: isBow ? "arrow" : "fireball",
      x: p.x + fx * 22,
      y: p.y + fy * 22,
      z: p.z + this.eyeZ() - 4 + sp * 22,
      vx: fx * speed * cp,
      vy: fy * speed * cp,
      vz: sp * speed,
      radius: isBow ? 6 : 10,
      damage: dmg,
      splashRadius: isBow ? 0 : w.splashRadius ?? 0,
      splashDamage: isBow ? 0 : w.splashDamage ?? 0,
      life: isBow ? 3.5 : 4,
      dead: false,
      animT: 0,
      light: isBow ? 0.9 : 1.0,
      worldW: isBow ? 16 : 18,
      worldH: isBow ? 8 : 18,
    });
  }

  private collectPickups(): void {
    const p = this.player;
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      const d = Math.hypot(pk.x - p.x, pk.y - p.y);
      if (d > PLAYER.pickupRadius) continue;
      if (Math.abs(pk.z - p.z) > 48) continue;
      const ctx = {
        health: p.health,
        maxHealth: PLAYER.maxHealth,
        armor: p.armor,
        mana: p.mana,
        maxMana: PLAYER.maxMana,
        arrows: p.arrows,
        maxArrows: PLAYER.maxArrows,
        gold: p.gold,
        keys: { ...p.keys },
        weapons: [...p.weapons],
      };
      const out = applyPickup(pk.kind, pk.amount, ctx);
      if (!out.taken) continue;
      pk.taken = true;
      p.health = out.ctx.health;
      p.armor = out.ctx.armor;
      p.mana = out.ctx.mana;
      p.arrows = out.ctx.arrows;
      p.gold = out.ctx.gold;
      p.keys = out.ctx.keys;
      p.weapons = out.ctx.weapons;
      this.stats.items++;
      this.stats.gold = p.gold;
      if (out.message) this.addMessage(out.message, 3.6);
      if (out.sound) this.sfx(out.sound, undefined, undefined, 0.95);
      if (out.flash) this.flash = { kind: out.flash, t: out.flash === "gold" ? 0.22 : 0.3 };
      p.faceMood = "pickup";
      p.faceT = 0.7;
      if (out.selectSlot !== undefined && p.weapons[out.selectSlot]) {
        p.curWeapon = out.selectSlot;
        p.pendingHit = 0;
        p.attackAnimT = -1;
        p.attackTimer = Math.max(p.attackTimer, 0.2);
      }
    }
  }

  private tryUse(): void {
    const p = this.player;
    const level = this.level;
    const fx = Math.cos(p.yaw);
    const fy = Math.sin(p.yaw);
    // Doors: probe ahead.
    for (const dist of [20, 44, 68]) {
      const sid = level.sectorAtPoint(p.x + fx * dist, p.y + fy * dist);
      if (sid < 0) continue;
      const s = level.sectors[sid]!;
      if (!s.def.door) continue;
      const res = level.useDoor(sid, (k: KeyColor) => p.keys[k]);
      if (res.locked) {
        this.sfx("door_locked", s.x + s.w / 2, s.y + s.h / 2, 0.95);
        this.addMessage(`The door is sealed. You need the ${res.needKey === "gold" ? "gold" : "iron"} key.`, 3.2);
      } else if (res.opened) {
        this.sfx("door_open", s.x + s.w / 2, s.y + s.h / 2, 0.95);
        p.faceMood = "pickup";
        p.faceT = 0.45;
      }
      if (res.opened || res.locked || res.notManual) return;
    }
    // Switches: nearest usable switch within reach and view cone.
    let best: { sw: (typeof level.switches)[number]; dist: number } | null = null;
    for (const sw of level.switches) {
      if (sw.used) continue;
      const w = sw.wall;
      // Closest point on the wall segment.
      const ex = w.x2 - w.x1;
      const ey = w.y2 - w.y1;
      const len2 = ex * ex + ey * ey || 1;
      let t = ((p.x - w.x1) * ex + (p.y - w.y1) * ey) / len2;
      t = clamp(t, 0, 1);
      const cx = w.x1 + ex * t;
      const cy = w.y1 + ey * t;
      const dx = cx - p.x;
      const dy = cy - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 86 || d < 0.001) continue;
      if ((dx * fx + dy * fy) / d < 0.5) continue; // must roughly face it
      if (w.nx * (p.x - w.x1) + w.ny * (p.y - w.y1) <= 0) continue; // player must be on the front side
      const eye = p.z + this.eyeZ();
      if (!hasLineOfSight(level, p.x, p.y, cx + w.nx * 12, cy + w.ny * 12, eye, eye, 1)) continue;
      if (!best || d < best.dist) best = { sw, dist: d };
    }
    if (!best) {
      this.onUse?.();
      return;
    }
    const res = level.useSwitch(best.sw);
    if (res.triggered) {
      this.sfx("switch_use", best.sw.wall.x1, best.sw.wall.y1, 0.95);
      if (res.kind === "door") {
        const first = res.sectors[0];
        const s = first !== undefined ? level.sectors[first] : undefined;
        this.sfx("door_open", s ? s.x + s.w / 2 : undefined, s ? s.y + s.h / 2 : undefined, 0.8, 0.85);
        this.addMessage("A hidden mechanism releases, and stone grinds aside.", 3.6);
      } else if (res.kind === "move") {
        this.sfx("door_open", undefined, undefined, 0.75, 0.7);
        this.addMessage("Ancient gears shudder into motion.", 3.2);
      }
      p.faceMood = "pickup";
      p.faceT = 0.45;
    } else {
      this.onUse?.();
    }
  }

  private completeLevel(): void {
    if (this.status !== "playing") return;
    this.status = "complete";
    this.statusT = 0;
    this.stats.timeSeconds = this.time;
    this.stats.gold = this.player.gold;
    this.sfx("level_exit", undefined, undefined, 1.0);
    this.musicRequest = "none";
  }

  // ---- player damage -----------------------------------------------------

  damagePlayer(amount: number, fromX?: number, fromY?: number): void {
    void fromX;
    void fromY;
    const p = this.player;
    if (p.dead || this.status !== "playing") return;
    const res = applyArmor(p.health, p.armor, amount);
    if (res.dealt <= 0) return;
    p.health = res.health;
    p.armor = res.armor;
    this.flash = { kind: "pain", t: 0.24 };
    p.faceMood = "hurt";
    p.faceT = 0.65;
    this.sfx("player_hurt", undefined, undefined, 0.9, 0.93 + this.rng.next() * 0.12);
    this.combatHeat = Math.max(this.combatHeat, 5);
    if (p.health <= 0) {
      p.health = 0;
      p.dead = true;
      this.status = "dead";
      this.statusT = 0;
      p.faceMood = "dead";
      p.faceT = 999;
      p.pendingHit = 0;
      p.attackAnimT = -1;
      this.sfx("player_die", undefined, undefined, 1.0);
    }
  }

  // ---- enemies -----------------------------------------------------------

  private wakeEnemy(e: EnemyRuntime, loud = true): void {
    if (e.alerted || e.state === "die" || e.state === "dead") return;
    e.alerted = true;
    e.state = "chase";
    e.stateT = 0;
    e.lostSightT = 0;
    e.lastSeenX = this.player.x;
    e.lastSeenY = this.player.y;
    e.path = null;
    e.pathTimer = 0;
    if (e.def.ranged) e.cooldown = Math.max(e.cooldown, 0.45 + this.rng.next() * 0.5);
    if (e.def.boss) {
      if (!this.bossActive) {
        this.bossActive = true;
        e.volleyTimer = 2.2;
        e.summonTimer = 9.5;
        this.setBanner("THE ASHEN WARDEN AWAKENS", 3.2);
      }
    }
    if (loud) this.sfx(e.def.sounds.alert, e.x, e.y, 1.0, e.kind === "spider" ? 0.95 + this.rng.next() * 0.1 : 1);
    this.combatHeat = Math.max(this.combatHeat, 6);
    // Wake nearby sleepers (pack behaviour).
    for (const o of this.enemies) {
      if (o === e || o.alerted || o.state !== "idle" || o.def.boss) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y) < 230) {
        o.alerted = true;
        o.state = "chase";
        o.stateT = 0;
        o.lostSightT = 0;
        o.lastSeenX = this.player.x;
        o.lastSeenY = this.player.y;
      }
    }
  }

  damageEnemy(e: EnemyRuntime, dmg: number, fromX: number, fromY: number): void {
    void fromX;
    void fromY;
    if (e.state === "die" || e.state === "dead") return;
    if (!e.alerted) this.wakeEnemy(e, true);
    e.hp -= dmg;
    e.lastSeenX = this.player.x;
    e.lastSeenY = this.player.y;
    e.lostSightT = 0;
    this.combatHeat = Math.max(this.combatHeat, 6);
    if (e.hp <= 0) {
      e.hp = 0;
      this.killEnemy(e);
      return;
    }
    const def = e.def;
    const canPain = def.boss ? e.state === "chase" : e.state !== "attack" || e.stateT < e.attackHitDelay * 0.5;
    if (this.rng.next() < def.painChance && canPain) {
      e.state = "pain";
      e.stateT = def.painTime;
      e.attackKind = null;
      e.attackFired = false;
      e.path = null;
      this.sfx(def.sounds.pain, e.x, e.y, 0.85, e.kind === "spider" ? 0.75 : 1);
    }
  }

  private killEnemy(e: EnemyRuntime): void {
    e.state = "die";
    e.stateT = 0;
    e.attackKind = null;
    e.attackFired = false;
    e.path = null;
    if (e.fromMap) this.stats.kills++;
    this.sfx(e.def.sounds.die, e.x, e.y, 1.0);
    this.onEnemyKilled?.(e);
    if (e.def.boss) {
      this.bossDead = true;
      this.bossActive = false;
      this.combatHeat = 0;
      this.setBanner("THE ASHEN WARDEN IS SLAIN", 4.2);
      this.addMessage("The way beyond the throne opens.", 4);
      for (let i = 0; i < 7; i++) {
        const a = this.rng.next() * TAU;
        const r = this.rng.next() * 46;
        this.fx.push({ kind: "ember_burst", x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r, z: e.z + 30 + this.rng.next() * 54, t: -i * 0.06, life: 4 / 14 + 0.05, w: 56 + this.rng.next() * 20, h: 56 + this.rng.next() * 20 });
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies) this.updateEnemy(e, dt);
  }

  private updateEnemy(e: EnemyRuntime, dt: number): void {
    if (e.def.boss) {
      this.updateBoss(e, dt);
      return;
    }
    if (e.state === "dead") return;
    if (e.state === "die") {
      e.stateT += dt;
      if (e.stateT >= e.def.dieFrames / e.def.dieFps + 0.05) {
        e.state = "dead";
      }
      return;
    }
    const p = this.player;
    if (e.cooldown > 0) e.cooldown -= dt;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);
    const los = !p.dead && hasLineOfSight(this.level, e.x, e.y, p.x, p.y, e.z + e.def.aimZ, p.z + this.eyeZ(), 2);

    if (p.dead) {
      if (e.state === "attack") {
        e.state = "chase";
        e.stateT = 0;
        e.attackKind = null;
      }
      if (e.state === "pain") {
        e.state = "idle";
        e.alerted = false;
      }
      // Enemies mill about quietly once the player is dead.
      if (e.state === "chase") {
        e.state = "idle";
        e.alerted = false;
      }
      return;
    }

    if (e.state === "idle") {
      const sight = e.ambush ? Math.min(e.def.sightRange, 340) : e.def.sightRange;
      const hear = e.ambush ? 90 : e.def.hearRange;
      const canSee = dist < sight && los;
      const heard = dist < hear;
      if (canSee || heard) this.wakeEnemy(e, true);
      return;
    }

    if (e.state === "pain") {
      e.stateT += dt;
      if (e.stateT >= e.def.painTime) {
        e.state = "chase";
        e.stateT = 0;
      }
      return;
    }

    if (e.state === "attack") {
      e.stateT += dt;
      e.angle = turnToward(e.angle, Math.atan2(dy, dx), 10 * dt);
      if (!e.attackFired && e.stateT >= e.attackHitDelay) {
        e.attackFired = true;
        this.performEnemyAttack(e);
      }
      const animName = e.def.attackAnim;
      const animDur = e.def.attackFrames / e.def.attackFps;
      if (e.stateT >= Math.max(animDur, e.attackHitDelay + 0.08) + 0.04) {
        e.state = "chase";
        e.stateT = 0;
        e.attackKind = null;
      }
      return;
    }

    // ---- chase ----
    e.stateT += dt;
    if (los) {
      e.lostSightT = 0;
      e.lastSeenX = p.x;
      e.lastSeenY = p.y;
    } else {
      e.lostSightT += dt;
    }
    const targetX = los ? p.x : e.lastSeenX;
    const targetY = los ? p.y : e.lastSeenY;

    // Decide attacks.
    const melee = e.def.melee;
    const ranged = e.def.ranged;
    if (melee && dist <= melee.range && los) {
      this.startEnemyAttack(e, "melee");
      return;
    }
    if (ranged && los && e.cooldown <= 0 && dist <= ranged.range && dist > 30) {
      this.startEnemyAttack(e, "cast");
      return;
    }

    // Move.
    if (ranged && los && dist < ranged.keepDistance) {
      // Back away from the player while keeping facing.
      const ax = dist > 1 ? -dx / dist : 0;
      const ay = dist > 1 ? -dy / dist : 0;
      const res = moveCircle(this.level, e.x, e.y, e.def.radius, e.z, e.def.height, 20, ax * e.def.speed * 0.85 * dt, ay * e.def.speed * 0.85 * dt);
      const movedD = Math.hypot(res.x - e.x, res.y - e.y);
      e.x = res.x;
      e.y = res.y;
      e.angle = turnToward(e.angle, Math.atan2(dy, dx), 8 * dt);
      if (movedD > 0.001) e.animT += dt;
      this.snapEnemyFloor(e);
      return;
    }

    if (dist <= 34 && los) {
      // Already in melee reach while cooling down: hold position.
      e.angle = turnToward(e.angle, Math.atan2(dy, dx), 8 * dt);
      return;
    }
    const direct = los && dist < 420;
    if (direct) {
      // Direct approach, stopping short of the player for melee.
      const stopAt = melee ? Math.max(melee.range * 0.82, e.def.radius + PLAYER.radius + 4) : e.def.radius + PLAYER.radius + 26;
      if (dist <= stopAt) {
        e.angle = turnToward(e.angle, Math.atan2(dy, dx), 8 * dt);
        return;
      }
      const mx = (dx / dist) * e.def.speed * dt;
      const my = (dy / dist) * e.def.speed * dt;
      const res = moveCircle(this.level, e.x, e.y, e.def.radius, e.z, e.def.height, 20, mx, my);
      const movedD = Math.hypot(res.x - e.x, res.y - e.y);
      e.x = res.x;
      e.y = res.y;
      e.angle = turnToward(e.angle, Math.atan2(dy, dx), 9 * dt);
      if (movedD > e.def.speed * dt * 0.25) {
        e.animT += dt;
        e.stuckT = 0;
      } else {
        e.stuckT += dt;
      }
      this.snapEnemyFloor(e);
    } else {
      this.moveEnemyPath(e, targetX, targetY, e.def.speed, dt);
    }

    // Give up when the trail runs cold.
    if (!los && e.lostSightT > 3.5 && Math.hypot(targetX - e.x, targetY - e.y) < 40) {
      e.state = "idle";
      e.alerted = false;
      e.stateT = 0;
      e.path = null;
    }
  }

  private snapEnemyFloor(e: EnemyRuntime): void {
    const sid = this.level.sectorAtPoint(e.x, e.y);
    if (sid < 0) return;
    const f = this.level.sectors[sid]!.floorZ;
    if (f > e.z) e.z = f;
    else if (e.z - f <= 30) e.z = f;
  }

  private moveEnemyPath(e: EnemyRuntime, tx: number, ty: number, speed: number, dt: number): void {
    e.pathTimer -= dt;
    if (!e.path || e.pathTimer <= 0) {
      e.path = findPath(this.level, e.x, e.y, tx, ty, e.z, e.def.height, 20, 800);
      e.pathIdx = 0;
      e.pathTimer = 0.5 + this.rng.next() * 0.25;
    }
    let gx = tx;
    let gy = ty;
    if (e.path && e.path.length > 0) {
      let wp = e.path[Math.min(e.pathIdx, e.path.length - 1)]!;
      while (e.pathIdx < e.path.length - 1 && Math.hypot(wp.x - e.x, wp.y - e.y) < 16) {
        e.pathIdx++;
        wp = e.path[e.pathIdx]!;
      }
      gx = wp.x;
      gy = wp.y;
    }
    const dx = gx - e.x;
    const dy = gy - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 3) return;
    const mx = (dx / d) * speed * dt;
    const my = (dy / d) * speed * dt;
    const res = moveCircle(this.level, e.x, e.y, e.def.radius, e.z, e.def.height, 20, mx, my);
    const movedD = Math.hypot(res.x - e.x, res.y - e.y);
    e.x = res.x;
    e.y = res.y;
    e.angle = turnToward(e.angle, Math.atan2(dy, dx), 9 * dt);
    if (movedD > speed * dt * 0.25) {
      e.animT += dt;
      e.stuckT = 0;
    } else {
      e.stuckT += dt;
      if (e.stuckT > 0.5) {
        // Try recomputing the path next tick.
        e.pathTimer = 0;
        e.stuckT = 0;
        e.animT += dt;
      }
    }
    this.snapEnemyFloor(e);
  }

  private startEnemyAttack(e: EnemyRuntime, kind: AttackKind): void {
    e.state = "attack";
    e.stateT = 0;
    e.attackKind = kind;
    e.attackFired = false;
    e.path = null;
    if (kind === "melee") {
      e.attackHitDelay = e.def.melee!.hitDelay;
      const snd = e.def.melee!.sound ?? e.def.sounds.alert;
      this.sfx(snd, e.x, e.y, 0.8, e.kind === "spider" ? 1.1 : 0.95);
    } else if (kind === "cast") {
      e.attackHitDelay = e.def.ranged!.windup;
    } else if (kind === "slam") {
      e.attackHitDelay = 0.34;
      this.sfx("warden_roar", e.x, e.y, 0.6, 1.15);
    } else if (kind === "volley") {
      e.attackHitDelay = 0.22;
    } else if (kind === "summon") {
      e.attackHitDelay = 0.24;
    }
  }

  private performEnemyAttack(e: EnemyRuntime): void {
    const p = this.player;
    if (p.dead) return;
    const kind = e.attackKind;
    if (kind === "melee") {
      const m = e.def.melee!;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d <= m.range + 8 && hasLineOfSight(this.level, e.x, e.y, p.x, p.y, e.z + e.def.aimZ, p.z + this.eyeZ(), 1)) {
        this.damagePlayer(rollDamage(m.damageMin, m.damageMax, this.rng.next()), e.x, e.y);
      }
      e.cooldown = m.cooldown;
    } else if (kind === "cast") {
      const r = e.def.ranged!;
      const dmg = rollDamage(r.damageMin, r.damageMax, this.rng.next());
      this.spawnEnemyProjectile("darkbolt", e.x, e.y, e.z + e.def.aimZ, p.x + (this.rng.next() - 0.5) * 16, p.y + (this.rng.next() - 0.5) * 16, p.z + this.eyeZ() - 8, r.speed, r.spread, dmg, 0, 0, 4);
      this.sfx(r.sound ?? "cultist_cast", e.x, e.y, 0.9);
      e.cooldown = r.cooldown;
    } else if (kind === "slam") {
      const m = e.def.melee!;
      this.sfx("warden_slam", e.x, e.y, 1.0);
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d <= m.range + 6 && hasLineOfSight(this.level, e.x, e.y, p.x, p.y, e.z + e.def.aimZ, p.z + this.eyeZ(), 1)) {
        this.damagePlayer(rollDamage(m.damageMin, m.damageMax, this.rng.next()), e.x, e.y);
      }
      e.cooldown = [1.5, 1.3, 1.05][Math.min(2, e.bossPhase - 1)]!;
    } else if (kind === "volley") {
      const phase = Math.min(3, Math.max(1, e.bossPhase));
      const count = [3, 5, 7][phase - 1]!;
      const spread = [0.2, 0.17, 0.14][phase - 1]!;
      const speed = [300, 330, 360][phase - 1]!;
      const sx = e.x;
      const sy = e.y;
      const sz = e.z + e.def.aimZ;
      const tx = p.x;
      const ty = p.y;
      const tz = p.z + this.eyeZ() - 10;
      this.sfx("warden_cast", e.x, e.y, 1.0);
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * spread;
        const dmg = rollDamage(12, 18, this.rng.next());
        this.spawnEnemyProjectile("boss_fire", sx, sy, sz, tx, ty, tz, speed, 0, dmg, 46, 8, 4.5, off);
      }
    } else if (kind === "summon") {
      const phase = e.bossPhase >= 3 ? 3 : 2;
      const kinds: EnemyKind[] = phase === 3 ? ["skeleton", "ghoul"] : ["ghoul", "ghoul"];
      this.sfx("warden_roar", e.x, e.y, 0.85, 1.1);
      this.addMessage("The Warden calls the dead from the walls!", 3);
      let spawned = 0;
      for (let i = 0; i < kinds.length; i++) {
        const a = this.rng.next() * TAU;
        let ok = false;
        for (const rad of [96, 72, 120]) {
          const nx = e.x + Math.cos(a + i * 2.4) * rad;
          const ny = e.y + Math.sin(a + i * 2.4) * rad;
          const sid = this.level.sectorAtPoint(nx, ny);
          if (sid < 0) continue;
          const s = this.level.sectors[sid]!;
          if (s.ceilZ - Math.max(s.floorZ, e.z) < 56 || Math.abs(s.floorZ - e.z) > 24) continue;
          const res = moveCircle(this.level, e.x, e.y, 16, s.floorZ, 50, 24, nx - e.x, ny - e.y);
          const sid2 = this.level.sectorAtPoint(res.x, res.y);
          if (sid2 < 0) continue;
          const ne = this.spawnEnemy(kinds[i]!, res.x, res.y, this.level.sectors[sid2]!.floorZ, { alerted: true, fromMap: false });
          ne.cooldown = 0.6;
          spawned++;
          ok = true;
          break;
        }
        void ok;
      }
      if (spawned === 0) this.addMessage("No room for the dead to rise.", 2);
    }
  }

  private spawnEnemyProjectile(
    kind: "darkbolt" | "boss_fire",
    sx: number,
    sy: number,
    sz: number,
    tx: number,
    ty: number,
    tz: number,
    speed: number,
    spread: number,
    damage: number,
    splashRadius: number,
    splashDamage: number,
    life: number,
    extraYaw = 0,
  ): void {
    let dx = tx - sx;
    let dy = ty - sy;
    let dz = tz - sz;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;
    if (spread > 0) {
      const a = (this.rng.next() * 2 - 1) * spread;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const nx = dx * c - dy * s;
      const ny = dx * s + dy * c;
      dx = nx;
      dy = ny;
    }
    if (extraYaw !== 0) {
      const c = Math.cos(extraYaw);
      const s = Math.sin(extraYaw);
      const nx = dx * c - dy * s;
      const ny = dx * s + dy * c;
      dx = nx;
      dy = ny;
    }
    const isBoss = kind === "boss_fire";
    const w = isBoss ? 24 : 16;
    this.projectiles.push({
      id: this.nextId++,
      owner: "enemy",
      kind,
      x: sx + dx * 20,
      y: sy + dy * 20,
      z: sz + dz * 16,
      vx: dx * speed,
      vy: dy * speed,
      vz: dz * speed,
      radius: isBoss ? 11 : 7,
      damage,
      splashRadius,
      splashDamage,
      life,
      dead: false,
      animT: 0,
      light: 1.0,
      worldW: w,
      worldH: w,
    });
  }

  private updateBoss(e: EnemyRuntime, dt: number): void {
    if (e.state === "dead") return;
    if (e.state === "die") {
      e.stateT += dt;
      if (e.stateT >= e.def.dieFrames / e.def.dieFps + 0.05) {
        e.state = "dead";
        // Clear any leftover minions' alertness so combat music subsides.
        this.combatHeat = 0;
      }
      return;
    }
    const p = this.player;
    if (e.cooldown > 0) e.cooldown -= dt;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);
    const los = !p.dead && hasLineOfSight(this.level, e.x, e.y, p.x, p.y, e.z + e.def.aimZ, p.z + this.eyeZ(), 2);

    if (p.dead) {
      if (e.state === "attack") {
        e.state = "chase";
        e.stateT = 0;
        e.attackKind = null;
      }
      return;
    }

    if (e.state === "idle") {
      // Wakes when the player enters the arena or attacks from range.
      if (dist < 560 && (los || dist < 300)) this.wakeEnemy(e, true);
      return;
    }

    if (e.state === "pain") {
      e.stateT += dt;
      if (e.stateT >= e.def.painTime) {
        e.state = "chase";
        e.stateT = 0;
      }
      return;
    }

    if (e.state === "attack") {
      e.stateT += dt;
      e.angle = turnToward(e.angle, Math.atan2(dy, dx), 4 * dt);
      if (!e.attackFired && e.stateT >= e.attackHitDelay) {
        e.attackFired = true;
        this.performEnemyAttack(e);
      }
      const frames = e.attackKind === "slam" ? 4 : 3;
      const animDur = frames / 8;
      if (e.stateT >= Math.max(animDur, e.attackHitDelay + 0.1) + 0.05) {
        e.state = "chase";
        e.stateT = 0;
        e.attackKind = null;
      }
      return;
    }

    // ---- chase ----
    e.stateT += dt;
    if (los) {
      e.lostSightT = 0;
      e.lastSeenX = p.x;
      e.lastSeenY = p.y;
    } else {
      e.lostSightT += dt;
    }

    // Phase transitions by remaining health.
    const frac = e.hp / e.maxHp;
    const newPhase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (newPhase > e.bossPhase) {
      e.bossPhase = newPhase;
      e.volleyTimer = Math.min(e.volleyTimer, 1.1);
      e.summonTimer = Math.min(e.summonTimer, newPhase === 2 ? 4.5 : 6);
      e.cooldown = Math.min(e.cooldown, 0.5);
      this.combatHeat = Math.max(this.combatHeat, 6);
      this.sfx("warden_roar", e.x, e.y, 1.0, newPhase === 3 ? 0.85 : 0.95);
      this.addMessage(newPhase === 2 ? "The Warden's charred armour splits with fresh fire!" : "The Warden burns like a furnace! Stand clear of his volleys!", 3.4);
      for (let i = 0; i < 3; i++) {
        const a = this.rng.next() * TAU;
        this.fx.push({ kind: "ember_burst", x: e.x + Math.cos(a) * 30, y: e.y + Math.sin(a) * 30, z: e.z + 40 + i * 16, t: -i * 0.05, life: 4 / 14 + 0.05, w: 48, h: 48 });
      }
    }

    e.volleyTimer -= dt;
    e.summonTimer -= dt;
    const speed = [74, 90, 108][e.bossPhase - 1]!;

    if (e.cooldown <= 0 && dist <= e.def.melee!.range && los) {
      this.startEnemyAttack(e, "slam");
      return;
    }
    if (e.volleyTimer <= 0 && los && dist > 64) {
      e.volleyTimer = [6.2, 4.8, 3.5][e.bossPhase - 1]!;
      this.startEnemyAttack(e, "volley");
      return;
    }
    if (e.bossPhase >= 2 && e.summonTimer <= 0) {
      const minions = this.enemies.filter((m) => !m.def.boss && m.state !== "die" && m.state !== "dead").length;
      if (minions < 4) {
        e.summonTimer = [16, 13, 10][e.bossPhase - 1]!;
        this.startEnemyAttack(e, "summon");
        return;
      }
      e.summonTimer = 2;
    }

    // Move toward player.
    if (los && dist < 480) {
      const stopAt = Math.max(e.def.melee!.range * 0.85, e.def.radius + PLAYER.radius + 6);
      if (dist > stopAt) {
        const mx = (dx / dist) * speed * dt;
        const my = (dy / dist) * speed * dt;
        const res = moveCircle(this.level, e.x, e.y, e.def.radius, e.z, e.def.height, 20, mx, my);
        const movedD = Math.hypot(res.x - e.x, res.y - e.y);
        e.x = res.x;
        e.y = res.y;
        if (movedD > speed * dt * 0.25) e.animT += dt;
        this.snapEnemyFloor(e);
      }
      e.angle = turnToward(e.angle, Math.atan2(dy, dx), 4 * dt);
    } else {
      this.moveEnemyPath(e, e.lastSeenX, e.lastSeenY, speed, dt);
    }
  }

  private separateEnemies(): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      if (a.state === "die" || a.state === "dead") continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        if (b.state === "die" || b.state === "dead") continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.def.radius + b.def.radius;
        const d = Math.hypot(dx, dy);
        if (d >= minD || d < 0.0001) continue;
        const push = (minD - d) * 0.5;
        const ux = dx / d;
        const uy = dy / d;
        const aHeavy = a.def.boss;
        const bHeavy = b.def.boss;
        const wa = aHeavy ? 0.05 : bHeavy ? 0.95 : 0.5;
        const wb = 1 - wa;
        const ra = moveCircle(this.level, a.x, a.y, a.def.radius, a.z, a.def.height, 20, -ux * push * 2 * wa, -uy * push * 2 * wa);
        const rb = moveCircle(this.level, b.x, b.y, b.def.radius, b.z, b.def.height, 20, ux * push * 2 * wb, uy * push * 2 * wb);
        a.x = ra.x;
        a.y = ra.y;
        b.x = rb.x;
        b.y = rb.y;
      }
    }
  }

  // ---- projectiles -------------------------------------------------------

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      pr.animT += dt;
      pr.life -= dt;
      if (pr.life <= 0) {
        this.impactProjectile(pr, null, false, true);
        continue;
      }
      const vlen = Math.hypot(pr.vx, pr.vy, pr.vz);
      const stepLen = vlen * dt;
      const steps = Math.max(1, Math.ceil(stepLen / 10));
      const stepT = dt / steps;
      for (let s = 0; s < steps && !pr.dead; s++) {
        pr.x += pr.vx * stepT;
        pr.y += pr.vy * stepT;
        pr.z += pr.vz * stepT;
        const sid = this.level.sectorAtPoint(pr.x, pr.y);
        if (sid < 0) {
          this.impactProjectile(pr, null, false, true);
          break;
        }
        const sec = this.level.sectors[sid]!;
        if (pr.z < sec.floorZ + 2 || pr.z > sec.ceilZ - 2) {
          this.impactProjectile(pr, null, false, true);
          break;
        }
        if (pr.owner === "player") {
          for (const e of this.enemies) {
            if (e.state === "die" || e.state === "dead") continue;
            const d = Math.hypot(e.x - pr.x, e.y - pr.y);
            if (d > e.def.radius + pr.radius) continue;
            if (pr.z < e.z - 4 || pr.z > e.z + e.def.height + 4) continue;
            if (pr.kind === "arrow") {
              this.damageEnemy(e, pr.damage, pr.x, pr.y);
              this.impactProjectile(pr, e, false, false);
            } else {
              this.damageEnemy(e, pr.damage, pr.x, pr.y);
              this.impactProjectile(pr, e, false, false);
            }
            break;
          }
        } else if (!p.dead) {
          const d = Math.hypot(p.x - pr.x, p.y - pr.y);
          const height = this.playerHeight();
          if (d <= PLAYER.radius + pr.radius && pr.z >= p.z - 4 && pr.z <= p.z + height + 4) {
            this.damagePlayer(pr.damage, pr.x, pr.y);
            this.impactProjectile(pr, null, true, false);
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => !pr.dead);
  }

  private impactProjectile(pr: Projectile, directEnemy: EnemyRuntime | null, directPlayer: boolean, naturalExpiry: boolean): void {
    if (pr.dead) return;
    pr.dead = true;
    if (pr.kind === "arrow") {
      if (!naturalExpiry) {
        const snd = pr.owner === "player" ? (directEnemy ? "arrow_hit" : "arrow_wall") : "arrow_wall";
        this.sfx(snd, pr.x, pr.y, 0.8);
      }
      return;
    }
    if (pr.kind === "darkbolt") {
      // Small impact fizzle; no explosion.
      if (!naturalExpiry) this.sfx("spell_fail", pr.x, pr.y, 0.35, 1.4);
      return;
    }
    // Fireball / boss_fire explode.
    const size = pr.kind === "boss_fire" ? 64 : 72;
    this.fx.push({ kind: "ember_burst", x: pr.x, y: pr.y, z: pr.z, t: 0, life: 4 / 14 + 0.07, w: size, h: size });
    this.sfx("fire_explode", pr.x, pr.y, pr.kind === "boss_fire" ? 0.8 : 0.95, pr.kind === "boss_fire" ? 0.8 : 1.0);
    const r = pr.splashRadius;
    if (r > 0) {
      if (pr.owner === "player") {
        for (const e of this.enemies) {
          if (e === directEnemy || e.state === "die" || e.state === "dead") continue;
          const d = Math.hypot(e.x - pr.x, e.y - pr.y) - e.def.radius * 0.5;
          if (d >= r) continue;
          const dmg = splashFalloff(Math.max(0, d), r, pr.splashDamage);
          if (dmg > 0) this.damageEnemy(e, dmg, pr.x, pr.y);
        }
      } else if (!directPlayer && !this.player.dead) {
        const d = Math.hypot(this.player.x - pr.x, this.player.y - pr.y) - PLAYER.radius * 0.5;
        if (d < r) {
          const dmg = splashFalloff(Math.max(0, d), r, pr.splashDamage);
          if (dmg > 0) this.damagePlayer(dmg, pr.x, pr.y);
        }
      }
    }
  }

  // ---- rendering sprites ------------------------------------------------

  buildSprites(atlas: ArtAtlas, camX: number, camY: number): RenderSprite[] {
    const out: RenderSprite[] = [];
    const t = this.level.time;
    // World NPCs / patrols (static billboards placed by WorldRuntime).
    for (const npc of this.npcs) {
      const sheet = atlas.sprites.get(npc.sprite);
      if (!sheet) continue;
      out.push({ x: npc.x, y: npc.y, z: npc.z, sheet, col: 0, row: 0, light: npc.light ?? 0.9 });
    }
    // Enemies.
    for (const e of this.enemies) {
      const sheet = atlas.sprites.get(e.def.sprite);
      if (!sheet) continue;
      const { animName, animT } = this.enemyAnim(e);
      const anim = sheet.anims[animName] ?? sheet.anims.walk;
      const col = anim ? animFrame(anim, animT) : 0;
      const row = sheet.rows > 1 ? spriteRotationRow(e.angle, e.x, e.y, camX, camY) : 0;
      out.push({ x: e.x, y: e.y, z: e.z, sheet, col, row, light: e.def.light });
    }
    // Pickups.
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      const sheet = atlas.sprites.get(pk.kind);
      if (!sheet) continue;
      const bob = pk.float ? 2 + Math.sin(t * 2.2 + pk.id * 1.3) * 2 : 0;
      out.push({ x: pk.x, y: pk.y, z: pk.z + bob, sheet, col: 0, row: 0, light: 0.92 });
    }
    // Props.
    for (const pr of this.props) {
      const sheet = atlas.sprites.get(pr.kind);
      if (!sheet) continue;
      let col = 0;
      const anim = sheet.anims.burn;
      if (anim) col = animFrame(anim, t + (pr.x + pr.y) * 0.011);
      out.push({ x: pr.x, y: pr.y, z: pr.z, sheet, col, row: 0, light: pr.light });
    }
    // Projectiles.
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      const sheet = atlas.sprites.get(pr.kind);
      if (!sheet) continue;
      let col = 0;
      const anim = sheet.anims.burn;
      if (anim) col = animFrame(anim, pr.animT);
      out.push({ x: pr.x, y: pr.y, z: pr.z - pr.worldH / 2, sheet, col, row: 0, light: pr.light, worldW: pr.worldW, worldH: pr.worldH });
    }
    // FX.
    for (const f of this.fx) {
      const sheet = atlas.sprites.get(f.kind);
      if (!sheet) continue;
      const anim = f.kind === "ember_burst" ? sheet.anims.burst : sheet.anims.glow;
      const col = anim ? animFrame(anim, Math.max(0, f.t)) : 0;
      const z = f.kind === "heal_glow" ? f.z : f.z - f.h / 2;
      out.push({ x: f.x, y: f.y, z, sheet, col, row: 0, light: 1.0, worldW: f.w, worldH: f.h });
    }
    return out;
  }

  private enemyAnim(e: EnemyRuntime): { animName: string; animT: number } {
    switch (e.state) {
      case "idle":
      case "chase":
        return { animName: "walk", animT: e.animT };
      case "pain":
        return { animName: "pain", animT: 0 };
      case "attack":
        if (e.def.boss) return { animName: e.attackKind === "slam" ? "slam" : "cast", animT: e.stateT };
        return { animName: "attack", animT: e.stateT };
      case "die":
        return { animName: "die", animT: e.stateT };
      case "dead":
        return { animName: "die", animT: 999 };
    }
  }

  // ---- stats / save ------------------------------------------------------

  killsPercent(): number {
    return this.stats.totalEnemies > 0 ? Math.min(100, Math.round((this.stats.kills / this.stats.totalEnemies) * 100)) : 100;
  }

  itemsPercent(): number {
    return this.stats.totalItems > 0 ? Math.min(100, Math.round((this.stats.items / this.stats.totalItems) * 100)) : 100;
  }

  secretsPercent(): number {
    return this.stats.totalSecrets > 0 ? Math.min(100, Math.round((this.stats.secrets / this.stats.totalSecrets) * 100)) : 100;
  }

  summaryLine(): string {
    return `${this.level.map.title} - ${this.killsPercent()}% kills, ${this.itemsPercent()}% items, ${this.secretsPercent()}% secrets`;
  }

  serialize(savedAt = Date.now()): SaveData {
    const p = this.player;
    return {
      version: 1,
      mapName: this.level.map.name,
      savedAt,
      summary: this.summaryLine(),
      time: this.time,
      status: this.status,
      statusT: this.statusT,
      player: { ...p, keys: { ...p.keys }, weapons: [...p.weapons] },
      enemies: this.enemies.map((e) => {
        const { def: _def, ...rest } = e;
        void _def;
        return { ...rest, path: e.path ? e.path.map((w) => ({ ...w })) : null };
      }),
      pickupsTaken: this.pickups.map((pk) => pk.taken),
      sectors: this.level.sectors.map((s) => ({ floorZ: s.floorZ, ceilZ: s.ceilZ, doorState: s.doorState, doorTimer: s.doorTimer })),
      switchesUsed: this.level.switches.map((sw) => sw.used),
      secretFound: [...this.level.secretFound],
      movers: [...this.level.movers.entries()].map(([tag, mv]) => ({ tag, phase: mv.phase, waitT: mv.waitT })),
      bossActive: this.bossActive,
      bossDead: this.bossDead,
      combatHeat: this.combatHeat,
      stats: { ...this.stats },
      nextId: this.nextId,
      hintCooldown: this.hintCooldown,
    };
  }

  loadState(data: SaveData): boolean {
    if (!data || data.version !== 1 || data.mapName !== this.level.map.name) return false;
    const p = this.player;
    Object.assign(p, data.player);
    p.keys = { ...data.player.keys };
    p.weapons = [...data.player.weapons];
    this.time = data.time;
    this.status = data.status;
    this.statusT = data.statusT;
    this.bossActive = data.bossActive;
    this.bossDead = data.bossDead;
    this.combatHeat = data.combatHeat;
    this.stats = { ...data.stats };
    this.nextId = data.nextId;
    this.hintCooldown = data.hintCooldown ?? 0;
    this.level.time = 0;

    // Level dynamic state.
    const nSec = Math.min(data.sectors.length, this.level.sectors.length);
    for (let i = 0; i < nSec; i++) {
      const s = this.level.sectors[i]!;
      const d = data.sectors[i]!;
      s.floorZ = d.floorZ;
      s.ceilZ = d.ceilZ;
      s.doorState = d.doorState;
      s.doorTimer = d.doorTimer;
    }
    for (let i = 0; i < this.level.switches.length; i++) {
      const sw = this.level.switches[i]!;
      const used = data.switchesUsed[i] ?? false;
      sw.used = used;
      sw.wall.tex = used ? sw.altTex : sw.wall.def.tex;
    }
    for (let i = 0; i < this.level.secretFound.length; i++) this.level.secretFound[i] = data.secretFound[i] ?? false;
    for (const m of data.movers) {
      const mv = this.level.movers.get(m.tag);
      if (mv) {
        mv.phase = m.phase;
        mv.waitT = m.waitT;
      }
    }
    // Pickups.
    for (let i = 0; i < this.pickups.length && i < data.pickupsTaken.length; i++) this.pickups[i]!.taken = data.pickupsTaken[i]!;
    // Enemies (including summons).
    this.enemies = data.enemies.map((se) => ({ ...se, def: ENEMIES[se.kind], path: se.path ? se.path.map((w) => ({ ...w })) : null }));
    this.boss = this.enemies.find((e) => e.def.boss) ?? null;
    this.projectiles = [];
    this.fx = [];
    this.messages = [];
    this.sfxQueue = [];
    this.flash = null;
    this.banner = null;
    this.rng = createRng(`${data.mapName}:${data.savedAt}:${Math.round(data.time * 10)}`);
    this.musicRequest = this.computeMusic();
    return true;
  }
}
