/** Mountain Academy overlay: timetabled courses, assignments, exams, self-study and standings. */
import { Framebuffer, SCREEN_W } from "../engine/video/framebuffer.ts";
import { pal, RAMP } from "../engine/video/palette.ts";
import type { UiSheet } from "../engine/video/image.ts";
import { drawText, wrapText, COL } from "../engine/video/text.ts";
import type { WorldRuntime } from "../game/world-runtime.ts";
import { SKILL_INFO } from "../sim/skills.ts";
import { drawPanel, SELECT_BG, SELECT_EDGE } from "./screens.ts";
import type { UiKeys } from "./trade.ts";

export type AcademyTab = "courses" | "tasks" | "exams" | "ranks";
const TABS: Array<{ id: AcademyTab; label: string }> = [
  { id: "courses", label: "CLASSES" },
  { id: "tasks", label: "TASKS" },
  { id: "exams", label: "EXAMS" },
  { id: "ranks", label: "RANKS" },
];

export interface AcademyUiState {
  tab: AcademyTab;
  index: number;
  top: number;
  message: string;
  messageT: number;
  ok: boolean;
}

export function createAcademyState(): AcademyUiState {
  return { tab: "courses", index: 0, top: 0, message: "", messageT: 0, ok: true };
}

const VISIBLE = 7;
const LIST_Y = 38;
const ROW_H = 13;
const STUDY_ID = "__self_study";

type ScheduleRow = ReturnType<WorldRuntime["sim"]["academySchedule"]>[number];

function rowCount(wr: WorldRuntime, tab: AcademyTab): number {
  if (tab === "courses") return wr.sim.academySchedule().length + 1; // + self-study
  if (tab === "tasks") return wr.sim.academyAssignments().length;
  if (tab === "exams") return wr.sim.academyExams().length;
  return wr.sim.academyStandings().length;
}

function flash(st: AcademyUiState, text: string, ok: boolean): void {
  st.message = text;
  st.ok = ok;
  st.messageT = 4.4;
}

function ensureEnrolled(wr: WorldRuntime): void {
  if (!wr.sim.state.academy.enrolled) wr.sim.enrollAcademy();
}

function resultText(res: { ok: boolean; reason?: string; events: Array<{ type: string; text?: string }> }): string {
  const msgs = res.events.filter((e) => e.type === "message" && e.text).map((e) => e.text!);
  return msgs.join(" ") || (res.ok ? "Done." : (res.reason ?? "Not possible yet."));
}

export function updateAcademy(st: AcademyUiState, wr: WorldRuntime, keys: UiKeys, dt: number): { closed: boolean; sfx?: string } {
  if (st.messageT > 0) {
    st.messageT -= dt;
    if (st.messageT <= 0) st.message = "";
  }
  if (keys.back) return { closed: true, sfx: "menu_select" };

  const tabIdx = TABS.findIndex((t) => t.id === st.tab);
  if (keys.left || keys.right) {
    const dir = keys.right ? 1 : -1;
    st.tab = TABS[(tabIdx + dir + TABS.length) % TABS.length]!.id;
    st.index = 0;
    st.top = 0;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.tab || keys.pageDown) {
    st.tab = TABS[(tabIdx + 1) % TABS.length]!.id;
    st.index = 0;
    st.top = 0;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.pageUp) {
    st.tab = TABS[(tabIdx - 1 + TABS.length) % TABS.length]!.id;
    st.index = 0;
    st.top = 0;
    return { closed: false, sfx: "menu_move" };
  }

  const count = rowCount(wr, st.tab);
  if (count <= 0) return { closed: false };
  st.index = Math.max(0, Math.min(count - 1, st.index));
  if (keys.up) {
    st.index = (st.index - 1 + count) % count;
    return { closed: false, sfx: "menu_move" };
  }
  if (keys.down) {
    st.index = (st.index + 1) % count;
    return { closed: false, sfx: "menu_move" };
  }

  if (keys.confirm) {
    ensureEnrolled(wr);
    if (st.tab === "courses") {
      const rows = wr.sim.academySchedule();
      const row = rows[st.index];
      if (!row) {
        const res = wr.sim.selfStudyAcademy();
        flash(st, resultText(res), !!res.ok);
        if (res.ok) wr.refreshFromSim();
        return { closed: false, sfx: res.ok ? "menu_select" : "spell_fail" };
      }
      const res = wr.sim.attendCourse(row.course.id);
      flash(st, resultText(res), !!res.ok);
      if (res.ok) wr.refreshFromSim();
      return { closed: false, sfx: res.ok ? "menu_select" : "spell_fail" };
    }
    if (st.tab === "tasks") {
      const a = wr.sim.academyAssignments()[st.index];
      if (!a) return { closed: false, sfx: "spell_fail" };
      const res = wr.sim.submitAcademyAssignment(a.id);
      flash(st, resultText(res), !!res.ok);
      if (res.ok) {
        wr.refreshFromSim();
        const after = rowCount(wr, st.tab);
        if (st.index >= after) st.index = Math.max(0, after - 1);
      }
      return { closed: false, sfx: res.ok ? "pickup_gold" : "spell_fail" };
    }
    if (st.tab === "exams") {
      const e = wr.sim.academyExams()[st.index];
      if (!e) return { closed: false, sfx: "spell_fail" };
      const res = wr.sim.takeAcademyExam(e.id);
      flash(st, resultText(res), !!res.ok);
      if (res.ok) {
        wr.refreshFromSim();
        const after = rowCount(wr, st.tab);
        if (st.index >= after) st.index = Math.max(0, after - 1);
      }
      return { closed: false, sfx: res.ok ? "level_exit" : "spell_fail" };
    }
  }
  return { closed: false };
}

