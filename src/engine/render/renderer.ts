/**
 * World renderer: DOOM/Build-style sector renderer with a per-pixel depth buffer.
 *
 * Pipeline per frame:
 *  1. Clear view to the mood's fog colour, reset z-buffer.
 *  2. Flood-fill sectors from the camera sector through portals (each sector
 *     drawn once, visibility-pruned per portal using the z-buffer).
 *  3. Draw sky pixels where depth is still infinite (if the map has a sky).
 *  4. Draw billboard sprites far-to-near with per-pixel depth tests.
 *
 * Projection: F = 160 (90° horizontal FOV), screen x = 160 + F*u/z,
 *             screen y = horizon - F*(worldZ - camZ)/z, horizon = 84 + tan(pitch)*F.
 */
import { Framebuffer, VIEW_W, VIEW_H } from "../video/framebuffer.ts";
import { getColormap, fogColorIndex, fogLevels, MAX_LEVEL } from "../video/colormap.ts";
import type { ArtAtlas, SpriteSheet, Texture } from "../video/image.ts";
import { mod, clamp } from "../core/math.ts";
import { sectorAtPoint } from "../map/grid.ts";
import type { GridMap } from "../map/grid.ts";

export const RENDER_F = 160;
export const VIEW_CX = 160;
export const VIEW_CY = 84;
const NEAR = 4;
const FAR = 6000;
const MAX_PORTAL_DEPTH = 48;
const TEX_SHIFT = 6; // 64px textures

export interface RenderWall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  nx: number;
  ny: number;
  neighbor: number;
  tex: string;
  upperTex: string;
  lowerTex: string;
}

export interface RenderSector {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  floorZ: number;
  ceilZ: number;
  floorTex: string;
  ceilTex: string;
  floorAnim: string;
  ceilAnim: string;
  /** Current light 0..1 (already includes flicker). */
  lightNow: number;
  sky: boolean;
}

export interface RenderWorld extends GridMap {
  sectors: RenderSector[];
  wallsBySector: RenderWall[][];
  mood: string;
  sky: string;
}

export interface Camera {
  x: number;
  y: number;
  /** Eye height in world units. */
  z: number;
  yaw: number;
  /** Radians; positive looks up. */
  pitch: number;
}

export interface RenderSprite {
  x: number;
  y: number;
  /** Feet Z in world units. */
  z: number;
  sheet: SpriteSheet;
  /** Frame column in the sheet. */
  col: number;
  /** Rotation row in the sheet (0 for 1-row sheets). */
  row: number;
  light: number;
  worldW?: number;
  worldH?: number;
}

/** Rotation row for an 8-rotation sprite (see docs/art-style-guide.md). */
export function spriteRotationRow(facing: number, sx: number, sy: number, camX: number, camY: number): number {
  const toCam = Math.atan2(camY - sy, camX - sx);
  const rel = facing - toCam;
  return ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8;
}

interface PortalEntry {
  sector: number;
  depth: number;
}

export class WorldRenderer {
  readonly width = VIEW_W;
  readonly height = VIEW_H;
  readonly F = RENDER_F;
  readonly zbuf = new Float32Array(VIEW_W * VIEW_H);
  private visited = new Uint32Array(64);
  private visitToken = 0;

  // Cached per-frame state (avoids passing many params).
  private fb!: Framebuffer;
  private atlas!: ArtAtlas;
  private world!: RenderWorld;
  private cmap!: Uint8Array;
  private mood = "crypt";
  private camX = 0;
  private camY = 0;
  private camZ = 0;
  private fx = 1;
  private fy = 0;
  private rx = 0;
  private ry = 1;
  private horizon = VIEW_CY;

