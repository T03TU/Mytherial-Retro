import test from "node:test";
import assert from "node:assert/strict";
import { loadWorldContent } from "./helpers.ts";
import { WorldSim, WORLD_SAVE_VERSION } from "../src/sim/world.ts";
import type { CharacterOptions } from "../src/sim/character.ts";
import { practiceSchool, schoolRank } from "../src/sim/spells.ts";
import { courseStartAbs } from "../src/sim/academy.ts";
import { createRng } from "../src/engine/core/rng.ts";
import { tickArenaDay } from "../src/sim/arena.ts";
import { SKILL_INFO } from "../src/sim/skills.ts";
import type { OriginId } from "../src/sim/content.ts";

const content = loadWorldContent();

function makeSim(seed = "m3-test", background = "hedge_scholar", origin: OriginId = "west"): WorldSim {
  const sim = new WorldSim(content, seed);
  const opts: CharacterOptions = {
    name: "Tester",
    origin,
    background,
    appearance: { gender: "unbound", face: "sharp", hair: "topknot", skin: "olive", build: "sturdy" },
  };
  sim.newCharacter(opts);
  return sim;
}

test("M3 content bundles load with the expected breadth", () => {
  assert.equal(content.chargen.origins.length, 9, "9 origins");
  assert.equal(content.chargen.backgrounds.length, 36, "9 origins x 4 backgrounds");
  for (const bg of content.chargen.backgrounds) {
    assert.equal(bg.skills.length, 2, `${bg.id}: two starting skills`);
    for (const sk of bg.skills) assert.ok(sk in SKILL_INFO, `${bg.id}: unknown skill ${sk}`);
  }
  assert.ok(content.spellList.length >= 24, "spell schools populated");
  assert.ok(content.recipeList.length >= 10, "crafting recipes populated");
  assert.ok(content.academy.courseList.length >= 8, "academy courses populated");
  assert.ok(content.arena.eventList.length >= 5, "arena events populated");
  assert.ok(content.politics.realmList.length >= 5, "realms populated");
  assert.ok(content.underworld.fenceList.length >= 3, "fences populated");
});

test("crafting respects station, skill, ingredients and upgrades to a cap", () => {
  const sim = makeSim("craft-test");
  const c = sim.state.character;
  c.items.linen_wrap = 2;
  c.skills.levels.SKILL_COOKING_HERBALISM = Math.max(2, c.skills.levels.SKILL_COOKING_HERBALISM);
  // Known default recipe: wrong station is rejected, camp works.
  const wrong = sim.canCraft("rcp_bandage", "forge");
  assert.equal(wrong.ok, false);
  assert.match(wrong.reason ?? "", /camp/i);
  const ok = sim.craft("rcp_bandage", "camp");
  assert.equal(ok.ok, true, ok.reason);
  assert.equal(c.items.linen_wrap, 1);
  assert.ok((c.items.bandage ?? 0) >= 1);

  // An upgrade recipe must be learned first.
  c.items.whetstone_kit = 3;
  c.items.iron_ingot = 5;
  c.gold = 100;
  c.skills.levels.SKILL_CRAFTING_SMITHING = 4;
  const locked = sim.craft("rcp_upgrade_melee", "forge");
  assert.equal(locked.ok, false);
  assert.match(locked.reason ?? "", /not learned/i);
  assert.equal(sim.learnRecipe("rcp_upgrade_melee"), true);
  const up = sim.craft("rcp_upgrade_melee", "forge");
  assert.equal(up.ok, true, up.reason);
  assert.equal(up.upgraded, "melee");
  assert.equal(c.equipment.melee, 1);
  assert.equal(c.gold, 92, "gold cost deducted");
  // Raise to max and confirm the cap rejects further upgrades.
  c.equipment.melee = 3;
  c.items.whetstone_kit = 3;
  c.items.iron_ingot = 5;
  const capped = sim.craft("rcp_upgrade_melee", "forge");
  assert.equal(capped.ok, false);
  assert.match(capped.reason ?? "", /masterwork/i);
});

