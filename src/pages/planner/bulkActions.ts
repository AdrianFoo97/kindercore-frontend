// Operations Planner → one action on several selected blocks at once (lock,
// unlock, remove teacher, remove subject, delete) — worked out as ONE set of
// changes, sent in one checked step, so Undo takes it all back at once.
// Pure, unit-tested.

import type { BlockChanges } from '../../api/planner.js';
import type { ScheduleBlock } from '../../types/index.js';
import { snapshotOf } from './undoHistory.js';

export type BulkAction = 'lock' | 'unlock' | 'removeTeacher' | 'removeSubject' | 'delete';

const hasTeacher = (b: ScheduleBlock) => !!b.teacherId || !!b.assignedTeacherIds?.length;

/** What the menu offers for these blocks — the items never change, these just switch them on / off. */
export function menuFor(blocks: ScheduleBlock[]) {
  return {
    count: blocks.length,
    /** Unlock only when every one is locked; otherwise Lock locks them all. */
    allLocked: blocks.length > 0 && blocks.every(b => !!b.isLocked),
    anyTeacher: blocks.some(hasTeacher),
    anySubject: blocks.some(b => !!b.subjectId),
    /** The ones whose length can be changed — no subject (a subject's lesson uses the subject's set length). */
    durationTargets: blocks.filter(b => !b.subjectId),
  };
}

/** The changes that apply `action` to `blocks` — only the blocks it actually changes. */
export function bulkChanges(blocks: ScheduleBlock[], action: BulkAction): BlockChanges {
  if (action === 'delete') return { deletes: blocks.map(b => b.id), updates: [], creates: [] };
  const updates = snapshotOf(blocks).flatMap(({ id, data }) => {
    const next = { ...data };
    if (action === 'lock') next.isLocked = true;
    if (action === 'unlock') next.isLocked = false;
    if (action === 'removeTeacher') { next.teacherId = null; next.assignedTeacherIds = null; }
    if (action === 'removeSubject') next.subjectId = null;
    return JSON.stringify(next) === JSON.stringify(data) ? [] : [{ id, data: next }];
  });
  return { deletes: [], updates, creates: [] };
}

/** Set every one of these blocks to `minutes` long (only those that change). */
export function durationChanges(blocks: ScheduleBlock[], minutes: number): BlockChanges {
  const updates = snapshotOf(blocks).filter(b => b.data.durationMinutes !== minutes).map(({ id, data }) => ({ id, data: { ...data, durationMinutes: minutes } }));
  return { deletes: [], updates, creates: [] };
}

/** "Lock", "Lock 3 blocks" — the count only when there's more than one. */
export const withCount = (label: string, n: number) => (n > 1 ? `${label} ${n} blocks` : label);
