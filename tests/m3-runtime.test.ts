import test from "node:test";
import assert from "node:assert/strict";
import { loadMap, loadText, loadWorldContent } from "./helpers.ts";
import { WorldRuntime } from "../src/game/world-runtime.ts";
import { createEmptyInput } from "../src/game/runtime.ts";
import { SECTOR_WATER } from "../src/engine/map/types.ts";
import type { MapDef } from "../src/engine/map/types.ts";
import type { PlayerInput } from "../src/game/runtime.ts";

const content = loadWorldContent();
const text = loadText();
const maps: Record<string, MapDef> = {};
for (const m of content.maps.maps) maps[m.id] = loadMap(m.id);

function makeWorld(seed = "m3-rt"): WorldRuntime {
  return new WorldRuntime(content, maps, text, undefined, seed);
}

function newSoldier(seed = "m3-rt"): WorldRuntime {
  const wr = makeWorld(seed);
  wr.newCharacter({
    name: "Aveline",
    origin: "west",
    background: "soldier",
    appearance: { gender: "woman", face: "sharp", hair: "braided", skin: "russet", build: "sturdy" },
  });
  return wr;
}

function forwardInput(): PlayerInput {
  const inp = createEmptyInput();
  inp.forward = true;
  return inp;
}

test("deep water blocks wading until swim or boat is unlocked", () => {
  const mire = maps["mire"]!;
  const deepSid = mire.cells[18 * mire.gridW + 4]!;
  const deepSec = mire.sectors[deepSid]!;
  assert.ok((deepSec.flags & SECTOR_WATER) !== 0, "mire (4,18) is a water sector");
  assert.ok(deepSec.floorZ <= -32, "mire (4,18) is deep water");

  const wr = newSoldier("deep-water");
  wr.travel("mire");
  assert.equal(wr.currentMapId, "mire");
  const rt = wr.runtime;
  assert.equal(rt.canSwim, false);
  assert.equal(rt.hasBoat, false);

  // Stand on marsh at (3,18) facing east toward deep water at (4,18).
  rt.placePlayerAt(3.5 * 64, 18.5 * 64, 0);
  const startX = rt.player.x;
  const fwd = forwardInput();
  for (let i = 0; i < 50; i++) wr.update(1 / 60, fwd);
  assert.ok(rt.player.x > startX + 8, "player walked toward the water");
  assert.ok(rt.player.x < 4 * 64, `deep water blocked the player (x=${rt.player.x.toFixed(1)})`);
  assert.ok(
    rt.messages.some((m) => /too deep to wade/i.test(m.text)),
    "the deep-water hint was shown",
  );

  // Swim lessons unlock wading/swimming across the deep pocket.
  wr.sim.state.character.travel.push("swim");
  wr.refreshFromSim();
  assert.equal(wr.runtime.canSwim, true);
  const rt2 = wr.runtime;
  rt2.placePlayerAt(3.5 * 64, 18.5 * 64, 0);
  for (let i = 0; i < 70; i++) wr.update(1 / 60, fwd);
  assert.ok(rt2.player.x > 4 * 64 + 20, `swimmer crossed into deep water (x=${rt2.player.x.toFixed(1)})`);

  // A boat bypasses the deep-water restriction too.
  const wrBoat = newSoldier("deep-boat");
  wrBoat.travel("mire");
  wrBoat.sim.state.character.travel.push("boat");
  wrBoat.refreshFromSim();
  assert.equal(wrBoat.runtime.hasBoat, true);
  const rtB = wrBoat.runtime;
  rtB.placePlayerAt(3.5 * 64, 18.5 * 64, 0);
  for (let i = 0; i < 70; i++) wrBoat.update(1 / 60, fwd);
  assert.ok(rtB.player.x > 4 * 64 + 20, "boater crossed into deep water");
});

test("an active mount speeds up on-foot runtime movement", () => {
  const walker = newSoldier("mount-walk");
  const rider = newSoldier("mount-ride");
  for (const wr of [walker, rider]) {
    wr.travel("mire");
    // Open marsh row 24, walking east from cell (4,24).
    wr.runtime.placePlayerAt(4.5 * 64, 24.5 * 64, 0);
  }
  rider.sim.state.character.mounts.push("field_horse");
  rider.sim.state.character.activeMount = "field_horse";
  rider.refreshFromSim();
  assert.equal(rider.runtime.mountSpeedMul, 1.4);
  assert.equal(walker.runtime.mountSpeedMul, 1);

  const fwd = forwardInput();
  const wx0 = walker.runtime.player.x;
  const rx0 = rider.runtime.player.x;
  for (let i = 0; i < 45; i++) {
    walker.update(1 / 60, fwd);
    rider.update(1 / 60, fwd);
  }
  const walked = walker.runtime.player.x - wx0;
  const rode = rider.runtime.player.x - rx0;
  assert.ok(walked > 50, `walker moved ${walked.toFixed(1)}px`);
  assert.ok(rode > walked * 1.25, `rider (${rode.toFixed(1)}px) outdistanced walker (${walked.toFixed(1)}px)`);
});

