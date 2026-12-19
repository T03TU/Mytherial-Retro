import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadMap, loadWorldContent, readManifest, ROOT } from "./helpers.ts";
import type { MapDef, ThingDef } from "../src/engine/map/types.ts";

const content = loadWorldContent();
const maps = new Map<string, MapDef>();
for (const m of content.maps.maps) {
  try {
    maps.set(m.id, loadMap(m.id));
  } catch (e) {
    // Keep the assertion message readable if an asset-texture test needs it.
    throw new Error(`failed to compile map ${m.id}: ${(e as Error).message}`);
  }
}

function thingsOf(map: MapDef, kind: string): ThingDef[] {
  return map.things.filter((t) => t.kind === kind);
}

function walkable(map: MapDef, cx: number, cy: number): boolean {
  if (cx < 0 || cy < 0 || cx >= map.gridW || cy >= map.gridH) return false;
  return map.cells[cy * map.gridW + cx]! >= 0;
}

test("all five M2 maps compile with the expected metadata", () => {
  assert.equal(maps.size, 5);
  for (const info of content.maps.maps) {
    const map = maps.get(info.id)!;
    assert.equal(map.name, info.id);
    assert.ok(map.title.length > 0);
    assert.ok(map.sky.length > 0, `${info.id} has a sky`);
    assert.ok(map.start, `${info.id} has a player start`);
    assert.ok(walkable(map, Math.floor(map.start.x / 64), Math.floor(map.start.y / 64)), `${info.id} starts on a walkable cell`);
  }
});

test("every location anchor in locations.json sits on a walkable cell of its map", () => {
  for (const loc of content.locationList) {
    const map = maps.get(loc.map);
    assert.ok(map, `${loc.id} references existing map ${loc.map}`);
    assert.ok(walkable(map!, loc.cx, loc.cy), `${loc.id} at (${loc.cx},${loc.cy}) in ${loc.map} is walkable`);
    const sid = map!.cells[loc.cy * map!.gridW + loc.cx]!;
    const sec = map!.sectors[sid]!;
    const isOutdoor = (sec.flags & 16) !== 0; // SECTOR_SKY
    if (loc.outdoor === true) assert.ok(isOutdoor, `${loc.id} is marked outdoor and sits under open sky`);
    if (loc.outdoor === false) assert.ok(!isOutdoor, `${loc.id} is marked indoor and sits under a roof`);
  }
});

test("every authored interact is placed exactly once on a walkable cell", () => {
  const placed = new Map<string, string>();
  for (const [id, map] of maps) {
    for (const t of thingsOf(map, "interact")) {
      const key = t.props.id ?? "";
      assert.ok(content.interacts[key], `interact thing ${key} on ${id} has a content definition`);
      assert.ok(!placed.has(key), `interact ${key} placed twice (${placed.get(key)} and ${id})`);
      placed.set(key, id);
      assert.ok(walkable(map, t.cellX, t.cellY), `interact ${key} on ${id} is walkable`);
    }
  }
  for (const key of Object.keys(content.interacts)) {
    assert.ok(placed.has(key), `interact ${key} is placed in a map`);
  }
});

test("spawn points and portals form a complete symmetric travel graph", () => {
  const spawns = new Map<string, Map<string, ThingDef>>();
  for (const [id, map] of maps) {
    const s = new Map<string, ThingDef>();
    for (const t of thingsOf(map, "spawn_point")) {
      const key = t.props.id;
      assert.ok(key, `spawn point on ${id} has an id`);
      assert.ok(!s.has(key!), `spawn id ${key} unique on ${id}`);
      assert.ok(walkable(map, t.cellX, t.cellY), `spawn ${key} on ${id} walkable`);
      s.set(key!, t);
    }
    spawns.set(id, s);
  }
  // The start spawn exists where maps.json says it does.
  assert.ok(spawns.get(content.maps.startMap)?.has(content.maps.startSpawn), "start spawn exists");

  const edges = new Set<string>();
  for (const [id, map] of maps) {
    for (const p of thingsOf(map, "portal")) {
      const to = p.props.to ?? "";
      const spawn = p.props.spawn ?? "";
      assert.ok(maps.has(to), `portal on ${id} targets known map ${to}`);
      assert.ok(spawns.get(to)?.has(spawn), `portal ${id}->${to} targets spawn ${spawn}`);
      assert.ok(walkable(map, p.cellX, p.cellY), `portal ${id}->${to} is walkable`);
      edges.add(`${id}->${to}`);
    }
  }
  for (const info of content.maps.maps) {
    for (const link of info.links) {
      assert.ok(edges.has(`${info.id}->${link}`), `portal exists for ${info.id} -> ${link}`);
    }
  }
});

test("every texture referenced by the M2 maps exists in the art manifest", () => {
  const manifest = readManifest<{ textures: Record<string, { file: string }> }>("assets/art/manifest.json");
  const missing = new Set<string>();
  const want = (name: string) => {
    if (!manifest.textures[name]) missing.add(name);
  };
  for (const map of maps.values()) {
    want(map.sky);
    for (const s of map.sectors) {
      want(s.floorTex);
      if (s.floorAnim) want(`${s.floorAnim}_0`);
      if (!((s.flags & 16) !== 0)) want(s.ceilTex);
    }
    for (const w of map.walls) {
      if (w.neighbor < 0) want(w.tex);
      if (w.neighbor >= 0) {
        want(w.upperTex);
      }
    }
    for (const d of map.sectors) if (d.door) want(d.door.tex);
  }
  assert.deepEqual([...missing].sort(), [], `textures missing from manifest: ${[...missing].join(", ")}`);
  for (const name of missing) assert.ok(fs.existsSync(path.join(ROOT, "assets/art/textures", `${name}.png`)));
});

test("maps carry props and enough light to read at night", () => {
  var props = 0;
  for (const map of maps.values()) {
    props += map.things.filter((t) => t.kind === "torch" || t.kind === "brazier").length;
  }
  assert.ok(props >= 25, `outdoor maps have plenty of light props (${props})`);
});
