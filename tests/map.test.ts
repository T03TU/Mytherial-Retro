import test from "node:test";
import assert from "node:assert/strict";
import { parseMapText } from "../src/engine/map/compiler.ts";
import { SECTOR_EXIT, SECTOR_SECRET, SECTOR_WATER } from "../src/engine/map/types.ts";
import { loadMap, readMapText } from "./helpers.ts";

test("ashen_crypt map compiles with the expected structure", () => {
  const map = loadMap();
  assert.equal(map.name, "ashen_crypt");
  assert.equal(map.title, "The Ashen Crypt");
  assert.equal(map.mood, "crypt");
  assert.ok(map.gridW >= 40 && map.gridH >= 36, "map should be a decent dungeon size");
  assert.equal(map.cells.length, map.gridW * map.gridH);
  assert.ok(map.sectors.length >= 40, `expected many sectors, got ${map.sectors.length}`);
  assert.ok(map.walls.length > 300);
  // Start cell is walkable and matches the entry hall.
  const startSector = map.cells[Math.floor(map.start.y / 64) * map.gridW + Math.floor(map.start.x / 64)]!;
  assert.ok(startSector >= 0, "player start must be in a sector");
  assert.ok(Math.abs(map.start.angle - (3 * Math.PI) / 2) < 1e-6, "player starts facing north");
});

test("ashen_crypt map has required doors, keys, movers, water, exit and 3 secrets", () => {
  const map = loadMap();
  const doors = map.sectors.filter((s) => s.door);
  const wood = doors.filter((d) => d.door!.tex === "door_wood" && !d.door!.key && d.door!.manual);
  const gold = doors.filter((d) => d.door!.tex === "door_gold" && d.door!.key === "gold");
  const iron = doors.filter((d) => d.door!.key === "iron");
  const secretDoors = doors.filter((d) => d.door!.tex === "door_secret" && !d.door!.manual);
  assert.ok(wood.length >= 4, "regular wooden doors");
  assert.equal(gold.length, 1, "one gold-key locked door");
  assert.equal(iron.length, 1, "one iron-key locked door");
  assert.equal(secretDoors.length, 1, "one switch-operated secret door");
  assert.equal(secretDoors[0]!.door!.tag, 1);

  const secrets = map.sectors.filter((s) => (s.flags & SECTOR_SECRET) !== 0);
  assert.equal(secrets.length, 3, "exactly 3 tracked secrets");
  // secret door is walk-in accessible and flagged as a secret too
  assert.ok(secrets.some((s) => s.door?.tex === "door_secret"));

  const water = map.sectors.filter((s) => (s.flags & SECTOR_WATER) !== 0);
  assert.ok(water.length >= 1, "flooded cistern water sectors");
  assert.ok(water.some((s) => s.floorZ === -16 && s.floorAnim === "water"));

  const exits = map.sectors.filter((s) => (s.flags & SECTOR_EXIT) !== 0);
  assert.equal(exits.length, 1);
  assert.equal(exits[0]!.floorZ, 0);

  // Movers: two floor lifts driven by switches 2 and 3.
  assert.equal(map.actions.get(2)?.kind, "move_floor");
  assert.equal(map.actions.get(3)?.kind, "move_floor");
  const a2 = map.actions.get(2)!;
  const a3 = map.actions.get(3)!;
  if (a2.kind === "move_floor" && a3.kind === "move_floor") {
    assert.equal(a2.delta, -48);
    assert.equal(a3.delta, -32);
    assert.equal(a2.once, false);
    assert.equal(a3.once, false);
  }
  const liftSectors = map.sectors.filter((s) => s.moveTag === 2 || s.moveTag === 3);
  assert.ok(liftSectors.length >= 2, "two lift pads exist");
  assert.ok(liftSectors.some((s) => s.moveTag === 2 && s.floorZ === 48 && s.cellW === 2 && s.cellH === 2));
  assert.ok(liftSectors.some((s) => s.moveTag === 3 && s.floorZ === 32 && s.cellW === 2 && s.cellH === 2));
  // Raised destinations: vault at 48, nest alcove at 32.
  const raised48 = map.sectors.filter((s) => s.floorZ === 48 && s.moveTag === 0);
  const raised32 = map.sectors.filter((s) => s.floorZ === 32 && s.moveTag === 0);
  assert.ok(raised48.length >= 1, "vault floor at 48");
  assert.ok(raised32.length >= 1, "raised nest alcove at 32");
});

