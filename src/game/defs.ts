/** Gameplay data definitions: player constants, weapons/spells, enemies, damage helpers. DOM-free. */

export const PLAYER = {
  radius: 16,
  height: 56,
  crouchHeight: 38,
  eye: 41,
  crouchEye: 26,
  stepUp: 24,
  gravity: 560,
  jumpVel: 215,
  runSpeed: 290,
  walkSpeed: 165,
  crouchSpeed: 110,
  waterFactor: 0.62,
  accel: 18,
  airAccel: 4.5,
  friction: 14,
  maxHealth: 100,
  maxArmor: 100,
  maxMana: 100,
  maxArrows: 60,
  hurtArmorAbsorb: 0.4,
  pickupRadius: 26,
  useRange: 80,
  /** Half-height of the vertical view-plane used by the renderer; prefers 90 degree FOV. */
  fovF: 160,
  pitchLimit: 0.42,
  arrowTurnSpeed: 2.7,
  bobFreq: 9.5,
  bobAmp: 1.6,
} as const;

export type WeaponId = "sword" | "axe" | "bow" | "ember" | "heal";

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  descKey: WeaponId;
  uiSheet: string;
  animAttack: string;
  animIdle: string;
  /** Number of attack frames (columns 1..N of the UI sheet) and playback fps. */
  attackColCount: number;
  attackFps: number;
  /** Attack animation duration in seconds (derived from manifest anim fps/frames). */
  animSeconds: number;
  cooldown: number;
  /** Seconds from attack start until the strike/projectile/heal happens. */
  hitDelay: number;
  kind: "melee" | "projectile" | "self";
  damageMin: number;
  damageMax: number;
  /** Melee: reach in world units. */
  range?: number;
  /** Melee: half-angle in radians. */
  arc?: number;
  /** Melee: simultaneous targets (0 = all in arc). */
  maxTargets?: number;
  /** Melee: enemies in arc take splash. */
  cleave?: boolean;
  /** Projectile speed (units/sec). */
  projectileSpeed?: number;
  /** Splash radius and splash damage. */
  splashRadius?: number;
  splashDamage?: number;
  /** Ammo cost. */
  ammoCost?: number;
  /** Heal amount. */
  heal?: number;
  soundStart?: string;
  soundHit?: string;
  soundWall?: string;
}

/** Slot order matches keys 1..5 and HUD. */
export const WEAPONS: WeaponDef[] = [
  {
    id: "sword",
    name: "Iron Sword",
    shortName: "SWORD",
    descKey: "sword",
    uiSheet: "wpn_sword",
    animIdle: "idle",
    animAttack: "attack",
    attackColCount: 3,
    attackFps: 14,
    animSeconds: 3 / 14,
    cooldown: 0.42,
    hitDelay: 0.1,
    kind: "melee",
    damageMin: 13,
    damageMax: 21,
    range: 64,
    arc: 0.78,
    maxTargets: 2,
    soundStart: "sword_swing",
    soundHit: "sword_hit",
    soundWall: "sword_wall",
  },
  {
    id: "axe",
    name: "Bearded Axe",
    shortName: "AXE",
    descKey: "axe",
    uiSheet: "wpn_axe",
    animIdle: "idle",
    animAttack: "attack",
    attackColCount: 3,
    attackFps: 9,
    animSeconds: 3 / 9,
    cooldown: 0.74,
    hitDelay: 0.22,
    kind: "melee",
    damageMin: 27,
    damageMax: 43,
    range: 68,
    arc: 0.92,
    cleave: true,
    soundStart: "axe_swing",
    soundHit: "axe_hit",
    soundWall: "axe_wall",
  },
  {
    id: "bow",
    name: "Hunting Bow",
    shortName: "BOW",
    descKey: "bow",
    uiSheet: "wpn_bow",
    animIdle: "idle",
    animAttack: "attack",
    attackColCount: 2,
    attackFps: 10,
    animSeconds: 2 / 10,
    cooldown: 0.62,
    hitDelay: 0.14,
    kind: "projectile",
    damageMin: 18,
    damageMax: 28,
    projectileSpeed: 760,
    ammoCost: 1,
    soundStart: "bow_shoot",
    soundHit: "arrow_hit",
    soundWall: "arrow_wall",
  },
  {
    id: "ember",
    name: "Ember Bolt",
    shortName: "EMBER",
    descKey: "ember",
    uiSheet: "wpn_spell_fire",
    animIdle: "idle",
    animAttack: "attack",
    attackColCount: 2,
    attackFps: 12,
    animSeconds: 2 / 12,
    cooldown: 0.56,
    hitDelay: 0.11,
    kind: "projectile",
    damageMin: 24,
    damageMax: 34,
    projectileSpeed: 460,
    splashRadius: 62,
    splashDamage: 14,
    ammoCost: 8,
    soundStart: "fire_cast",
    soundHit: "fire_explode",
  },
  {
    id: "heal",
    name: "Healing Light",
    shortName: "HEAL",
    descKey: "heal",
    uiSheet: "wpn_spell_heal",
    animIdle: "idle",
    animAttack: "attack",
    attackColCount: 2,
    attackFps: 12,
    animSeconds: 2 / 12,
    cooldown: 0.95,
    hitDelay: 0.18,
    kind: "self",
    damageMin: 0,
    damageMax: 0,
    ammoCost: 20,
    heal: 28,
    soundStart: "heal_cast",
  },
];