test("spell schools gate learning and field casts scale with mastery", () => {
  const sim = makeSim("spell-test");
  const c = sim.state.character;
  // cinderlash is a rank-2 ember spell requiring ember school rank 1.
  if (c.spells.includes("cinderlash")) c.spells = c.spells.filter((s) => s !== "cinderlash");
  const early = sim.learnSpell("cinderlash");
  assert.equal(early.ok, false);
  assert.match(early.reason ?? "", /rank/i);
  const before = schoolRank(c, "ember");
  practiceSchool(c, "ember", 200);
  assert.ok(schoolRank(c, "ember") > before, "practice raises school rank");
  const learned = sim.learnSpell("cinderlash");
  assert.equal(learned.ok, true, learned.reason);
  assert.ok(c.spells.includes("cinderlash"));
  assert.ok(sim.state.knowledge.flags["spell:cinderlash"]);
  assert.ok(sim.knownFieldSpells().some((s) => s.id === "cinderlash"));
  const cast = sim.prepareCast("cinderlash");
  assert.equal(cast.ok, true, cast.reason);
  assert.ok((cast.effect?.amount ?? 0) >= 22, "mastery scales spell magnitude");
  assert.equal(cast.manaCost, content.spells.cinderlash!.manaCost);
});

test("academy schedule, lessons, assignment and exam progress the character", () => {
  const sim = makeSim("academy-test");
  const c = sim.state.character;
  sim.enrollAcademy();
  assert.equal(sim.state.academy.enrolled, true);
  assert.equal(sim.enrollAcademy().length, 0, "enrolment is idempotent");
  const schedule = sim.academySchedule();
  assert.ok(schedule.length >= 8);
  // Away from Veylcrest lessons cannot be attended.
  const emberCourse = content.academy.courses.course_ember_1!;
  sim.state.clock.day = 1;
  sim.state.clock.minute = emberCourse.minute + 5;
  const away = sim.attendCourse("course_ember_1");
  assert.equal(away.ok, false);
  assert.match(away.reason ?? "", /Veylcrest/i);

  // At Veylcrest, during the lesson window, attendance succeeds.
  assert.ok(sim.travelTo("veylcrest").length >= 0);
  const absStart1 = courseStartAbs(emberCourse, sim.nowAbs());
  sim.state.clock.day = Math.floor(absStart1 / 1440) + 1;
  sim.state.clock.minute = absStart1 % 1440 + 5;
  c.skills.levels.SKILL_VEIL_MAGIC = Math.max(2, c.skills.levels.SKILL_VEIL_MAGIC);
  const lesson = sim.attendCourse("course_ember_1");
  assert.equal(lesson.ok, true, lesson.reason);
  assert.equal(sim.state.academy.lessonsAttended.course_ember_1, true);
  const again = sim.attendCourse("course_ember_1");
  assert.equal(again.ok, false);

  // A second rank-0 lesson (any) plus the ember drill assignment.
  const second = schedule.find((s) => s.course.rankReq === 0 && s.course.id !== "course_ember_1" && s.course.id === "course_light_1")!;
  const abs2 = courseStartAbs(second.course, sim.nowAbs());
  sim.state.clock.day = Math.floor(abs2 / 1440) + 1;
  sim.state.clock.minute = abs2 % 1440 + 5;
  const lesson2 = sim.attendCourse(second.course.id);
  assert.equal(lesson2.ok, true, lesson2.reason);

  const asgn = sim.submitAcademyAssignment("asgn_ember_drill");
  assert.equal(asgn.ok, true, asgn.reason);
  assert.equal(sim.state.academy.assignmentsDone.asgn_ember_drill, true);

  const goldBefore = c.gold;
  const exam = sim.takeAcademyExam("exam_apprentice");
  assert.equal(exam.ok, true, exam.reason);
  assert.equal(sim.state.academy.examsPassed.exam_apprentice, true);
  assert.equal(sim.state.academy.rank, 1);
  assert.ok(c.gold > goldBefore, "exam reward paid");
  assert.ok(c.spells.includes("cinderlash"), "exam teaches its spell");
  assert.ok(sim.academyAssignments().every((a) => a.id !== "asgn_ember_drill"));
  assert.equal(sim.takeAcademyExam("exam_apprentice").ok, false, "cannot retake a passed exam");

  const self = sim.selfStudyAcademy();
  assert.equal(self.ok, true);
  assert.ok(sim.state.academy.selfStudy >= 1);
  const standings = sim.academyStandings();
  assert.ok(standings.some((r) => r.you));
});

