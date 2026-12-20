/**
 * M3 Mountain Academy simulation (DOM-free, deterministic):
 * timetabled weekly courses, assignments, exams with spell rewards,
 * self-study and rival student progress that ticks with the world clock.
 */
import type { CharacterState } from "./character.ts";
import { addGold, spendGold } from "./character.ts";
import type { AcademyAssignmentDef, AcademyCourseDef, AcademyExamDef, WorldContent } from "./content.ts";
import type { SimEvent } from "./events.ts";
import { practiceSkill, SKILL_INFO } from "./skills.ts";
import { learnSpell, practiceSchool, schoolRank } from "./spells.ts";

export const ACADEMY_MAP = "veylcrest";
export const DAY_MINUTES = 1440;

export interface RivalProgress {
  progress: number;
  rank: number;
  papers: number;
}

export interface AcademyState {
  enrolled: boolean;
  rank: number;
  lessonsAttended: Record<string, true>;
  assignmentsDone: Record<string, true>;
  examsPassed: Record<string, true>;
  rivalRep: number;
  rivals: Record<string, RivalProgress>;
  /** Abs-minute at which a lesson was last attended (for timeline/UI). */
  lastLessonAbs: number;
  /** Count of library self-study sessions. */
  selfStudy: number;
}

const WEEKDAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function createAcademyState(content?: WorldContent): AcademyState {
  const rivals: Record<string, RivalProgress> = {};
  for (const r of content?.academy?.rivalList ?? []) {
    rivals[r.id] = { progress: 0, rank: 0, papers: 0 };
  }
  return {
    enrolled: false,
    rank: 0,
    lessonsAttended: {},
    assignmentsDone: {},
    examsPassed: {},
    rivalRep: 0,
    rivals,
    lastLessonAbs: 0,
    selfStudy: 0,
  };
}

export function cloneAcademyState(a: AcademyState, content?: WorldContent): AcademyState {
  const base = createAcademyState(content);
  const rivals: Record<string, RivalProgress> = {};
  for (const [id, r] of Object.entries(a.rivals ?? {})) rivals[id] = { ...r };
  for (const id of Object.keys(base.rivals)) if (!rivals[id]) rivals[id] = base.rivals[id]!;
  return {
    enrolled: !!a.enrolled,
    rank: Math.max(0, Math.min(4, Math.floor(a.rank ?? 0))),
    lessonsAttended: { ...(a.lessonsAttended ?? {}) },
    assignmentsDone: { ...(a.assignmentsDone ?? {}) },
    examsPassed: { ...(a.examsPassed ?? {}) },
    rivalRep: Math.max(0, Math.floor(a.rivalRep ?? 0)),
    rivals,
    lastLessonAbs: a.lastLessonAbs ?? 0,
    selfStudy: a.selfStudy ?? 0,
  };
}

export function dayNumber(abs: number): number {
  return Math.floor(abs / DAY_MINUTES) + 1;
}

/** Weekly weekday 1..7 derived from the absolute game-minute clock. */
export function weekdayOf(abs: number): number {
  return ((dayNumber(abs) - 1) % 7) + 1;
}