  render(fb: Framebuffer, atlas: ArtAtlas, world: RenderWorld, cam: Camera, sprites: RenderSprite[], timeSec: number): void {
    this.fb = fb;
    this.atlas = atlas;
    this.world = world;
    fb.clearView(fogColorIndex(world.mood));
    this.zbuf.fill(Infinity);

    this.cmap = getColormap(world.mood);
    this.mood = world.mood;
    this.camX = cam.x;
    this.camY = cam.y;
    this.camZ = cam.z;
    this.fx = Math.cos(cam.yaw);
    this.fy = Math.sin(cam.yaw);
    this.rx = -this.fy;
    this.ry = this.fx;
    const pitchPx = clamp(Math.tan(cam.pitch) * this.F, -140, 140);
    this.horizon = VIEW_CY + pitchPx;

    const camSector = sectorAtPoint(world, cam.x, cam.y);
    if (camSector >= 0) {
      const n = world.sectors.length;
      if (this.visited.length < n) this.visited = new Uint32Array(n);
      this.visitToken++;
      if (this.visitToken === 0xffffffff) {
        this.visited.fill(0);
        this.visitToken = 1;
      }
      const token = this.visitToken;
      const visited = this.visited;
      visited[camSector] = token;
      const queue: PortalEntry[] = [{ sector: camSector, depth: 0 }];
      let head = 0;
      while (head < queue.length) {
        const entry = queue[head++]!;
        const s = world.sectors[entry.sector]!;
        this.drawSectorFloor(s, timeSec);
        this.drawSectorCeiling(s, timeSec);
        this.drawSectorWalls(s, timeSec);
        if (entry.depth >= MAX_PORTAL_DEPTH) continue;
        const walls = world.wallsBySector[entry.sector]!;
        for (let wi = 0; wi < walls.length; wi++) {
          const w = walls[wi]!;
          const nb = w.neighbor;
          if (nb < 0 || visited[nb] === token) continue;
          if (!this.portalVisible(s, w)) continue;
          visited[nb] = token;
          queue.push({ sector: nb, depth: entry.depth + 1 });
        }
      }
      if (world.sky) this.drawSky(timeSec);
    }

    // Sprites, far to near.
    if (sprites.length > 0) this.drawSprites(sprites);
  }

  private tex(name: string): Texture | undefined {
    return this.atlas.textures.get(name);
  }

  /** Resolve a sector's floor/ceiling texture, handling animated bases ("water" -> water_0..3). */
  private resolveTex(base: string, anim: string, timeSec: number): Texture | undefined {
    if (anim) {
      const frame = Math.floor(timeSec / 0.16) % 4;
      const t = this.atlas.textures.get(`${anim}_${frame}`);
      if (t) return t;
    }
    return this.atlas.textures.get(base);
  }

  private drawSectorFloor(s: RenderSector, timeSec: number): void {
    const camZ = this.camZ;
    if (s.floorZ >= camZ) return;
    const tex = this.resolveTex(s.floorTex, s.floorAnim, timeSec);
    if (!tex) return;
    const camDist = camZ - s.floorZ;
    const F = this.F;
    const horizon = this.horizon;
    const zbuf = this.zbuf;
    const px = this.fb.pixels;
    const cmap = this.cmap;
    const fogRate = fogLevels(this.mood, 1000) / 1000;
    const base = (1 - clamp(s.lightNow, 0, 1)) * MAX_LEVEL;
    const fx = this.fx, fy = this.fy, rx = this.rx, ry = this.ry;
    const camX = this.camX, camY = this.camY;
    const tw = tex.w, th = tex.h, tp = tex.pixels;
    const maskW = tw - 1, maskH = th - 1;
    const sx0 = s.x, sy0 = s.y, sx1 = s.x + s.w, sy1 = s.y + s.h;

    const yStart = Math.max(0, Math.floor(horizon - 0.5) + 1);
    for (let y = yStart; y < VIEW_H; y++) {
      const dy = y + 0.5 - horizon;
      if (dy <= 0) continue;
      const zRow = (camDist * F) / dy;
      if (zRow > FAR) continue;
      const k = zRow / F;
      const wx0 = camX + fx * zRow - rx * 160 * k;
      const wy0 = camY + fy * zRow - ry * 160 * k;
      const stepX = rx * k;
      const stepY = ry * k;
      // Clip param c (pixel-centre x) to sector rect.
      let c0 = 0, c1 = VIEW_W;
      if (Math.abs(stepX) < 1e-9) {
        if (wx0 < sx0 || wx0 > sx1) continue;
      } else {
        let tA = (sx0 - wx0) / stepX;
        let tB = (sx1 - wx0) / stepX;
        if (tA > tB) { const tt = tA; tA = tB; tB = tt; }
        if (tA > c0) c0 = tA;
        if (tB < c1) c1 = tB;
      }
      if (Math.abs(stepY) < 1e-9) {
        if (wy0 < sy0 || wy0 > sy1) continue;
      } else {
        let tA = (sy0 - wy0) / stepY;
        let tB = (sy1 - wy0) / stepY;
        if (tA > tB) { const tt = tA; tA = tB; tB = tt; }
        if (tA > c0) c0 = tA;
        if (tB < c1) c1 = tB;
      }
      if (c1 <= c0) continue;
      let x0 = Math.ceil(c0 - 0.5 - 1e-6);
      let x1 = Math.floor(c1 - 0.5 + 1e-6);
      if (x0 < 0) x0 = 0;
      if (x1 > VIEW_W - 1) x1 = VIEW_W - 1;
      if (x1 < x0) continue;

      const level = clamp(Math.round(base + fogRate * zRow), 0, MAX_LEVEL);
      const cmBase = level << 8;
      let rowIdx = y * VIEW_W + x0;
      let txf = wx0 + stepX * (x0 + 0.5);
      let tyf = wy0 + stepY * (x0 + 0.5);
      for (let x = x0; x <= x1; x++, rowIdx++, txf += stepX, tyf += stepY) {
        if (zRow < zbuf[rowIdx]!) {
          const u = Math.floor(txf) & maskW;
          const v = Math.floor(tyf) & maskH;
          zbuf[rowIdx] = zRow;
          px[rowIdx] = cmap[cmBase + tp[v * tw + u]!]!;
        }
      }
    }
  }

