/**
 * Grid map compiler for Mytherial Retro.
 *
 * Source format: see docs/engine-architecture.md §3 and the header comment of
 * content/maps/ashen_crypt.map.txt for a full example.
 *
 * Sections:
 *   [zones]   name = wall:<tex> [lower:<tex>] [upper:<tex>]
 *   [legend]  <char> = floor:<tex> ceil:<tex> floorH:<n> ceilH:<n> light:<0..1> zone:<name>
 *                     [anim:<base>] [wall:<tex>] [tag:<n>] [door:<tex>] [key:gold|iron]
 *                     [manual:no] [water] [exit] [flicker] [sky] [secret]
 *   [objects] <char> = <kind> [key:value ...]
 *   [actions] <tag> = open_door | move_floor <delta> <speed> [wait=<s>] [once]
 *                     | move_ceil <delta> <speed> [wait=<s>] [once]
 *   [things]  <kind> <cellX> <cellY> [key:value ...]    (also: switch <cx> <cy> <n|e|s|w> tag:<n> tex:<before> alt:<after>)
 *   [place]   object placement character grid (spaces = empty)
 *   [map]     sector character grid (# = solid)
 */
import {
  CELL_SIZE,
  SECTOR_EXIT,
  SECTOR_FLICKER,
  SECTOR_SECRET,
  SECTOR_SKY,
  SECTOR_WATER,
} from "./types.ts";
import type { ActionDef, KeyColor, MapDef, MapSectorDef, MapWallDef, SwitchDef, ThingDef } from "./types.ts";

interface ZoneDef {
  wall: string;
  lower: string;
  upper: string;
}

interface LegendDef {
  char: string;
  floor: string;
  ceil: string;
  floorH: number;
  ceilH: number;
  light: number;
  zone: string;
  animFloor: string;
  wallOverride: string | null;
  flags: number;
  doorTex: string | null;
  doorKey: KeyColor | null;
  doorManual: boolean;
  tag: number;
}

interface ObjectDef {
  kind: string;
  props: Record<string, string>;
}

interface RawSwitch {
  cx: number;
  cy: number;
  dir: string;
  tag: number;
  tex: string;
  alt: string;
}

interface RawThing {
  kind: string;
  cx: number;
  cy: number;
  props: Record<string, string>;
  line: number;
}

class MapParseError extends Error {
  constructor(mapName: string, message: string) {
    super(`Map "${mapName}": ${message}`);
    this.name = "MapParseError";
  }
}

function parseProps(tokens: string[], name: string, err: (msg: string) => never): { kv: Record<string, string>; flags: string[] } {
  const kv: Record<string, string> = {};
  const flags: string[] = [];
  for (const t of tokens) {
    const i = t.indexOf(":");
    if (i < 0) flags.push(t);
    else kv[t.slice(0, i)] = t.slice(i + 1);
  }
  void name;
  void err;
  return { kv, flags };
}

function num(v: string | undefined, what: string, err: (msg: string) => never, fallback?: number): number {
  if (v === undefined) {
    if (fallback !== undefined) return fallback;
    err(`missing value for ${what}`);
  }
  const n = Number(v);
  if (!Number.isFinite(n)) err(`invalid number "${v}" for ${what}`);
  return n;
}

