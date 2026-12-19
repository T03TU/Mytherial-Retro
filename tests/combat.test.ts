import test from "node:test";
import assert from "node:assert/strict";
import {
  PLAYER,
  STARTING_WEAPONS,
  WEAPONS,
  ENEMIES,
  WEAPON_BY_ID,
  rollDamage,
  applyArmor,
  splashFalloff,
  applyPickup,
} from "../src/game/defs.ts";
import type { PickupContext } from "../src/game/defs.ts";
import { createEmptyInput } from "../src/game/runtime.ts";
import type { GameRuntime } from "../src/game/runtime.ts";
import type { PlayerInput } from "../src/game/runtime.ts";
import { cellCenter, makeRuntime } from "./helpers.ts";

function pickupCtx(over: Partial<PickupContext> = {}): PickupContext {
  return {
    health: 100,
    maxHealth: PLAYER.maxHealth,
    armor: 0,
    mana: 100,
    maxMana: PLAYER.maxMana,
    arrows: 0,
    maxArrows: PLAYER.maxArrows,
    gold: 0,
    keys: { gold: false, iron: false },
    weapons: [...STARTING_WEAPONS],
    ...over,
  };
}

test("rollDamage stays within bounds for the whole r range", () => {
  for (const r of [-1, 0, 0.0001, 0.5, 0.999999, 1, 2]) {
    const v = rollDamage(13, 21, r);
    assert.ok(Number.isInteger(v));
    assert.ok(v >= 13 && v <= 21, `r=${r} gave ${v}`);
  }
  assert.equal(rollDamage(13, 21, 0), 13);
  assert.equal(rollDamage(13, 21, 0.999999), 21);
  assert.equal(rollDamage(10, 10, 0.4), 10);
  // Distribution covers every value between min and max.
  const seen = new Set<number>();
  for (let i = 0; i < 900; i++) seen.add(rollDamage(4, 8, i / 900));
  assert.deepEqual([...seen].sort((a, b) => a - b), [4, 5, 6, 7, 8]);
});

test("armor absorbs 40% of incoming damage until depleted", () => {
  const a = applyArmor(100, 50, 30);
  assert.equal(a.dealt, 30);
  assert.equal(a.armor, 38, "absorbed floor(30*0.4)=12");
  assert.equal(a.health, 82);
  assert.equal(a.health + a.armor - (100 + 50), -30);

  const b = applyArmor(60, 5, 20);
  assert.equal(b.armor, 0);
  assert.equal(b.health, 45, "only 5 armor points could absorb");

  const c = applyArmor(10, 0, 25);
  assert.equal(c.health, 0, "health never goes negative");
  assert.equal(c.dealt, 25);

  const d = applyArmor(100, 100, 0);
  assert.deepEqual(d, { health: 100, armor: 100, dealt: 0 });
});

test("splash damage falls off with distance", () => {
  assert.equal(splashFalloff(0, 60, 20), 20);
  assert.equal(splashFalloff(30, 60, 20), 13, "half radius: 20 * 0.625 = 12.5 -> 13");
  assert.equal(splashFalloff(60, 60, 20), 0);
  assert.equal(splashFalloff(61, 60, 20), 0);
  assert.ok(splashFalloff(59.9, 60, 20) >= 1, "edge still deals at least 1");
});