  private drawSectorCeiling(s: RenderSector, timeSec: number): void {
    if (s.sky) return;
    const camZ = this.camZ;
    if (s.ceilZ <= camZ) return;
    const tex = this.resolveTex(s.ceilTex, s.ceilAnim, timeSec);
    if (!tex) return;
    const camDist = s.ceilZ - camZ;
    const F = this.F;
    const horizon = this.horizon;
    const zbuf = this.zbuf;
    const px = this.fb.pixels;
    const cmap = this.cmap;
    const fogRate = fogLevels(this.mood, 1000) / 1000;
    const base = (1 - clamp(s.lightNow, 0, 1)) * MAX_LEVEL;
    const fx = this.fx, fy = this.fy, rx = this.rx, ry = this.ry;
    const camX = this.camX, camY = this.camY;
    const tw = tex.w, th = tex.h, tp = tex.pixels;
    const maskW = tw - 1, maskH = th - 1;
    const sx0 = s.x, sy0 = s.y, sx1 = s.x + s.w, sy1 = s.y + s.h;

    const yEnd = Math.min(VIEW_H - 1, Math.ceil(horizon - 0.5) - 1);
    for (let y = 0; y <= yEnd; y++) {
      const dy = horizon - (y + 0.5);
      if (dy <= 0) continue;
      const zRow = (camDist * F) / dy;
      if (zRow > FAR) continue;
      const k = zRow / F;
      const wx0 = camX + fx * zRow - rx * 160 * k;
      const wy0 = camY + fy * zRow - ry * 160 * k;
      const stepX = rx * k;
      const stepY = ry * k;
      let c0 = 0, c1 = VIEW_W;
      if (Math.abs(stepX) < 1e-9) {
        if (wx0 < sx0 || wx0 > sx1) continue;
      } else {
        let tA = (sx0 - wx0) / stepX;
        let tB = (sx1 - wx0) / stepX;
        if (tA > tB) { const tt = tA; tA = tB; tB = tt; }
        if (tA > c0) c0 = tA;
        if (tB < c1) c1 = tB;
      }
      if (Math.abs(stepY) < 1e-9) {
        if (wy0 < sy0 || wy0 > sy1) continue;
      } else {
        let tA = (sy0 - wy0) / stepY;
        let tB = (sy1 - wy0) / stepY;
        if (tA > tB) { const tt = tA; tA = tB; tB = tt; }
        if (tA > c0) c0 = tA;
        if (tB < c1) c1 = tB;
      }
      if (c1 <= c0) continue;
      let x0 = Math.ceil(c0 - 0.5 - 1e-6);
      let x1 = Math.floor(c1 - 0.5 + 1e-6);
      if (x0 < 0) x0 = 0;
      if (x1 > VIEW_W - 1) x1 = VIEW_W - 1;
      if (x1 < x0) continue;

      const level = clamp(Math.round(base + fogRate * zRow), 0, MAX_LEVEL);
      const cmBase = level << 8;
      let rowIdx = y * VIEW_W + x0;
      let txf = wx0 + stepX * (x0 + 0.5);
      let tyf = wy0 + stepY * (x0 + 0.5);
      for (let x = x0; x <= x1; x++, rowIdx++, txf += stepX, tyf += stepY) {
        if (zRow < zbuf[rowIdx]!) {
          const u = Math.floor(txf) & maskW;
          const v = Math.floor(tyf) & maskH;
          zbuf[rowIdx] = zRow;
          px[rowIdx] = cmap[cmBase + tp[v * tw + u]!]!;
        }
      }
    }
  }

