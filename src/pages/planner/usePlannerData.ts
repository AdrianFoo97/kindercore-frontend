import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applyBlockChanges, autoPlan, fetchPlaceholders, createBlock, deleteBlock, deleteSavedTimetable, fetchBlocks, fetchClassrooms, fetchSavedTimetables, fetchSubjects,
  fetchTasks, fetchTeachers, loadSavedTimetable, publishTimetable, replaceBlocks, saveTimetable, updateBlock,
  type AutoPlanResult, type BlockChanges, type CreateBlockPayload, type TimetableStatus, type UpdateBlockPayload,
} from '../../api/planner.js';
import type { ScheduleBlock, Teacher } from '../../types/index.js';
import { inBranch } from '../branches/useBranch.js';
import { fetchSettings } from '../../api/settings.js';
import { defaultLunch, lunchOf } from '../../utils/lunchBreak.js';
import { changesBetween, isEmpty, renamed, snapshotKey, snapshotOf, type Snapshot } from './undoHistory.js';

// Operations Planner — all of its data in one place: the branch's blocks
// (and every branch's, for the "busy elsewhere" rules), who and what can be
// planned, every change, undo / redo, save / load / clear and Auto-plan.
// The screen parts only draw; they don't fetch.

/** The planner isn't dated — one fixed week holds the draft timetable. */
export const PLANNER_WEEK = '2000-01-03';
const MAX_UNDO = 50;

