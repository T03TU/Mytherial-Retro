import test from "node:test";
import assert from "node:assert/strict";
import { loadWorldContent } from "./helpers.ts";
import { WorldSim, WORLD_SAVE_VERSION } from "../src/sim/world.ts";
import { advanceClock, createClock, phaseAt, outdoorMood } from "../src/sim/clock.ts";
import { createRng } from "../src/engine/core/rng.ts";
import { resolveOutcome } from "../src/sim/scenario.ts";
import type { SimEvent } from "../src/sim/events.ts";

const content = loadWorldContent();

function makeSim(seed = "m2-test", background = "soldier", origin: import("../src/sim/content.ts").OriginId = "west"): WorldSim {
  const sim = new WorldSim(content, seed);
  sim.newCharacter({
    name: "Tester",
    origin,
    background,
    appearance: { gender: "unbound", face: "sharp", hair: "topknot", skin: "olive", build: "sturdy" },
  });
  return sim;
}

function choiceIndex(session: { choices: Array<{ text: string }> }, needle: string): number {
  const i = session.choices.findIndex((c) => c.text.includes(needle));
  assert.notEqual(i, -1, `choice "${needle}" is visible (got: ${session.choices.map((c) => c.text).join(" | ")})`);
  return i;
}

test("all six backgrounds create a valid kit, skills, weapons and lead", () => {
  for (const bg of content.chargen.backgrounds) {
    const sim = makeSim(`chargen-${bg.id}`, bg.id, bg.origin);
    const c = sim.state.character;
    assert.equal(c.created, true);
    assert.equal(c.background, bg.id);
    assert.equal(c.gold, bg.gold);
    assert.equal(c.armor, bg.armor);
    for (const id of bg.items) assert.ok((c.items[id] ?? 0) >= 1, `${bg.id} carries ${id}`);
    for (const w of bg.unlockWeapons) assert.ok(c.weapons.includes(w), `${bg.id} unlocks ${w}`);
    assert.ok(c.weapons.includes("heal"));
    for (const sk of bg.skills) assert.ok(c.skills.levels[sk] >= 1, `${bg.id} starts ${sk}`);
    assert.ok(c.lead.length > 10);
    assert.equal(sim.state.currentMap, content.maps.startMap);
  }
  assert.throws(() => makeSim("bad", "commoner", "north"), /does not belong/);
});

test("the clock and weather are deterministic for a seed", () => {
  const a = createClock(1, 480, "clear");
  const b = createClock(1, 480, "clear");
  const ea = advanceClock(a, 3000, createRng("clock-seed"));
  const eb = advanceClock(b, 3000, createRng("clock-seed"));
  assert.deepEqual(a, b);
  assert.deepEqual(ea, eb);
  assert.ok(a.day >= 3);
  assert.equal(phaseAt(360), "dawn");
  assert.equal(phaseAt(600), "day");
  assert.equal(phaseAt(1140), "evening");
  assert.equal(phaseAt(60), "night");
  assert.equal(outdoorMood({ day: 1, minute: 60, weather: "rain" }), "rain");
  assert.equal(outdoorMood({ day: 1, minute: 60, weather: "clear" }), "night");
});

test("NPC schedules resolve by phase and weather", () => {
  const sim = makeSim("schedule");
  sim.state.clock.weather = "clear";
  sim.state.clock.minute = 600;
  const day = sim.npcsHere("greyford");
  assert.equal(day.find((p) => p.npc.id === "elric")?.locationId, "market_square");
  assert.equal(day.find((p) => p.npc.id === "mira")?.locationId, "tavern_room");

  sim.state.clock.minute = 1300;
  const night = sim.npcsHere("greyford");
  assert.equal(night.find((p) => p.npc.id === "elric")?.locationId, "garrison_hall");

  sim.state.clock.minute = 600;
  sim.state.clock.weather = "snow";
  const snow = sim.npcsHere("greyford");
  assert.equal(snow.find((p) => p.npc.id === "elric")?.locationId, "garrison_hall");
  assert.equal(snow.find((p) => p.npc.id === "marta")?.locationId, "tavern_room");
});

test("dialogue is gated on what the player has actually learned", () => {
  const sim = makeSim("tamsin", "commoner");
  const first = sim.startDialogue("tamsin")!;
  assert.ok(first.session.text.includes("carved bird"));
  assert.ok(!first.session.choices.some((c) => c.text.includes("I believe you")));

  const witness = choiceIndex(first.session, "Tell me what you saw");
  sim.chooseDialogue(first.session, witness);
  assert.ok(sim.state.knowledge.evidence.EV_TAMSIN_TESTIMONY);
  assert.ok(sim.state.knowledge.flags.tamsin_testimony);

  const elric = sim.startDialogue("elric")!;
  assert.ok(!elric.session.choices.some((c) => c.text.includes("tracks at the wreck")));
  sim.state.knowledge.evidence.EV_AMBUSH_TRACKS = true;
  const elric2 = sim.startDialogue("elric")!;
  assert.ok(elric2.session.choices.some((c) => c.text.includes("tracks at the wreck")));
});