test("applyPickup handles every pickup kind with caps and unlocks", () => {
  // Health potion
  assert.equal(applyPickup("potion_health", 0, pickupCtx({ health: 100 })).taken, false);
  const pot = applyPickup("potion_health", 0, pickupCtx({ health: 50 }));
  assert.equal(pot.taken, true);
  assert.equal(pot.ctx.health, 75);
  assert.equal(pot.flash, "heal");
  assert.equal(applyPickup("potion_health", 0, pickupCtx({ health: 90 })).ctx.health, 100, "capped at max");
  // Mana crystal
  const mana = applyPickup("mana_crystal", 0, pickupCtx({ mana: 50 }));
  assert.equal(mana.taken, true);
  assert.equal(mana.ctx.mana, 80);
  assert.equal(applyPickup("mana_crystal", 0, pickupCtx({ mana: 100 })).taken, false);
  // Arrows
  const arr = applyPickup("arrows_bundle", 0, pickupCtx({ arrows: 5 }));
  assert.equal(arr.ctx.arrows, 17);
  assert.equal(applyPickup("arrows_bundle", 0, pickupCtx({ arrows: 55 })).ctx.arrows, 60);
  assert.equal(applyPickup("arrows_bundle", 0, pickupCtx({ arrows: 60 })).taken, false);
  // Gold
  const gold = applyPickup("gold_pile", 0, pickupCtx({ gold: 3 }));
  assert.equal(gold.ctx.gold, 13);
  assert.equal(gold.flash, "gold");
  assert.equal(applyPickup("gold_pile", 25, pickupCtx()).ctx.gold, 25);
  // Keys
  const kg = applyPickup("key_gold", 0, pickupCtx());
  assert.equal(kg.ctx.keys.gold, true);
  assert.equal(kg.taken, true);
  assert.equal(applyPickup("key_gold", 0, kg.ctx).taken, false, "duplicate key ignored");
  const ki = applyPickup("key_iron", 0, pickupCtx());
  assert.equal(ki.ctx.keys.iron, true);
  // Tome unlocks Healing Light (slot 4)
  const tome = applyPickup("tome_heal", 0, pickupCtx());
  assert.equal(tome.ctx.weapons[4], true);
  assert.equal(tome.selectSlot, 4);
  assert.equal(tome.sound, "pickup_tome");
  assert.equal(applyPickup("tome_heal", 0, tome.ctx).taken, false);
  // Chain armor
  const armor = applyPickup("armor_chain", 0, pickupCtx({ armor: 0 }));
  assert.equal(armor.ctx.armor, 35);
  assert.equal(applyPickup("armor_chain", 0, pickupCtx({ armor: 90 })).ctx.armor, 100);
  assert.equal(applyPickup("armor_chain", 0, pickupCtx({ armor: 100 })).taken, false);
  // Axe & bow unlock
  const axe = applyPickup("weapon_axe", 0, pickupCtx());
  assert.equal(axe.ctx.weapons[1], true);
  assert.equal(axe.selectSlot, 1);
  assert.equal(applyPickup("weapon_axe", 0, axe.ctx).taken, false);
  const bow = applyPickup("weapon_bow", 0, pickupCtx({ arrows: 0 }));
  assert.equal(bow.ctx.weapons[2], true);
  assert.equal(bow.ctx.arrows, 10, "bow comes with 10 arrows");
  assert.equal(bow.selectSlot, 2);
  assert.equal(applyPickup("weapon_bow", 0, bow.ctx).taken, false);
  assert.equal(applyPickup("not_a_pickup", 0, pickupCtx()).taken, false);
  // Purity: inputs are not mutated in place.
  const ctx0 = pickupCtx({ health: 50, weapons: [...STARTING_WEAPONS] });
  applyPickup("potion_health", 0, ctx0);
  assert.equal(ctx0.health, 50);
});

test("weapon and enemy definitions match the M1 design", () => {
  assert.deepEqual(
    WEAPONS.map((w) => w.id),
    ["sword", "axe", "bow", "ember", "heal"],
  );
  assert.deepEqual(STARTING_WEAPONS, [true, false, false, true, false]);
  assert.equal(WEAPON_BY_ID.bow.ammoCost, 1);
  assert.equal(WEAPON_BY_ID.ember.ammoCost, 8);
  assert.equal(WEAPON_BY_ID.heal.ammoCost, 20);
  assert.equal(WEAPON_BY_ID.axe.cleave, true);
  assert.equal(WEAPON_BY_ID.sword.maxTargets, 2);
  assert.ok(WEAPON_BY_ID.ember.splashRadius! > 0);
  assert.equal(ENEMIES.warden.boss, true);
  assert.ok(ENEMIES.cultist.ranged);
  assert.ok(ENEMIES.ghoul.melee && ENEMIES.skeleton.melee && ENEMIES.spider.melee);
});

// ---------------------------------------------------------------------------
// Runtime scenarios
// ---------------------------------------------------------------------------

function input(over: Partial<PlayerInput> = {}): PlayerInput {
  return { ...createEmptyInput(), ...over };
}

function clearEnemies(rt: GameRuntime): void {
  rt.enemies.length = 0;
  rt.boss = null;
  rt.projectiles.length = 0;
}

