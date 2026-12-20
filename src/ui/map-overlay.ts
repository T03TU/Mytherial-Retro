import { Framebuffer, SCREEN_W, SCREEN_H } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, COL } from "../engine/video/text.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { SECTOR_SKY, SECTOR_WATER } from "../engine/map/types.ts";

export interface LocalMapState {
  open: boolean;
}

export function createLocalMapState(): LocalMapState {
  return { open: false };
}

function shortLabel(name: string, max = 10): string {
  const s = name.replace(/[^A-Za-z0-9 ]/g, "").trim();
  if (s.length <= max) return s;
  const parts = s.split(/s+/).filter(Boolean);
  if (parts.length > 1) {
    const ac = parts.map(p => p[0]!.toUpperCase()).join("");
    if (ac.length >= 2 && ac.length <= max) return ac;
  }
  return s.slice(0, max);
}

export function drawLocalMap(fb: Framebuffer, font: UiSheet, wr: WorldRuntime): void {
  const map = wr.runtime.level.map;
  // Dim background.
  for (let y = 0; y < SCREEN_H; y += 2) for (let x = (y >> 1) & 1; x < SCREEN_W; x += 2) fb.pixel(x, y, pal(RAMP.GREY, 0));
  fb.fillRect(4, 4, SCREEN_W - 8, SCREEN_H - 8, pal(RAMP.GREY, 0));
  fb.outlineRect(4, 4, SCREEN_W - 8, SCREEN_H - 8, pal(RAMP.GOLD, 7));
  fb.fillRect(5, 5, SCREEN_W - 10, 12, pal(RAMP.GREY, 2));
  drawText(fb, font, `${wr.mapTitle.toUpperCase()} - LOCAL MAP`, 10, 7, { color: COL.goldBright, maxWidth: 220 });
  drawText(fb, font, "M CLOSE", SCREEN_W - 10, 7, { color: COL.grey, align: "right" });

  const ox = 14;
  const oy = 24;
  const mw = SCREEN_W - 28;
  const mh = 132;
  // compute scale (integer-ish)
  const scale = Math.max(2, Math.min(Math.floor(mw / Math.max(1, map.gridW)), Math.floor(mh / Math.max(1, map.gridH))));
  const drawW = map.gridW * scale;
  const drawH = map.gridH * scale;
  const mx = ox + Math.floor((mw - drawW) / 2);
  const my = oy + Math.floor((mh - drawH) / 2);

  // Draw cells.
  for (let gy = 0; gy < map.gridH; gy++) {
    for (let gx = 0; gx < map.gridW; gx++) {
      const sid = map.cells[gy * map.gridW + gx] ?? -1;
      if (sid < 0) continue;
      const sec = map.sectors[sid];
      if (!sec) continue;
      let color = pal(RAMP.GREY, 4);
      if (sec.flags & SECTOR_WATER) color = pal(RAMP.TEAL, 6);
      else if (sec.flags & SECTOR_SKY) color = pal(RAMP.GREEN, 4);
      else if (sec.floorTex.includes("cobble") || sec.floorTex.includes("flag") || sec.floorTex.includes("slate")) color = pal(RAMP.GREY, 6);
      else if (sec.floorTex.includes("wood")) color = pal(RAMP.BROWN, 5);
      else if (sec.floorTex.includes("dirt") || sec.floorTex.includes("earth")) color = pal(RAMP.BROWN, 4);
      else if (sec.floorTex.includes("grass") || sec.floorTex.includes("moss")) color = pal(RAMP.GREEN, 5);
      else if (sec.floorTex.includes("snow")) color = pal(RAMP.GREY, 10);
      // darken indoor/non-sky
      if (!(sec.flags & SECTOR_SKY) && !(sec.flags & SECTOR_WATER)) color = pal(RAMP.GREY, 5);
      fb.fillRect(mx + gx * scale, my + gy * scale, scale, scale, color);
      // walls as border-ish: if neighbour is solid draw edge pixels
      if (scale >= 3) {
        const nUp = gy > 0 ? map.cells[(gy - 1) * map.gridW + gx] ?? -1 : -1;
        const nDn = gy + 1 < map.gridH ? map.cells[(gy + 1) * map.gridW + gx] ?? -1 : -1;
        const nLt = gx > 0 ? map.cells[gy * map.gridW + gx - 1] ?? -1 : -1;
        const nRt = gx + 1 < map.gridW ? map.cells[gy * map.gridW + gx + 1] ?? -1 : -1;
        const wc = pal(RAMP.GREY, 9);
        const px = mx + gx * scale;
        const py = my + gy * scale;
        if (nUp < 0) fb.fillRect(px, py, scale, 1, wc);
        if (nDn < 0) fb.fillRect(px, py + scale - 1, scale, 1, wc);
        if (nLt < 0) fb.fillRect(px, py, 1, scale, wc);
        if (nRt < 0) fb.fillRect(px + scale - 1, py, 1, scale, wc);
      }
    }
  }

  // Portals.
  for (const t of map.things) {
    if (t.kind !== "portal") continue;
    const px = mx + t.cellX * scale + Math.floor(scale / 2);
    const py = my + t.cellY * scale + Math.floor(scale / 2);
    fb.fillRect(px - 1, py - 1, 3, 3, pal(RAMP.SKY, 10));
    const to = t.props.to ?? "";
    const name = wr.content.mapInfo[to]?.name ?? to;
    if (name) drawText(fb, font, shortLabel(name, 8), px + 3, py - 3, { color: COL.skyBright, maxWidth: 48 });
  }

  // Interacts / signs.
  for (const t of map.things) {
    if (t.kind !== "interact") continue;
    const px = mx + t.cellX * scale + Math.floor(scale / 2);
    const py = my + t.cellY * scale + Math.floor(scale / 2);
    fb.fillRect(px - 1, py - 1, 2, 2, pal(RAMP.GOLD, 10));
  }

  // NPCs.
  for (const npc of wr.npcs) {
    const gx = Math.floor(npc.x / 64);
    const gy = Math.floor(npc.y / 64);
    const px = mx + gx * scale + Math.floor(scale / 2);
    const py = my + gy * scale + Math.floor(scale / 2);
    fb.fillRect(px - 1, py - 1, 3, 3, pal(RAMP.GREEN, 11));
  }

  // Player.
  const pgx = Math.floor(wr.runtime.player.x / 64);
  const pgy = Math.floor(wr.runtime.player.y / 64);
  const ppx = mx + pgx * scale + Math.floor(scale / 2);
  const ppy = my + pgy * scale + Math.floor(scale / 2);
  fb.fillRect(ppx - 2, ppy - 2, 5, 5, pal(RAMP.RED, 10));
  fb.fillRect(ppx - 1, ppy - 1, 3, 3, pal(RAMP.GOLD, 12));
  // facing tick
  const ang = wr.runtime.player.yaw;
  const dx = Math.round(Math.cos(ang) * 4);
  const dy = Math.round(Math.sin(ang) * 4);
  for (let i = 0; i < 4; i++) fb.pixel(ppx + Math.round((dx * i) / 3), ppy + Math.round((dy * i) / 3), pal(RAMP.GOLD, 14));

  // Location labels (streets/areas) - draw a few important ones.
  const locs = wr.content.locationList.filter(l => l.map === wr.currentMapId);
  let labelBudget = 10;
  for (const loc of locs) {
    if (labelBudget <= 0) break;
    // Skip very generic duplicates by spacing: simple budget.
    const lx = mx + loc.cx * scale;
    const ly = my + loc.cy * scale - 4;
    if (lx < mx || ly < my || lx > mx + drawW - 10 || ly > my + drawH - 6) continue;
    drawText(fb, font, shortLabel(loc.name, 9), lx + 2, ly, { color: COL.sand, maxWidth: 56 });
    labelBudget--;
  }

  // Legend / info.
  const ly0 = 162;
  fb.fillRect(8, ly0 - 2, SCREEN_W - 16, 30, pal(RAMP.GREY, 1));
  fb.outlineRect(8, ly0 - 2, SCREEN_W - 16, 30, pal(RAMP.GREY, 5));
  fb.fillRect(14, ly0 + 2, 3, 3, pal(RAMP.GOLD, 12));
  drawText(fb, font, "You", 20, ly0, { color: COL.light });
  fb.fillRect(52, ly0 + 2, 3, 3, pal(RAMP.GREEN, 11));
  drawText(fb, font, "NPC", 58, ly0, { color: COL.light });
  fb.fillRect(90, ly0 + 2, 3, 3, pal(RAMP.SKY, 10));
  drawText(fb, font, "Portal", 96, ly0, { color: COL.light });
  fb.fillRect(142, ly0 + 2, 3, 3, pal(RAMP.GOLD, 10));
  drawText(fb, font, "Use", 148, ly0, { color: COL.light });
  const locName = wr.nearbyLocationName();
  drawText(fb, font, `Area: ${locName}`, 14, ly0 + 10, { color: COL.sand, maxWidth: 180 });
  drawText(fb, font, wr.regionName.slice(0, 18), SCREEN_W - 14, ly0 + 10, { color: COL.grey, align: "right" });
  drawText(fb, font, "WASD move  E use/talk  M map  TAB journal", SCREEN_W / 2, 192, { color: COL.grey, align: "center" });
}
