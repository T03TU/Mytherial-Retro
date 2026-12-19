import test from "node:test";
import assert from "node:assert/strict";
import { loadMap, loadText, loadWorldContent } from "./helpers.ts";
import { WorldRuntime } from "../src/game/world-runtime.ts";
import { createEmptyInput } from "../src/game/runtime.ts";
import { resolveOutcome } from "../src/sim/scenario.ts";
import { outdoorMood } from "../src/sim/clock.ts";
import type { MapDef } from "../src/engine/map/types.ts";
import type { SimEvent } from "../src/sim/events.ts";

const content = loadWorldContent();
const text = loadText();
const maps: Record<string, MapDef> = {};
for (const m of content.maps.maps) maps[m.id] = loadMap(m.id);

function makeWorld(seed = "wr-test"): WorldRuntime {
  return new WorldRuntime(content, maps, text, undefined, seed);
}

function newSoldier(seed = "wr-test"): WorldRuntime {
  const wr = makeWorld(seed);
  wr.newCharacter({
    name: "Aveline",
    origin: "west",
    background: "soldier",
    appearance: { gender: "woman", face: "sharp", hair: "braided", skin: "russet", build: "sturdy" },
  });
  return wr;
}

test("newCharacter spawns the player at Greyford's arrival point with kit mirrored", () => {
  const wr = newSoldier("spawn");
  assert.equal(wr.currentMapId, "greyford");
  const sp = wr.runtime.findSpawnPoint("arrival")!;
  assert.ok(sp, "greyford has an arrival spawn");
  assert.equal(wr.runtime.player.x, sp.x);
  assert.equal(wr.runtime.player.y, sp.y);
  assert.equal(wr.runtime.player.gold, 35);
  assert.equal(wr.runtime.player.arrows, 12);
  assert.equal(wr.runtime.player.armor, 40); // 2 sim armor -> 40 runtime armor
  const c = wr.sim.state.character;
  assert.equal(c.name, "Aveline");
  assert.equal(c.background, "soldier");
  assert.deepEqual(c.appearance, { gender: "woman", face: "sharp", hair: "braided", skin: "russet", build: "sturdy" });
  // Soldier kit: sword + bow, no axe/ember; healing always slotted.
  assert.deepEqual(wr.runtime.player.weapons, [true, false, true, false, true]);
  assert.deepEqual(wr.runtime.player.weapons, [true, false, true, false, true]);
  assert.equal(wr.runtime.player.weapons[4], true);
  assert.equal(wr.runtime.player.curWeapon, 0);
  assert.ok(wr.objectiveName.length > 0);
  assert.ok(wr.mapTitle.length > 0);
});

test("starting atmosphere follows the clock and weather", () => {
  const wr = newSoldier("atmo");
  // Starts at day 1, 08:00, clear.
  assert.equal(wr.runtime.level.mood, outdoorMood(wr.sim.state.clock));
  assert.equal(wr.runtime.level.sky, "sky_marches");
  assert.equal(wr.runtime.level.mood, "day");
  // Advance into the night: mood updates on the next tick.
  wr.sim.state.clock.minute = 23 * 60;
  wr.sim.state.clock.weather = "clear";
  wr.update(1 / 60, createEmptyInput());
  assert.equal(wr.runtime.level.mood, "night");
  wr.sim.state.clock.weather = "rain";
  wr.update(1 / 60, createEmptyInput());
  assert.equal(wr.runtime.level.mood, "rain");
});