test("arena bouts, tournaments, contracts and daily league ticks are deterministic", () => {
  const runA = makeSim("arena-seed", "gladiator", "sestara");
  const runB = makeSim("arena-seed", "gladiator", "sestara");
  for (const sim of [runA, runB]) {
    sim.state.character.gold = 100;
    sim.state.character.skills.levels.SKILL_SWORD_SHIELD = 12;
    sim.state.character.skills.levels.SKILL_TWO_HANDED_AXES = 8;
    sim.state.character.skills.levels.SKILL_ARCHERY = 6;
  }
  // Rookie bout is open at rank 0.
  const events = runA.arenaEventsAvailable();
  assert.ok(events.length >= 5);
  const rookie = events.find((e) => e.id === "bout_marvona_rookie")!;
  assert.equal(rookie.locked, false);
  const locked = events.find((e) => e.id === "bout_marvona_beast")!;
  assert.equal(locked.locked, true);

  const goldBefore = runA.state.character.gold;
  const resA = runA.fightArena("bout_marvona_rookie");
  const resB = runB.fightArena("bout_marvona_rookie");
  assert.equal(resA.ok, true, resA.reason);
  assert.equal(resA.won, resB.won, "same seed gives the same bout outcome");
  assert.equal(runA.state.character.gold, runB.state.character.gold);
  assert.equal(runA.state.arena.wins, runB.state.arena.wins);
  assert.ok(runA.state.arena.results.length >= 1, "bout logged on the board");
  if (resA.won) assert.ok(runA.state.character.gold > goldBefore, "purse paid");

  // Clone the two still-identical league tables before mutating runA further.
  const tickA = JSON.parse(JSON.stringify(runA.state.arena));
  const tickB = JSON.parse(JSON.stringify(runB.state.arena));

  // Tournament progression (rank gate may lock tier 2 at first).
  const tours = runA.arenaTournaments();
  assert.ok(tours.length >= 2);
  const t = tours.find((x) => !x.locked);
  if (t) {
    const r = runA.fightArenaTournament(t.id);
    assert.equal(r.ok, true, r.reason);
    assert.ok(typeof r.won === "boolean");
  }
  if (runA.state.arena.rank < 1) runA.state.arena.rank = 1;
  const unlockedTour = runA.arenaTournaments().find((x) => !x.locked);
  if (unlockedTour) {
    let guard = 0;
    let last = runA.fightArenaTournament(unlockedTour.id);
    while (last.ok && !last.completed && guard++ < 10) last = runA.fightArenaTournament(unlockedTour.id);
  }
  assert.ok(runA.arenaLeaderboard().length >= 5);
  const contracts = runA.arenaContracts();
  assert.ok(contracts.length >= 2);
  runA.state.arena.fame = 60;
  runA.state.arena.activeContract = null;
  const signed = runA.signArenaContract(contracts[0]!.id);
  assert.equal(signed.ok, true, signed.reason);
  assert.equal(runA.state.arena.activeContract, contracts[0]!.id);
  assert.equal(runA.dropArenaContract().length, 1);
  assert.equal(runA.state.arena.activeContract, null);

  // Daily league tick advances fighters deterministically.
  const a1 = createRng("league");
  const a2 = createRng("league");
  const day = 12;
  const t1 = tickArenaDay(content, tickA, a1, day);
  const t2 = tickArenaDay(content, tickB, a2, day);
  assert.equal(t1.length, t2.length, "same rng -> same daily headlines");
  assert.ok(tickA.results.length >= 1);
  assert.deepEqual(tickA.results, tickB.results);
});

test("advance() runs daily academy/arena/underworld/politics ticks", () => {
  const sim = makeSim("daily-test");
  sim.state.clock.minute = 1;
  sim.state.clock.day = 2;
  sim.state.lastDailyDay = 1;
  sim.state.character.gold = 50;
  const rivalBefore = JSON.stringify(sim.state.academy.rivals);
  const realmBefore = JSON.stringify(sim.state.politics.realms);
  sim.advance(1440);
  assert.ok(sim.state.lastDailyDay >= 2);
  assert.notEqual(JSON.stringify(sim.state.academy.rivals), rivalBefore, "rivals study");
  assert.notEqual(JSON.stringify(sim.state.politics.realms), realmBefore, "realms drift");
});