test("interactions are one-shot, skill-gated and grant evidence", () => {
  const sim = makeSim("interacts", "commoner");
  const tracks = sim.useInteract("ambush_tracks")!;
  assert.equal(tracks.consumed, true);
  assert.ok(sim.state.knowledge.evidence.EV_AMBUSH_TRACKS);
  const again = sim.useInteract("ambush_tracks")!;
  assert.equal(again.consumed, false);
  assert.match(again.text, /still point south/);

  // Supply ledger needs Sneak 2; a commoner starts without it.
  const locked = sim.useInteract("supply_ledger")!;
  assert.equal(locked.consumed, false);
  assert.match(locked.text, /iron box/);
  sim.state.character.skills.levels.SKILL_SNEAK_INFILTRATION = 2;
  const opened = sim.useInteract("supply_ledger")!;
  assert.equal(opened.consumed, true);
  assert.ok(sim.state.knowledge.evidence.EV_LEDGER_COPY);
  assert.ok(sim.state.character.items.garrison_manifest);
});

test("the Second Spark picks a variant from the evidence the player holds", () => {
  const sim = makeSim("spark-default", "commoner");
  const events: SimEvent[] = [];
  events.push(...sim.useInteract("ambush_tracks")!.events);
  events.push(...sim.useInteract("ambush_cargo")!.events);
  events.push(...sim.useInteract("garrison_orders")!.events);
  assert.equal(sim.state.scenario.beat, 2);
  assert.equal(sim.state.scenario.secondSpark, "spark_mire_raid");
  assert.ok(events.some((e) => e.type === "secondSpark"));
  assert.ok(sim.state.knowledge.evidence.EV_SECOND_RAID_SITE);

  const alt = makeSim("spark-clan", "commoner");
  const dlg = alt.startDialogue("tamsin")!;
  alt.chooseDialogue(dlg.session, choiceIndex(dlg.session, "Tell me what you saw"));
  alt.useInteract("ambush_tracks");
  alt.useInteract("garrison_orders");
  assert.equal(alt.state.scenario.secondSpark, "spark_clan_mob");
  assert.equal(content.scenario.secondSparks.spark_clan_mob!.siteLoc, "town_gatehouse");
});

test("all four resolutions plus default escalation apply persistent consequences", () => {
  const ids = ["OUT_GARRISON_ORDER", "OUT_CLAN_JUSTICE", "OUT_NEGOTIATED_TRUCE", "OUT_CHAOS_EXPLOITED"];
  const signatures = new Set<string>();
  for (const id of ids) {
    const sim = makeSim(`outcome-${id}`);
    const before = { ...sim.state.factions.standing };
    const events: SimEvent[] = [];
    assert.equal(resolveOutcome(sim.view, id, sim.nowAbs(), events), true);
    assert.equal(sim.state.scenario.outcome, id);
    assert.equal(sim.state.quests.Q_BROKEN_TRUCE!.status, "done");
    assert.ok(events.some((e) => e.type === "outcome"));
    const changed = Object.keys(before).some((f) => before[f as keyof typeof before] !== sim.state.factions.standing[f as keyof typeof before]);
    assert.ok(changed, `${id} changes faction standing`);
    const def = content.scenario.outcomes.find((o) => o.id === id)!;
    assert.ok(sim.state.scenario.tension !== 28, `${id} changes tension`);
    assert.equal(sim.state.scenario.priceShock >= 0, true);
    assert.equal(def.wantedPoster.length > 10, true);
    signatures.add(`${def.priceMult}|${def.tension}|${def.wantedPoster}`);
  }
  assert.equal(signatures.size, 4);
});

test("inaction escalates by deadline and marks the ending as defaulted", () => {
  const sim = makeSim("default-escalation");
  sim.state.scenario.deadlineAt = sim.nowAbs();
  const events = sim.advance(1);
  assert.equal(sim.state.scenario.outcome, "OUT_DEFAULT_ESCALATION");
  assert.ok(events.some((e) => e.type === "defaultEscalation"));
  assert.equal(sim.state.quests.Q_BROKEN_TRUCE!.status, "done");
});

test("the truce is reachable through dialogue when proof and trust are in place", () => {
  const sim = makeSim("truce", "soldier");
  for (const id of ["EV_AMBUSH_TRACKS", "EV_RED_SASH_LETTER", "EV_LEDGER_COPY", "EV_TAMSIN_TESTIMONY"]) {
    sim.state.knowledge.evidence[id] = true;
  }
  sim.state.knowledge.flags.hrold_agreed = true;

  const d = sim.startDialogue("elric")!;
  sim.chooseDialogue(d.session, choiceIndex(d.session, "We need to end this"));
  const truce = choiceIndex(d.session, "I can broker a truce");
  sim.chooseDialogue(d.session, truce);

  assert.equal(sim.state.scenario.outcome, "OUT_NEGOTIATED_TRUCE");
  assert.equal(sim.state.scenario.committed, "truce");
  assert.equal(sim.state.npcStates.npcs.cass!.state, "gone");
  assert.equal(sim.state.npcStates.npcs.jorin!.state, "alive");
  assert.equal(sim.state.npcStates.npcs.jorin!.scheduleOverride, "river_dock");
  assert.equal(sim.state.npcStates.npcs.hrold!.scheduleOverride, "camp_council");
});