test("world NPCs are placed on the map as billboards and focusable nearby", () => {
  const wr = newSoldier("npcs");
  assert.ok(wr.npcs.length > 0, "greyford has present NPCs at day start");
  assert.equal(wr.runtime.npcs.length, wr.npcs.length);
  const elric = wr.npcs.find((n) => n.npcId === "elric");
  assert.ok(elric, "elric is present on greyford");
  assert.equal(elric!.sprite, "npc_elric");

  // Stand next to Elric, face him, and check the focus + Use hook starts dialogue.
  const p = wr.runtime.player;
  const dx = elric!.x - p.x;
  const dy = elric!.y - p.y;
  const d = Math.hypot(dx, dy);
  const stand = 40;
  p.x = elric!.x - (dx / d) * stand;
  p.y = elric!.y - (dy / d) * stand;
  p.yaw = Math.atan2(dy, dx);
  wr.updateFocus();
  assert.equal(wr.focus?.kind, "npc");
  assert.equal(wr.focus?.id, "elric");

  const inp = createEmptyInput();
  inp.use = true;
  wr.update(1 / 60, inp);
  assert.ok(wr.dialogue, "dialogue session opened");
  assert.equal(wr.dialogue!.npcId, "elric");
  assert.ok(wr.dialogue!.choices.length > 0);
  wr.closeDialogue();
  assert.equal(wr.dialogue, null);
});

test("interact points are used via the Use hook and route events to the runtime", () => {
  const wr = newSoldier("interact");
  const board = wr.runtime.interactPoints.find((i) => i.id === "notice_board")!;
  assert.ok(board, "notice_board is placed on greyford");
  const p = wr.runtime.player;
  p.x = board.x;
  p.y = board.y + 46;
  p.yaw = -Math.PI / 2; // facing north (270 degrees)
  wr.updateFocus();
  assert.equal(wr.focus?.kind, "interact");
  assert.equal(wr.focus?.id, "notice_board");
  const inp = createEmptyInput();
  inp.use = true;
  wr.update(1 / 60, inp);
  assert.ok(wr.reading, "interact result opens a reading panel");
  assert.equal(wr.reading!.speaker, "Notice Board");
  assert.ok(wr.reading!.text.length > 20);
  // The reading timer decays over time.
  const t0 = wr.reading!.t;
  wr.update(0.5, createEmptyInput());
  assert.ok(wr.reading && wr.reading.t < t0);
});

test("skill-gated interact grants evidence and mirrors sim gold/items back to the player", () => {
  const wr = newSoldier("ledger");
  wr.sim.state.character.skills.levels.SKILL_SNEAK_INFILTRATION = 2;
  const res = wr.useInteract("supply_ledger")!;
  assert.equal(res.consumed, true);
  assert.ok(wr.sim.state.knowledge.evidence.EV_LEDGER_COPY);
  assert.ok(wr.sim.state.character.items.garrison_manifest);
  assert.ok(wr.runtime.messages.some((m) => /Evidence recorded/.test(m.text)));

  // Gold changes in the sim (dialogue reward) appear on the runtime player.
  const before = wr.runtime.player.gold;
  wr.sim.state.character.gold += 17;
  wr.refreshFromSim();
  assert.equal(wr.runtime.player.gold, before + 17);
  // ...and runtime pickup gold flows back into the sim character.
  wr.runtime.player.gold += 5;
  wr.update(1 / 60, createEmptyInput());
  assert.equal(wr.sim.state.character.gold, before + 22);
});

test("outcome events spawn persistent hostiles and patrols, and refresh NPC placement", () => {
  const wr = newSoldier("outcome");
  const events: SimEvent[] = [];
  const ok = resolveOutcome(wr.sim.view, "OUT_CHAOS_EXPLOITED", wr.sim.nowAbs(), events);
  assert.equal(ok, true);
  wr.processEvents(events);
  const rt = wr.runtime;
  const hostiles = rt.enemies.filter((e) => e.fromMap);
  assert.ok(hostiles.some((e) => e.kind === "raider"), "chaos spawns a raider in greyford");
  assert.ok(wr.npcs.some((n) => n.id.startsWith("patrol:")), "chaos adds patrol billboards");
  assert.equal(wr.wantedPoster !== null, true);
  assert.ok(wr.wantedPoster!.includes("MEDDLER"));
  // NPC changes from the outcome are reflected in placement: Jorin is gone.
  assert.equal(wr.npcs.some((n) => n.npcId === "jorin"), false);
  // Re-processing does not duplicate map hostiles.
  const count = rt.enemies.length;
  wr.processEvents([{ type: "npcState", npc: "mira", state: "hiding" }]);
  assert.equal(rt.enemies.length, count);
  // Map transition keeps the new map's outcome hostiles only.
  wr.travel("stonebridge");
  assert.ok(wr.runtime.enemies.every((e) => e.fromMap));
});

