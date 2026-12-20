/** In-game HUD: status bar, face, messages, boss bar, weapon view overlay and screen flashes. */
import { Framebuffer, SCREEN_W, VIEW_H } from "../engine/video/framebuffer.ts";
import { getFlashColormap } from "../engine/video/colormap.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import { animFrame } from "../engine/video/image.ts";
import type { ArtAtlas } from "../engine/video/image.ts";
import { drawText, COL, textWidth, wrapText } from "../engine/video/text.ts";
import { WEAPONS, PLAYER } from "../game/defs.ts";
import type { GameRuntime } from "../game/runtime.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { drawPanel } from "./screens.ts";

export function drawWeaponOverlay(fb: Framebuffer, atlas: ArtAtlas, rt: GameRuntime): void {
  const view = rt.getWeaponView();
  const sheet = atlas.ui.get(view.sheet);
  if (!sheet) return;
  const p = rt.player;
  const bobX = Math.round(Math.sin(p.bobPhase) * 2.2 * p.bobAmt);
  const bobY = Math.round(-Math.abs(Math.sin(p.bobPhase * 2)) * 2.2 * p.bobAmt);
  const x = Math.round((SCREEN_W - sheet.fw) / 2) + bobX;
  const y = VIEW_H - sheet.fh + bobY;
  fb.blitUi(sheet, view.col, 0, x, y);
}

/** Apply the current damage/pickup flash colormap to the 3D view (rows 0..167). */
export function applyViewFlash(fb: Framebuffer, rt: GameRuntime): void {
  const f = rt.flash;
  if (!f) return;
  if (f.kind === "pain") {
    const cm = f.t > 0.1 ? getFlashColormap("pain") : getFlashColormap("red30");
    fb.applyFlash(cm, 0, 0, SCREEN_W, VIEW_H);
  } else if (f.kind === "gold") {
    fb.applyFlash(getFlashColormap("gold"), 0, 0, SCREEN_W, VIEW_H);
  } else if (f.kind === "heal") {
    fb.applyFlash(getFlashColormap("heal"), 0, 0, SCREEN_W, VIEW_H);
  }
}