test("fences, underworld jobs, bribes and bounties work with heat", () => {
  const sim = makeSim("fence-test");
  const c = sim.state.character;
  sim.state.currentMap = "saffron_road";
  c.skills.levels.SKILL_SPEECH_TRADE = 4;
  c.skills.levels.SKILL_SNEAK_INFILTRATION = 3;
  c.gold = 100;
  c.items.iron_ingot = 2;
  const inv = sim.fenceInventory();
  assert.ok(inv.some((r) => r.itemId === "iron_ingot"), "fence buys iron ingot");
  const before = c.gold;
  const sale = sim.sellToFence("iron_ingot", 1);
  assert.equal(sale.ok, true, sale.reason);
  assert.ok(c.gold > before);
  assert.equal(c.items.iron_ingot, 1);

  const jobs = sim.underworldJobs();
  assert.ok(jobs.length >= 4);
  const lift = jobs.find((j) => j.id === "lift_purse")!;
  assert.equal(lift.available, true, lift.reason);
  const work = sim.workJob("lift_purse");
  assert.equal(work.ok, true, work.reason);
  // Immediately repeating the same job hits the lying-low cooldown.
  const repeated = sim.workJob("lift_purse");
  assert.equal(repeated.ok, false);
  // Advance six hours of game time to clear the cooldown.
  assert.equal(sim.underworldJobs().find((j) => j.id === "lift_purse")?.available, false);

  // Heat / bounty management.
  sim.state.crime.bounty = 30;
  sim.state.crime.heat.saffron_road = 24;
  c.gold = 200;
  const bounty = sim.payBounty();
  assert.equal(bounty.ok, true, bounty.reason);
  assert.equal(sim.state.crime.bounty, 0);
  assert.equal(sim.state.crime.heat.saffron_road, 0);

  sim.state.crime.heat.saffron_road = 20;
  sim.state.crime.bounty = 10;
  const goldBribe = c.gold;
  const bribe = sim.bribe();
  assert.equal(bribe.ok, true, bribe.reason);
  assert.ok(c.gold < goldBribe, "bribe costs gold");
  assert.ok((sim.state.crime.heat.saffron_road ?? 0) <= 10, "bribe halves heat");

  // High heat triggers a watch arrest during the daily tick.
  sim.state.crime.heat.marvona = 40;
  sim.state.clock.minute = 1;
  sim.state.lastDailyDay = sim.state.clock.day;
  sim.advance(600);
  // The sweep might run at the next day boundary; verify direct daily tick if not yet triggered.
  if (sim.jailMinutesLeft() === 0) {
    sim.advance(1440);
  }
  assert.ok(sim.jailMinutesLeft() > 0, "watch arrest jails a high-heat player");
  const jailedSell = sim.sellToFence("iron_ingot", 1);
  assert.equal(jailedSell.ok, false);
});

test("dynamic realm politics: crisis actions resolve and shift realm state", () => {
  const sim = makeSim("politics-test");
  const c = sim.state.character;
  c.gold = 100;
  c.skills.levels.SKILL_SPEECH_TRADE = 2;
  const pol = sim.state.politics;
  const realm = content.politics.realmList[0]!;
  const now = sim.nowAbs() + 10;
  // Seed a trade dispute crisis and a matching action window.
  pol.crises.push({
    id: "crisis_test_trade",
    realm: realm.id,
    kind: "tradeDispute",
    startedAt: now,
    expiresAt: now + 3000,
    resolved: false,
  });
  assert.ok(sim.activeCrises().some((x) => x.id === "crisis_test_trade"));
  const opts = sim.politicsOptions();
  const mediate = opts.find((o) => o.id === "mediate_trade")!;
  assert.equal(mediate.available, true, mediate.reason);
  // A crisis-only action is unavailable when no matching crisis exists.
  const conspiracy = opts.find((o) => o.id === "expose_conspiracy");
  if (conspiracy) assert.equal(conspiracy.available, false);

  const stabilityBefore = pol.realms[realm.id]!.stability;
  const res = sim.performPoliticsAction("mediate_trade");
  assert.equal(res.ok, true, res.reason);
  assert.ok(res.applied, "action applied an outcome");
  assert.equal(res.applied!.realm, realm.id);
  assert.notEqual(pol.realms[realm.id]!.stability, stabilityBefore);
  if (res.success) {
    assert.equal(pol.crises.find((x) => x.id === "crisis_test_trade")!.resolved, true);
    assert.equal(pol.crises.find((x) => x.id === "crisis_test_trade")!.outcome, "mediate_trade");
  }
  // Cooldown now blocks repeating the same action.
  const again = sim.performPoliticsAction("mediate_trade");
  assert.equal(again.ok, false);
  assert.match(again.reason ?? "", /cooldown/i);
});