test("travel advances the clock, moves the player to the matching spawn and fires map triggers", () => {
  const wr = newSoldier("travel");
  const before = wr.sim.nowAbs();
  const events = wr.travel("stonebridge");
  assert.equal(wr.currentMapId, "stonebridge");
  assert.equal(wr.sim.state.currentMap, "stonebridge");
  assert.equal(wr.sim.nowAbs(), before + content.scenario.portalTravelMinutes);
  assert.ok(wr.sim.state.discoveredMaps.stonebridge);
  const sp = wr.runtime.findSpawnPoint("from_greyford")!;
  assert.ok(sp, "stonebridge has from_greyford spawn");
  assert.equal(wr.runtime.player.x, sp.x);
  assert.equal(wr.runtime.player.y, sp.y);
  assert.ok(events.some((e) => e.type === "message" && /Travelled/.test(e.text)));
  assert.ok(wr.runtime.messages.some((m) => /Travel|Road|Stonebridge/i.test(m.text)));
  // State carries across maps: gold + health kept.
  assert.equal(wr.runtime.player.gold, 35);
  // Travelling back lands on greyford's from_stonebridge spawn.
  wr.travel("greyford");
  assert.equal(wr.currentMapId, "greyford");
  const back = wr.runtime.findSpawnPoint("from_stonebridge")!;
  assert.equal(wr.runtime.player.x, back.x);
  assert.equal(wr.runtime.player.y, back.y);
});

test("combat events spawn encounter enemies; killing them records kills and the NPC's death", () => {
  const wr = newSoldier("combat");
  wr.processEvents([{ type: "combat", encounter: "cass_guard", npc: "cass" }]);
  const rt = wr.runtime;
  assert.equal(rt.enemies.length, 3);
  assert.deepEqual(rt.enemies.map((e) => e.kind).sort(), ["bandit", "bandit", "bruiser"]);
  assert.ok(rt.enemies.every((e) => e.alerted));
  for (const e of rt.enemies) rt.damageEnemy(e, 999, wr.runtime.player.x, wr.runtime.player.y);
  assert.equal(wr.sim.state.kills, 3);
  assert.equal(wr.sim.state.npcStates.npcs.cass!.state, "dead");
  assert.equal(wr.sim.state.knowledge.flags["killed:cass"], true);
  assert.equal(wr.npcs.some((n) => n.npcId === "cass"), false);
  assert.ok(rt.messages.some((m) => /Cass/.test(m.text)));
});

test("Ember Bolt unlocked by the Old Barrow appears on the runtime weapon wheel", () => {
  const wr = newSoldier("ember");
  assert.equal(wr.runtime.player.weapons[3], false);
  // Simulate the dialogue/interact spell effect.
  wr.sim.state.character.weapons.push("ember");
  wr.sim.state.character.spells.push("ember");
  wr.refreshFromSim();
  assert.equal(wr.runtime.player.weapons[3], true);
  const inp = createEmptyInput();
  inp.slot = 3;
  wr.runtime.update(1 / 60, inp);
  assert.equal(wr.runtime.player.curWeapon, 3);
});