/** Weapon unlocked at start (slot indices). */
export const STARTING_WEAPONS = [true, false, false, true, false];
export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w])) as Record<WeaponId, WeaponDef>;

// ---------------------------------------------------------------------------
// Enemies
// ---------------------------------------------------------------------------

export interface MeleeAttack {
  damageMin: number;
  damageMax: number;
  /** Reach measured from attacker centre to player centre. */
  range: number;
  cooldown: number;
  /** Seconds from attack start until damage is applied. */
  hitDelay: number;
  sound?: string;
}

export interface RangedAttack {
  damageMin: number;
  damageMax: number;
  /** Max firing distance. */
  range: number;
  cooldown: number;
  /** Seconds from cast start until the projectile spawns. */
  windup: number;
  speed: number;
  projectile: "darkbolt";
  spread: number;
  /** Preferred minimum distance (backs away if closer). */
  keepDistance: number;
  sound?: string;
}

export interface EnemyDef {
  kind: "ghoul" | "skeleton" | "spider" | "cultist" | "warden" | "bandit" | "bruiser" | "soldier" | "raider";
  name: string;
  sprite: string;
  hp: number;
  speed: number;
  radius: number;
  height: number;
  /** Height of the projectile target point above feet. */
  aimZ: number;
  light: number;
  /** Sight range for waking up / ranged attacks. */
  sightRange: number;
  /** Radius within which the enemy hears the player even without LOS. */
  hearRange: number;
  painChance: number;
  painTime: number;
  attackAnim: string;
  attackFrames: number;
  attackFps: number;
  dieFrames: number;
  dieFps: number;
  melee?: MeleeAttack;
  ranged?: RangedAttack;
  sounds: { alert: string; pain: string; die: string; attack?: string };
  boss?: boolean;
}