export function parseMapText(text: string, fallbackName = "map"): MapDef {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

  const header: Record<string, string> = {};
  const sections: Record<string, { text: string; line: number }[]> = {};
  let current = "";
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!;
    const trimmed = raw.trim();
    const secMatch = /^\[([a-zA-Z_]+)\]$/.exec(trimmed);
    if (secMatch) {
      current = secMatch[1]!.toLowerCase();
      sections[current] ??= [];
      continue;
    }
    if (!current) {
      if (trimmed.startsWith("#")) {
        const m = /^#\s*([a-zA-Z_]+)\s*:\s*(.*)$/.exec(trimmed);
        if (m) header[m[1]!.toLowerCase()] = m[2]!.trim();
      }
      continue;
    }
    sections[current]!.push({ text: raw, line: i + 1 });
  }

  const mapName = header.name ?? fallbackName;
  const err = (msg: string): never => {
    throw new MapParseError(mapName, msg);
  };
  const isEmptyOrComment = (t: string): boolean => {
    const s = t.trim();
    return s.length === 0 || s.startsWith("//");
  };

  // ---- zones -------------------------------------------------------------
  const zones = new Map<string, ZoneDef>();
  for (const { text: raw, line } of sections.zones ?? []) {
    if (isEmptyOrComment(raw)) continue;
    const eq = raw.indexOf("=");
    if (eq < 0) err(`[zones] line ${line}: expected "name = props"`);
    const name = raw.slice(0, eq).trim();
    const { kv } = parseProps(raw.slice(eq + 1).trim().split(/\s+/).filter(Boolean), name, err);
    if (!kv.wall) err(`[zones] line ${line}: zone "${name}" needs wall:<tex>`);
    zones.set(name, { wall: kv.wall, lower: kv.lower ?? kv.wall, upper: kv.upper ?? kv.wall });
  }

  // ---- legend ------------------------------------------------------------
  const legend = new Map<string, LegendDef>();
  legend.set("#", {
    char: "#", floor: "floor_flag", ceil: "ceil_dark", floorH: 0, ceilH: 128, light: 0.6, zone: "",
    animFloor: "", wallOverride: null, flags: 0, doorTex: null, doorKey: null, doorManual: true, tag: 0,
  });
  for (const { text: raw, line } of sections.legend ?? []) {
    if (isEmptyOrComment(raw)) continue;
    const eq = raw.indexOf("=");
    if (eq < 0) err(`[legend] line ${line}: expected "char = props"`);
    const ch = raw.slice(0, eq).trim();
    if (ch.length !== 1) err(`[legend] line ${line}: legend symbol must be a single character, got "${ch}"`);
    const { kv, flags } = parseProps(raw.slice(eq + 1).trim().split(/\s+/).filter(Boolean), ch, err);
    let flagBits = 0;
    for (const f of flags) {
      if (f === "water") flagBits |= SECTOR_WATER;
      else if (f === "exit") flagBits |= SECTOR_EXIT;
      else if (f === "flicker") flagBits |= SECTOR_FLICKER;
      else if (f === "sky") flagBits |= SECTOR_SKY;
      else if (f === "secret") flagBits |= SECTOR_SECRET;
      else err(`[legend] line ${line}: unknown flag "${f}" on "${ch}"`);
    }
    const doorTex = kv.door ?? null;
    let doorKey: KeyColor | null = null;
    if (kv.key) {
      if (kv.key !== "gold" && kv.key !== "iron") err(`[legend] line ${line}: key must be gold or iron`);
      doorKey = kv.key as KeyColor;
    }
    if (doorTex && !kv.floor) kv.floor = "floor_flag";
    legend.set(ch, {
      char: ch,
      floor: kv.floor ?? "floor_flag",
      ceil: kv.ceil ?? "ceil_dark",
      floorH: num(kv.floorH, "floorH", err, 0),
      ceilH: num(kv.ceilH, "ceilH", err, 128),
      light: num(kv.light, "light", err, 0.6),
      zone: kv.zone ?? zones.keys().next().value ?? "default",
      animFloor: kv.anim ?? "",
      wallOverride: kv.wall ?? null,
      flags: flagBits,
      doorTex,
      doorKey,
      doorManual: kv.manual !== "no",
      tag: num(kv.tag, "tag", err, 0),
    });
  }

  // ---- objects definitions ----------------------------------------------
  const objectDefs = new Map<string, ObjectDef>();
  for (const { text: raw, line } of sections.objects ?? []) {
    if (isEmptyOrComment(raw)) continue;
    const eq = raw.indexOf("=");
    if (eq < 0) err(`[objects] line ${line}: expected "char = kind props"`);
    const ch = raw.slice(0, eq).trim();
    if (ch.length !== 1) err(`[objects] line ${line}: object symbol must be a single character, got "${ch}"`);
    const parts = raw.slice(eq + 1).trim().split(/\s+/).filter(Boolean);
    const kind = parts[0];
    if (!kind) err(`[objects] line ${line}: missing kind for "${ch}"`);
    const { kv, flags } = parseProps(parts.slice(1), ch, err);
    for (const f of flags) kv[f] = "1";
    objectDefs.set(ch, { kind: kind!, props: kv });
  }

  // ---- actions -----------------------------------------------------------
  const actions = new Map<number, ActionDef>();
  for (const { text: raw, line } of sections.actions ?? []) {
    if (isEmptyOrComment(raw)) continue;
    const eq = raw.indexOf("=");
    if (eq < 0) err(`[actions] line ${line}: expected "tag = action ..."`);
    const tag = Number(raw.slice(0, eq).trim());
    if (!Number.isInteger(tag) || tag <= 0) err(`[actions] line ${line}: tag must be a positive integer`);
    const parts = raw.slice(eq + 1).trim().split(/\s+/).filter(Boolean);
    const kind = parts[0];
    if (kind === "open_door") {
      actions.set(tag, { tag, kind: "open_door" });
    } else if (kind === "move_floor" || kind === "move_ceil") {
      const delta = num(parts[1], "delta", err);
      const speed = num(parts[2], "speed", err);
      let wait = 0;
      let once = false;
      for (const p of parts.slice(3)) {
        if (p.startsWith("wait=")) wait = Number(p.slice(5));
        else if (p === "once") once = true;
        else err(`[actions] line ${line}: unknown option "${p}"`);
      }
      actions.set(tag, { tag, kind, delta, speed, wait, once });
    } else {
      err(`[actions] line ${line}: unknown action "${kind}"`);
    }
  }

  // ---- maps grids --------------------------------------------------------
  const mapRows: { text: string; line: number }[] = [];
  for (const r of sections.map ?? []) {
    if (r.text.trim().length === 0) continue;
    mapRows.push({ text: r.text.replace(/\s+$/, ""), line: r.line });
  }
  if (mapRows.length === 0) err("missing [map] section");
  const gridH = mapRows.length;
  const gridW = Math.max(...mapRows.map((r) => r.text.length));
  if (gridW <= 0) err("[map] is empty");
  for (const r of mapRows) {
    if (r.text.length !== gridW) {
      err(`[map] line ${r.line}: row width ${r.text.length} does not match ${gridW} (all rows must be equally wide)`);
    }
  }

  const placeRows: string[] = [];
  for (const r of sections.place ?? []) {
    if (r.text.trim().length === 0 && placeRows.length === 0) continue;
    if (r.text.trim().length === 0) continue;
    placeRows.push(r.text);
  }
  if (placeRows.length > gridH) err(`[place] has ${placeRows.length} rows but [map] has ${gridH}`);
  for (let y = 0; y < placeRows.length; y++) {
    if (placeRows[y]!.length > gridW) err(`[place] row ${y + 1} is wider than the map`);
  }

  // ---- partition into rectangles ----------------------------------------
  type CellInfo = { legend: LegendDef; key: string };
  const cellInfo: (CellInfo | null)[] = new Array(gridW * gridH).fill(null);
  for (let y = 0; y < gridH; y++) {
    const row = mapRows[y]!.text;
    for (let x = 0; x < gridW; x++) {
      const ch = row[x]!;
      const lg = legend.get(ch);
      if (!lg) err(`[map] line ${mapRows[y]!.line} col ${x + 1}: unknown legend character "${ch}"`);
      if (ch === "#") continue;
      if (lg!.doorTex) {
        cellInfo[y * gridW + x] = { legend: lg!, key: `door:${x}:${y}` };
      } else {
        const key = `${lg!.floorH}|${lg!.ceilH}|${lg!.floor}|${lg!.ceil}|${lg!.animFloor}|${lg!.light}|${lg!.zone}|${lg!.flags}|${lg!.tag}|${lg!.doorTex ?? ""}|${lg!.wallOverride ?? ""}`;
        cellInfo[y * gridW + x] = { legend: lg!, key };
      }
    }
  }

  const assigned = new Int16Array(gridW * gridH).fill(-2); // -2 unassigned, -1 solid, >=0 sector id
  const sectors: MapSectorDef[] = [];
  const wallTexBySector: string[] = [];
  const cellAt = (x: number, y: number): CellInfo | null => (x < 0 || y < 0 || x >= gridW || y >= gridH ? null : cellInfo[y * gridW + x] ?? null);
  const isUnassigned = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < gridW && y < gridH && assigned[y * gridW + x] === -2;

  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const idx = y * gridW + x;
      if (assigned[idx] !== -2) continue;
      const info = cellInfo[idx];
      if (!info) {
        assigned[idx] = -1;
        continue;
      }
      if (info.legend.doorTex) {
        // Door cells are always their own 1x1 sector.
        const id = sectors.length;
        assigned[idx] = id;
        const lg = info.legend;
        const zone = zones.get(lg.zone);
        if (!zone) err(`legend "${lg.char}" references unknown zone "${lg.zone}"`);
        sectors.push({
          id,
          x: x * CELL_SIZE, y: y * CELL_SIZE, w: CELL_SIZE, h: CELL_SIZE,
          floorZ: lg.floorH, ceilZ: lg.floorH,
          floorTex: lg.floor, ceilTex: lg.ceil, floorAnim: lg.animFloor, ceilAnim: "",
          light: lg.light, zone: lg.zone, flags: lg.flags,
          door: { openCeilZ: lg.ceilH, key: lg.doorKey, manual: lg.doorManual, secret: (lg.flags & SECTOR_SECRET) !== 0, tag: lg.tag, tex: lg.doorTex ?? "door_wood" },
          moveTag: 0, cellX: x, cellY: y, cellW: 1, cellH: 1,
        });
        wallTexBySector.push(lg.wallOverride ?? zone!.wall);
        continue;
      }
      // Greedy maximal rectangle of equal region key.
      let w = 1;
      while (x + w < gridW && isUnassigned(x + w, y) && cellAt(x + w, y)?.key === info.key) w++;
      let h = 1;
      outer: while (y + h < gridH) {
        for (let k = 0; k < w; k++) {
          if (!isUnassigned(x + k, y + h) || cellAt(x + k, y + h)?.key !== info.key) break outer;
        }
        h++;
      }
      const id = sectors.length;
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) assigned[yy * gridW + xx] = id;
      const lg = info.legend;
      const zone = zones.get(lg.zone);
      if (!zone) err(`legend "${lg.char}" references unknown zone "${lg.zone}"`);
      sectors.push({
        id,
        x: x * CELL_SIZE, y: y * CELL_SIZE, w: w * CELL_SIZE, h: h * CELL_SIZE,
        floorZ: lg.floorH, ceilZ: lg.ceilH,
        floorTex: lg.floor, ceilTex: lg.ceil, floorAnim: lg.animFloor, ceilAnim: "",
        light: lg.light, zone: lg.zone, flags: lg.flags,
        door: null, moveTag: lg.tag, cellX: x, cellY: y, cellW: w, cellH: h,
      });
      wallTexBySector.push(lg.wallOverride ?? zone!.wall);
    }
  }

  // ---- things from [place] and [things] ---------------------------------
  const rawThings: RawThing[] = [];
  const rawSwitches: RawSwitch[] = [];
  for (let y = 0; y < placeRows.length; y++) {
    const row = placeRows[y]!;
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]!;
      if (ch === " " || ch === ".") continue;
      const def = objectDefs.get(ch);
      if (!def) err(`[place] row ${y + 1} col ${x + 1}: unknown object character "${ch}"`);
      rawThings.push({ kind: def!.kind, cx: x, cy: y, props: { ...def!.props }, line: y + 1 });
    }
  }
  for (const { text: raw, line } of sections.things ?? []) {
    if (isEmptyOrComment(raw)) continue;
    const parts = raw.trim().split(/\s+/);
    const kind = parts[0]!;
    if (kind === "switch") {
      // switch <cx> <cy> <dir> tag:<n> tex:<before> alt:<after>
      const cx = Number(parts[1]);
      const cy = Number(parts[2]);
      const dir = (parts[3] ?? "").toLowerCase();
      if (!Number.isInteger(cx) || !Number.isInteger(cy)) err(`[things] line ${line}: switch needs integer cell coords`);
      if (!["n", "e", "s", "w"].includes(dir)) err(`[things] line ${line}: switch dir must be n, e, s or w`);
      const { kv } = parseProps(parts.slice(4), kind, err);
      if (!kv.tag) err(`[things] line ${line}: switch needs tag:<n>`);
      rawSwitches.push({ cx, cy, dir, tag: num(kv.tag, "tag", err), tex: kv.tex ?? "switch_off", alt: kv.alt ?? "switch_on" });
      continue;
    }
    const cx = Number(parts[1]);
    const cy = Number(parts[2]);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) err(`[things] line ${line}: thing "${kind}" needs numeric cell coords`);
    const { kv, flags } = parseProps(parts.slice(3), kind, err);
    for (const f of flags) kv[f] = "1";
    rawThings.push({ kind, cx, cy, props: kv, line });
  }

  const sectorAtCell = (cx: number, cy: number): number => {
    const ix = Math.floor(cx);
    const iy = Math.floor(cy);
    if (ix < 0 || iy < 0 || ix >= gridW || iy >= gridH) return -1;
    return assigned[iy * gridW + ix] ?? -1;
  };

  const things: ThingDef[] = [];
  let start: { x: number; y: number; angle: number } | null = null;
  for (const t of rawThings) {
    const sx = t.cx;
    const sy = t.cy;
    const sid = sectorAtCell(sx, sy);
    const wx = (sx + 0.5) * CELL_SIZE;
    const wy = (sy + 0.5) * CELL_SIZE;
    const angle = t.props.angle !== undefined ? (Number(t.props.angle) * Math.PI) / 180 : Math.PI / 2;
    const z = sid >= 0 ? sectors[sid]!.floorZ : 0;
    if (t.kind === "player_start") {
      if (sid < 0) err(`[things] line ${t.line}: player_start is inside a solid cell`);
      if (!start) start = { x: wx, y: wy, angle };
      continue;
    }
    things.push({ kind: t.kind, x: wx, y: wy, z, angle, props: t.props, cellX: Math.floor(sx), cellY: Math.floor(sy) });
  }
  if (!start) err("no player_start placed (use @ in [place] or 'player_start cx cy' in [things])");

  // ---- walls -------------------------------------------------------------
  const DIRS: { dx: number; dy: number; nx: number; ny: number }[] = [
    { dx: 0, dy: -1, nx: 0, ny: 1 },  // N edge, normal points south into cell
    { dx: 1, dy: 0, nx: -1, ny: 0 },  // E edge, normal points west
    { dx: 0, dy: 1, nx: 0, ny: -1 },  // S edge, normal points north
    { dx: -1, dy: 0, nx: 1, ny: 0 },  // W edge, normal points east
  ];
  const walls: MapWallDef[] = [];
  const sectorWalls: number[][] = sectors.map(() => []);
  for (const s of sectors) {
    const zoneS = zones.get(s.zone);
    if (!zoneS) err(`sector ${s.id} references unknown zone "${s.zone}"`);
    for (let cy = s.cellY; cy < s.cellY + s.cellH; cy++) {
      for (let cx = s.cellX; cx < s.cellX + s.cellW; cx++) {
        const px = cx * CELL_SIZE;
        const py = cy * CELL_SIZE;
        for (const d of DIRS) {
          const nxCell = cx + d.dx;
          const nyCell = cy + d.dy;
          const neighbor = nxCell < 0 || nyCell < 0 || nxCell >= gridW || nyCell >= gridH ? -1 : assigned[nyCell * gridW + nxCell]!;
          const neighborSector = neighbor >= 0 ? neighbor : -1;
          if (neighborSector === s.id) continue;
          let x1: number, y1: number, x2: number, y2: number;
          if (d.dx === 0 && d.dy === -1) { x1 = px; y1 = py; x2 = px + CELL_SIZE; y2 = py; }
          else if (d.dx === 1) { x1 = px + CELL_SIZE; y1 = py; x2 = px + CELL_SIZE; y2 = py + CELL_SIZE; }
          else if (d.dx === 0 && d.dy === 1) { x1 = px; y1 = py + CELL_SIZE; x2 = px + CELL_SIZE; y2 = py + CELL_SIZE; }
          else { x1 = px; y1 = py; x2 = px; y2 = py + CELL_SIZE; }
          let tex = wallTexBySector[s.id]!;
          let upperTex = zoneS!.upper;
          let lowerTex = zoneS!.lower;
          if (neighborSector >= 0) {
            const nb = sectors[neighborSector]!;
            if (nb.door) upperTex = nb.door.tex;
          }
          const wi = walls.length;
          walls.push({ sector: s.id, x1, y1, x2, y2, nx: d.nx, ny: d.ny, neighbor: neighborSector, tex, upperTex, lowerTex, switchTag: 0, altTex: "" });
          sectorWalls[s.id]!.push(wi);
        }
      }
    }
  }

  // ---- switches ----------------------------------------------------------
  const switches: SwitchDef[] = [];
  for (const sw of rawSwitches) {
    const sid = sectorAtCell(sw.cx, sw.cy);
    if (sid < 0) err(`switch at cell (${sw.cx},${sw.cy}) is inside a solid cell`);
    const px = sw.cx * CELL_SIZE;
    const py = sw.cy * CELL_SIZE;
    let coords: [number, number, number, number];
    if (sw.dir === "n") coords = [px, py, px + CELL_SIZE, py];
    else if (sw.dir === "e") coords = [px + CELL_SIZE, py, px + CELL_SIZE, py + CELL_SIZE];
    else if (sw.dir === "s") coords = [px, py + CELL_SIZE, px + CELL_SIZE, py + CELL_SIZE];
    else coords = [px, py, px, py + CELL_SIZE];
    const wi = sectorWalls[sid]!.find((i) => {
      const w = walls[i]!;
      return w.x1 === coords[0] && w.y1 === coords[1] && w.x2 === coords[2] && w.y2 === coords[3];
    });
    if (wi === undefined) err(`switch at cell (${sw.cx},${sw.cy}) dir "${sw.dir}": no wall face found on that side`);
    const wall = walls[wi!]!;
    if (wall.neighbor >= 0) err(`switch at cell (${sw.cx},${sw.cy}) dir "${sw.dir}" must be on a solid wall (neighbour is open)`);
    wall.tex = sw.tex;
    wall.switchTag = sw.tag;
    wall.altTex = sw.alt;
    if (!actions.has(sw.tag)) err(`switch at cell (${sw.cx},${sw.cy}) references tag ${sw.tag} which has no [actions] entry`);
    switches.push({ wallIndex: wi!, tag: sw.tag, altTex: sw.alt });
  }

  // Auto-create open_door actions for tagged doors without explicit actions.
  for (const s of sectors) {
    if (s.door && s.door.tag > 0 && !actions.has(s.door.tag)) actions.set(s.door.tag, { tag: s.door.tag, kind: "open_door" });
  }
  // Validate move actions reference at least one sector.
  for (const [tag, act] of actions) {
    if (act.kind !== "open_door") {
      const count = sectors.filter((s) => s.moveTag === tag).length;
      if (count === 0) err(`action for tag ${tag} (${act.kind}) has no sectors with tag:${tag}`);
    }
  }

  return {
    name: mapName,
    title: header.title ?? mapName,
    mood: header.mood ?? "crypt",
    sky: header.sky ?? "",
    parSeconds: header.par ? Number(header.par) : 600,
    gridW,
    gridH,
    cells: assigned,
    sectors,
    walls,
    sectorWalls,
    things,
    switches,
    actions,
    start: start!,
  };
}