test("economy prices react to tension, speech and stock depletes then restocks", () => {
  const sim = makeSim("economy", "merchant");
  sim.state.scenario.tension = 0;
  sim.state.scenario.priceShock = 0;
  const cheap = sim.buyPrice("mira_inn", "sweet_cakes")!;
  sim.state.scenario.tension = 100;
  sim.state.scenario.priceShock = 1;
  const dear = sim.buyPrice("mira_inn", "sweet_cakes")!;
  assert.ok(dear > cheap, `prices rise with tension (${cheap} -> ${dear})`);

  sim.state.scenario.tension = 0;
  sim.state.scenario.priceShock = 0;
  assert.equal(sim.stockOf("mira_inn", "sweet_cakes"), 4);
  const buy = sim.buyItem("mira_inn", "sweet_cakes", 1);
  assert.equal(buy.ok, true);
  assert.equal(sim.stockOf("mira_inn", "sweet_cakes"), 3);
  assert.equal(sim.buyItem("mira_inn", "sweet_cakes", 4).ok, false);
  assert.equal(sim.buyItem("mira_inn", "sweet_cakes", 3).ok, true);
  assert.equal(sim.stockOf("mira_inn", "sweet_cakes"), 0);

  sim.advance(1440);
  assert.equal(sim.stockOf("mira_inn", "sweet_cakes"), 4);

  const seller = makeSim("sell", "commoner");
  const gold = seller.state.character.gold;
  const sold = seller.sellItem("mira_inn", "bread", 1);
  assert.equal(sold.ok, true);
  assert.ok(seller.state.character.gold > gold);
  assert.equal(seller.state.character.items.bread, undefined);
});

test("training spends gold and raises a skill", () => {
  const sim = makeSim("training", "soldier");
  const offers = sim.trainingOffers("elric");
  assert.ok(offers.some((o) => o.skill === "SKILL_SWORD_SHIELD"));
  const res = sim.train("elric", "SKILL_SWORD_SHIELD");
  assert.equal(res.ok, true);
  assert.equal(sim.state.character.skills.levels.SKILL_SWORD_SHIELD, 2);
  assert.equal(sim.train("elric", "SKILL_SWORD_SHIELD").ok, false, "no gold left for a second lesson");
});

test("travel advances the clock, discovers maps and fires entry triggers", () => {
  const sim = makeSim("travel");
  const events = sim.travelTo("stonebridge");
  assert.equal(sim.state.currentMap, "stonebridge");
  assert.ok(sim.state.discoveredMaps.stonebridge);
  assert.equal(sim.state.clock.minute, 495);
  assert.ok(events.some((e) => e.type === "message" && e.text.includes("Stonebridge Hamlet")));
  const second = sim.travelTo("stonebridge");
  assert.deepEqual(second, []);
});

test("world save/load round-trips all M2 state", () => {
  const sim = makeSim("save-world", "hunter", "north");
  sim.state.character.gold = 77;
  sim.state.knowledge.evidence.EV_AMBUSH_TRACKS = true;
  sim.state.knowledge.flags.hrold_agreed = true;
  sim.state.npcStates.npcs.cass!.rel = 12;
  sim.state.scenario.tension = 44;
  sim.travelTo("frostmere");
  sim.buyItem("eiric_traps", "snare_traps", 1);

  const raw = JSON.parse(JSON.stringify(sim.serialize())) as Record<string, unknown>;
  assert.equal(raw.version, WORLD_SAVE_VERSION);
  const loaded = WorldSim.load(content, raw, "fallback");
  assert.equal(loaded.state.character.name, "Tester");
  assert.equal(loaded.state.character.background, "hunter");
  assert.equal(loaded.state.character.gold, sim.state.character.gold);
  assert.equal(loaded.state.currentMap, "frostmere");
  assert.deepEqual(loaded.state.clock, sim.state.clock);
  assert.equal(loaded.state.knowledge.evidence.EV_AMBUSH_TRACKS, true);
  assert.equal(loaded.state.knowledge.flags.hrold_agreed, true);
  assert.equal(loaded.state.npcStates.npcs.cass!.rel, 12);
  assert.equal(loaded.state.scenario.tension, 44);
  assert.deepEqual(loaded.state.character.skills, sim.state.character.skills);
  assert.throws(() => WorldSim.load(content, { version: 1 }, "x"), /Unsupported world save version/);
});