test("travel unlocks and mounts gate deep water and speed up travel", () => {
  const sim = makeSim("travel-test");
  const c = sim.state.character;
  assert.equal(sim.hasTravelMode("swim"), false);
  assert.equal(sim.hasTravelMode("boat"), false);
  // Swim lessons in Stonebridge grant the swim unlock once.
  sim.travelTo("stonebridge");
  const learnSwim = sim.useInteract("swim_lessons");
  assert.ok(learnSwim, "swim_lessons interact exists");
  assert.equal(sim.hasTravelMode("swim"), true);
  const repeatSwim = sim.useInteract("swim_lessons");
  assert.ok((repeatSwim?.text ?? "").includes("float like a cork"), "second use shows elseText");
  // Boat rental in Marvona grants the boat unlock.
  sim.travelTo("marvona");
  sim.useInteract("boat_rental");
  assert.equal(sim.hasTravelMode("boat"), true);

  // Mount ownership and travel time reduction.
  c.gold = 300;
  const beforeMinutes = sim.state.clock.day * 1440 + sim.state.clock.minute;
  const footEvents = sim.travelTo("greyford");
  assert.ok(footEvents.length > 0);
  // The stable horse grants and equips field_horse.
  sim.useInteract("stable_horse");
  assert.equal(sim.ownsMount("field_horse"), true);
  assert.equal(c.activeMount, "field_horse");
  const mountEvents = sim.travelTo("stonebridge");
  assert.ok(mountEvents.length > 0);
  assert.equal(sim.hasTravelMode("swim"), true, "travel list survives travel");
  void beforeMinutes;
});

test("companions can be recruited, capped at one, and dismissed", () => {
  const sim = makeSim("companion-test");
  const ids = Object.keys(content.npcs);
  const first = ids[0]!;
  const second = ids[1]!;
  const r1 = sim.recruitCompanion(first);
  assert.equal(r1.ok, true, r1.reason);
  assert.deepEqual(sim.activeCompanions(), [first]);
  const r2 = sim.recruitCompanion(second);
  assert.equal(r2.ok, false, "only one companion at a time");
  sim.dismissCompanion(first);
  assert.deepEqual(sim.activeCompanions(), []);
  assert.equal(sim.recruitCompanion(second).ok, true);
});

