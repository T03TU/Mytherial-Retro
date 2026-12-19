import test from "node:test";
import assert from "node:assert/strict";
import { CELL_SIZE, SECTOR_WATER } from "../src/engine/map/types.ts";
import { hasLineOfSight, findPath, sectorAtPoint } from "../src/engine/map/grid.ts";
import { canOccupy, moveCircle, resolveCircle, sectorPassable } from "../src/game/physics.ts";
import { LevelRuntime } from "../src/game/level.ts";
import { PLAYER } from "../src/game/defs.ts";
import { cellCenter, loadMap } from "./helpers.ts";

function newLevel(): LevelRuntime {
  return new LevelRuntime(loadMap());
}

test("moveCircle slides along walls instead of tunnelling", () => {
  const level = newLevel();
  // Entry hall spans cells x=4..11; east wall face is at x = 12*64 = 768.
  const start = cellCenter(7, 37);
  const res = moveCircle(level, start.x, start.y, PLAYER.radius, 0, PLAYER.height, PLAYER.stepUp, 600, 0);
  assert.ok(res.hit, "should hit the east wall");
  assert.ok(res.x <= 768 - PLAYER.radius + 0.5, `x=${res.x} must stop before the wall`);
  assert.ok(Math.abs(res.y - start.y) < 0.01);

  // Diagonal push into the wall keeps the y component (sliding).
  const slide = moveCircle(level, 700, start.y, PLAYER.radius, 0, PLAYER.height, PLAYER.stepUp, 200, 64);
  assert.ok(slide.x <= 768 - PLAYER.radius + 0.5);
  assert.ok(slide.y > start.y + 50, `expected y slide, got ${slide.y - start.y}`);
});

test("resolveCircle pushes a body out of a solid cell", () => {
  const level = newLevel();
  // cell (12,37) is solid wall to the east of the entry hall.
  const wallX = 12 * CELL_SIZE + 10;
  const y = 37 * CELL_SIZE + 32;
  const res = resolveCircle(level, wallX, y, PLAYER.radius, 0, PLAYER.height, PLAYER.stepUp);
  assert.ok(res.hit);
  assert.ok(res.x <= 12 * CELL_SIZE - PLAYER.radius + 0.1, "pushed back out of the wall");
});

test("sectorPassable respects step-up height and headroom", () => {
  const world = {
    gridW: 2,
    gridH: 1,
    cells: Int16Array.from([0, 1]),
    sectors: [
      { floorZ: 0, ceilZ: 128 },
      { floorZ: 16, ceilZ: 128 },
    ],
  };
  assert.equal(sectorPassable(world, 1, 0, 56, 24), true, "16-unit rise is a step");
  assert.equal(sectorPassable(world, 1, 0, 56, 8), false, "16-unit rise is too high for stepUp 8");
  world.sectors[1]!.floorZ = 32;
  assert.equal(sectorPassable(world, 1, 0, 56, 24), false, "32-unit rise blocks");
  world.sectors[1]!.floorZ = 0;
  world.sectors[1]!.ceilZ = 40;
  assert.equal(sectorPassable(world, 1, 0, 56, 24), false, "low ceiling blocks the body");
  assert.equal(sectorPassable(world, -1, 0, 56, 24), false, "solid cell is never passable");
});

test("wading from the flooded cistern to the spider nest steps up 16 units", () => {
  const level = newLevel();
  const water = cellCenter(9, 14);
  const sid = sectorAtPoint(level, water.x, water.y);
  assert.ok((level.sectors[sid]!.flags & SECTOR_WATER) !== 0);
  assert.equal(level.sectors[sid]!.floorZ, -16);
  const res = moveCircle(level, water.x, water.y, PLAYER.radius, -16, PLAYER.height, PLAYER.stepUp, 0, -3.5 * CELL_SIZE);
  const endSid = sectorAtPoint(level, res.x, res.y);
  assert.ok(endSid >= 0);
  // The nest floor (0) is 16 above the water bed (-16), within stepUp.
  assert.equal(level.sectors[endSid]!.floorZ, 0);
  assert.ok(res.y < 12 * CELL_SIZE, "crossed into the nest above the water");
});

test("closed doors block movement and line of sight, open doors allow passage", () => {
  const level = newLevel();
  // Hub (7,29) -> wooden door (7,30) -> passage (7,31)
  const hub = cellCenter(7, 29);
  const doorSid = level.sectorAtPoint(cellCenter(7, 30).x, cellCenter(7, 30).y);
  assert.ok(level.sectors[doorSid]!.def.door, "cell (7,30) is a door");
  assert.equal(canOccupy(level, cellCenter(7, 30).x, cellCenter(7, 30).y, PLAYER.radius, 0, PLAYER.height, PLAYER.stepUp), false);
  const blocked = moveCircle(level, hub.x, hub.y, PLAYER.radius, 0, PLAYER.height, PLAYER.stepUp, 0, 3 * CELL_SIZE);
  assert.ok(blocked.hit);
  assert.ok(blocked.y < 30 * CELL_SIZE - PLAYER.radius + 0.5, "stopped in front of the closed door");
  assert.equal(hasLineOfSight(level, hub.x, hub.y, 480, (32 + 0.5) * CELL_SIZE, 40, 40, 2), false, "closed door blocks LOS");
  assert.equal(findPath(level, hub.x, hub.y, 480, (33 + 0.5) * CELL_SIZE, 0, 40, 20), null, "closed door blocks A*");

  const use = level.useDoor(doorSid, () => false);
  assert.deepEqual(use, { opened: true, locked: false });
  for (let i = 0; i < 60; i++) level.update(1 / 60, () => false);
  assert.equal(level.sectors[doorSid]!.doorState, "open");
  const through = moveCircle(level, hub.x, hub.y, PLAYER.radius, 0, PLAYER.height, PLAYER.stepUp, 0, 3 * CELL_SIZE);
  assert.ok(through.y > 32 * CELL_SIZE, "walked through the open door");
  assert.equal(hasLineOfSight(level, hub.x, hub.y, 480, (32 + 0.5) * CELL_SIZE, 40, 40, 2), true);
  assert.ok(findPath(level, hub.x, hub.y, 480, (33 + 0.5) * CELL_SIZE, 0, 40, 20) !== null);
});