test("runtime: walk to the entry door, open it with Use, and walk into the hub", () => {
  const rt = makeRuntime();
  clearEnemies(rt);
  const p = rt.player;
  // Passage cell (7,32), facing north.
  const start = cellCenter(7, 32);
  p.x = start.x;
  p.y = start.y;
  p.z = 0;
  p.yaw = -Math.PI / 2;
  const doorSid = rt.level.sectorAtPoint(cellCenter(7, 30).x, cellCenter(7, 30).y);
  const door = rt.level.sectors[doorSid]!;
  assert.equal(door.doorState, "closed");

  // Walk forward into the closed door: blocked just south of the door cell.
  for (let i = 0; i < 90; i++) rt.update(1 / 60, input({ run: true, forward: true }));
  assert.ok(p.y > 30 * 64 + 16 - 1, `blocked by door at y=${p.y}`);
  assert.ok(p.y < 2005, "reached the door");
  assert.equal(p.health, 100);

  // Press use: opens the door.
  rt.update(1 / 60, input({ use: true }));
  assert.equal(door.doorState, "opening");
  assert.ok(rt.sfxQueue.some((s) => s.name === "door_open"));

  // Keep walking: the door finishes opening and the player enters the hub (row 29 ends at y=1920).
  for (let i = 0; i < 120; i++) rt.update(1 / 60, input({ run: true, forward: true }));
  assert.ok(p.y < 1920, `crossed the doorway into the hub, y=${p.y}`);
  assert.ok(p.y > 22 * 64, "still inside the hub");
});

test("runtime: gold door refuses without key and opens with the gold key", () => {
  const rt = makeRuntime();
  clearEnemies(rt);
  const p = rt.player;
  // Hub cell (16,22) center, facing north toward gold door (16,21).
  const c = cellCenter(16, 22);
  p.x = c.x;
  p.y = c.y;
  p.z = 0;
  p.yaw = -Math.PI / 2;
  for (let i = 0; i < 60; i++) rt.update(1 / 60, input({ forward: true }));
  const doorSid = rt.level.sectorAtPoint(cellCenter(16, 21).x, cellCenter(16, 21).y);
  const door = rt.level.sectors[doorSid]!;
  assert.equal(door.def.door?.key, "gold");
  rt.update(1 / 60, input({ use: true }));
  assert.equal(door.doorState, "closed");
  assert.equal(p.keys.gold, false);
  assert.ok(rt.messages.some((m) => m.text.includes("gold key")), "locked message mentions gold key");
  assert.ok(rt.sfxQueue.some((s) => s.name === "door_locked"));

  p.keys.gold = true;
  rt.update(1 / 60, input({ use: true }));
  assert.notEqual(door.doorState, "closed");
  for (let i = 0; i < 120; i++) rt.update(1 / 60, input({}));
  assert.equal(door.doorState, "open");
});

test("runtime: sword strike kills a ghoul in front of the player", () => {
  const rt = makeRuntime("sword-test");
  const ghoul = rt.enemies.find((e) => e.kind === "ghoul")!;
  clearEnemies(rt);
  const p = rt.player;
  const c = cellCenter(7, 37);
  p.x = c.x;
  p.y = c.y;
  p.z = 0;
  p.yaw = -Math.PI / 2; // facing north
  ghoul.x = c.x;
  ghoul.y = c.y - 48;
  ghoul.z = 0;
  ghoul.hp = 8;
  ghoul.angle = Math.PI / 2;
  ghoul.state = "idle";
  ghoul.alerted = false;
  rt.enemies.push(ghoul);
  const sndStart = rt.sfxQueue.length;
  // Hold attack through the first hit delay (0.1s = 6 ticks).
  for (let i = 0; i < 8; i++) rt.update(1 / 60, input({ attack: true }));
  assert.equal(ghoul.hp, 0, "ghoul took lethal damage");
  const state: string = ghoul.state;
  assert.ok(state === "die" || state === "dead");
  assert.equal(rt.stats.kills, 1);
  assert.ok(rt.sfxQueue.slice(sndStart).some((s) => s.name === "sword_swing"));
  assert.ok(rt.sfxQueue.slice(sndStart).some((s) => s.name === "sword_hit"));
  // Corpse finishes its death animation and stays dead.
  for (let i = 0; i < 60; i++) rt.update(1 / 60, input({}));
  assert.equal(ghoul.state, "dead");
});