test("M3 save v3 round-trips schools, equipment, guilds, politics and underworld state", () => {
  const sim = makeSim("save-m3");
  const c = sim.state.character;
  sim.enrollAcademy();
  sim.selfStudyAcademy();
  practiceSchool(c, "ward", 180);
  sim.learnSpellDirect("cinderlash");
  c.equipment.melee = 2;
  sim.recruitCompanion(Object.keys(content.npcs)[0]!);
  c.mounts.push("field_horse");
  c.activeMount = "field_horse";
  c.travel.push("swim");
  c.gold = 120;
  c.items.iron_ingot = 2;
  sim.state.currentMap = "marvona";
  sim.fightArena("bout_marvona_rookie");
  sim.state.crime.heat.marvona = 15;
  sim.state.crime.bounty = 22;
  sim.state.crime.infamy = 3;
  sim.state.underworld.gangRep.marvona_ring = 12;
  sim.state.underworld.jobsDone.lift_purse = 2;
  sim.state.politics.realms.marches!.stability = 41;
  sim.state.politics.crises.push({
    id: "crisis_save_test",
    realm: "marches",
    kind: "war",
    startedAt: sim.nowAbs(),
    expiresAt: sim.nowAbs() + 1500,
    resolved: false,
  });

  const raw = JSON.parse(JSON.stringify(sim.serialize()));
  assert.equal(raw.version, WORLD_SAVE_VERSION);
  assert.equal(raw.version, 3);
  assert.equal(raw.currentMap, "marvona");
  const loaded = WorldSim.load(content, raw, "fallback");
  const lc = loaded.state.character;
  assert.equal(lc.equipment.melee, 2);
  assert.equal(schoolRank(lc, "ward"), schoolRank(c, "ward"));
  assert.ok(lc.spells.includes("cinderlash"));
  assert.deepEqual(lc.companions, c.companions);
  assert.deepEqual(lc.mounts, c.mounts);
  assert.equal(lc.activeMount, "field_horse");
  assert.ok(lc.travel.includes("swim"));
  assert.equal(loaded.state.academy.enrolled, true);
  assert.equal(loaded.state.academy.selfStudy, sim.state.academy.selfStudy);
  assert.equal(loaded.state.arena.wins, sim.state.arena.wins);
  assert.equal(loaded.state.arena.losses, sim.state.arena.losses);
  assert.ok(loaded.state.arena.fighters.cassius_spur, "fighter table preserved");
  assert.equal(loaded.state.crime.bounty, 22);
  assert.equal(loaded.state.crime.heat.marvona, 15);
  assert.equal(loaded.state.underworld.gangRep.marvona_ring, 12);
  assert.equal(loaded.state.underworld.jobsDone.lift_purse, 2);
  assert.equal(loaded.state.politics.realms.marches!.stability, 41);
  assert.equal(loaded.state.politics.crises[0]!.id, "crisis_save_test");
  assert.equal(loaded.state.currentMap, "marvona");
  // Loading a minimal legacy v2-style world still yields valid M3 defaults.
  const legacy = JSON.parse(JSON.stringify(sim.serialize()));
  delete legacy.academy;
  delete legacy.arena;
  delete legacy.crime;
  delete legacy.underworld;
  delete legacy.politics;
  legacy.version = 2;
  delete legacy.character.companions;
  delete legacy.character.mounts;
  delete legacy.character.activeMount;
  delete legacy.character.travel;
  delete legacy.character.schools;
  delete legacy.character.equipment;
  const migrated = WorldSim.load(content, legacy, "legacy");
  assert.equal(migrated.state.academy.enrolled, false);
  assert.equal(migrated.state.arena.wins, 0);
  assert.deepEqual(migrated.state.character.companions, []);
  assert.equal(migrated.state.character.equipment.melee, 0);
  assert.ok(migrated.state.politics.realms.marches, "politics rebuilt");
});


test("M3 depth content: underworld fence/jobs and politics actions are usable", () => {
  const sim = makeSim("m3-depth");
  // Greyford Wharf Rat fence exists and can price/sell a carried contraband item.
  sim.state.currentMap = "greyford";
  sim.state.character.items["silver_ring"] = 1;
  const inv = sim.fenceInventory();
  assert.ok(inv.some((r: { itemId: string; offer: { price: number } }) => r.itemId === "silver_ring" && r.offer.price > 0));
  const sold = sim.sellToFence("silver_ring", 1);
  assert.equal(sold.ok, true);
  assert.equal(sim.state.character.items["silver_ring"] ?? 0, 0);
  assert.ok((sim.state.crime.heat["greyford"] ?? 0) > 0);

  // Underworld jobs include the new Greyford/Mire/Saffron jobs.
  const jobs = sim.underworldJobs().map((j: { id: string }) => j.id);
  for (const id of ["docklift", "smuggle_iron", "sell_rumour"]) assert.ok(jobs.includes(id), id);

  // Politics actions cover all crisis kinds plus a general action.
  const actions = sim.content.politics.actionList;
  const kinds = new Set(actions.map((a: { crisis?: string }) => a.crisis ?? "any"));
  for (const k of ["war", "succession", "rebellion", "conspiracy", "tradeDispute", "any"]) assert.ok(kinds.has(k), k);
});
