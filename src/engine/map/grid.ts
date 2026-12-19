/** Grid-based queries over a compiled/runtime map: sector lookup, LOS, A* pathfinding. */
import { CELL_SIZE } from "./types.ts";

export interface GridMap {
  gridW: number;
  gridH: number;
  cells: Int16Array;
}

export interface HeightSector {
  floorZ: number;
  ceilZ: number;
}

export interface GridWorld extends GridMap {
  sectors: HeightSector[];
}

export function cellSector(map: GridMap, cx: number, cy: number): number {
  if (cx < 0 || cy < 0 || cx >= map.gridW || cy >= map.gridH) return -1;
  return map.cells[cy * map.gridW + cx] ?? -1;
}

export function sectorAtPoint(map: GridMap, x: number, y: number): number {
  return cellSector(map, Math.floor(x / CELL_SIZE), Math.floor(y / CELL_SIZE));
}

/**
 * True if a straight line from (x1,y1,z1) to (x2,y2,z2) is unobstructed.
 * `blocker` is the minimum clear opening height required in any sector crossed
 * (use 0 for a general "is there any opening" test).
 */
export function hasLineOfSight(world: GridWorld, x1: number, y1: number, x2: number, y2: number, z1 = 40, z2 = 40, pad = 4): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len / 12));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    const pz = z1 + (z2 - z1) * t;
    const sid = sectorAtPoint(world, px, py);
    if (sid < 0) return false;
    const s = world.sectors[sid]!;
    if (pz <= s.floorZ + pad || pz >= s.ceilZ - pad) return false;
  }
  return true;
}

/** True if the point is inside a solid cell or outside the map. */
export function isSolidAt(map: GridMap, x: number, y: number): boolean {
  return sectorAtPoint(map, x, y) < 0;
}

/**
 * A* path over cells. Returns a list of world-space waypoints (cell centres)
 * excluding the starting cell, or null if unreachable.
 * `canEnter(cx, cy)` decides traversability.
 */
export function findPath(
  world: GridWorld,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  feetZ: number,
  height: number,
  maxStepUp = 40,
  maxNodes = 900,
): Array<{ x: number; y: number }> | null {
  const gw = world.gridW;
  const gh = world.gridH;
  const sx = Math.floor(startX / CELL_SIZE);
  const sy = Math.floor(startY / CELL_SIZE);
  const gx = Math.floor(goalX / CELL_SIZE);
  const gy = Math.floor(goalY / CELL_SIZE);
  if (sx === gx && sy === gy) return [];
  const canEnter = (cx: number, cy: number): boolean => {
    if (cx < 0 || cy < 0 || cx >= gw || cy >= gh) return false;
    const sid = world.cells[cy * gw + cx]!;
    if (sid < 0) return false;
    const s = world.sectors[sid]!;
    if (s.floorZ > feetZ + maxStepUp) return false;
    if (s.ceilZ < Math.max(feetZ, s.floorZ) + height) return false;
    return true;
  };
  if (!canEnter(gx, gy)) return null;
  const size = gw * gh;
  const gScore = new Float32Array(size).fill(Infinity);
  const fScore = new Float32Array(size).fill(Infinity);
  const came = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const open: number[] = [];
  const startIdx = sy * gw + sx;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(gx - sx, gy - sy);
  open.push(startIdx);
  let expanded = 0;
  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ];
  while (open.length > 0 && expanded < maxNodes) {
    // Pop lowest f (linear scan is fine for small open sets).
    let bestI = 0;
    for (let i = 1; i < open.length; i++) if (fScore[open[i]!]! < fScore[open[bestI]!]!) bestI = i;
    const cur = open[bestI]!;
    open[bestI] = open[open.length - 1]!;
    open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    expanded++;
    const cx = cur % gw;
    const cy = Math.floor(cur / gw);
    if (cx === gx && cy === gy) {
      const path: Array<{ x: number; y: number }> = [];
      let n = cur;
      while (n !== startIdx && n >= 0) {
        path.push({ x: (n % gw + 0.5) * CELL_SIZE, y: (Math.floor(n / gw) + 0.5) * CELL_SIZE });
        n = came[n]!;
      }
      path.reverse();
      return path;
    }
    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx!;
      const ny = cy + dy!;
      if (!canEnter(nx, ny)) continue;
      if (dx !== 0 && dy !== 0) {
        // no corner cutting
        if (!canEnter(cx + dx!, cy) || !canEnter(cx, cy + dy!)) continue;
      }
      const ni = ny * gw + nx;
      if (closed[ni]) continue;
      const tentative = gScore[cur]! + cost!;
      if (tentative < gScore[ni]!) {
        came[ni] = cur;
        gScore[ni] = tentative;
        fScore[ni] = tentative + Math.hypot(gx - nx, gy - ny);
        open.push(ni);
      }
    }
  }
  return null;
}