export const ENEMIES: Record<EnemyDef["kind"], EnemyDef> = {
  ghoul: {
    kind: "ghoul",
    name: "Ghoul",
    sprite: "ghoul",
    hp: 32,
    speed: 172,
    radius: 15,
    height: 50,
    aimZ: 30,
    light: 0.72,
    sightRange: 470,
    hearRange: 150,
    painChance: 0.55,
    painTime: 0.22,
    attackAnim: "attack",
    attackFrames: 3,
    attackFps: 12,
    dieFrames: 4,
    dieFps: 9,
    melee: { damageMin: 6, damageMax: 11, range: 54, cooldown: 1.0, hitDelay: 0.12, sound: "ghoul_alert" },
    sounds: { alert: "ghoul_alert", pain: "ghoul_pain", die: "ghoul_die" },
  },
  skeleton: {
    kind: "skeleton",
    name: "Skeleton Warrior",
    sprite: "skeleton",
    hp: 72,
    speed: 108,
    radius: 17,
    height: 56,
    aimZ: 34,
    light: 0.74,
    sightRange: 500,
    hearRange: 140,
    painChance: 0.3,
    painTime: 0.2,
    attackAnim: "attack",
    attackFrames: 3,
    attackFps: 10,
    dieFrames: 4,
    dieFps: 8,
    melee: { damageMin: 12, damageMax: 18, range: 60, cooldown: 1.25, hitDelay: 0.16, sound: "sword_swing" },
    sounds: { alert: "skeleton_alert", pain: "skeleton_pain", die: "skeleton_die" },
  },
  spider: {
    kind: "spider",
    name: "Crypt Spider",
    sprite: "spider",
    hp: 26,
    speed: 205,
    radius: 17,
    height: 30,
    aimZ: 16,
    light: 0.7,
    sightRange: 430,
    hearRange: 160,
    painChance: 0.6,
    painTime: 0.18,
    attackAnim: "attack",
    attackFrames: 3,
    attackFps: 14,
    dieFrames: 4,
    dieFps: 10,
    melee: { damageMin: 5, damageMax: 10, range: 52, cooldown: 0.72, hitDelay: 0.08, sound: "spider_hiss" },
    sounds: { alert: "spider_hiss", pain: "spider_hiss", die: "spider_die" },
  },
  cultist: {
    kind: "cultist",
    name: "Ash Cultist",
    sprite: "cultist",
    hp: 48,
    speed: 92,
    radius: 16,
    height: 56,
    aimZ: 36,
    light: 0.8,
    sightRange: 560,
    hearRange: 140,
    painChance: 0.45,
    painTime: 0.24,
    attackAnim: "attack",
    attackFrames: 3,
    attackFps: 9,
    dieFrames: 4,
    dieFps: 8,
    ranged: {
      damageMin: 10,
      damageMax: 15,
      range: 560,
      cooldown: 2.1,
      windup: 0.34,
      speed: 300,
      projectile: "darkbolt",
      spread: 0.035,
      keepDistance: 170,
      sound: "cultist_cast",
    },
    sounds: { alert: "cultist_alert", pain: "cultist_pain", die: "cultist_die" },
  },
  bandit: {
    kind: "bandit",
    name: "Mire Bandit",
    sprite: "bandit",
    hp: 40,
    speed: 170,
    radius: 15,
    height: 54,
    aimZ: 32,
    light: 0.78,
    sightRange: 470,
    hearRange: 150,
    painChance: 0.5,
    painTime: 0.22,
    attackAnim: "attack",
    attackFrames: 3,
    attackFps: 11,
    dieFrames: 4,
    dieFps: 9,
    melee: { damageMin: 6, damageMax: 11, range: 56, cooldown: 1.0, hitDelay: 0.14, sound: "sword_swing" },
    sounds: { alert: "bandit_alert", pain: "bandit_pain", die: "bandit_die" },
  },
  bruiser: {
    kind: "bruiser",
    name: "Mire Bruiser",
    sprite: "bruiser",
    hp: 95,
    speed: 128,
    radius: 18,
    height: 57,
    aimZ: 34,
    light: 0.8,
    sightRange: 480,
    hearRange: 140,
    painChance: 0.3,
    painTime: 0.2,
    attackAnim: "attack",
    attackFrames: 3,
    attackFps: 8,
    dieFrames: 4,
    dieFps: 8,
    melee: { damageMin: 14, damageMax: 22, range: 64, cooldown: 1.35, hitDelay: 0.22, sound: "axe_swing" },
    sounds: { alert: "bandit_alert", pain: "bandit_pain", die: "bandit_die" },
  },
  soldier: {
    kind: "soldier",
    name: "Garrison Soldier",
    sprite: "soldier",
    hp: 72,
    speed: 150,
    radius: 16,
    height: 55,
    aimZ: 34,
    light: 0.8,
    sightRange: 500,
    hearRange: 150,
    painChance: 0.35,
    painTime: 0.2,
    attackAnim: "attack",
    attackFrames: 3,
    attackFps: 10,
    dieFrames: 4,
    dieFps: 8,
    melee: { damageMin: 11, damageMax: 17, range: 60, cooldown: 1.15, hitDelay: 0.16, sound: "sword_swing" },
    sounds: { alert: "bandit_alert", pain: "bandit_pain", die: "bandit_die" },
  },
  raider: {
    kind: "raider",
    name: "Clan Raider",
    sprite: "raider",
    hp: 62,
    speed: 178,
    radius: 16,
    height: 56,
    aimZ: 33,
    light: 0.79,
    sightRange: 500,
    hearRange: 160,
    painChance: 0.45,
    painTime: 0.2,
    attackAnim: "attack",
    attackFrames: 3,
    attackFps: 12,
    dieFrames: 4,
    dieFps: 9,
    melee: { damageMin: 10, damageMax: 16, range: 60, cooldown: 1.0, hitDelay: 0.13, sound: "axe_swing" },
    sounds: { alert: "bandit_alert", pain: "bandit_pain", die: "bandit_die" },
  },
  warden: {
    kind: "warden",
    name: "The Ashen Warden",
    sprite: "warden",
    hp: 1100,
    speed: 74,
    radius: 28,
    height: 100,
    aimZ: 64,
    light: 0.85,
    sightRange: 900,
    hearRange: 300,
    painChance: 0.18,
    painTime: 0.16,
    attackAnim: "slam",
    attackFrames: 4,
    attackFps: 8,
    dieFrames: 5,
    dieFps: 6,
    melee: { damageMin: 22, damageMax: 32, range: 104, cooldown: 1.5, hitDelay: 0.34, sound: "warden_slam" },
    sounds: { alert: "warden_roar", pain: "warden_pain", die: "warden_die" },
    boss: true,
  },
};

// ---------------------------------------------------------------------------
// Damage helpers (DOM-free, testable)
// ---------------------------------------------------------------------------

