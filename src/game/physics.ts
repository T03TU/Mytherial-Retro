/** Circle-vs-grid collision and movement helpers. Pure logic, DOM-free. */
import { CELL_SIZE } from "../engine/map/types.ts";
import type { GridWorld } from "../engine/map/grid.ts";
import { cellSector, sectorAtPoint } from "../engine/map/grid.ts";

export interface CellGeometry {
  floorZ: number;
  ceilZ: number;
}

export interface PhysicsWorld extends GridWorld {
  sectors: CellGeometry[];
}

export interface CircleBody {
  x: number;
  y: number;
  radius: number;
  /** Feet height. */
  z: number;
  height: number;
}

const EPS = 1e-4;

/** Is a sector passable for a body whose feet are at feetZ and which needs `height` clearance? */
export function sectorPassable(world: PhysicsWorld, sid: number, feetZ: number, height: number, stepUp: number): boolean {
  if (sid < 0) return false;
  const s = world.sectors[sid]!;
  if (s.floorZ > feetZ + stepUp + EPS) return false;
  const base = Math.max(feetZ, s.floorZ);
  if (s.ceilZ - base < height - EPS) return false;
  return true;
}

/** True if the whole circle at (x,y) fits in passable sectors. */
export function canOccupy(world: PhysicsWorld, x: number, y: number, radius: number, feetZ: number, height: number, stepUp: number): boolean {
  const minCx = Math.floor((x - radius) / CELL_SIZE);
  const maxCx = Math.floor((x + radius) / CELL_SIZE);
  const minCy = Math.floor((y - radius) / CELL_SIZE);
  const maxCy = Math.floor((y + radius) / CELL_SIZE);
  const r2 = (radius - EPS) * (radius - EPS);
  for (let cy = minCy; cy <= maxCy; cy++) {
    for (let cx = minCx; cx <= maxCx; cx++) {
      const rx = cx * CELL_SIZE;
      const ry = cy * CELL_SIZE;
      const qx = x < rx ? rx : x > rx + CELL_SIZE ? rx + CELL_SIZE : x;
      const qy = y < ry ? ry : y > ry + CELL_SIZE ? ry + CELL_SIZE : y;
      const dx = x - qx;
      const dy = y - qy;
      if (dx * dx + dy * dy >= r2) continue;
      const sid = cellSector(world, cx, cy);
      if (!sectorPassable(world, sid, feetZ, height, stepUp)) return false;
    }
  }
  return true;
}

/** Push the circle out of any impassable cells. Returns corrected position and whether a collision occurred. */
export function resolveCircle(
  world: PhysicsWorld,
  x: number,
  y: number,
  radius: number,
  feetZ: number,
  height: number,
  stepUp: number,
  iterations = 4,
): { x: number; y: number; hit: boolean } {
  let hit = false;
  for (let it = 0; it < iterations; it++) {
    let pushed = false;
    const minCx = Math.floor((x - radius) / CELL_SIZE);
    const maxCx = Math.floor((x + radius) / CELL_SIZE);
    const minCy = Math.floor((y - radius) / CELL_SIZE);
    const maxCy = Math.floor((y + radius) / CELL_SIZE);
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const rx = cx * CELL_SIZE;
        const ry = cy * CELL_SIZE;
        const qx = x < rx ? rx : x > rx + CELL_SIZE ? rx + CELL_SIZE : x;
        const qy = y < ry ? ry : y > ry + CELL_SIZE ? ry + CELL_SIZE : y;
        let dx = x - qx;
        let dy = y - qy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= radius * radius) continue;
        const sid = cellSector(world, cx, cy);
        if (sectorPassable(world, sid, feetZ, height, stepUp)) continue;
        pushed = true;
        hit = true;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          const push = radius - d + 0.01;
          x += (dx / d) * push;
          y += (dy / d) * push;
        } else {
          // Circle centre is inside the blocked cell: push out along the nearest edge.
          const left = x - rx;
          const right = rx + CELL_SIZE - x;
          const top = y - ry;
          const bottom = ry + CELL_SIZE - y;
          const m = Math.min(left, right, top, bottom);
          if (m === left) x = rx - radius - 0.01;
          else if (m === right) x = rx + CELL_SIZE + radius + 0.01;
          else if (m === top) y = ry - radius - 0.01;
          else y = ry + CELL_SIZE + radius + 0.01;
        }
      }
    }
    if (!pushed) break;
  }
  return { x, y, hit };
}

/**
 * Move a circle by (dx, dy) with wall sliding. Body's z is treated as fixed feet height
 * for clearance checks (stepping up is handled by the caller after the move).
 */
export function moveCircle(
  world: PhysicsWorld,
  x: number,
  y: number,
  radius: number,
  feetZ: number,
  height: number,
  stepUp: number,
  dx: number,
  dy: number,
): { x: number; y: number; hit: boolean } {
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 10));
  const sx = dx / steps;
  const sy = dy / steps;
  let cx = x;
  let cy = y;
  let hit = false;
  for (let i = 0; i < steps; i++) {
    const res = resolveCircle(world, cx + sx, cy + sy, radius, feetZ, height, stepUp);
    cx = res.x;
    cy = res.y;
    if (res.hit) hit = true;
  }
  return { x: cx, y: cy, hit };
}

/** Floor height at a point, or null if solid/out of bounds. */
export function floorAt(world: PhysicsWorld, x: number, y: number): number | null {
  const sid = sectorAtPoint(world, x, y);
  if (sid < 0) return null;
  return world.sectors[sid]!.floorZ;
}

export function sectorAt(world: PhysicsWorld, x: number, y: number): number {
  return sectorAtPoint(world, x, y);
}

/** True if a body standing at (x,y,feetZ) overlaps the given sector's cell rect (used for door blocking). */
export function bodyOverlapsCell(body: { x: number; y: number; radius: number }, cx: number, cy: number): boolean {
  const rx = cx * CELL_SIZE;
  const ry = cy * CELL_SIZE;
  const qx = body.x < rx ? rx : body.x > rx + CELL_SIZE ? rx + CELL_SIZE : body.x;
  const qy = body.y < ry ? ry : body.y > ry + CELL_SIZE ? ry + CELL_SIZE : body.y;
  const dx = body.x - qx;
  const dy = body.y - qy;
  return dx * dx + dy * dy < body.radius * body.radius;
}
