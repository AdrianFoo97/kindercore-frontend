// Operations Planner → undo / redo by CHANGE, not by whole week: undoing puts
// back only the blocks the last change touched (added, removed or moved), so
// nothing else on the timetable is rewritten. Pure, unit-tested.

import type { BlockChanges, BlockData } from '../../api/planner.js';
import type { ScheduleBlock } from '../../types/index.js';

export interface SnapBlock { id: string; data: BlockData }
/** One state of the branch's week, sorted by id. */
export type Snapshot = SnapBlock[];

export const snapshotOf = (blocks: ScheduleBlock[]): Snapshot => blocks.map(b => ({
  id: b.id,
  data: {
    dayOfWeek: b.dayOfWeek, startMinute: b.startMinute, durationMinutes: b.durationMinutes,
    teacherId: b.teacherId ?? null, subjectId: b.subjectId ?? null, taskId: b.taskId ?? null, classroomId: b.classroomId ?? null,
    assignedTeacherIds: b.assignedTeacherIds?.length ? b.assignedTeacherIds : null, notes: b.notes ?? null, isLocked: !!b.isLocked,
  },
})).sort((a, b) => a.id.localeCompare(b.id));

export const snapshotKey = (s: Snapshot) => JSON.stringify(s);

/** What turns the week `from` into `to`: blocks to delete, to change, and to add again. */
export function changesBetween(from: Snapshot, to: Snapshot): BlockChanges & { createdFor: string[] } {
  const before = new Map(from.map(b => [b.id, b]));
  const after = new Map(to.map(b => [b.id, b]));
  const deletes = from.filter(b => !after.has(b.id)).map(b => b.id);
  const updates = to.filter(b => before.has(b.id) && JSON.stringify(before.get(b.id)!.data) !== JSON.stringify(b.data)).map(b => ({ id: b.id, data: b.data }));
  const added = to.filter(b => !before.has(b.id));
  return { deletes, updates, creates: added.map(b => b.data), createdFor: added.map(b => b.id) };
}

export const isEmpty = (c: BlockChanges) => !c.deletes.length && !c.updates.length && !c.creates.length;

/** A block that comes back gets a new id — relabel it everywhere in the history so later undo / redo still find it. */
export function renamed(s: Snapshot, ids: Map<string, string>): Snapshot {
  if (!ids.size) return s;
  return s.map(b => (ids.has(b.id) ? { ...b, id: ids.get(b.id)! } : b)).sort((a, b) => a.id.localeCompare(b.id));
}