export function drawHud(fb: Framebuffer, atlas: ArtAtlas, rt: GameRuntime, wr?: WorldRuntime): void {
  const font = atlas.ui.get("font_main");
  const bar = atlas.ui.get("hud_bar");
  if (bar) fb.blitUi(bar, 0, 0, 0, 168);
  else fb.fillRect(0, 168, SCREEN_W, 32, pal(RAMP.GREY, 2));

  const p = rt.player;

  // Face portrait.
  const face = atlas.ui.get("hud_face");
  if (face) {
    let frame = 0;
    if (p.dead) frame = face.anims.dead?.frames[0] ?? 5;
    else if (p.faceMood === "hurt" && p.faceT > 0) frame = face.anims.hurt?.frames[0] ?? 2;
    else if (p.faceMood === "attack" && p.faceT > 0) frame = face.anims.attack?.frames[0] ?? 3;
    else if (p.faceMood === "pickup" && p.faceT > 0) frame = face.anims.pickup?.frames[0] ?? 4;
    else frame = face.anims.idle ? animFrame(face.anims.idle, rt.level.time) : 0;
    fb.blitUi(face, frame, 0, 3, 170);
  }

  if (!font) return;

  // ---- World status strip (M2: clock, weather, gold, objective, wanted) ----
  if (wr) {
    fb.fillRect(0, 0, SCREEN_W, 21, pal(RAMP.GREY, 0));
    fb.fillRect(0, 21, SCREEN_W, 1, pal(RAMP.GOLD, 5));
    drawText(fb, font, wr.timeText.toUpperCase(), 4, 2, { color: COL.goldBright });
    drawText(fb, font, `GOLD ${Math.max(0, Math.floor(p.gold))}`, SCREEN_W / 2 + 6, 2, { color: COL.gold, align: "center" });
    drawText(fb, font, `${wr.weatherText.toUpperCase()} - ${wr.phaseText.toUpperCase()}`, SCREEN_W - 4, 2, { color: COL.sky, align: "right" });
    drawText(fb, font, `OBJ: ${wr.objectiveName}`, 4, 11, { color: COL.light, maxWidth: 224 });
    if (wr.wantedPoster) {
      drawText(fb, font, "WANTED", SCREEN_W - 4, 11, { color: COL.redBright, align: "right" });
    } else if (wr.deadlineText) {
      drawText(fb, font, wr.deadlineText, SCREEN_W - 4, 11, { color: COL.sand, align: "right" });
    }
  }

  // ---- HEALTH ----
  drawText(fb, font, "HEALTH", 61, 170, { color: COL.grey, align: "center" });
  const hp = Math.max(0, Math.ceil(p.health));
  const hpColor = p.dead ? COL.red : hp <= 25 ? COL.redBright : hp <= 50 ? COL.goldBright : COL.white;
  drawText(fb, font, String(hp), 61, 180, { color: hpColor, align: "center", scale: 2 });

  // ---- ARMOR ----
  drawText(fb, font, "ARMOR", 120, 170, { color: COL.grey, align: "center" });
  drawText(fb, font, String(Math.ceil(p.armor)), 120, 180, { color: p.armor > 0 ? COL.light : COL.dim, align: "center", scale: 2 });

  // ---- MANA ----
  drawText(fb, font, "MANA", 174, 170, { color: COL.grey, align: "center" });
  drawText(fb, font, String(Math.ceil(p.mana)), 174, 180, { color: COL.skyBright, align: "center", scale: 2 });

  // ---- KEYS ----
  if (p.keys.gold) {
    const kg = atlas.ui.get("hud_key_gold");
    if (kg) fb.blitUi(kg, 0, 0, 213, 176);
  }
  if (p.keys.iron) {
    const ki = atlas.ui.get("hud_key_iron");
    if (ki) fb.blitUi(ki, 0, 0, 234, 176);
  }

  // ---- WEAPON ----
  const def = WEAPONS[p.curWeapon]!;
  drawText(fb, font, def.shortName, 287, 172, { color: COL.goldBright, align: "center" });
  let ammoLine = "";
  if (def.id === "bow") ammoLine = `ARR x${p.arrows}`;
  else if (def.id === "ember") ammoLine = `COST ${def.ammoCost ?? 0}`;
  else if (def.id === "heal") ammoLine = `COST ${def.ammoCost ?? 0}`;
  else ammoLine = "MELEE";
  drawText(fb, font, ammoLine, 287, 183, { color: p.arrows === 0 && def.id === "bow" ? COL.red : COL.grey, align: "center" });

  // ---- Boss bar ----
  const boss = rt.boss;
  const bossVisible = boss !== null && rt.bossActive && boss.state !== "die" && boss.state !== "dead";
  if (bossVisible && boss) {
    const frac = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
    drawText(fb, font, rt.text.enemyNames.warden ?? "The Ashen Warden", 160, 3, { color: COL.redBright, align: "center" });
    const bx = 80;
    const by = 13;
    const bw = 160;
    fb.fillRect(bx - 1, by - 1, bw + 2, 7, pal(RAMP.GREY, 0));
    fb.fillRect(bx, by, bw, 5, pal(RAMP.RED, 1));
    fb.fillRect(bx, by, Math.round(bw * frac), 5, pal(RAMP.RED, 9));
    fb.fillRect(bx, by, Math.round(bw * frac), 1, pal(RAMP.RED, 12));
    fb.outlineRect(bx - 1, by - 1, bw + 2, 7, pal(RAMP.GOLD, 7));
    const phase = boss.bossPhase;
    if (phase > 1) {
      const marks = [0.66, 0.33];
      for (let i = 0; i < phase - 1; i++) {
        const mx = bx + Math.round(bw * marks[i]!);
        fb.fillRect(mx, by, 1, 5, pal(RAMP.GOLD, 9));
      }
    }
  }

  // ---- Messages ----
  const msgTop = bossVisible ? 25 : wr ? 24 : 4;
  const maxShown = 4;
  const msgLines: Array<{ text: string; color: number }> = [];
  const start = Math.max(0, rt.messages.length - maxShown);
  for (let i = start; i < rt.messages.length; i++) {
    const m = rt.messages[i]!;
    const isNewest = i === rt.messages.length - 1;
    const fading = m.t > m.dur - 0.6 && Math.floor(m.t * 16) % 2 === 0;
    if (fading && !isNewest) continue;
    const color = isNewest ? COL.goldBright : COL.light;
    for (const line of wrapText(font, m.text, SCREEN_W - 16)) msgLines.push({ text: line, color });
  }
  // Keep the most recent lines that fit in the rows above the HUD.
  const visible = msgLines.slice(wr ? -6 : -8);
  if (visible.length > 0) {
    const maxW = Math.max(...visible.map((ln) => textWidth(font, ln.text)));
    fb.fillRect(3, msgTop - 2, Math.min(SCREEN_W - 6, maxW + 8), visible.length * 9 + 4, pal(RAMP.GREY, 0));
    fb.fillRect(3, msgTop - 2, 1, visible.length * 9 + 4, pal(RAMP.GOLD, 6));
  }
  visible.forEach((ln, row) => drawText(fb, font, ln.text, 6, msgTop + row * 9, { color: ln.color }));

  // ---- Banner ----
  if (rt.banner) {
    const b = rt.banner;
    const lines = wrapText(font, b.text, SCREEN_W - 28);
    const tw = Math.max(...lines.map((ln) => textWidth(font, ln)));
    const th = lines.length * 9 + 6;
    const y = wr ? 80 : 46;
    const bx = Math.round((SCREEN_W - tw) / 2) - 8;
    fb.fillRect(bx, y - 4, tw + 16, th, pal(RAMP.GREY, 1));
    fb.fillRect(bx, y - 4, tw + 16, 1, pal(RAMP.GOLD, 8));
    fb.fillRect(bx, y - 4 + th - 1, tw + 16, 1, pal(RAMP.GOLD, 8));
    lines.forEach((ln, i) => drawText(fb, font, ln, SCREEN_W / 2, y + i * 9, { color: COL.goldBright, align: "center" }));
  }

  // ---- Reading panel (interact / notice text) ----
  if (wr?.reading) {
    const r = wr.reading;
    const lines = wrapText(font, r.text, 288);
    const maxLines = 7;
    const shown = lines.slice(0, maxLines);
    if (lines.length > maxLines) shown[maxLines - 1] = shown[maxLines - 1]!.slice(0, Math.max(0, shown[maxLines - 1]!.length - 2)) + "..";
    const ph = 20 + shown.length * 9 + 4;
    drawPanel(fb, 8, 68, 304, ph);
    drawText(fb, font, r.speaker.toUpperCase(), 14, 72, { color: COL.goldBright, maxWidth: 292 });
    fb.fillRect(14, 81, 292, 1, pal(RAMP.GOLD, 5));
    shown.forEach((ln, i) => drawText(fb, font, ln, 14, 84 + i * 9, { color: COL.light }));
  }

  // ---- Focus prompt ----
  if (wr && wr.focus && !wr.reading && !wr.dialogue) {
    let prompt = `[E] ${wr.focus.prompt}`;
    if (prompt.length > 37) prompt = prompt.slice(0, 35) + "..";
    const tw = textWidth(font, prompt);
    const bx = Math.round((SCREEN_W - tw) / 2) - 4;
    fb.fillRect(bx, 143, tw + 8, 13, pal(RAMP.GREY, 0));
    fb.outlineRect(bx, 143, tw + 8, 13, pal(RAMP.GOLD, 6));
    drawText(fb, font, prompt, SCREEN_W / 2, 146, { color: COL.goldBright, align: "center" });
  }

  // ---- Area/street label (navigation aid) ----
  if (wr && !wr.reading && !wr.dialogue) {
    const area = wr.nearbyLocationName();
    if (area) {
      const label = area.toUpperCase().slice(0, 28);
      const tw = Math.min(140, textWidth(font, label));
      fb.fillRect(SCREEN_W - 6 - tw, 154, tw + 6, 13, pal(RAMP.GREY, 0));
      fb.fillRect(SCREEN_W - 6 - tw, 154, 1, 13, pal(RAMP.GOLD, 6));
      drawText(fb, font, label, SCREEN_W - 4, 158, { color: COL.sand, align: "right", maxWidth: 140 });
    }
  }
}

/** Short prompt shown when the player is standing in water etc. (reserved for future HUD hints). */
export function hudPlayerHeight(rt: GameRuntime): number {
  return rt.player.crouch ? PLAYER.crouchHeight : PLAYER.height;
}