test("merchant purchases and training in the sim mirror to the runtime player", () => {
  const wr = newSoldier("trade");
  wr.sim.state.character.gold = 200;
  wr.refreshFromSim();
  assert.equal(wr.runtime.player.gold, 200);
  const price = wr.sim.buyPrice("mira_inn", "bread")!;
  const buy = wr.sim.buyItem("mira_inn", "bread", 1);
  assert.equal(buy.ok, true);
  wr.refreshFromSim();
  assert.equal(wr.runtime.player.gold, 200 - price);
  assert.ok(wr.sim.state.character.items.bread);

  const offer = wr.sim.trainingOffers("elric")[0]!;
  const beforeLevel = wr.sim.state.character.skills.levels[offer.skill] ?? 0;
  const train = wr.sim.train("elric", offer.skill);
  assert.equal(train.ok, true);
  wr.refreshFromSim();
  assert.equal(wr.runtime.player.gold, 200 - price - offer.cost);
  assert.equal(wr.sim.state.character.skills.levels[offer.skill], beforeLevel + 1);
});

test("heal events restore runtime health", () => {
  const wr = newSoldier("heal");
  wr.runtime.damagePlayer(40);
  const hurt = wr.runtime.player.health;
  assert.ok(hurt < 100);
  wr.processEvents([{ type: "heal" }]);
  assert.ok(wr.runtime.player.health > hurt);
  assert.ok(wr.runtime.messages.some((m) => /mends/.test(m.text)));
});

test("world save/load round-trips the sim, map, player position and enemies", () => {
  const wr = newSoldier("save");
  wr.sim.state.knowledge.evidence.EV_AMBUSH_TRACKS = true;
  wr.sim.state.character.gold = 77;
  wr.refreshFromSim();
  wr.travel("stonebridge");
  wr.runtime.player.x += 13;
  wr.runtime.player.y -= 7;
  wr.runtime.placePlayerAt(wr.runtime.player.x, wr.runtime.player.y, 1.25);
  wr.processEvents([{ type: "combat", encounter: "jenny_ambush" }]);
  const saved = JSON.parse(JSON.stringify(wr.serializeWorld(123456))) as unknown;
  assert.ok(WorldRuntime.isWorldSave(saved));

  const loaded = WorldRuntime.loadWorld(content, maps, text, saved);
  assert.equal(loaded.currentMapId, "stonebridge");
  assert.equal(loaded.sim.state.character.name, "Aveline");
  assert.equal(loaded.sim.state.character.gold, 77);
  assert.ok(loaded.sim.state.knowledge.evidence.EV_AMBUSH_TRACKS);
  assert.equal(loaded.sim.state.clock.minute, wr.sim.state.clock.minute);
  assert.equal(loaded.runtime.player.x, wr.runtime.player.x);
  assert.equal(loaded.runtime.player.y, wr.runtime.player.y);
  assert.equal(loaded.runtime.player.gold, 77);
  assert.equal(loaded.runtime.enemies.length, 2);
  assert.ok(loaded.runtime.enemies.every((e) => e.kind === "bandit" || e.kind === "raider"));
  assert.equal(loaded.npcs.length, wr.npcs.length);
  // Loading a bogus payload fails loudly.
  assert.throws(() => WorldRuntime.loadWorld(content, maps, text, { version: 1 }));
});

test("restoring a saved world does not re-spawn outcome hostiles that are already in the runtime save", () => {
  const wr = newSoldier("save2");
  const events: SimEvent[] = [];
  resolveOutcome(wr.sim.view, "OUT_GARRISON_ORDER", wr.sim.nowAbs(), events);
  wr.processEvents(events);
  wr.travel("mire");
  const hostilesBefore = wr.runtime.enemies.filter((e) => e.fromMap).length;
  assert.ok(hostilesBefore >= 1, "mire has outcome hostiles");
  const saved = JSON.parse(JSON.stringify(wr.serializeWorld(999))) as unknown;
  const loaded = WorldRuntime.loadWorld(content, maps, text, saved);
  assert.equal(loaded.currentMapId, "mire");
  assert.equal(loaded.runtime.enemies.filter((e) => e.fromMap).length, hostilesBefore);
});