export function minuteOfDay(abs: number): number {
  return ((Math.floor(abs) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
}

export function formatBell(abs: number): string {
  const m = minuteOfDay(abs);
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function courseStartAbs(course: AcademyCourseDef, abs: number): number {
  const baseDay = Math.floor(abs / DAY_MINUTES);
  const todayWeekday = ((baseDay % 7) + 7) % 7 + 1; // dayNumber = baseDay+1 => weekday = baseDay%7+1
  let addDays = (course.day - todayWeekday + 7) % 7;
  let start = (baseDay + addDays) * DAY_MINUTES + course.minute;
  if (start + (course.durationMin ?? 60) <= abs) {
    addDays += 7;
    start = (baseDay + addDays) * DAY_MINUTES + course.minute;
  }
  return start;
}

export function courseScheduleLabel(course: AcademyCourseDef): string {
  return `${WEEKDAYS[course.day] ?? `D${course.day}`} ${formatBell(course.minute)}`;
}

export interface CourseTiming {
  /** "open" when the lesson is in session right now. */
  status: "open" | "upcoming";
  startAbs: number;
  minutesUntilStart: number;
  secondsLeft: number;
}

export function courseTiming(course: AcademyCourseDef, abs: number): CourseTiming {
  const start = courseStartAbs(course, abs);
  const dur = course.durationMin ?? 60;
  if (abs >= start && abs < start + dur) {
    return { status: "open", startAbs: start, minutesUntilStart: 0, secondsLeft: start + dur - abs };
  }
  return { status: "upcoming", startAbs: start, minutesUntilStart: Math.max(1, Math.ceil(start - abs)), secondsLeft: 0 };
}

export interface AcademyResult {
  ok: boolean;
  reason?: string;
  events: SimEvent[];
}

/** Daily rival study tick (call once per in-game day change). */
export function tickAcademyDay(content: WorldContent, state: AcademyState, rngInt: (min: number, max: number) => number, day: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (const def of content.academy.rivalList) {
    const rv = (state.rivals[def.id] ??= { progress: 0, rank: 0, papers: 0 });
    rv.progress += def.aptitude + rngInt(0, 2);
    while (rv.progress >= 100) {
      rv.progress -= 100;
      rv.rank = Math.min(4, rv.rank + 1);
      rv.papers++;
      if (state.enrolled && rv.rank >= 2 && day % 7 === 0) {
        events.push({ type: "message", text: `Academy note: ${def.name} presented a paper on ${def.school}.` });
      }
    }
  }
  return events;
}

/** Enrol at the Academy (idempotent). */
export function enrollAcademy(state: AcademyState): SimEvent[] {
  if (state.enrolled) return [];
  state.enrolled = true;
  return [{ type: "message", text: "Enrolled at the Mountain Academy of Veylcrest. Lessons run to a weekly bell." }];
}

/** Attend a timetabled course. Caller enforces map + optionally pre-waits the clock. */
export function attendCourse(
  content: WorldContent,
  char: CharacterState,
  state: AcademyState,
  courseId: string,
  absNow: number,
  mapId: string,
): AcademyResult {
  const course = content.academy.courses[courseId];
  if (!course) return { ok: false, reason: "Unknown course.", events: [] };
  if (!state.enrolled) return { ok: false, reason: "Not enrolled at the Academy.", events: [] };
  if (mapId !== ACADEMY_MAP) return { ok: false, reason: "Classes are held at Veylcrest Academy.", events: [] };
  if (state.rank < course.rankReq) return { ok: false, reason: `Academy rank ${course.rankReq} required.`, events: [] };
  if (state.lessonsAttended[courseId]) return { ok: false, reason: "Already attended this course.", events: [] };
  const timing = courseTiming(course, absNow);
  if (timing.status !== "open") {
    return { ok: false, reason: `Not in session. Next: ${courseScheduleLabel(course)} (${timing.minutesUntilStart} min).`, events: [] };
  }
  const events: SimEvent[] = [];
  state.lessonsAttended[courseId] = true;
  state.lastLessonAbs = absNow;
  const resV = practiceSkill(char.skills, "SKILL_VEIL_MAGIC", 24);
  if (resV.leveled) events.push({ type: "skill", skill: "SKILL_VEIL_MAGIC", level: resV.level });
  const resL = practiceSkill(char.skills, "SKILL_SCHOLARSHIP_LORE", 14);
  if (resL.leveled) events.push({ type: "skill", skill: "SKILL_SCHOLARSHIP_LORE", level: resL.level });
  const pr = practiceSchool(char, course.school, 42);
  if (pr.rankUp) events.push({ type: "message", text: `${course.school} school advanced to rank ${pr.rank}.` });
  if (course.spell) {
    const lr = learnSpell(char, content, course.spell);
    if (lr.ok) events.push(...lr.events);
    else events.push({ type: "message", text: `The lesson is recorded, but ${lr.reason?.toLowerCase()}` });
  }
  events.push({ type: "message", text: `Lesson complete: ${course.name} (${course.instructor}).` });
  return { ok: true, events };
}

/** Submit an assignment. Requires enrolment, its course (if set) and optional skill floor. */
export function submitAssignment(
  content: WorldContent,
  char: CharacterState,
  state: AcademyState,
  assignmentId: string,
): AcademyResult {
  const a: AcademyAssignmentDef | undefined = content.academy.assignments[assignmentId];
  if (!a) return { ok: false, reason: "Unknown assignment.", events: [] };
  if (!state.enrolled) return { ok: false, reason: "Not enrolled at the Academy.", events: [] };
  if (state.assignmentsDone[assignmentId]) return { ok: false, reason: "Assignment already submitted.", events: [] };
  if (a.course && !state.lessonsAttended[a.course]) {
    const course = content.academy.courses[a.course];
    return { ok: false, reason: `Attend ${course?.name ?? a.course} first.`, events: [] };
  }
  if (a.skill && (char.skills.levels[a.skill] ?? 0) < (a.skillMin ?? 0)) {
    return { ok: false, reason: `Needs ${SKILL_INFO[a.skill].short} ${a.skillMin ?? 0}.`, events: [] };
  }
  state.assignmentsDone[assignmentId] = true;
  const events: SimEvent[] = [];
  const gold = a.rewardGold ?? 10;
  addGold(char, gold);
  state.rivalRep += a.rivalRep ?? 1;
  if (a.skill) {
    const pr = practiceSkill(char.skills, a.skill, 14);
    if (pr.leveled) events.push({ type: "skill", skill: a.skill, level: pr.level });
  }
  const lore = practiceSkill(char.skills, "SKILL_SCHOLARSHIP_LORE", a.loreXp ?? 12);
  if (lore.leveled) events.push({ type: "skill", skill: "SKILL_SCHOLARSHIP_LORE", level: lore.level });
  if (a.school) {
    const pr = practiceSchool(char, a.school, a.schoolXp ?? 15);
    if (pr.rankUp) events.push({ type: "message", text: `${a.school} school advanced to rank ${pr.rank}.` });
  }
  events.push({ type: "message", text: `Assignment submitted: ${a.name}. +${gold}g, rival notice +${a.rivalRep ?? 1}.` });
  return { ok: true, events };
}

/** Take an Academy exam. Passing raises rank, pays gold and can teach a spell. */
export function takeExam(
  content: WorldContent,
  char: CharacterState,
  state: AcademyState,
  examId: string,
): AcademyResult {
  const e: AcademyExamDef | undefined = content.academy.exams[examId];
  if (!e) return { ok: false, reason: "Unknown exam.", events: [] };
  if (!state.enrolled) return { ok: false, reason: "Not enrolled at the Academy.", events: [] };
  if (state.examsPassed[examId]) return { ok: false, reason: "Exam already passed.", events: [] };
  const needRank = e.rankReq ?? 0;
  if (state.rank < needRank) return { ok: false, reason: `Academy rank ${needRank} required.`, events: [] };
  const needLessons = e.minLessons ?? 2 + state.rank;
  const lessons = Object.keys(state.lessonsAttended).length;
  if (lessons < needLessons) return { ok: false, reason: `Attend ${needLessons} lessons first (${lessons}/${needLessons}).`, events: [] };
  const needAssignments = e.minAssignments ?? 0;
  const done = Object.keys(state.assignmentsDone).length;
  if (done < needAssignments) return { ok: false, reason: `Submit ${needAssignments} assignment(s) first (${done}/${needAssignments}).`, events: [] };
  if (e.skill && (char.skills.levels[e.skill] ?? 0) < (e.skillMin ?? 0)) {
    return { ok: false, reason: `Needs ${SKILL_INFO[e.skill].short} ${e.skillMin ?? 0}.`, events: [] };
  }
  if (e.school && e.veilsMin !== undefined && schoolRank(char, e.school) < e.veilsMin) {
    return { ok: false, reason: `Needs ${e.school} school rank ${e.veilsMin}.`, events: [] };
  }
  state.examsPassed[examId] = true;
  state.rank = Math.min(4, state.rank + 1);
  state.rivalRep += 2;
  const events: SimEvent[] = [];
  if (e.rewardGold) addGold(char, e.rewardGold);
  const v = practiceSkill(char.skills, "SKILL_VEIL_MAGIC", 18);
  if (v.leveled) events.push({ type: "skill", skill: "SKILL_VEIL_MAGIC", level: v.level });
  const l = practiceSkill(char.skills, "SKILL_SCHOLARSHIP_LORE", e.loreXp ?? 16);
  if (l.leveled) events.push({ type: "skill", skill: "SKILL_SCHOLARSHIP_LORE", level: l.level });
  if (e.school) {
    const pr = practiceSchool(char, e.school, e.schoolXp ?? 28);
    if (pr.rankUp) events.push({ type: "message", text: `${e.school} school advanced to rank ${pr.rank}.` });
  }
  if (e.spell) {
    // Exam passes grant the spell; school practice above supplies the needed school rank.
    const lr = learnSpell(char, content, e.spell);
    if (lr.ok) events.push(...lr.events);
    else events.push({ type: "message", text: `Exam passed: ${e.name}. (${lr.reason})` });
  } else {
    events.push({ type: "message", text: `Exam passed: ${e.name}. Academy rank is now ${state.rank}.` });
  }
  return { ok: true, events };
}

/** Library self-study: always available at Veylcrest, small steady gains. */
export function selfStudy(content: WorldContent, char: CharacterState, state: AcademyState): AcademyResult {
  if (!state.enrolled) return { ok: false, reason: "Not enrolled at the Academy.", events: [] };
  state.selfStudy++;
  const events: SimEvent[] = [];
  const l = practiceSkill(char.skills, "SKILL_SCHOLARSHIP_LORE", 9);
  if (l.leveled) events.push({ type: "skill", skill: "SKILL_SCHOLARSHIP_LORE", level: l.level });
  const v = practiceSkill(char.skills, "SKILL_VEIL_MAGIC", 5);
  if (v.leveled) events.push({ type: "skill", skill: "SKILL_VEIL_MAGIC", level: v.level });
  events.push({ type: "message", text: "You study the old tongues in the library of the Veil." });
  void content;
  return { ok: true, events };
}

/** Student + rival standings sorted by progress. */
export interface StandingRow {
  id: string;
  name: string;
  rank: number;
  papers: number;
  you: boolean;
}

export function academyStandings(content: WorldContent, char: CharacterState, state: AcademyState): StandingRow[] {
  const rows: StandingRow[] = content.academy.rivalList.map((r) => {
    const rv = state.rivals[r.id] ?? { progress: 0, rank: 0, papers: 0 };
    return { id: r.id, name: r.name, rank: rv.rank, papers: rv.papers, you: false };
  });
  rows.push({
    id: "player",
    name: char.name || "You",
    rank: state.rank,
    papers: Object.keys(state.assignmentsDone).length + Object.keys(state.examsPassed).length,
    you: true,
  });
  rows.sort((a, b) => b.rank - a.rank || b.papers - a.papers || (a.you ? -1 : b.you ? 1 : 0));
  return rows;
}

/** Assignments/exams lists filtered to those currently relevant; UI helper. */
export function availableAssignments(content: WorldContent, state: AcademyState): AcademyAssignmentDef[] {
  return content.academy.assignmentList.filter((a) => !state.assignmentsDone[a.id]);
}

export function availableExams(content: WorldContent, state: AcademyState): AcademyExamDef[] {
  return content.academy.examList.filter((e) => !state.examsPassed[e.id]);
}

/** Spend helper for future tuition fees. */
export function payTuition(char: CharacterState, amount: number): boolean {
  return spendGold(char, amount);
}