function courseColor(row: ScheduleRow, sel: boolean): number {
  if (row.attended) return sel ? COL.white : COL.grey;
  if (row.locked) return COL.dim;
  return row.timing.status === "open" ? COL.green : sel ? COL.white : COL.light;
}

export function drawAcademy(fb: Framebuffer, font: UiSheet, wr: WorldRuntime, st: AcademyUiState): void {
  const sim = wr.sim;
  const ac = sim.state.academy;
  const abs = sim.nowAbs();

  fb.clear(pal(RAMP.GREY, 1));
  fb.fillRect(0, 0, SCREEN_W, 16, pal(RAMP.GREY, 2));
  fb.fillRect(0, 16, SCREEN_W, 1, pal(RAMP.GOLD, 7));
  drawText(fb, font, "MOUNTAIN ACADEMY", 8, 4, { color: COL.goldBright });
  drawText(fb, font, ac.enrolled ? `RANK ${ac.rank + 1}  PAPERS ${Object.keys(ac.assignmentsDone).length + Object.keys(ac.examsPassed).length}` : "NOT ENROLLED", SCREEN_W - 6, 4, {
    color: ac.enrolled ? COL.sand : COL.gold,
    align: "right",
  });

  // Tabs.
  fb.fillRect(4, 20, 312, 14, pal(RAMP.GREY, 0));
  for (let i = 0; i < TABS.length; i++) {
    const t = TABS[i]!;
    const x = 6 + i * 78;
    const sel = t.id === st.tab;
    if (sel) {
      fb.fillRect(x, 21, 74, 12, SELECT_BG);
      fb.outlineRect(x, 21, 74, 12, SELECT_EDGE);
    }
    drawText(fb, font, t.label, x + 37, 23, { color: sel ? COL.goldBright : COL.grey, align: "center" });
  }

  drawPanel(fb, 6, 34, 308, 96);

  if (st.tab === "courses") {
    const rows = sim.academySchedule();
    const count = rows.length + 1;
    st.index = Math.max(0, Math.min(count - 1, st.index));
    if (st.index < st.top) st.top = st.index;
    if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
    st.top = Math.max(0, Math.min(Math.max(0, count - VISIBLE), st.top));
    for (let r = 0; r < Math.min(VISIBLE, count - st.top); r++) {
      const i = st.top + r;
      const y = LIST_Y + r * ROW_H;
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
      }
      const row = rows[i];
      if (!row) {
        drawText(fb, font, "Library Self-Study", 13, y, { color: sel ? COL.white : COL.light, maxWidth: 176 });
        drawText(fb, font, "ANY TIME", 306, y, { color: COL.green, align: "right" });
        continue;
      }
      const c = row.course;
      drawText(fb, font, c.name, 13, y, { color: courseColor(row, sel), maxWidth: 176 });
      const tag = row.attended ? "DONE" : row.locked ? `RANK ${c.rankReq + 1}` : row.timing.status === "open" ? "OPEN" : row.schedule;
      drawText(fb, font, tag, 306, y, {
        color: row.attended ? COL.grey : row.locked ? COL.red : row.timing.status === "open" ? COL.green : COL.sky,
        align: "right",
      });
    }
    if (st.top > 0) drawText(fb, font, "^", 300, 34, { color: COL.grey, align: "right" });
    if (st.top + VISIBLE < count) drawText(fb, font, "v", 300, 118, { color: COL.grey, align: "right" });
  } else if (st.tab === "tasks") {
    const list = sim.academyAssignments();
    if (list.length === 0) {
      drawText(fb, font, "All posted assignments are submitted.", 160, 78, { color: COL.green, align: "center", maxWidth: 290 });
    } else {
      st.index = Math.max(0, Math.min(list.length - 1, st.index));
      if (st.index < st.top) st.top = st.index;
      if (st.index >= st.top + VISIBLE) st.top = st.index - VISIBLE + 1;
      st.top = Math.max(0, Math.min(Math.max(0, list.length - VISIBLE), st.top));
      for (let r = 0; r < Math.min(VISIBLE, list.length - st.top); r++) {
        const i = st.top + r;
        const a = list[i]!;
        const y = LIST_Y + r * ROW_H;
        const sel = i === st.index;
        if (sel) {
          fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
          fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
        }
        drawText(fb, font, a.name, 13, y, { color: sel ? COL.white : COL.light, maxWidth: 190 });
        drawText(fb, font, `${a.rewardGold ?? 10}g`, 306, y, { color: COL.gold, align: "right" });
      }
    }
  } else if (st.tab === "exams") {
    const list = sim.academyExams();
    if (list.length === 0) {
      drawText(fb, font, "Every examination is passed.", 160, 78, { color: COL.green, align: "center", maxWidth: 290 });
    } else {
      st.index = Math.max(0, Math.min(list.length - 1, st.index));
      for (let i = 0; i < Math.min(VISIBLE, list.length); i++) {
        const e = list[i]!;
        const y = LIST_Y + i * (ROW_H + 2);
        const sel = i === st.index;
        if (sel) {
          fb.fillRect(9, y - 2, 302, ROW_H + 1, SELECT_BG);
          fb.outlineRect(9, y - 2, 302, ROW_H + 1, SELECT_EDGE);
        }
        const needRank = e.rankReq ?? 0;
        const ready = ac.rank >= needRank;
        drawText(fb, font, e.name, 13, y, { color: sel ? COL.white : ready ? COL.light : COL.dim, maxWidth: 190 });
        drawText(fb, font, `RANK ${needRank + 1}  ${e.rewardGold ?? 0}g`, 306, y, { color: ready ? COL.gold : COL.red, align: "right" });
      }
    }
  } else {
    const rows = sim.academyStandings();
    st.index = Math.max(0, Math.min(rows.length - 1, st.index));
    for (let i = 0; i < Math.min(VISIBLE, rows.length); i++) {
      const r = rows[i]!;
      const y = LIST_Y + i * ROW_H;
      const sel = i === st.index;
      if (sel) {
        fb.fillRect(9, y - 2, 302, ROW_H, SELECT_BG);
        fb.outlineRect(9, y - 2, 302, ROW_H, SELECT_EDGE);
      }
      drawText(fb, font, `${i + 1}. ${r.name}${r.you ? " (you)" : ""}`, 13, y, { color: r.you ? COL.goldBright : sel ? COL.white : COL.light, maxWidth: 200 });
      drawText(fb, font, `RANK ${r.rank + 1}  PAPERS ${r.papers}`, 306, y, { color: COL.sand, align: "right" });
    }
  }

  // Detail panel.
  drawPanel(fb, 6, 134, 308, 46);
  let detail = "";
  if (st.tab === "courses") {
    const rows = sim.academySchedule();
    const row = rows[st.index];
    if (!row) {
      detail = "Library self-study: read veil theory and old tongues at any hour. Small steady Lore and Veil gains.";
    } else {
      const c = row.course;
      const timing = row.timing;
      const timeInfo = timing.status === "open" ? `IN SESSION, ${Math.ceil(timing.secondsLeft)} min left` : `NEXT ${row.schedule}`;
      const status = row.attended ? "Already attended." : row.locked ? `Needs Academy rank ${c.rankReq + 1}.` : timeInfo;
      detail = `${c.desc} ${c.instructor}, ${c.school} school. ${status}`;
    }
  } else if (st.tab === "tasks") {
    const a = sim.academyAssignments()[st.index];
    if (a) {
      const course = a.course ? wr.content.academy.courses[a.course] : undefined;
      const skill = a.skill ? `${SKILL_INFO[a.skill].short} ${a.skillMin ?? 0}` : "";
      detail = `${a.desc} Needs: ${course ? course.name : "none"}${skill ? `, ${skill}` : ""}. Pays ${a.rewardGold ?? 10}g and school practice.`;
    } else {
      detail = "No assignment is waiting. New work follows the Academy bells.";
    }
  } else if (st.tab === "exams") {
    const e = sim.academyExams()[st.index];
    if (e) {
      const school = e.school ? `${e.school} school, ` : "";
      const spell = e.spell ? `, teaches ${wr.content.spells[e.spell]?.name ?? e.spell}` : "";
      detail = `${e.desc} Needs ${e.minLessons ?? 2 + ac.rank} lessons, ${e.minAssignments ?? 0} assignment(s), ${school}rank ${(e.rankReq ?? 0) + 1}${spell}.`;
    } else {
      detail = "All exams are passed. The Academy has nothing left to ask of you.";
    }
  } else {
    const rows = sim.academyStandings();
    const r = rows[st.index];
    detail = r
      ? `${r.name}: Academy rank ${r.rank + 1}, ${r.papers} paper(s). Rivals study every day; check back as the term advances.`
      : "No standings yet.";
  }
  const lines = wrapText(font, detail, 298).slice(0, 3);
  for (let i = 0; i < lines.length; i++) drawText(fb, font, lines[i]!, 11, 139 + i * 11, { color: i === 0 ? COL.light : COL.sand, maxWidth: 298 });

  if (st.message) {
    fb.fillRect(8, 183, 304, 10, pal(RAMP.GREY, 0));
    drawText(fb, font, st.message, SCREEN_W / 2, 184, { color: st.ok ? COL.green : COL.red, align: "center", maxWidth: 300 });
  }
  drawText(fb, font, "LEFT/RIGHT TAB  ENTER ACT  ESC LEAVE", SCREEN_W / 2, 193, { color: COL.grey, align: "center" });
  void abs;
}