test("ladders are focusable and climbing places the player at the linked spawn", () => {
  const wr = newSoldier("ladder");
  wr.travel("marvona");
  assert.equal(wr.currentMapId, "marvona");
  const rt = wr.runtime;
  assert.equal(rt.ladders.length, 1, "marvona has one ladder");
  const ladder = rt.ladders[0]!;
  assert.equal(ladder.spawn, "ladder_perch");
  const sp = rt.findSpawnPoint("ladder_perch");
  assert.ok(sp, "ladder_perch spawn exists");

  // Stand just south of the ladder, facing north toward it.
  rt.placePlayerAt(ladder.x, ladder.y + 34, -Math.PI / 2);
  wr.updateFocus();
  assert.equal(wr.focus?.kind, "ladder");
  assert.equal(wr.focus?.id, "ladder_perch");

  const inp = createEmptyInput();
  inp.use = true;
  wr.update(1 / 60, inp);
  assert.ok(Math.hypot(rt.player.x - sp!.x, rt.player.y - sp!.y) < 1, "player moved onto the perch");
  assert.ok(rt.messages.some((m) => /climb the ladder/i.test(m.text)));
});

test("a recruited companion follows the player, strikes nearby foes and leaves on dismissal", () => {
  const wr = newSoldier("companion");
  // Recruit Elric (present on Greyford at game start).
  const rec = wr.sim.recruitCompanion("elric");
  assert.equal(rec.ok, true, rec.reason);
  wr.refreshFromSim();
  const rt = wr.runtime;
  const bb = rt.npcs.find((n) => n.id === "companion:elric");
  assert.ok(bb, "companion billboard appears on the runtime");
  assert.ok(bb!.sprite.length > 0);

  // Follow for half a second and confirm the follower moves toward its trailing offset.
  const start = { x: bb!.x, y: bb!.y };
  const empty = createEmptyInput();
  for (let i = 0; i < 30; i++) wr.update(1 / 60, empty);
  const after = rt.npcs.find((n) => n.id === "companion:elric")!;
  const p = rt.player;
  const tx = p.x - Math.cos(p.yaw) * 46 - Math.sin(p.yaw) * 28;
  const ty = p.y - Math.sin(p.yaw) * 46 + Math.cos(p.yaw) * 28;
  const d0 = Math.hypot(tx - start.x, ty - start.y);
  const d1 = Math.hypot(tx - after.x, ty - after.y);
  assert.ok(d1 <= d0, `follower closed on its formation spot (${d0.toFixed(1)} -> ${d1.toFixed(1)})`);

  // Place a hostile within the companion's strike radius and tick one frame.
  const ex = after.x + 30;
  const ey = after.y;
  const enemy = rt.spawnEnemyAt("bandit", ex, ey, { alerted: true });
  const hpBefore = enemy.hp;
  wr.update(1 / 60, empty);
  const hpAfter = rt.enemies.find((e) => e.id === enemy.id)?.hp ?? 0;
  assert.equal(hpAfter, hpBefore - 8, "companion assist deals 8 damage");
  // Strike has a 1.1s cooldown: the next frame does not hit again.
  wr.update(1 / 60, empty);
  assert.equal(rt.enemies.find((e) => e.id === enemy.id)?.hp ?? 0, hpAfter, "assist respects its cooldown");

  // Dismissing removes the billboard.
  wr.sim.dismissCompanion("elric");
  wr.refreshFromSim();
  assert.equal(wr.runtime.npcs.some((n) => n.id.startsWith("companion:")), false);
});

test("a recruited companion re-appears beside the player after travelling", () => {
  const wr = newSoldier("companion-travel");
  assert.equal(wr.sim.recruitCompanion("elric").ok, true);
  wr.refreshFromSim();
  assert.ok(wr.runtime.npcs.some((n) => n.id === "companion:elric"));
  wr.travel("stonebridge");
  wr.update(1 / 60, createEmptyInput());
  const bb = wr.runtime.npcs.find((n) => n.id === "companion:elric");
  assert.ok(bb, "companion billboard rebuilt on the new map");
  assert.ok(Math.hypot(bb!.x - wr.runtime.player.x, bb!.y - wr.runtime.player.y) < 90);
});

test("travel unlocks from sim interactables mirror into the live runtime", () => {
  const wr = newSoldier("travel-mirror");
  wr.sim.travelTo("stonebridge");
  assert.ok(wr.sim.useInteract("swim_lessons"), "swim_lessons interact fires");
  assert.equal(wr.sim.hasTravelMode("swim"), true);
  wr.refreshFromSim();
  assert.equal(wr.runtime.canSwim, true);

  wr.sim.travelTo("marvona");
  assert.ok(wr.sim.useInteract("boat_rental"), "boat_rental interact fires");
  assert.equal(wr.sim.hasTravelMode("boat"), true);
  wr.refreshFromSim();
  assert.equal(wr.runtime.hasBoat, true);

  wr.sim.state.character.mounts.push("field_horse");
  wr.sim.state.character.activeMount = "field_horse";
  wr.refreshFromSim();
  assert.equal(wr.runtime.mountSpeedMul, 1.4);
});
