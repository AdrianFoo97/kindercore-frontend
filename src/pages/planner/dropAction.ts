import type { CreateBlockPayload, UpdateBlockPayload } from '../../api/planner.js';
import type { PlannerSubject, PlannerTask, ScheduleBlock } from '../../types/index.js';
import { NONE_LANE, type ViewMode } from './timeline.js';
import type { DragItem } from './ResourceBar.js';
import type { DropTarget } from './WeekTimeline.js';

// Operations Planner — what a drop does. Pure, so every case is unit-tested:
//   • a teacher / subject / task onto empty time → a new block there
//   • a block onto empty time → it moves (and changes class / teacher with the lane)
//   • onto another block → fill in what it's missing (a teacher for a lesson,
//     a subject for a teacher, another teacher on a task), or swap the two.

export type DropPlan =
  | { kind: 'create'; data: Omit<CreateBlockPayload, 'weekDate'> }
  | { kind: 'update'; id: string; data: UpdateBlockPayload }
  | { kind: 'merge'; id: string; data: UpdateBlockPayload; removeId?: string }
  | { kind: 'swap'; a: { id: string; data: UpdateBlockPayload }; b: { id: string; data: UpdateBlockPayload } }
  | { kind: 'none' };

export const DEFAULT_LESSON = 60;
/** A teacher dropped on empty time makes a 30-minute block (change it from the block's menu). */
export const TEACHER_BLOCK_MINUTES = 30;
export const DEFAULT_TASK = 30;

interface Ctx { view: ViewMode; blocks: ScheduleBlock[]; subjects: PlannerSubject[]; tasks: PlannerTask[] }

/** What a lane means for a block in it: its class (class view), its teacher (teacher view), its task (task view). */
function laneFields(view: ViewMode, laneId: string): UpdateBlockPayload {
  const id = laneId === NONE_LANE ? null : laneId;
  if (view === 'teacher') return id ? { teacherId: id } : {};
  if (view === 'task') return id ? { taskId: id } : {};
  return { classroomId: id };
}

const teacherOnly = (b: ScheduleBlock) => !!b.teacherId && !b.subjectId && !b.taskId;
const subjectOnly = (b: ScheduleBlock) => !!b.subjectId && !b.teacherId;

export function dropAction(item: DragItem, target: DropTarget, ctx: Ctx): DropPlan {
  const onto = target.onBlockId ? ctx.blocks.find(b => b.id === target.onBlockId) : undefined;
  const subjectLength = (id: string) => ctx.subjects.find(s => s.id === id)?.defaultDuration ?? DEFAULT_LESSON;

  if (onto) {
    if (item.type === 'teacher') {
      if (onto.taskId) {
        const on = onto.assignedTeacherIds ?? [];
        return on.includes(item.id) || onto.teacherId === item.id ? { kind: 'none' } : { kind: 'update', id: onto.id, data: { assignedTeacherIds: [...on, item.id] } };
      }
      return { kind: 'update', id: onto.id, data: { teacherId: item.id } };
    }
    if (item.type === 'subject') return onto.subjectId || onto.taskId ? { kind: 'none' } : { kind: 'update', id: onto.id, data: { subjectId: item.id, durationMinutes: subjectLength(item.id) } };
    if (item.type === 'task') return onto.subjectId || onto.taskId ? { kind: 'none' } : { kind: 'update', id: onto.id, data: { taskId: item.id } };
    const dragged = ctx.blocks.find(b => b.id === item.id);
    if (!dragged || dragged.id === onto.id) return { kind: 'none' };
    if (teacherOnly(dragged) && subjectOnly(onto)) return { kind: 'merge', id: onto.id, data: { teacherId: dragged.teacherId! }, removeId: dragged.id };
    if (subjectOnly(dragged) && teacherOnly(onto)) return { kind: 'merge', id: onto.id, data: { subjectId: dragged.subjectId, durationMinutes: subjectLength(dragged.subjectId!) }, removeId: dragged.id };
    if (teacherOnly(dragged) && onto.taskId) {
      const on = onto.assignedTeacherIds ?? [];
      return { kind: 'merge', id: onto.id, data: { assignedTeacherIds: [...new Set([...on, dragged.teacherId!])] }, removeId: dragged.id };
    }
    // Otherwise the two change places (time, day and class).
    return {
      kind: 'swap',
      a: { id: dragged.id, data: { dayOfWeek: onto.dayOfWeek, startMinute: onto.startMinute, classroomId: onto.classroomId } },
      b: { id: onto.id, data: { dayOfWeek: dragged.dayOfWeek, startMinute: dragged.startMinute, classroomId: dragged.classroomId } },
    };
  }

  const lane = laneFields(ctx.view, target.laneId);
  const at = { dayOfWeek: target.day, startMinute: target.minute };
  if (item.type === 'block') return { kind: 'update', id: item.id, data: { ...at, ...lane } };
  if (item.type === 'teacher') return { kind: 'create', data: { ...at, durationMinutes: TEACHER_BLOCK_MINUTES, ...lane, teacherId: item.id } as Omit<CreateBlockPayload, 'weekDate'> };
  if (item.type === 'subject') return { kind: 'create', data: { ...at, durationMinutes: subjectLength(item.id), ...lane, subjectId: item.id } as Omit<CreateBlockPayload, 'weekDate'> };
  const task = ctx.tasks.find(t => t.id === item.id);
  return { kind: 'create', data: { ...at, durationMinutes: (task as { defaultDuration?: number } | undefined)?.defaultDuration || DEFAULT_TASK, ...lane, taskId: item.id } as Omit<CreateBlockPayload, 'weekDate'> };
}
