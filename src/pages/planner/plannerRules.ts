import type { Classroom, ScheduleBlock, Teacher } from '../../types/index.js';
import type { BranchHours } from '../branches/branchHours.js';

// Operations Planner — the same rules the server checks (kindercore-backend
// services/planner/rules.logic.ts), run in the browser WHILE dragging so the
// person sees where a teacher can go before dropping. The server stays the
// final check. Pure, so it's unit-tested.

export interface Interval { from: number; to: number; reason: string }

const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hhmm = (m: number) => { const h = Math.floor(m / 60), mm = m % 60, h12 = h % 12 === 0 ? 12 : h % 12; return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`; };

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
