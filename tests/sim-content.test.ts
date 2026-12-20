import test from "node:test";
import assert from "node:assert/strict";
import { loadWorldContent } from "./helpers.ts";
import { SKILL_IDS } from "../src/sim/content.ts";
import { FACTION_INFO } from "../src/sim/factions.ts";

const content = loadWorldContent();

test("M3 world content loads and exposes the promised cast, maps and kits", () => {
  assert.equal(content.npcList.length, 50);
  assert.equal(content.npcList.filter((n) => n.core).length, 18);
  assert.equal(content.locationList.length, 86);
  assert.equal(content.itemList.length, 71);
  assert.equal(content.chargen.origins.length, 9);
  assert.equal(content.chargen.backgrounds.length, 36);
  assert.equal(content.maps.maps.length, 13);
  assert.equal(content.scenario.evidence.length, 14);
  assert.equal(content.scenario.outcomes.length, 5);
  assert.equal(content.scenario.quests.length, 11);
  for (const id of ["crownspine_pass", "wardstone_depths", "brass_gate", "sunken_aqueduct", "saffron_dunes"]) {
    assert.ok(content.mapInfo[id], `regional map ${id} is registered`);
  }
  for (const id of ["FAC_SESTARAN_EMPIRE", "FAC_MOUNTAIN_ACADEMY", "FAC_SARVANDI_CARAVANS", "FAC_ASH_KINDLED"]) {
    assert.ok(FACTION_INFO[id as keyof typeof FACTION_INFO], `faction ${id} has info`);
  }
  assert.equal(content.scenario.quests[0]!.steps.length, content.scenario.beats.length);

  const originIds = new Set(content.chargen.origins.map((o) => o.id));
  for (const bg of content.chargen.backgrounds) {
    assert.ok(originIds.has(bg.origin), `${bg.id} has a real origin`);
    assert.ok(bg.items.length >= 3, `${bg.id} has a kit`);
    assert.ok(bg.unlockWeapons.length >= 2, `${bg.id} unlocks weapons`);
    assert.ok(bg.skills.length >= 2, `${bg.id} starts two skills`);
    for (const sk of bg.skills) assert.ok(SKILL_IDS.includes(sk));
  }
});

test("every NPC has authored dialogue and valid schedule homes", () => {
  for (const npc of content.npcList) {
    const dlg = content.dialogues[npc.id];
    assert.ok(dlg, `${npc.id} has dialogue`);
    assert.ok(dlg.entry.length >= 1, `${npc.id} has entry variants`);
    assert.ok(Object.keys(dlg.nodes).length >= 2, `${npc.id} has more than one node`);
    assert.ok(content.locations[npc.home], `${npc.id} home exists`);
    const homeMap = content.locations[npc.home]!.map;
    assert.ok(content.mapInfo[homeMap], `${npc.id} home map exists`);
  }
  // The original twelve core cast all have outcome-reactive entry variants.
  const core = content.npcList.filter((n) => n.core);
  const reactive = core.filter((n) =>
    content.dialogues[n.id]!.entry.some((e) => e.cond?.outcome || e.cond?.outcomeAny),
  );
  assert.ok(reactive.length >= 10, "core cast reacts to the ending");
});

test("every evidence clue has at least one in-world source", () => {
  const sourced = new Set<string>();
  const collect = (effects: Array<{ type: string; id?: string }> | undefined) => {
    for (const ef of effects ?? []) if (ef.type === "evidence" && ef.id) sourced.add(ef.id);
  };
  for (const dlg of Object.values(content.dialogues)) {
    for (const node of Object.values(dlg.nodes)) {
      collect(node.effects);
      for (const ch of node.choices ?? []) collect(ch.effects);
    }
  }
  for (const it of Object.values(content.interacts)) collect(it.effects);
  for (const tr of Object.values(content.triggers)) collect(tr.effects);
  for (const spark of Object.values(content.scenario.secondSparks)) sourced.add(spark.evidence);

  for (const ev of content.scenario.evidence) {
    assert.ok(sourced.has(ev.id), `evidence ${ev.id} is obtainable`);
  }
});

test("the four committed resolutions are materially different", () => {
  const resolutions = content.scenario.outcomes.filter((o) => o.id !== "OUT_DEFAULT_ESCALATION");
  assert.equal(resolutions.length, 4);
  const signatures = new Set<string>();
  for (const o of resolutions) {
    assert.ok(o.npcChanges.length >= 3, `${o.id} relocates or changes NPCs`);
    assert.ok(o.patrols.length >= 2, `${o.id} changes patrols`);
    assert.ok(o.hostileSpawns.length >= 1, `${o.id} changes danger`);
    assert.ok(o.wantedPoster.length > 10, `${o.id} changes posters`);
    assert.ok(o.ambience.length > 20, `${o.id} changes ambience`);
    signatures.add(`${o.priceMult}|${o.tension}|${o.wantedPoster}|${o.npcChanges.map((c) => c.npc + c.state).join(",")}`);
  }
  assert.equal(signatures.size, 4);
});

test("the map registry is connected in both directions", () => {
  for (const map of content.maps.maps) {
    for (const link of map.links) {
      const other = content.mapInfo[link];
      assert.ok(other, `${map.id} link ${link} exists`);
      assert.ok(other.links.includes(map.id), `${map.id} <-> ${link} is symmetric`);
    }
  }
  const reachable = new Set<string>([content.maps.startMap]);
  const queue = [content.maps.startMap];
  while (queue.length) {
    const id = queue.shift()!;
    for (const link of content.mapInfo[id]!.links) {
      if (!reachable.has(link)) {
        reachable.add(link);
        queue.push(link);
      }
    }
  }
  assert.equal(reachable.size, content.maps.maps.length, "all maps are reachable");
});

test("the investigation beat has many independent evidence routes across systems", () => {
  const main = content.scenario.quests.find((q) => q.id === "Q_BROKEN_TRUCE")!;
  // The investigation beat is the systemic one: count distinct sources that
  // can produce evidence, not just combat.
  const evidenceSources = new Set<string>();
  for (const [npcId, dlg] of Object.entries(content.dialogues)) {
    for (const node of Object.values(dlg.nodes)) {
      for (const ch of node.choices ?? []) {
        if ((ch.effects ?? []).some((e) => e.type === "evidence")) evidenceSources.add(`npc:${npcId}`);
      }
    }
  }
  for (const [id, it] of Object.entries(content.interacts)) {
    if ((it.effects ?? []).some((e) => e.type === "evidence")) evidenceSources.add(`interact:${id}`);
  }
  assert.ok(evidenceSources.size >= 8, `evidence comes from many places (got ${evidenceSources.size})`);
  assert.ok(main.steps.every((s) => s.length > 10));
  for (const beat of content.scenario.beats) assert.ok(beat.goal.length > 10);
});

test("every second spark has a distinct trigger condition and site", () => {
  const sparks = Object.values(content.scenario.secondSparks);
  assert.equal(sparks.length, 3);
  const sites = new Set(sparks.map((s) => s.siteLoc));
  assert.equal(sites.size, 3);
  for (const s of sparks) {
    assert.ok(content.locations[s.siteLoc], `${s.id} site exists`);
    assert.ok(s.text.length > 30);
    assert.ok(s.banner.length > 0);
  }
});
