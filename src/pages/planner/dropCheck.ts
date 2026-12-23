// Operations Planner → may this drop happen? Works out the week as it would be
// AFTER the drop (a new block, a moved one, a merge or a swap) and checks every
// block the drop changes against the rules: the class's hours, the teacher's
// branch / subjects / classes / days / hours / bookings / lunch, one thing per
// class at a time, the subject's set length, and the class's lessons per week
// of that subject (the exact number — never more). The cursor ("can't drop") and
// the drop itself both use this, so they always agree. Pure, unit-tested.

import type { Classroom, PlannerSubject, PlannerTask, ScheduleBlock, Teacher } from '../../types/index.js';
import type { DropPlan } from './dropAction.js';
import { branchTimeProblem, classTimeProblem, lunchPlacementProblem, slotProblem, subjectTimeProblem, teachersOn } from './plannerRules.js';
import { MIN_BLOCK_MINUTES, lengthLabel } from './plannerStyle.js';
import { lunchTaskOf } from './lunchParts.js';
import type { BranchHours } from '../branches/branchHours.js';
import { taskProblem } from './taskRules.js';

export interface CheckCtx {
  /** Every branch's blocks of the week. */
  every: ScheduleBlock[];
  teachers: Teacher[];
  classes: Classroom[];
  subjects: PlannerSubject[];
  tasks?: PlannerTask[];
  branchId: string | null;
  /** The branch's opening days / hours — nothing goes in while it's closed. */
  branch?: (BranchHours & { name: string }) | null;
  dayStart: number; dayEnd: number;
}

const NEW_ID = '__new__';
const overlaps = (a: ScheduleBlock, b: ScheduleBlock) =>
  a.dayOfWeek === b.dayOfWeek && a.startMinute < b.startMinute + b.durationMinutes && b.startMinute < a.startMinute + a.durationMinutes;

/** The week after the drop, and which blocks the drop changed. */
function after(plan: DropPlan, every: ScheduleBlock[], branchId: string | null): { week: ScheduleBlock[]; changed: ScheduleBlock[] } | null {
  const byId = new Map(every.map(b => [b.id, b]));
  const patch = (id: string, data: object) => { const b = byId.get(id); return b ? ({ ...b, ...data } as ScheduleBlock) : null; };
  let changed: ScheduleBlock[] = [];
  let removed: string[] = [];
  if (plan.kind === 'create') {
    changed = [{ id: NEW_ID, weekDate: '', teacherId: null, subjectId: null, taskId: null, classroomId: null, assignedTeacherIds: null, notes: null, teacher: null, subject: null, task: null, classroom: null, branchId, ...plan.data } as ScheduleBlock];
  } else if (plan.kind === 'update' || plan.kind === 'merge') {
    const b = patch(plan.id, plan.data);
    if (!b) return null;
    changed = [b];
    if (plan.kind === 'merge' && plan.removeId) removed = [plan.removeId];
  } else if (plan.kind === 'swap') {
    const a = patch(plan.a.id, plan.a.data), b = patch(plan.b.id, plan.b.data);
    if (!a || !b) return null;
    changed = [a, b];
  } else return null;
  const gone = new Set([...changed.map(b => b.id), ...removed]);
  return { week: [...every.filter(b => !gone.has(b.id)), ...changed], changed };
}