export function usePlannerData(branchId: string | null, onError: (message: string) => void) {
  const qc = useQueryClient();
  const blocksKey = ['planner-blocks', PLANNER_WEEK, branchId];
  const everyKey = ['planner-blocks', PLANNER_WEEK, 'all'];

  const blocksQ = useQuery({ queryKey: blocksKey, queryFn: () => fetchBlocks(PLANNER_WEEK, branchId), enabled: !!branchId });
  // Every branch's blocks — a teacher booked at another branch is busy here too.
  const everyQ = useQuery({ queryKey: everyKey, queryFn: () => fetchBlocks(PLANNER_WEEK) });
  const { data: rawTeachers = [] } = useQuery({ queryKey: ['planner-teachers'], queryFn: fetchTeachers });
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  // Each teacher's lunch break worked out once (theirs, or the default) — the rules and "time left" read it from here.
  const lunchDefault = defaultLunch(settings as Record<string, unknown> | undefined);
  // Placeholder teachers plan like teachers (every rule applies) — marked so they're easy to spot and replace.
  const { data: placeholders = [] } = useQuery({ queryKey: ['planner-placeholders'], queryFn: fetchPlaceholders });
  const allTeachers = useMemo(() => [
    ...rawTeachers.map(t => ({ ...t, lunchBreakMinutes: lunchOf(t, lunchDefault) })),
    ...placeholders.map(p => ({ ...p, isActive: true, isPlaceholder: true, lunchBreakMinutes: lunchOf(p, lunchDefault) }) as unknown as Teacher),
  ], [rawTeachers, placeholders, lunchDefault]);
  const { data: allClassrooms = [] } = useQuery({ queryKey: ['planner-classrooms'], queryFn: fetchClassrooms });
  const { data: allSubjects = [] } = useQuery({ queryKey: ['planner-subjects'], queryFn: fetchSubjects });
  const { data: tasks = [] } = useQuery({ queryKey: ['planner-tasks'], queryFn: fetchTasks });
  const { data: savedTimetables = [], isSuccess: savedLoaded } = useQuery({ queryKey: ['saved-timetables', branchId], queryFn: () => fetchSavedTimetables(branchId), enabled: !!branchId });

  const blocks = blocksQ.data ?? [];
  const everyBlock = everyQ.data ?? [];
  const teachers = useMemo(() => allTeachers.filter(t => t.isActive && (!branchId || (t.branchIds ?? []).includes(branchId))), [allTeachers, branchId]);
  const classrooms = useMemo(() => allClassrooms.filter(c => c.isActive && inBranch(c, branchId)), [allClassrooms, branchId]);
  const subjects = useMemo(() => allSubjects.filter(s => inBranch(s, branchId)), [allSubjects, branchId]);

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: blocksKey }), qc.invalidateQueries({ queryKey: everyKey })]);
  const fail = (e: unknown) => onError(e instanceof Error && e.message ? e.message : 'Couldn’t save that. Try again.');

  // ── Undo / redo: each state of the week is kept; undo puts back only what the last change touched ──
  const undo = useRef<Snapshot[]>([]); // states so far — the last one is now
  const redo = useRef<Snapshot[]>([]);
  const last = useRef('');
  const [restoring, setRestoring] = useState(false);
  /** A move shown before the server answered — never recorded in the undo history (it may be refused). */
  const pendingMoves = useRef(0);
  const [, bump] = useState(0);
  useEffect(() => { undo.current = []; redo.current = []; last.current = ''; bump(n => n + 1); }, [branchId]);
  useEffect(() => {
    if (!blocksQ.data || restoring || pendingMoves.current > 0) return;
    const snap = snapshotOf(blocksQ.data);
    const key = snapshotKey(snap);
    if (key === last.current) return;
    undo.current.push(snap);
    if (undo.current.length > MAX_UNDO) undo.current.shift();
    redo.current = [];
    last.current = key;
    bump(n => n + 1);
  }, [blocksQ.data]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Take the week from one state to another, touching only the blocks that differ. New ids of blocks that came back, or null when refused. */
  const step = async (from: Snapshot, to: Snapshot): Promise<Map<string, string> | null> => {
    if (!branchId) return null;
    const c = changesBetween(from, to);
    if (isEmpty(c)) return new Map();
    setRestoring(true);
    try {
      const r = await applyBlockChanges(PLANNER_WEEK, branchId, { deletes: c.deletes, updates: c.updates, creates: c.creates });
      return new Map(c.createdFor.map((oldId, i) => [oldId, r.createdIds[i]]));
    } catch (e) { fail(e); return null; }
    finally { setRestoring(false); }
  };
  const settle = async (ids: Map<string, string>) => {
    undo.current = undo.current.map(x => renamed(x, ids));
    redo.current = redo.current.map(x => renamed(x, ids));
    last.current = snapshotKey(undo.current[undo.current.length - 1] ?? []);
    await refresh();
    bump(n => n + 1);
  };
  const undoLast = async () => {
    const n = undo.current.length;
    if (n < 2 || restoring) return;
    const ids = await step(undo.current[n - 1], undo.current[n - 2]);
    if (!ids) return;
    redo.current.push(undo.current.pop()!);
    await settle(ids);
  };
  const redoNext = async () => {
    const next = redo.current[redo.current.length - 1];
    const now = undo.current[undo.current.length - 1];
    if (!next || !now || restoring) return;
    const ids = await step(now, next);
    if (!ids) return;
    undo.current.push(redo.current.pop()!);
    await settle(ids);
  };
  /** Empty this branch's week in one step (a change of its own — Undo brings it all back). */
  const clearWeek = async () => {
    if (!branchId) return;
    try { await replaceBlocks(PLANNER_WEEK, branchId, []); } catch (e) { fail(e); }
    await refresh();
  };

  // ── Changes ──
  const create = useMutation({
    mutationFn: (d: Omit<CreateBlockPayload, 'weekDate'>) => createBlock({ ...d, weekDate: PLANNER_WEEK, branchId }),
    onSuccess: () => refresh(),
    onError: fail,
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateBlockPayload & { skipConflictCheck?: boolean } }) => updateBlock(id, data),
    // Move it on screen at once; put it back if the server says no.
    onMutate: async ({ id, data }) => {
      pendingMoves.current += 1;
      await qc.cancelQueries({ queryKey: blocksKey });
      const before = qc.getQueryData<ScheduleBlock[]>(blocksKey);
      const { skipConflictCheck: _skip, ...patch } = data;
      // A removed subject / teacher disappears at once too (not just its id).
      const cleared = { ...(patch.subjectId === null ? { subject: null } : {}), ...(patch.teacherId === null ? { teacher: null } : {}) };
      qc.setQueryData<ScheduleBlock[]>(blocksKey, list => (list ?? []).map(b => (b.id === id ? { ...b, ...patch, ...cleared } as ScheduleBlock : b)));
      return { before };
    },
    onError: (e, _v, ctx) => { if (ctx?.before) qc.setQueryData(blocksKey, ctx.before); fail(e); },
    onSettled: async () => { await refresh(); pendingMoves.current = Math.max(0, pendingMoves.current - 1); },
  });
  const remove = useMutation({ mutationFn: (id: string) => deleteBlock(id), onSuccess: () => refresh(), onError: fail });
  const runAutoPlan = useMutation({ mutationFn: () => autoPlan(PLANNER_WEEK, branchId!), onSuccess: () => refresh(), onError: fail });
  const save = useMutation({
    mutationFn: ({ name, id }: { name: string; id?: string }) => saveTimetable({ name, weekDate: PLANNER_WEEK, branchId, id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] }),
    onError: fail,
  });
  const load = useMutation({ mutationFn: (id: string) => loadSavedTimetable(id, PLANNER_WEEK), onSuccess: () => refresh(), onError: fail });
  const deleteSaved = useMutation({
    mutationFn: (id: string) => deleteSavedTimetable(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] }),
    onError: fail,
  });

  return {
    loading: blocksQ.isLoading, loadError: blocksQ.isError,
    blocks, everyBlock, teachers, allTeachers, placeholders, classrooms, subjects, tasks, savedTimetables, savedLoaded,
    create: (d: Omit<CreateBlockPayload, 'weekDate'>) => create.mutate(d),
    update: (id: string, data: UpdateBlockPayload & { skipConflictCheck?: boolean }) => update.mutate({ id, data }),
    /** Several changes at once (a swap or merge) — then one refresh; a refusal puts everything back. */
    together: async (steps: (() => Promise<unknown>)[]) => { try { await Promise.all(steps.map(s => s())); } catch (e) { fail(e); } finally { await refresh(); } },
    remove: (id: string) => remove.mutate(id),
    /** Several blocks changed at once (a bulk action) — one checked step, one Undo. */
    bulk: async (changes: BlockChanges) => {
      if (!branchId || (!changes.deletes.length && !changes.updates.length && !changes.creates.length)) return;
      try { await applyBlockChanges(PLANNER_WEEK, branchId, changes); } catch (e) { fail(e); }
      await refresh();
    },
    clearAll: clearWeek,
    canUndo: undo.current.length >= 2 && !restoring,
    canRedo: redo.current.length > 0 && !restoring,
    undo: () => { void undoLast(); },
    redo: () => { void redoNext(); },
    autoPlan: () => new Promise<AutoPlanResult | null>(res => runAutoPlan.mutate(undefined, { onSuccess: r => res(r), onError: () => res(null) })),
    autoPlanning: runAutoPlan.isPending,
    /** Save the week: over `id` (the open timetable) when given, else as a new draft. */
    save: (name: string, id?: string) => new Promise<{ id: string; name: string; status: TimetableStatus } | null>(res => save.mutate({ name, id }, { onSuccess: r => res(r), onError: () => res(null) })),
    /** Publish now, or schedule for `at`. */
    publish: async (id: string, at?: Date | null) => {
      try { await publishTimetable(id, at); await qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] }); return true; }
      catch (e) { fail(e); return false; }
    },
    saving: save.isPending,
    load: (id: string) => load.mutate(id),
    deleteSaved: (id: string) => deleteSaved.mutate(id),
  };
}

export type PlannerData = ReturnType<typeof usePlannerData>;