test("ashen_crypt map has switches wired to actions", () => {
  const map = loadMap();
  assert.equal(map.switches.length, 3);
  const tags = map.switches.map((s) => s.tag).sort((a, b) => a - b);
  assert.deepEqual(tags, [1, 2, 3]);
  for (const sw of map.switches) {
    const wall = map.walls[sw.wallIndex]!;
    assert.equal(wall.neighbor, -1, "switches must be on solid walls");
    assert.ok(map.actions.has(sw.tag), `switch tag ${sw.tag} has an action`);
    assert.equal(wall.altTex, "switch_on");
  }
  const doorSwitch = map.switches.find((s) => s.tag === 1)!;
  assert.equal(map.actions.get(1)?.kind, "open_door");
  assert.ok(map.sectors.some((s) => s.door?.tag === 1), "switch 1 controls the secret door");
  void doorSwitch;
});

test("ashen_crypt contains all enemy kinds, required pickups and props", () => {
  const map = loadMap();
  const counts = new Map<string, number>();
  for (const t of map.things) counts.set(t.kind, (counts.get(t.kind) ?? 0) + 1);
  for (const kind of ["ghoul", "skeleton", "spider", "cultist", "warden"]) {
    assert.ok((counts.get(kind) ?? 0) >= 1, `enemy kind ${kind}`);
  }
  assert.equal(counts.get("warden"), 1, "exactly one boss");
  for (const kind of [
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
    "torch",
    "brazier",
    "barrel",
    "bones",
    "chest",
  ]) {
    assert.ok((counts.get(kind) ?? 0) >= 1, `pickup/prop kind ${kind}`);
  }
  assert.equal(counts.get("key_gold"), 1);
  assert.equal(counts.get("key_iron"), 1);
  assert.equal(counts.get("weapon_axe"), 1);
  assert.equal(counts.get("weapon_bow"), 1);
  assert.equal(counts.get("tome_heal"), 1);
  // The gold key is inside the raised vault, the iron key inside a prison cell, axe in the armory.
  const goldKey = map.things.find((t) => t.kind === "key_gold")!;
  assert.equal(goldKey.z, 48, "gold key sits on the raised vault floor");
  const ironKey = map.things.find((t) => t.kind === "key_iron")!;
  assert.ok(map.sectors[map.cells[ironKey.cellY * map.gridW + ironKey.cellX]!]!.floorTex === "floor_cobble");
  const warden = map.things.find((t) => t.kind === "warden")!;
  const wardenSector = map.sectors[map.cells[warden.cellY * map.gridW + warden.cellX]!]!;
  assert.ok(wardenSector.floorTex === "floor_blood" && wardenSector.ceilZ >= 160, "warden stands in the arena");
});

test("every placement in ashen_crypt sits on a walkable cell", () => {
  const map = loadMap();
  for (const t of map.things) {
    const sid = map.cells[t.cellY * map.gridW + t.cellX]!;
    assert.ok(sid >= 0, `${t.kind} at cell ${t.cellX},${t.cellY} must not be inside a wall`);
    assert.equal(t.z, map.sectors[sid]!.floorZ);
  }
});

test("ashen_crypt map text round-trips deterministically", () => {
  const a = parseMapText(readMapText());
  const b = parseMapText(readMapText());
  assert.equal(a.sectors.length, b.sectors.length);
  assert.equal(a.walls.length, b.walls.length);
  assert.equal(a.things.length, b.things.length);
});

test("compiler reports malformed maps with clear errors", () => {
  assert.throws(() => parseMapText("[map]\n####\n###\n", "bad"), /row width/);
  assert.throws(() => parseMapText("[legend]\n. = floor:floor_flag ceil:ceil_dark\n[map]\n?...\n", "bad2"), /unknown legend character/);
  assert.throws(
    () => parseMapText("[zones]\ndef = wall:wall_crypt\n[legend]\n. = floor:floor_flag ceil:ceil_dark zone:def\n[map]\n...\n", "bad3"),
    /no player_start/,
  );
});