  private drawSectorWalls(s: RenderSector, timeSec: number): void {
    const walls = this.world.wallsBySector[s.id]!;
    for (let i = 0; i < walls.length; i++) this.drawWall(s, walls[i]!, timeSec);
  }

  private drawWall(s: RenderSector, w: RenderWall, timeSec: number): void {
    const camX = this.camX, camY = this.camY, camZ = this.camZ;
    // Backface cull: camera must be on the inward-normal side.
    if (w.nx * (camX - w.x1) + w.ny * (camY - w.y1) <= 0) return;

    const fx = this.fx, fy = this.fy, rx = this.rx, ry = this.ry;
    let ax = w.x1 - camX, ay = w.y1 - camY;
    let bx = w.x2 - camX, by = w.y2 - camY;
    let az = ax * fx + ay * fy;
    let bz = bx * fx + by * fy;
    if (az < NEAR && bz < NEAR) return;
    let au = ax * rx + ay * ry;
    let bu = bx * rx + by * ry;
    const wallLen = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    let sa = 0;
    let sb = wallLen;
    if (az < NEAR) {
      const t = (NEAR - az) / (bz - az);
      az = NEAR;
      au += (bu - au) * t;
      sa += (sb - sa) * t;
    } else if (bz < NEAR) {
      const t = (NEAR - bz) / (az - bz);
      bz = NEAR;
      bu += (au - bu) * t;
      sb += (sa - sb) * t;
    }
    const F = this.F;
    let xa = VIEW_CX + (F * au) / az;
    let xb = VIEW_CX + (F * bu) / bz;
    let za = az, zb = bz, sA = sa, sB = sb;
    if (xa > xb) {
      const t = xa; xa = xb; xb = t;
      const tz = za; za = zb; zb = tz;
      const ts = sA; sA = sB; sB = ts;
    }
    if (xb < 0 || xa > VIEW_W) return;
    const xStart = Math.max(0, Math.ceil(xa - 0.5 - 1e-6));
    const xEnd = Math.min(VIEW_W - 1, Math.floor(xb - 0.5 + 1e-6));
    if (xEnd < xStart) return;

    // Build vertical sections for this wall.
    interface Span { top: number; bot: number; tex: Texture }
    const spans: Span[] = [];
    const addSpan = (bot: number, top: number, texName: string): void => {
      if (top - bot < 0.01) return;
      const tex = this.tex(texName);
      if (tex) spans.push({ top, bot, tex });
    };
    if (w.neighbor < 0) {
      addSpan(s.floorZ, s.ceilZ, w.tex);
    } else {
      const nb = this.world.sectors[w.neighbor]!;
      if (nb.floorZ > s.floorZ) addSpan(s.floorZ, Math.min(nb.floorZ, s.ceilZ), w.lowerTex);
      if (nb.ceilZ < s.ceilZ) addSpan(Math.max(nb.ceilZ, s.floorZ), s.ceilZ, w.upperTex);
    }
    if (spans.length === 0) return;

    const zbuf = this.zbuf;
    const px = this.fb.pixels;
    const cmap = this.cmap;
    const fogRate = fogLevels(this.mood, 1000) / 1000;
    const base = (1 - clamp(s.lightNow, 0, 1)) * MAX_LEVEL;
    // Doom-style fake contrast: E/W walls slightly darker, N/S slightly brighter.
    const contrast = Math.abs(w.nx) > 0.5 ? 1.0 : -1.0;
    const invZa = 1 / za, invZb = 1 / zb;
    const sOverZa = sA * invZa, sOverZb = sB * invZb;
    const dx = xb - xa;
    const horizon = this.horizon;

    for (let x = xStart; x <= xEnd; x++) {
      const t = (x + 0.5 - xa) / dx;
      const invZ = invZa + (invZb - invZa) * t;
      const z = 1 / invZ;
      if (z > FAR) continue;
      const s = (sOverZa + (sOverZb - sOverZa) * t) * z;
      const level = clamp(Math.round(base + contrast + fogRate * z), 0, MAX_LEVEL);
      const cmBase = level << 8;
      const texU = Math.floor(s);
      for (let si = 0; si < spans.length; si++) {
        const sp = spans[si]!;
        const topY = horizon - ((sp.top - camZ) * F) / z;
        const botY = horizon - ((sp.bot - camZ) * F) / z;
        let y0 = Math.ceil(topY - 0.5 - 1e-6);
        let y1 = Math.floor(botY - 0.5 + 1e-6);
        if (y0 < 0) y0 = 0;
        if (y1 > VIEW_H - 1) y1 = VIEW_H - 1;
        if (y1 < y0) continue;
        const tex = sp.tex;
        const tw = tex.w, th = tex.h, tp = tex.pixels;
        const u = texU & (tw - 1);
        const maskH = th - 1;
        // Vertical texture coordinate at first row.
        let vf = ((y0 + 0.5 - topY) * z) / F;
        const dv = z / F;
        let idx = y0 * VIEW_W + x;
        for (let y = y0; y <= y1; y++, idx += VIEW_W, vf += dv) {
          if (z < zbuf[idx]!) {
            const v = Math.floor(vf) & maskH;
            zbuf[idx] = z;
            px[idx] = cmap[cmBase + tp[v * tw + u]!]!;
          }
        }
      }
    }
  }

