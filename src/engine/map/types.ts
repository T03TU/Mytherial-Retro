/** Compiled map data structures. Immutable definitions produced by the compiler. */

export const CELL_SIZE = 64;

export const SECTOR_WATER = 1;
export const SECTOR_EXIT = 2;
export const SECTOR_SECRET = 4;
export const SECTOR_FLICKER = 8;
export const SECTOR_SKY = 16;

export type KeyColor = "gold" | "iron";

export interface SectorDoorDef {
  /** Ceiling height when fully open. */
  openCeilZ: number;
  key: KeyColor | null;
  /** False = cannot be opened directly with Use (opened only by a tag action). */
  manual: boolean;
  secret: boolean;
  tag: number;
  /** Door face texture (upper wall seen from neighbours). */
  tex: string;
}

export interface MapSectorDef {
  id: number;
  /** Axis-aligned world rect. */
  x: number;
  y: number;
  w: number;
  h: number;
  floorZ: number;
  ceilZ: number;
  floorTex: string;
  ceilTex: string;
  /** Animated floor base name (e.g. "water") overrides floorTex visually. */
  floorAnim: string;
  ceilAnim: string;
  light: number;
  zone: string;
  flags: number;
  door: SectorDoorDef | null;
  /** Sector tag for move actions (0 = none). */
  moveTag: number;
  cellX: number;
  cellY: number;
  cellW: number;
  cellH: number;
}

export interface MapWallDef {
  /** Owning sector (the wall face is drawn when viewing from this sector). */
  sector: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Unit normal pointing into the owning sector. */
  nx: number;
  ny: number;
  /** Neighbour sector or -1 for solid. */
  neighbor: number;
  /** Texture for solid walls. */
  tex: string;
  /** Texture for the upper section when neighbour has a lower ceiling. */
  upperTex: string;
  /** Texture for the lower section when neighbour has a higher floor. */
  lowerTex: string;
  /** Switch tag (0 = not a switch). */
  switchTag: number;
  altTex: string;
}

export interface ThingDef {
  kind: string;
  x: number;
  y: number;
  /** Floor height of the cell the thing was placed in. */
  z: number;
  /** Facing angle in radians (0 = east, clockwise positive on the map). */
  angle: number;
  props: Record<string, string>;
  cellX: number;
  cellY: number;
}

export interface SwitchDef {
  /** Index into MapDef.walls. */
  wallIndex: number;
  tag: number;
  altTex: string;
}

export type ActionDef =
  | { tag: number; kind: "open_door" }
  | { tag: number; kind: "move_floor" | "move_ceil"; delta: number; speed: number; wait: number; once: boolean };

export interface MapDef {
  name: string;
  title: string;
  mood: string;
  sky: string;
  parSeconds: number;
  gridW: number;
  gridH: number;
  /** Sector id per cell, or -1 for solid. */
  cells: Int16Array;
  sectors: MapSectorDef[];
  walls: MapWallDef[];
  /** Global wall indices per sector. */
  sectorWalls: number[][];
  things: ThingDef[];
  switches: SwitchDef[];
  actions: Map<number, ActionDef>;
  /** Player start position (world units) and yaw (radians). */
  start: { x: number; y: number; angle: number };
}
