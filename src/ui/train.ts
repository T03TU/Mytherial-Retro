/** Trainer screen: pick a skill to train with an NPC for gold. */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, wrapText, COL } from "../engine/video/text.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { SKILL_INFO, skillTier, MAX_SKILL_LEVEL } from "../sim/skills.ts";
import type { SkillId } from "../sim/content.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";
import type { UiKeys } from "./trade.ts";

export interface TrainUiState {
  npcId: string;
  npcName: string;
  index: number;
  message: string;
  messageT: number;
  messageOk: boolean;
}

export function createTrainState(npcId: string, npcName: string): TrainUiState {
  return { npcId, npcName, index: 0, message: "", messageT: 0, messageOk: true };
}

export interface TrainOfferView {
  skill: SkillId;
  level: number;
  cost: number;
  maxed: boolean;
  affordable: boolean;
}

export function trainOffers(wr: WorldRuntime, npcId: string): TrainOfferView[] {
  const gold = wr.sim.state.character.gold;
  return wr.sim.trainingOffers(npcId).map((o) => ({ ...o, affordable: !o.maxed && gold >= o.cost }));
}

export function updateTrain(st: TrainUiState, wr: WorldRuntime, keys: UiKeys, dt: number): { closed: boolean; sfx?: string } {
  if (st.messageT > 0) {
    st.messageT -= dt;
    if (st.messageT <= 0) st.message = "";
  }
  if (keys.back) return { closed: true, sfx: "menu_select" };
  const offers = trainOffers(wr, st.npcId);
  if (offers.length === 0) {
    if (keys.confirm) return { closed: true, sfx: "menu_select" };
    return { closed: false };
  }
  st.index = Math.max(0, Math.min(offers.length - 1, st.index));
  if (keys.up) {
    st.index = (st.index - 1 + offers.length) % offers.length;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.down) {
    st.index = (st.index + 1) % offers.length;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.confirm) {
    const o = offers[st.index]!;
    const res = wr.sim.train(st.npcId, o.skill);
    if (res.ok) {
      wr.refreshFromSim();
      const msgEv = res.events.find((ev) => ev.type === "message");
      st.message = msgEv && msgEv.type === "message" ? msgEv.text : "Training complete.";
      st.messageOk = true;
      st.messageT = 3.5;
      return { closed: false, sfx: "menu_select" };
    }
    st.message = res.reason ?? "Cannot train that.";
    st.messageOk = false;
    st.messageT = 2.5;
    return { closed: false, sfx: "spell_fail" };
  }
  return { closed: false };
}

export function drawTrain(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: TrainUiState): void {
  fb.clear(pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 16, pal(RAMP.GREY, 2));
  fb.fillRect(0, 16, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, `TRAINING: ${st.npcName.toUpperCase()}`, 8, 4, { color: COL.goldBright, maxWidth: 224 });
  drawText(fb, font, `GOLD ${wr.sim.state.character.gold}`, SCREEN_W - 8, 4, { color: COL.goldBright, align: "right" });

  drawPanel(fb, 12, 24, 296, 152);
  const offers = trainOffers(wr, st.npcId);
  if (offers.length === 0) {
    drawText(fb, font, "They have nothing to teach you.", SCREEN_W / 2, 88, { color: COL.grey, align: "center" });
  } else {
    st.index = Math.max(0, Math.min(offers.length - 1, st.index));
    for (let i = 0; i < offers.length; i++) {
      const o = offers[i]!;
      const y = 34 + i * 22;
      const selected = i === st.index;
      if (selected) {
        fb.fillRect(17, y - 3, 286, 21, SELECT_BG);
        fb.fillRect(17, y - 3, 286, 1, SELECT_EDGE);
        fb.fillRect(17, y + 17, 286, 1, SELECT_EDGE);
      }
      const info = SKILL_INFO[o.skill];
      drawText(fb, font, info?.name ?? o.skill, 24, y, { color: selected ? COL.white : COL.light, maxWidth: 190 });
      drawText(fb, font, `Lv ${o.level}  ${skillTier(o.level)}`, 24, y + 8, { color: COL.grey });
      const status = o.maxed ? "MASTERED" : `${o.cost} gold`;
      drawText(fb, font, status, 296, y + 4, {
        color: o.maxed ? COL.gold : o.affordable ? COL.goldBright : COL.red,
        align: "right",
      });
    }
    // Selected skill details (offers take at most 2 rows, so y=118 leaves room for 5 lines).
    const sel = offers[st.index]!;
    const info = SKILL_INFO[sel.skill];
    const dy = 118;
    fb.fillRect(20, dy - 4, 280, 1, pal(RAMP.GOLD, 5));
    if (info) {
      let y = dy;
      for (const line of wrapText(font, info.desc, 280).slice(0, 2)) {
        drawText(fb, font, line, 24, y, { color: COL.light });
        y += 9;
      }
      y += 1;
      const next = sel.maxed
        ? "No further training is possible."
        : `Next level: ${Math.min(MAX_SKILL_LEVEL, sel.level + 1)} for ${sel.cost} gold. Practised by: ${info.practice}.`;
      for (const line of wrapText(font, next, 280).slice(0, 3)) {
        drawText(fb, font, line, 24, y, { color: COL.sand });
        y += 9;
      }
    }
  }

  if (st.message) drawText(fb, font, st.message, SCREEN_W / 2, 179, { color: st.messageOk ? COL.green : COL.red, align: "center", maxWidth: 312 });
  drawText(fb, font, "UP/DOWN CHOOSE  ENTER TRAIN  ESC LEAVE", SCREEN_W / 2, 190, { color: COL.grey, align: "center" });
}