  /** Cheap portal visibility test using the z-buffer (parent sector already drawn). */
  private portalVisible(s: RenderSector, w: RenderWall): boolean {
    const nb = this.world.sectors[w.neighbor]!;
    const lo = Math.max(s.floorZ, nb.floorZ);
    const hi = Math.min(s.ceilZ, nb.ceilZ);
    if (hi - lo < 0.5) return false;
    const fx = this.fx, fy = this.fy;
    // Depth of both endpoints; if either is behind near plane just assume visible.
    const az = (w.x1 - this.camX) * fx + (w.y1 - this.camY) * fy;
    const bz = (w.x2 - this.camX) * fx + (w.y2 - this.camY) * fy;
    if (az < NEAR || bz < NEAR) return true;
    const rx = this.rx, ry = this.ry;
    const au = (w.x1 - this.camX) * rx + (w.y1 - this.camY) * ry;
    const bu = (w.x2 - this.camX) * rx + (w.y2 - this.camY) * ry;
    const F = this.F;
    const xa = VIEW_CX + (F * au) / az;
    const xb = VIEW_CX + (F * bu) / bz;
    const camZ = this.camZ;
    const horizon = this.horizon;
    for (let k = 0; k < 3; k++) {
      const t = k === 0 ? 0.5 : k === 1 ? 0.25 : 0.75;
      const z = az + (bz - az) * t;
      const x = xa + (xb - xa) * t;
      const xi = Math.floor(x);
      if (xi < 0 || xi >= VIEW_W) continue;
      const top = horizon - ((hi - camZ) * F) / z;
      const bot = horizon - ((lo - camZ) * F) / z;
      const yMid = (top + bot) * 0.5;
      const ys = [yMid, top + (bot - top) * 0.25, top + (bot - top) * 0.75];
      for (const yy of ys) {
        const yi = Math.floor(yy);
        if (yi < 0 || yi >= VIEW_H) continue;
        if (this.zbuf[yi * VIEW_W + xi]! > z - 0.5) return true;
      }
    }
    return false;
  }