/** Why this drop can't happen (the first rule it breaks), or null when it can. */
export function dropProblem(plan: DropPlan, ctx: CheckCtx): string | null {
  if (plan.kind === 'none') return 'That can’t go there.';
  const result = after(plan, ctx.every, ctx.branchId);
  if (!result) return 'That block isn’t there any more.';
  for (const b of result.changed) {
    const others = result.week.filter(o => o !== b);
    const cls = b.classroomId ? ctx.classes.find(c => c.id === b.classroomId) : undefined;
    const shut = branchTimeProblem(ctx.branch, b.dayOfWeek, b.startMinute, b.durationMinutes);
    if (shut) return shut;
    const closed = classTimeProblem(cls, b.dayOfWeek, b.startMinute, b.durationMinutes);
    if (closed) return closed;
    const subject = b.subjectId ? ctx.subjects.find(s => s.id === b.subjectId) : undefined;
    // A lesson only inside its subject's allowed time (ADR 0058) — a placing rule, so it's checked on every drop.
    const outside = b.taskId ? null : subjectTimeProblem(subject, b.startMinute, b.durationMinutes);
    if (outside) return outside;
    if (subject?.defaultDuration && !b.taskId && b.durationMinutes !== subject.defaultDuration) return `${subject.name} lessons are ${lengthLabel(subject.defaultDuration)} long.`;
    // The shortest block (ADR 0057); the lunch task's parts keep HR's split.
    if (b.durationMinutes < MIN_BLOCK_MINUTES && !(b.taskId && b.taskId === lunchTaskOf(ctx.tasks)?.id)) return `A block is at least ${MIN_BLOCK_MINUTES} min long.`;
    // A class has a subject at most its "most per day" (default once) in one day.
    const perDay = subject?.maxPerDay ?? 1;
    if (subject && b.classroomId && !b.taskId && others.filter(o => o.branchId === b.branchId && o.classroomId === b.classroomId && o.subjectId === b.subjectId && o.dayOfWeek === b.dayOfWeek).length >= perDay) {
      return `${cls?.name ?? 'This class'} already has ${subject.name} ${perDay === 1 ? '' : `${perDay}× `}on ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][b.dayOfWeek] ?? 'that day'}.`;
    }
    const limit = subject && b.classroomId && !b.taskId ? subject.classLessons?.[b.classroomId] ?? 0 : 0;
    if (limit > 0 && others.filter(o => o.branchId === b.branchId && o.classroomId === b.classroomId && o.subjectId === b.subjectId).length >= limit) {
      return `${cls?.name ?? 'This class'} has ${subject!.name} ${limit}× a week — that’s all planned.`;
    }
    if (b.classroomId && others.some(o => o.classroomId === b.classroomId && (o.branchId ?? null) === (b.branchId ?? null) && overlaps(o, b))) {
      return `${cls?.name ?? 'This class'} already has something then.`;
    }
    const task = b.taskId ? ctx.tasks?.find(k => k.id === b.taskId) : undefined;
    // A deleted task can't come back (BR-PLAN-35) — the server refuses it the same way.
    if (b.taskId && ctx.tasks && !task) return 'That task no longer exists.';
    const taskIssue = taskProblem(task, b, others, ctx.teachers);
    if (taskIssue) return taskIssue;
    // Each teacher's lunch in their own parts, and no block taking the last room for it (ADR 0053).
    const lunchIssue = lunchPlacementProblem({ ...b, task }, others, ctx.teachers, lunchTaskOf(ctx.tasks), ctx.tasks);
    if (lunchIssue) return lunchIssue;
    for (const id of teachersOn(b)) {
      const t = ctx.teachers.find(x => x.id === id);
      if (!t) return 'That teacher isn’t available any more.';
      const problem = slotProblem(t, { day: b.dayOfWeek, start: b.startMinute, duration: b.durationMinutes, classId: b.classroomId, subjectId: b.subjectId, countsAsWork: task?.usesWorkTime !== false }, others, ctx.branchId, ctx.dayStart, ctx.dayEnd);
      if (problem) return problem;
    }
  }
  return null;
}

/**
 * Edit duration: the first rule a block would break at `minutes` (each changed block at the new length, the rest of the
 * week as it is), or null — a block already that long isn't checked, so an unchanged Save just closes.
 */
export function lengthChangeProblem(blocks: Pick<ScheduleBlock, 'id' | 'durationMinutes'>[], minutes: number, ctx: CheckCtx): string | null {
  for (const b of blocks) {
    if (b.durationMinutes === minutes) continue;
    const problem = dropProblem({ kind: 'update', id: b.id, data: { durationMinutes: minutes } }, ctx);
    if (problem) return problem;
  }
  return null;
}
