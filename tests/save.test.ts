import test from "node:test";
import assert from "node:assert/strict";
import { SaveStore, loadSettings, saveSettings, DEFAULT_SETTINGS } from "../src/engine/save/save.ts";
import type { Settings } from "../src/engine/save/save.ts";
import { createEmptyInput } from "../src/game/runtime.ts";
import { cellCenter, makeRuntime } from "./helpers.ts";

function installMockStorage(): Storage {
  const data = new Map<string, string>();
  const storage = {
    get length() {
      return data.size;
    },
    key(i: number) {
      return [...data.keys()][i] ?? null;
    },
    getItem(k: string) {
      return data.has(k) ? data.get(k)! : null;
    },
    setItem(k: string, v: string) {
      data.set(k, String(v));
    },
    removeItem(k: string) {
      data.delete(k);
    },
    clear() {
      data.clear();
    },
  };
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  return storage as unknown as Storage;
}

test("runtime serialize/loadState round-trips the full run state", () => {
  const rt = makeRuntime("save-test");
  const p = rt.player;
  // Pick up the entry health potion while injured.
  p.health = 50;
  const pot = cellCenter(9, 38.5);
  p.x = pot.x;
  const potY = (38.5 + 0.5) * 64;
  p.y = potY;
  p.z = 0;
  rt.update(1 / 60, createEmptyInput());
  assert.equal(p.health, 75, "picked up the entry potion");
  assert.equal(rt.stats.items, 1);

  // Open a door, use the secret switch, run the lift for a bit, unlock weapons/keys.
  const doorSid = rt.level.sectorAtPoint(cellCenter(12, 21).x, cellCenter(12, 21).y);
  rt.level.useDoor(doorSid, () => true);
  rt.level.useSwitch(rt.level.switches.find((s) => s.tag === 1)!);
  rt.level.useSwitch(rt.level.switches.find((s) => s.tag === 2)!);
  p.keys.iron = true;
  p.keys.gold = true;
  p.weapons[1] = true;
  p.weapons[2] = true;
  p.weapons[4] = true;
  p.arrows = 17;
  p.armor = 35;
  p.mana = 62;
  p.gold = 45;
  p.curWeapon = 3;
  p.faceMood = "idle";
  p.faceT = 0;
  p.pitch = 0.12;
  // Kill one enemy to check stats.
  const victim = rt.enemies[0]!;
  victim.hp = 0;
  victim.state = "dead";
  rt.stats.kills = 1;
  for (let i = 0; i < 45; i++) rt.update(1 / 60, createEmptyInput());
  assert.equal(rt.level.secretsFoundCount, 0, "no secret entered yet");

  const saved = rt.serialize(1700000000000);
  const json = JSON.stringify(saved);
  assert.ok(!json.includes('"def"'), "enemy runtime defs are not serialised");
  const parsed = JSON.parse(json);

  const fresh = makeRuntime("other-seed");
  assert.equal(fresh.loadState(parsed), true);
  const q = fresh.player;
  assert.equal(q.x, p.x);
  assert.equal(q.y, p.y);
  assert.equal(q.z, p.z);
  assert.equal(q.yaw, p.yaw);
  assert.equal(q.pitch, p.pitch);
  assert.equal(q.health, 75);
  assert.equal(q.armor, 35);
  assert.equal(q.mana, 62);
  assert.equal(q.arrows, 17);
  assert.equal(q.gold, 45);
  assert.deepEqual(q.keys, { gold: true, iron: true });
  assert.deepEqual(q.weapons, [true, true, true, true, true]);
  assert.equal(q.curWeapon, 3);
  assert.equal(fresh.time, rt.time);
  assert.equal(fresh.stats.kills, 1);
  assert.equal(fresh.stats.items, 1);
  assert.equal(fresh.stats.totalEnemies, rt.stats.totalEnemies);
  assert.equal(fresh.stats.totalItems, rt.stats.totalItems);
  assert.equal(fresh.stats.totalSecrets, 3);
  assert.equal(fresh.bossDead, false);
  assert.equal(fresh.requiresBossDead, true);
  assert.ok(fresh.boss && fresh.boss.kind === "warden");

  // Dynamic level state restored.
  assert.equal(fresh.level.sectors[doorSid]!.doorState, rt.level.sectors[doorSid]!.doorState);
  const secDoor = fresh.level.sectors.find((s) => s.def.door?.tex === "door_secret")!;
  assert.notEqual(secDoor.doorState, "closed", "secret door stays open across save/load");
  const sw1 = fresh.level.switches.find((s) => s.tag === 1)!;
  assert.equal(sw1.used, true);
  assert.equal(sw1.wall.tex, "switch_on");
  const mv2 = fresh.level.movers.get(2)!;
  const origMv2 = rt.level.movers.get(2)!;
  assert.equal(mv2.phase, origMv2.phase);
  assert.ok(Math.abs(fresh.level.sectors.find((s) => s.moveTag === 2)!.floorZ - rt.level.sectors.find((s) => s.moveTag === 2)!.floorZ) < 1e-6);
  assert.equal(fresh.pickups[0]!.taken, true, "picked potion stays taken");
  assert.equal(fresh.enemies.length, rt.enemies.length);
  assert.equal(fresh.enemies[0]!.state, "dead");

  // The loaded game keeps simulating without errors.
  for (let i = 0; i < 60; i++) fresh.update(1 / 60, createEmptyInput());
  assert.equal(fresh.status, "playing");
  const sum = fresh.summaryLine();
  assert.ok(sum.includes("The Ashen Crypt"));
  assert.ok(sum.includes("secrets"));
});

test("loadState rejects incompatible saves without corrupting state", () => {
  const rt = makeRuntime();
  const x0 = rt.player.x;
  assert.equal(rt.loadState(null as never), false);
  const data = rt.serialize(1);
  assert.equal(rt.loadState({ ...data, version: 99 }), false);
  assert.equal(rt.loadState({ ...data, mapName: "some_other_map" }), false);
  assert.equal(rt.player.x, x0);
});

test("SaveStore writes, reads, lists and removes slots", () => {
  installMockStorage();
  const store = new SaveStore();
  assert.equal(store.has("quick"), false);
  assert.equal(store.read("quick"), null);
  assert.equal(store.write("quick", { version: 1, savedAt: 50, summary: "Quick save" }), true);
  assert.equal(store.has("quick"), true);
  const read = store.read<{ summary: string }>("quick");
  assert.equal(read?.summary, "Quick save");
  store.write("slot2", { version: 1, savedAt: 90, summary: "Later" });
  const list = store.list();
  assert.equal(list.length, 2);
  assert.equal(list[0]!.slot, "slot2", "newest first");
  store.remove("quick");
  assert.equal(store.has("quick"), false);
  assert.equal(store.list().length, 1);
});

test("settings persist through defaults, save and load", () => {
  installMockStorage();
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
  const s: Settings = { mouseSensitivity: 0.24, sfxVolume: 0.5, musicVolume: 0.3, invertY: true, showFps: true, textContrast: false };
  saveSettings(s);
  assert.deepEqual(loadSettings(), s);
  // Partial/old settings merge with defaults.
  globalThis.localStorage.setItem("mytherial_retro_settings", JSON.stringify({ sfxVolume: 0.1 }));
  const merged = loadSettings();
  assert.equal(merged.sfxVolume, 0.1);
  assert.equal(merged.mouseSensitivity, DEFAULT_SETTINGS.mouseSensitivity);
});