/** Roll damage in [min, max] inclusive using a float r in [0,1). */
export function rollDamage(min: number, max: number, r: number): number {
  if (max <= min) return Math.round(min);
  const v = min + Math.floor(Math.max(0, Math.min(0.999999, r)) * (max - min + 1));
  return Math.max(min, Math.min(max, v));
}

/** Apply incoming damage to health/armor: armor absorbs a fraction while it lasts. */
export function applyArmor(health: number, armor: number, incoming: number): { health: number; armor: number; dealt: number } {
  const dmg = Math.max(0, Math.round(incoming));
  const absorbed = Math.min(armor, Math.floor(dmg * PLAYER.hurtArmorAbsorb));
  const toHealth = dmg - absorbed;
  return { health: Math.max(0, health - toHealth), armor: Math.max(0, armor - absorbed), dealt: dmg };
}

/** Splash damage falloff: full at centre, linear down to 25% at the edge, 0 outside. */
export function splashFalloff(dist: number, radius: number, base: number): number {
  if (dist >= radius) return 0;
  const t = dist / radius;
  const mult = 1 - 0.75 * t;
  return Math.max(1, Math.round(base * mult));
}

export interface PickupContext {
  health: number;
  maxHealth: number;
  armor: number;
  mana: number;
  maxMana: number;
  arrows: number;
  maxArrows: number;
  gold: number;
  keys: { gold: boolean; iron: boolean };
  weapons: boolean[];
}

export interface PickupOutcome {
  ctx: PickupContext;
  taken: boolean;
  message: string;
  sound: string;
  flash?: "gold" | "heal";
  selectSlot?: number;
}

/** Pure pickup rule (used by runtime and unit tests). `amount` comes from the map props. */
export function applyPickup(kind: string, amount: number, ctx: PickupContext): PickupOutcome {
  const c: PickupContext = { ...ctx, keys: { ...ctx.keys }, weapons: [...ctx.weapons] };
  const no = (message = ""): PickupOutcome => ({ ctx: c, taken: false, message, sound: "" });
  const yes = (message: string, sound: string, extra?: Partial<PickupOutcome>): PickupOutcome => ({
    ctx: c,
    taken: true,
    message,
    sound,
    ...extra,
  });
  switch (kind) {
    case "potion_health": {
      const amt = amount > 0 ? amount : 25;
      if (c.health >= c.maxHealth) return no();
      c.health = Math.min(c.maxHealth, c.health + amt);
      return yes(`Picked up a healing potion. +${amt} health.`, "pickup_health", { flash: "heal" });
    }
    case "mana_crystal": {
      const amt = amount > 0 ? amount : 30;
      if (c.mana >= c.maxMana) return no();
      c.mana = Math.min(c.maxMana, c.mana + amt);
      return yes(`Picked up a mana crystal. +${amt} mana.`, "pickup_mana");
    }
    case "arrows_bundle": {
      const amt = amount > 0 ? amount : 12;
      if (c.arrows >= c.maxArrows) return no("Your quiver is full.");
      c.arrows = Math.min(c.maxArrows, c.arrows + amt);
      return yes(`Picked up arrows. +${amt} arrows.`, "pickup_gold");
    }
    case "gold_pile": {
      const amt = amount > 0 ? amount : 10;
      c.gold += amt;
      return yes(`Picked up ${amt} gold.`, "pickup_gold", { flash: "gold" });
    }
    case "key_gold": {
      if (c.keys.gold) return no();
      c.keys.gold = true;
      return yes("Picked up the Gold Key.", "pickup_key", { flash: "gold" });
    }
    case "key_iron": {
      if (c.keys.iron) return no();
      c.keys.iron = true;
      return yes("Picked up the Iron Key.", "pickup_key", { flash: "gold" });
    }
    case "tome_heal": {
      if (c.weapons[4]) return no();
      c.weapons[4] = true;
      return yes("Learned Healing Light! Press 5 to cast it.", "pickup_tome", { flash: "heal", selectSlot: 4 });
    }
    case "armor_chain": {
      const amt = amount > 0 ? amount : 35;
      if (c.armor >= PLAYER.maxArmor) return no();
      c.armor = Math.min(PLAYER.maxArmor, c.armor + amt);
      return yes(`Picked up chain mail. +${amt} armor.`, "pickup_armor");
    }
    case "weapon_axe": {
      if (c.weapons[1]) return no();
      c.weapons[1] = true;
      return yes("Found the Bearded Axe! Press 2 to wield it.", "pickup_weapon", { selectSlot: 1 });
    }
    case "weapon_bow": {
      if (c.weapons[2]) return no();
      c.weapons[2] = true;
      c.arrows = Math.min(c.maxArrows, c.arrows + 10);
      return yes("Found the Hunting Bow! +10 arrows. Press 3 to use it.", "pickup_weapon", { selectSlot: 2 });
    }
    default:
      return no();
  }
}