test("runtime: bow needs arrows; ember spends mana; healing light restores health", () => {
  const rt = makeRuntime("spells-test");
  clearEnemies(rt);
  const p = rt.player;

  // Bow is locked at start.
  rt.update(1 / 60, input({ slot: 2 }));
  assert.equal(p.curWeapon, 0, "locked bow cannot be selected");

  // Unlock bow with no arrows -> attack refuses.
  p.weapons[2] = true;
  p.arrows = 0;
  rt.update(1 / 60, input({ slot: 2 }));
  assert.equal(p.curWeapon, 2);
  // Wait out the weapon-raise delay (0.14s) before the attack registers.
  for (let i = 0; i < 10; i++) rt.update(1 / 60, input({}));
  rt.update(1 / 60, input({ attack: true }));
  assert.equal(p.arrows, 0);
  assert.equal(rt.projectiles.length, 0);
  assert.ok(rt.messages.some((m) => m.text.includes("Out of arrows")));

  // Give arrows -> the refusal cooldown expires, then shooting consumes one arrow.
  p.arrows = 3;
  p.attackTimer = 0;
  for (let i = 0; i < 30; i++) rt.update(1 / 60, input({ attack: i === 0 }));
  assert.ok(p.arrows < 3, "arrow consumed");
  assert.ok(rt.projectiles.some((pr) => pr.kind === "arrow" && pr.owner === "player"), "arrow projectile released");

  // Ember spends 8 mana and spawns a fireball.
  rt.projectiles.length = 0;
  p.curWeapon = 0;
  p.attackTimer = 0;
  p.mana = 100;
  rt.update(1 / 60, input({ slot: 3 }));
  assert.equal(p.curWeapon, 3);
  for (let i = 0; i < 10; i++) rt.update(1 / 60, input({}));
  rt.update(1 / 60, input({ attack: true }));
  assert.equal(p.mana, 92, "ember costs 8 mana");
  for (let i = 0; i < 8; i++) rt.update(1 / 60, input({}));
  assert.ok(rt.projectiles.some((pr) => pr.kind === "fireball" && pr.owner === "player"), "fireball released after hit delay");

  // Healing Light: unlock, injure, cast.
  rt.projectiles.length = 0;
  p.weapons[4] = true;
  p.curWeapon = 0;
  p.attackTimer = 0;
  p.health = 40;
  p.mana = 100;
  rt.update(1 / 60, input({ slot: 4 }));
  assert.equal(p.curWeapon, 4);
  for (let i = 0; i < 10; i++) rt.update(1 / 60, input({}));
  rt.update(1 / 60, input({ attack: true }));
  assert.equal(p.mana, 80, "heal costs 20 mana");
  for (let i = 0; i < 12; i++) rt.update(1 / 60, input({}));
  assert.equal(p.health, 68, "heal restores 28 health after 0.18s");
});

test("runtime: exit stays sealed until the Warden is dead", () => {
  const rt = makeRuntime();
  clearEnemies(rt);
  rt.requiresBossDead = true;
  rt.bossDead = false;
  const p = rt.player;
  const c = cellCenter(38, 1); // exit sector
  p.x = c.x;
  p.y = c.y;
  p.z = 0;
  rt.update(1 / 60, input({}));
  assert.equal(rt.status, "playing", "exit refused while the Warden lives");
  assert.ok(rt.messages.some((m) => m.text.includes("Warden")));
  rt.bossDead = true;
  rt.update(1 / 60, input({}));
  assert.equal(rt.status, "complete", "exit triggers once the Warden is dead");
  assert.equal(rt.stats.timeSeconds >= 0, true);
});

test("runtime: player death sets dead status and stops actions", () => {
  const rt = makeRuntime();
  clearEnemies(rt);
  rt.damagePlayer(500);
  assert.equal(rt.status, "dead");
  assert.equal(rt.player.dead, true);
  assert.equal(rt.player.health, 0);
  assert.equal(rt.player.faceMood, "dead");
  const x = rt.player.x;
  for (let i = 0; i < 30; i++) rt.update(1 / 60, input({ forward: true, attack: true }));
  assert.equal(rt.player.x, x, "dead player cannot move");
  assert.ok(rt.statusT > 0.4);
});

// ---------------------------------------------------------------------------
// Line-of-sight driven enemy behaviour (regression for swapped z/x/y args)
// ---------------------------------------------------------------------------

test("runtime: ghoul wakes on sight beyond hearing range and lands melee hits", () => {
  const rt = makeRuntime("los-melee");
  const ghoul = rt.enemies.find((e) => e.kind === "ghoul")!;
  clearEnemies(rt);
  const p = rt.player;
  p.x = cellCenter(8, 26).x; // open hub floor, cells x=5..18 are clear
  p.y = cellCenter(8, 26).y;
  p.z = 0;
  p.vx = p.vy = 0;
  p.yaw = 0;
  p.health = 100;
  p.armor = 0;
  // 192 units away: past ghoul hear range (150), inside sight range (470).
  ghoul.x = cellCenter(11, 26).x;
  ghoul.y = cellCenter(11, 26).y;
  ghoul.z = 0;
  ghoul.hp = 32;
  ghoul.state = "idle";
  ghoul.alerted = false;
  ghoul.angle = Math.PI;
  rt.enemies.push(ghoul);

  rt.update(1 / 60, input({}));
  assert.equal(ghoul.alerted, true, "ghoul woke by sight beyond hearing range");

  let attacked = false;
  for (let i = 0; i < 420; i++) {
    rt.update(1 / 60, input({}));
    if ((ghoul.state as string) === "attack") attacked = true;
    if (p.health < 100) break;
  }
  assert.ok(attacked, "ghoul reached melee range and started an attack");
  assert.ok(p.health < 100, `ghoul melee hurt the player (health ${p.health})`);
});

