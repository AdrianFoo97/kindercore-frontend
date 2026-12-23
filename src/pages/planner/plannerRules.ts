import type { Classroom, PlannerSubject, PlannerTask, ScheduleBlock, Teacher } from '../../types/index.js';
import { lunchPartsOf, lunchShape } from './lunchParts.js';
import type { BranchHours } from '../branches/branchHours.js';

// Operations Planner — the same rules the server checks (kindercore-backend
// services/planner/rules.logic.ts), run in the browser WHILE dragging so the
// person sees where a teacher can go before dropping. The server stays the
// final check. Pure, so it's unit-tested.

export interface Interval { from: number; to: number; reason: string }

const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hhmm = (m: number) => { const h = Math.floor(m / 60), mm = m % 60, h12 = h % 12 === 0 ? 12 : h % 12; return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h < 12 || h === 24 ? 'AM' : 'PM'}`; }; // 1440 = midnight at the day's end: "12 AM"

/** Every teacher on a block (the main one and any added to a task). */
export const teachersOn = (b: Pick<ScheduleBlock, 'teacherId' | 'assignedTeacherIds'>): string[] =>
  [...new Set([b.teacherId, ...(b.assignedTeacherIds ?? [])].filter((x): x is string => !!x))];

/** Working hours are required — without them a teacher can't be planned anywhere. */
export const hasHours = (t: Pick<Teacher, 'workStartMinute' | 'workEndMinute'>) => t.workStartMinute != null && t.workEndMinute != null;
const NO_HOURS = (name: string) => `${name} has no working hours set.`;

/** What a block still needs: a lesson needs a subject and a teacher; a task needs a teacher. Null when complete. */
export function missingIn(b: Pick<ScheduleBlock, 'taskId' | 'subjectId' | 'teacherId' | 'assignedTeacherIds'>): string | null {
  const noTeacher = teachersOn(b).length === 0;
  if (b.taskId) return noTeacher ? 'Needs a teacher' : null;
  if (!b.subjectId && noTeacher) return 'Needs a subject and a teacher';
  if (!b.subjectId) return 'Needs a subject';
  return noTeacher ? 'Needs a teacher' : null;
}

/** Why nothing can go in at this time because the branch is closed (a closed day, or before it opens / after it closes) — or null. */
export function branchTimeProblem(branch: (BranchHours & { name: string }) | null | undefined, day: number, start: number, duration: number): string | null {
  if (!branch) return null;
  if (branch.openDays?.length && !branch.openDays.includes(day)) return `${branch.name} is closed on ${DAY[day] ?? 'that day'}.`;
  if (branch.openMinute != null && branch.closeMinute != null && (start < branch.openMinute || start + duration > branch.closeMinute)) return `${branch.name} is open ${hhmm(branch.openMinute)}–${hhmm(branch.closeMinute)}.`;
  return null;
}

/** Why nothing can go in this class at this time — outside its days or hours — or null. */
export function classTimeProblem(cls: Pick<Classroom, 'name' | 'startMinute' | 'endMinute' | 'daysOfWeek'> | undefined, day: number, start: number, duration: number): string | null {
  if (!cls) return null;
  if (cls.daysOfWeek?.length && !cls.daysOfWeek.includes(day)) return `${cls.name} doesn’t meet on ${DAY[day] ?? 'that day'}.`;
  if (cls.startMinute != null && cls.endMinute != null && (start < cls.startMinute || start + duration > cls.endMinute)) return `${cls.name} runs ${hhmm(cls.startMinute)}–${hhmm(cls.endMinute)}.`;
  return null;
}

// ── A subject's allowed time (FB-135; ADR 0058) — the server's subjectTimeProblems, same words ──────────────────────

type SubjectTime = Pick<PlannerSubject, 'name' | 'allowedStartMinute' | 'allowedEndMinute'>;

/** The subject's allowed time, or null when it may be taught at any time. */
export function subjectWindow(s: Pick<PlannerSubject, 'allowedStartMinute' | 'allowedEndMinute'> | null | undefined): { start: number; end: number } | null {
  return s && s.allowedStartMinute != null && s.allowedEndMinute != null ? { start: s.allowedStartMinute, end: s.allowedEndMinute } : null;
}

/** "Music is taught only 8 AM–10 AM." when a lesson from `start` for `duration` isn't inside its subject's allowed time, else null. */
export function subjectTimeProblem(subject: SubjectTime | null | undefined, start: number, duration: number): string | null {
  const w = subjectWindow(subject);
  if (!subject || !w) return null;
  return start < w.start || start + duration > w.end ? `${subject.name} is taught only ${hhmm(w.start)}–${hhmm(w.end)}.` : null;
}

/**
 * Lessons already outside their subject's allowed time: block id → the reason. They break a rule (red, counted in the
 * "N break a rule" chip, Publish off) but are never moved or refused on undo (BR-PLAN-121). Tasks never count.
 */
export function outsideSubjectTimeIn(blocks: Pick<ScheduleBlock, 'id' | 'subjectId' | 'taskId' | 'startMinute' | 'durationMinutes'>[], subjects: PlannerSubject[]): Map<string, string> {
  const byId = new Map(subjects.map(s => [s.id, s]));
  const out = new Map<string, string>();
  for (const b of blocks) {
    if (!b.subjectId || b.taskId) continue;
    const reason = subjectTimeProblem(byId.get(b.subjectId), b.startMinute, b.durationMinutes);
    if (reason) out.set(b.id, reason);
  }
  return out;
}

/**
 * "3 Music lessons are outside their allowed time" — the subject named when they all share one. The one copy of these
 * words for the Publish-off reason and the refused-publish dialog (subjectTimeRefusal.ts).
 */
export function outsideLessonsText(count: number, subjectIds: readonly (string | null)[], subjects: Pick<PlannerSubject, 'id' | 'name'>[]): string {
  const ids = new Set(subjectIds);
  const one = ids.size === 1 ? subjects.find(s => s.id === [...ids][0])?.name : undefined;
  return `${count} ${one ? `${one} ` : ''}${count === 1 ? 'lesson is' : 'lessons are'} outside ${count === 1 ? 'its' : 'their'} allowed time`;
}

/** Why Publish is off while lessons are outside their allowed time: "3 Music lessons are outside their allowed time — move them to publish". */
export function outsideSubjectTimeReason(outside: Map<string, string>, blocks: Pick<ScheduleBlock, 'id' | 'subjectId'>[], subjects: Pick<PlannerSubject, 'id' | 'name'>[]): string | null {
  if (!outside.size) return null;
  const n = outside.size;
  return `${outsideLessonsText(n, blocks.filter(b => outside.has(b.id)).map(b => b.subjectId), subjects)} — move ${n === 1 ? 'it' : 'them'} to publish`;
}

/** Why this teacher can't be in this lane at all (branch, class) — or null. */
export function laneProblem(t: Teacher, branchId: string | null, classId: string | null, subjectId?: string | null): string | null {
  if (!hasHours(t)) return NO_HOURS(t.name);
  if (branchId && !(t.branchIds ?? []).includes(branchId)) return `${t.name} doesn’t work at this branch.`;
  if (classId && t.allowedClassroomIds?.length && !t.allowedClassroomIds.includes(classId)) return `${t.name} can’t teach this class.`;
  if (subjectId && t.allowedSubjectIds?.length && !t.allowedSubjectIds.includes(subjectId)) return `${t.name} can’t teach this subject.`;
  return null;
}

/**
 * The parts of one day (within `dayStart`–`dayEnd`) this teacher can't be
 * booked: not a working day, outside their hours, or already booked —
 * here or at another branch (`blocks` = every branch's blocks of the week).
 */
export function busyTimes(t: Teacher, day: number, blocks: ScheduleBlock[], branchId: string | null, dayStart: number, dayEnd: number, excludeBlockId?: string): Interval[] {
  if (!hasHours(t)) return [{ from: dayStart, to: dayEnd, reason: NO_HOURS(t.name) }];
  if (t.workDays?.length && !t.workDays.includes(day)) return [{ from: dayStart, to: dayEnd, reason: `${t.name} doesn’t work on ${DAY[day] ?? 'that day'}.` }];
  const out: Interval[] = [];
  if (t.workStartMinute != null && t.workEndMinute != null) {
    const hours = `${t.name} works ${hhmm(t.workStartMinute)}–${hhmm(t.workEndMinute)}.`;
    if (t.workStartMinute > dayStart) out.push({ from: dayStart, to: t.workStartMinute, reason: hours });
    if (t.workEndMinute < dayEnd) out.push({ from: t.workEndMinute, to: dayEnd, reason: hours });
  }
  for (const b of blocks) {
    if (b.id === excludeBlockId || b.dayOfWeek !== day || !teachersOn(b).includes(t.id)) continue;
    const elsewhere = !!branchId && !!b.branchId && b.branchId !== branchId;
    out.push({ from: b.startMinute, to: b.startMinute + b.durationMinutes, reason: elsewhere ? `${t.name} is at another branch then.` : `${t.name} is already booked then.` });
  }
  return out;
}

/** The first reason this teacher can't take this slot, or null when they can. */
export function slotProblem(
  t: Teacher,
  slot: { day: number; start: number; duration: number; classId: string | null; subjectId?: string | null; /** False for e.g. a lunch break — skips the lunch check. */ countsAsWork?: boolean },
  blocks: ScheduleBlock[], branchId: string | null, dayStart: number, dayEnd: number, excludeBlockId?: string,
): string | null {
  const lane = laneProblem(t, branchId, slot.classId, slot.subjectId);
  if (lane) return lane;
  const end = slot.start + slot.duration;
  const hit = busyTimes(t, slot.day, blocks, branchId, dayStart, dayEnd, excludeBlockId).find(i => slot.start < i.to && i.from < end);
  return hit?.reason ?? (slot.countsAsWork === false ? null : lunchProblemFor(t, slot.day, slot.duration, blocks, excludeBlockId));
}

/** Booking this much more would leave them no time for lunch that day (every branch counts). */
export function lunchProblemFor(t: Teacher, day: number, duration: number, blocks: ScheduleBlock[], excludeBlockId?: string): string | null {
  if (t.workStartMinute == null || t.workEndMinute == null) return null;
  const teachable = t.workEndMinute - t.workStartMinute - (t.lunchBreakMinutes ?? 0);
  const booked = blocks.filter(b => b.id !== excludeBlockId && b.task?.usesWorkTime !== false && b.dayOfWeek === day && teachersOn(b).includes(t.id)).reduce((s, b) => s + b.durationMinutes, 0);
  return booked + duration > teachable ? `${t.name} would have no time for lunch on ${DAY[day] ?? 'that day'}.` : null;
}

/**
 * Blocks in `blocks` that double-book a teacher (against any branch — `every`
 * is every branch's week) or a class: block id → the reason. Such blocks can't
 * be saved any more, but older ones are marked so they can be moved.
 */
export function clashesIn(blocks: ScheduleBlock[], every: ScheduleBlock[], teachers: Teacher[]): Map<string, string> {
  const out = new Map<string, string>();
  const name = (id: string) => teachers.find(t => t.id === id)?.name ?? 'A teacher';
  for (const b of blocks) {
    for (const o of every) {
      if (o.id === b.id || o.dayOfWeek !== b.dayOfWeek) continue;
      if (!(b.startMinute < o.startMinute + o.durationMinutes && o.startMinute < b.startMinute + b.durationMinutes)) continue;
      const shared = teachersOn(b).find(id => teachersOn(o).includes(id));
      if (shared) { out.set(b.id, `${name(shared)} is booked twice at this time.`); break; }
      if (b.classroomId && o.classroomId === b.classroomId) { out.set(b.id, 'This class has two things at this time.'); break; }
    }
  }
  return out;
}

// ── Lunch in parts (FB-126; ADR 0053) — the server's lunchPartProblems + lunchFitProblems, same words ─────────────────
// Only where a block is placed or moved (the drop check); a block already in the week is never refused for it — a
// saved lunch block that no longer fits is only flagged (lunchMismatches).

/** How many parts of `partMinutes` still fit in this teacher's free time inside the lunch times that day. */
function lunchRoom(t: Teacher, day: number, blocks: ScheduleBlock[], task: PlannerTask, partMinutes: number): number {
  if (t.workStartMinute == null || t.workEndMinute == null || partMinutes <= 0) return 0;
  const windows = task.timeWindows?.length ? task.timeWindows : [{ start: t.workStartMinute, end: t.workEndMinute }];
  const busy = blocks.filter(o => o.dayOfWeek === day && teachersOn(o).includes(t.id))
    .map(o => ({ from: o.startMinute, to: o.startMinute + o.durationMinutes })).sort((a, b) => a.from - b.from);
  let room = 0;
  for (const w of windows) {
    let from = Math.max(w.start, t.workStartMinute);
    const to = Math.min(w.end, t.workEndMinute);
    for (const x of busy) {
      if (x.to <= from || x.from >= to) continue;
      room += Math.floor(Math.max(0, x.from - from) / partMinutes);
      from = Math.max(from, x.to);
    }
    room += Math.floor(Math.max(0, to - from) / partMinutes);
  }
  return room;
}

/**
 * Why this block can't be placed or moved here by the lunch rules, or null. `lunchTask`: the task marked as the lunch
 * break (none → no lunch rule). `others`: the rest of the week, every branch, without this block.
 */
export function lunchPlacementProblem(
  b: Pick<ScheduleBlock, 'dayOfWeek' | 'startMinute' | 'durationMinutes' | 'taskId' | 'teacherId' | 'assignedTeacherIds'> & { task?: { usesWorkTime?: boolean } | null },
  others: ScheduleBlock[], teachers: Teacher[], lunchTask: PlannerTask | null | undefined, tasks: PlannerTask[] = [],
): string | null {
  if (!lunchTask) return null;
  const day = DAY[b.dayOfWeek] ?? 'that day';
  const ids = teachersOn(b);
  // A block of the lunch task: one teacher, their part's length, no more than their parts that day.
  if (b.taskId === lunchTask.id) {
    if (ids.length !== 1) return `Each ${lunchTask.name} is one teacher’s.`;
    const t = teachers.find(x => x.id === ids[0]);
    const plan = t ? lunchPartsOf(t) : null;
    if (!t || !plan) return null;
    if (plan.parts <= 0) return `${t.name} has no lunch break.`;
    if (b.durationMinutes !== plan.partMinutes) return `${t.name}’s lunch is planned as ${lunchShape(plan.parts, plan.partMinutes)}.`;
    const sameDay = others.filter(o => o.taskId === lunchTask.id && o.dayOfWeek === b.dayOfWeek && teachersOn(o).includes(t.id)).length;
    if (sameDay >= plan.parts) return plan.parts === 1 ? `${t.name} already has lunch on ${day}.` : `${t.name} already has all ${plan.parts} lunch parts on ${day}.`;
    return null;
  }
  // A working block may not take the last room for their unplaced parts.
  const counts = b.task ? b.task.usesWorkTime !== false : b.taskId ? tasks.find(k => k.id === b.taskId)?.usesWorkTime !== false : true;
  if (!counts) return null;
  const taskDays = lunchTask.daysOfWeek ?? [];
  if (taskDays.length && !taskDays.includes(b.dayOfWeek)) return null;
  for (const id of ids) {
    const t = teachers.find(x => x.id === id);
    const plan = t ? lunchPartsOf(t) : null;
    if (!t || !plan || plan.parts <= 0 || t.workStartMinute == null || t.workEndMinute == null) continue;
    if (t.workDays?.length && !t.workDays.includes(b.dayOfWeek)) continue;
    const need = plan.parts - others.filter(o => o.taskId === lunchTask.id && o.dayOfWeek === b.dayOfWeek && teachersOn(o).includes(id)).length;
    if (need <= 0) continue;
    const before = lunchRoom(t, b.dayOfWeek, others, lunchTask, plan.partMinutes);
    const after = lunchRoom(t, b.dayOfWeek, [...others, b as ScheduleBlock], lunchTask, plan.partMinutes);
    if (before >= need && after < need) {
      const windows = lunchTask.timeWindows ?? [];
      const where = windows.length ? `between ${windows.map(w => `${hhmm(w.start)}–${hhmm(w.end)}`).join(' or ')}` : 'in their hours';
      return `That leaves ${t.name} no room for lunch on ${day} (${need === plan.parts ? lunchShape(plan.parts, plan.partMinutes) : `${need} more ${need === 1 ? 'part' : 'parts'} of ${plan.partMinutes} min`} ${where}).`;
    }
  }
  return null;
}