test("gold and iron doors require their keys; secret door cannot be opened by hand", () => {
  const level = newLevel();
  const goldSid = level.sectorAtPoint(cellCenter(16, 21).x, cellCenter(16, 21).y);
  assert.equal(level.sectors[goldSid]!.def.door?.key, "gold");
  assert.deepEqual(level.useDoor(goldSid, () => false), { opened: false, locked: true, needKey: "gold" });
  assert.deepEqual(level.useDoor(goldSid, (k) => k === "gold"), { opened: true, locked: false });

  const ironSid = level.sectorAtPoint(cellCenter(31, 32).x, cellCenter(31, 32).y);
  assert.equal(level.sectors[ironSid]!.def.door?.key, "iron");
  assert.deepEqual(level.useDoor(ironSid, (k) => k === "gold"), { opened: false, locked: true, needKey: "iron" });
  assert.equal(level.useDoor(ironSid, (k) => k === "iron").opened, true);

  const secretSid = level.sectorAtPoint(cellCenter(22, 12).x, cellCenter(22, 12).y);
  const secret = level.sectors[secretSid]!;
  assert.equal(secret.def.door?.manual, false);
  assert.equal(level.useDoor(secretSid, () => true).notManual, true);
  assert.equal(level.useDoor(secretSid, () => true).opened, false);
});

test("library switch opens the secret door to the hidden study", () => {
  const level = newLevel();
  const sw1 = level.switches.find((s) => s.tag === 1)!;
  const res = level.useSwitch(sw1);
  assert.equal(res.triggered, true);
  assert.equal(res.kind, "door");
  const door = level.sectors.find((s) => s.def.door?.tex === "door_secret")!;
  assert.equal(door.doorState, "opening");
  for (let i = 0; i < 60; i++) level.update(1 / 60, () => false);
  assert.equal(door.doorState, "open");
  assert.equal(sw1.used, true);
  assert.equal(level.useSwitch(sw1).triggered, false, "secret switch latches");
  assert.equal(sw1.wall.tex, "switch_on");
});

test("lift switch runs a cyclic mover and resets when the lift returns", () => {
  const level = newLevel();
  const pad = level.sectors.find((s) => s.moveTag === 2)!;
  assert.equal(pad.floorZ, 48);
  const sw2 = level.switches.find((s) => s.tag === 2)!;
  const first = level.useSwitch(sw2);
  assert.equal(first.triggered, true);
  assert.equal(first.kind, "move");
  assert.equal(level.useSwitch(sw2).triggered, false, "cannot restart mid-move");
  assert.equal(sw2.wall.tex, "switch_on");

  // Move down 48 units at 75 u/s => 0.64s, wait 8s, back up 0.64s.
  const mv = level.movers.get(2)!;
  let guard = 0;
  while (mv.phase === "forward" && guard++ < 600) level.update(1 / 60, () => false);
  assert.equal(mv.phase, "wait");
  assert.equal(pad.floorZ, 0, "lift lowered to floor level");
  assert.ok(sw2.used === false, "cyclic lift switch is not latched");
  // Wait phase runs ~8s; the player can now walk onto the pad from the study (floor 0).
  guard = 0;
  while (mv.phase === "wait" && guard++ < 60 * 12) level.update(1 / 60, () => false);
  assert.equal(mv.phase, "back");
  level.update(1 / 60, () => false);
  assert.ok(pad.floorZ > 0 && pad.floorZ < 48, `lift rising after wait (floorZ=${pad.floorZ})`);
  guard = 0;
  while (mv.phase === "back" && guard++ < 600) level.update(1 / 60, () => false);
  assert.equal(mv.phase, "idle");
  assert.equal(pad.floorZ, 48, "lift returned to rest");
  assert.equal(sw2.used, false, "switch released for reuse");
  assert.equal(sw2.wall.tex, "switch_off");
  assert.equal(level.useSwitch(sw2).triggered, true, "lift can be called again");
});

test("pressure plate/blocked doors do not close on the player", () => {
  const level = newLevel();
  // Use the hub-prison door, stand in it while it is open, advance past auto-close time.
  const doorSid = level.sectorAtPoint(cellCenter(19, 25).x, cellCenter(19, 25).y);
  const door = level.sectors[doorSid]!;
  assert.ok(door.def.door);
  level.useDoor(doorSid, () => true);
  for (let i = 0; i < 60; i++) level.update(1 / 60, () => false);
  assert.equal(door.doorState, "open");
  // Nobody blocks -> closes after DOOR_AUTO_CLOSE seconds.
  for (let i = 0; i < 60 * 5; i++) level.update(1 / 60, () => false);
  assert.notEqual(door.doorState, "open");
  // Reopen and hold blocked forever.
  door.doorState = "closed";
  door.ceilZ = door.floorZ;
  level.useDoor(doorSid, () => true);
  for (let i = 0; i < 60; i++) level.update(1 / 60, () => false);
  for (let i = 0; i < 60 * 8; i++) level.update(1 / 60, (sid) => sid === doorSid);
  assert.equal(door.doorState, "open", "blocked door stays open");
});