test("runtime: cultist wakes on sight and dark bolts hurt a stationary player", () => {
  const rt = makeRuntime("los-cast");
  const cultist = rt.enemies.find((e) => e.kind === "cultist")!;
  clearEnemies(rt);
  const p = rt.player;
  p.x = cellCenter(7, 26).x;
  p.y = cellCenter(7, 26).y;
  p.z = 0;
  p.vx = p.vy = 0;
  p.health = 100;
  p.armor = 0;
  cultist.x = cellCenter(12, 26).x; // 320 units away in the same open room
  cultist.y = cellCenter(12, 26).y;
  cultist.z = 0;
  cultist.hp = 48;
  cultist.state = "idle";
  cultist.alerted = false;
  rt.enemies.push(cultist);

  rt.update(1 / 60, input({}));
  assert.equal(cultist.alerted, true, "cultist woke by sight at 320 units");

  let sawBolt = false;
  for (let i = 0; i < 720; i++) {
    rt.update(1 / 60, input({}));
    if (rt.projectiles.some((pr) => pr.kind === "darkbolt" && pr.owner === "enemy")) sawBolt = true;
    if (sawBolt && p.health < 100) break;
  }
  assert.ok(sawBolt, "cultist cast at least one dark bolt");
  assert.ok(p.health < 100, `dark bolt damaged the player (health ${p.health})`);
});

test("runtime: Warden wakes on sight, fires volleys, slams and summons in phase 2", () => {
  const rt = makeRuntime("boss-loS");
  const boss = rt.boss!;
  const p = rt.player;
  for (const e of rt.enemies) {
    if (e !== boss) {
      e.state = "dead";
      e.alerted = false;
    }
  }
  // Stand in the arena entrance corridor, 384 units south of the Warden's throne.
  p.x = 2464;
  p.y = 800;
  p.z = 0;
  p.vx = p.vy = 0;
  p.yaw = -Math.PI / 2;
  p.health = 100;
  p.armor = 100;
  rt.update(1 / 60, input({}));
  assert.equal(rt.bossActive, true, "Warden woke via line of sight");
  assert.equal(boss.state, "chase");

  // Phase 1 volley: 3 boss_fire bolts in flight at once.
  let maxVolley = 0;
  for (let i = 0; i < 180 && maxVolley < 3; i++) {
    rt.update(1 / 60, input({}));
    maxVolley = Math.max(maxVolley, rt.projectiles.filter((pr) => pr.kind === "boss_fire" && pr.owner === "enemy").length);
  }
  assert.equal(maxVolley, 3, "phase 1 volley released three fire bolts");

  // Slam: stand in melee range so the Warden swings his blade.
  p.x = boss.x;
  p.y = boss.y + 80;
  p.vx = p.vy = 0;
  const before = p.health + p.armor;
  let sawSlam = false;
  for (let i = 0; i < 90; i++) {
    rt.update(1 / 60, input({}));
    if ((boss.state as string) === "attack" && boss.attackKind === "slam") sawSlam = true;
  }
  assert.ok(sawSlam, "Warden started a slam in melee range");
  assert.ok(p.health + p.armor < before - 10, "slam hurt the player");

  // Cross the 66% health threshold: phase 2 opens with a message and summons ghouls.
  // Stay inside the arena (rows 3..10) so the summons rise on clean flagstone, not in the ember zone.
  p.x = 2464;
  p.y = 660;
  p.z = 0;
  p.vx = p.vy = 0;
  p.health = 100;
  p.armor = 100;
  boss.hp = Math.floor(boss.maxHp * 0.6);
  rt.update(1 / 60, input({}));
  assert.equal(boss.bossPhase, 2, "phase 2 triggered below 66% health");
  assert.ok(rt.messages.some((m) => m.text.includes("charred armour splits")), "phase 2 message shown");
  let summoned = 0;
  for (let i = 0; i < 600 && summoned < 2; i++) {
    rt.update(1 / 60, input({}));
    p.health = 100;
    p.armor = 100;
    summoned = rt.enemies.filter((e) => !e.fromMap && e.state !== "die" && e.state !== "dead").length;
  }
  assert.equal(summoned, 2, "phase 2 summoned two ghouls");
  assert.ok(rt.enemies.some((e) => !e.fromMap && e.kind === "ghoul"), "summons are ghouls");
  assert.ok(rt.messages.some((m) => m.text.includes("calls the dead")), "summon message shown");
});