  private drawSky(timeSec: number): void {
    const tex = this.tex(this.world.sky);
    if (!tex) return;
    void timeSec;
    const zbuf = this.zbuf;
    const px = this.fb.pixels;
    const tw = tex.w, th = tex.h, tp = tex.pixels;
    // Tint the sky texture with the current mood colormap so night/rain/dusk read correctly.
    const skyLevel =
      this.mood === "day" ? 2 : this.mood === "dusk" ? 8 : this.mood === "fog" || this.mood === "snow" ? 10 : this.mood === "rain" ? 12 : this.mood === "night" || this.mood === "snow_night" ? 15 : 0;
    const cmap = this.cmap;
    const cmBase = skyLevel * 256;
    const yaw = Math.atan2(this.fy, this.fx);
    const F = this.F;
    for (let x = 0; x < VIEW_W; x++) {
      const ang = yaw + Math.atan((x + 0.5 - VIEW_CX) / F);
      const u = Math.floor(((ang / (Math.PI * 2)) * 512)) & (tw - 1);
      for (let y = 0; y < VIEW_H; y++) {
        const idx = y * VIEW_W + x;
        if (zbuf[idx] !== Infinity) continue;
        const v = (y - this.horizon + 200) & (th - 1);
        px[idx] = cmap[cmBase + tp[v * tw + u]!]!;
      }
    }
  }

  private drawSprites(sprites: RenderSprite[]): void {
    const camX = this.camX, camY = this.camY, camZ = this.camZ;
    const fx = this.fx, fy = this.fy, rx = this.rx, ry = this.ry;
    const F = this.F, horizon = this.horizon;
    const zbuf = this.zbuf;
    const px = this.fb.pixels;
    const cmap = this.cmap;
    const fogRate = fogLevels(this.mood, 1000) / 1000;

    // Sort far to near.
    const order: Array<{ s: RenderSprite; z: number; u: number }> = [];
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i]!;
      const dx = s.x - camX, dy = s.y - camY;
      const z = dx * fx + dy * fy;
      if (z < 10 || z > FAR) continue;
      order.push({ s, z, u: dx * rx + dy * ry });
    }
    order.sort((a, b) => b.z - a.z);

    for (let oi = 0; oi < order.length; oi++) {
      const { s, z, u } = order[oi]!;
      const sheet = s.sheet;
      const worldW = s.worldW ?? sheet.worldW;
      const worldH = s.worldH ?? sheet.worldH;
      const scale = F / z;
      const wPx = worldW * scale;
      const hPx = worldH * scale;
      if (wPx < 0.5 || hPx < 0.5) continue;
      const cx = VIEW_CX + u * scale;
      const xLeft = cx - wPx * 0.5;
      const yBottom = horizon - (s.z - camZ) * scale;
      const yTop = yBottom - hPx;
      if (xLeft + wPx < 0 || xLeft >= VIEW_W || yTop >= VIEW_H || yBottom < 0) continue;
      const x0 = Math.max(0, Math.floor(xLeft));
      const x1 = Math.min(VIEW_W - 1, Math.ceil(xLeft + wPx) - 1);
      const y0 = Math.max(0, Math.floor(yTop));
      const y1 = Math.min(VIEW_H - 1, Math.ceil(yBottom) - 1);
      if (x1 < x0 || y1 < y0) continue;

      const fw = sheet.fw, fh = sheet.fh;
      const sheetW = sheet.cols * fw;
      const frameCol = ((s.col % sheet.cols) + sheet.cols) % sheet.cols;
      const rotRow = ((s.row % sheet.rows) + sheet.rows) % sheet.rows;
      const baseOffset = rotRow * fh * sheetW + frameCol * fw;
      const pixels = sheet.pixels;
      const level = clamp(Math.round((1 - clamp(s.light, 0, 1)) * MAX_LEVEL + fogRate * z), 0, MAX_LEVEL);
      const cmBase = level << 8;
      const stepU = fw / wPx;
      const stepV = fh / hPx;

      for (let x = x0; x <= x1; x++) {
        let tu = Math.floor((x + 0.5 - xLeft) * stepU);
        if (tu < 0) tu = 0;
        else if (tu >= fw) tu = fw - 1;
        let vf = (y0 + 0.5 - yTop) * stepV;
        let idx = y0 * VIEW_W + x;
        for (let y = y0; y <= y1; y++, idx += VIEW_W, vf += stepV) {
          let tv = Math.floor(vf);
          if (tv < 0) tv = 0;
          else if (tv >= fh) tv = fh - 1;
          const c = pixels[baseOffset + tv * sheetW + tu]!;
          if (c < 0) continue;
          if (z < zbuf[idx]!) {
            px[idx] = cmap[cmBase + c]!;
          }
        }
      }
    }
  }
}
