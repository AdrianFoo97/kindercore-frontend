import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applyBlockChanges, autoPlan, fetchPlaceholders, createBlock, deleteBlock, deleteSavedTimetable, fetchBlocks, fetchClassrooms, fetchSavedTimetables, fetchSubjects,
  fetchPlannerStaff, fetchTasks, fetchTeachers, loadSavedTimetable, publishTimetable, replaceBlocks, saveTimetable, updateBlock,
  type AutoPlanResult, type BlockChanges, type LeftOut, type NotPlanned, type CreateBlockPayload, type TimetableStatus, type UpdateBlockPayload,
} from '../../api/planner.js';
import type { ScheduleBlock, Teacher } from '../../types/index.js';
import { inBranch } from '../branches/useBranch.js';
import { fetchSettings } from '../../api/settings.js';
import { defaultLunch, lunchOf } from '../../utils/lunchBreak.js';
import { ON_RETURN } from '../../api/refresh.js';
import { notPlannedIn, notPlannedRefusalOf, plannedTeachers } from './plannerStaff.js';
import { outsideSubjectTimeRefusalOf, type OutsideSubjectTimeRefused } from './subjectTimeRefusal.js';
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
  const { data: rawTeachers = [], isSuccess: teachersLoaded } = useQuery({ queryKey: ['planner-teachers'], queryFn: fetchTeachers });
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  // Each teacher's lunch break worked out once (theirs, or the default) — the rules and "time left" read it from here.
  const lunchDefault = defaultLunch(settings as Record<string, unknown> | undefined);
  // Placeholder teachers plan like teachers (every rule applies) — marked so they're easy to spot and replace.
  const { data: placeholders = [], isSuccess: placeholdersLoaded } = useQuery({ queryKey: ['planner-placeholders'], queryFn: fetchPlaceholders });
  const allTeachers = useMemo(() => [
    ...rawTeachers.map(t => ({ ...t, lunchBreakMinutes: lunchOf(t, lunchDefault) })),
    ...placeholders.map(p => ({ ...p, isActive: true, isPlaceholder: true, lunchBreakMinutes: lunchOf(p, lunchDefault) }) as unknown as Teacher),
  ], [rawTeachers, placeholders, lunchDefault]);
  const { data: allClassrooms = [] } = useQuery({ queryKey: ['planner-classrooms'], queryFn: fetchClassrooms });
  const { data: allSubjects = [] } = useQuery({ queryKey: ['planner-subjects'], queryFn: fetchSubjects });
  const { data: tasks = [], isSuccess: tasksLoaded } = useQuery({ queryKey: ['planner-tasks'], queryFn: fetchTasks });
  const { data: savedTimetables = [], isSuccess: savedLoaded, isFetching: savedFetching } = useQuery({ queryKey: ['saved-timetables', branchId], queryFn: () => fetchSavedTimetables(branchId, PLANNER_WEEK), enabled: !!branchId });

  // Who is planned (BR-PLAN-60–68): leavers and unticked positions are left out. Fresh whenever the editor is opened or
  // returned to, so someone whose last day has passed drops out without a reload. Fails closed — never everyone.
  const staffQ = useQuery({ queryKey: ['planner-staff'], queryFn: fetchPlannerStaff, ...ON_RETURN });
  const plannedIds = useMemo(() => new Set(staffQ.data?.plannedIds ?? []), [staffQ.data]);
  const placeholderIds = useMemo(() => new Set(placeholders.map(p => p.id)), [placeholders]);
  // Stable, so memos that place blocks in lanes can depend on it.
  const isPlanned = useCallback((id: string) => plannedIds.has(id) || placeholderIds.has(id), [plannedIds, placeholderIds]);

  const blocks = blocksQ.data ?? [];
  const everyBlock = everyQ.data ?? [];
  const teachers = useMemo(() => plannedTeachers(allTeachers, isPlanned, branchId), [allTeachers, isPlanned, branchId]);
  // The red markers: blocks still on someone who isn't planned (they stay visible; Publish waits until they're moved).
  // Only once who is planned, the staff and the placeholders are all in — else a placeholder's block would flash red.
  const markersReady = !!staffQ.data && teachersLoaded && placeholdersLoaded;
  const notPlanned = useMemo(() => {
    if (!markersReady || !staffQ.data) return { byBlock: new Map(), summary: null } as ReturnType<typeof notPlannedIn>;
    const reasons = new Map(staffQ.data.notPlanned.map(n => [n.id, n.reason]));
    const names = new Map(rawTeachers.map(t => [t.id, t.name]));
    return notPlannedIn(blocks, isPlanned, id => reasons.get(id), id => names.get(id));
  }, [blocks, staffQ.data, rawTeachers, isPlanned, markersReady]);
  const lastDays = staffQ.data?.lastDays ?? {};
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
      const r = await applyBlockChanges(PLANNER_WEEK, branchId, { deletes: c.deletes, updates: c.updates, creates: c.creates }, { restore: true });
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
  /** Empty the working copy; true when it worked. */
  const clearWeek = async (): Promise<boolean> => {
    if (!branchId) return false;
    let ok = true;
    try { await replaceBlocks(PLANNER_WEEK, branchId, []); } catch (e) { fail(e); ok = false; }
    await refresh();
    return ok;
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
  // A loaded week may bring back blocks on people who aren't planned — refetch why, for their markers.
  const load = useMutation({ mutationFn: (id: string) => loadSavedTimetable(id, PLANNER_WEEK), onSuccess: () => Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] }), qc.invalidateQueries({ queryKey: ['planner-staff'] })]), onError: fail });
  const deleteSaved = useMutation({
    mutationFn: (id: string) => deleteSavedTimetable(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] }),
    onError: fail,
  });

  return {
    // The week waits for who is planned too — otherwise By teacher draws everyone under No teacher for a moment.
    loading: blocksQ.isLoading || staffQ.isPending, loadError: blocksQ.isError,
    /** The working copy is being (re)fetched — a cached week isn't trusted as "what's there" until this is false. */
    blocksFetching: blocksQ.isFetching,
    /** The saved list (and its matchesWorkingCopy) is being refetched — not trusted until this is false. */
    savedFetching,
    blocks, everyBlock, teachers, allTeachers, placeholders, classrooms, subjects, tasks, tasksLoaded, savedTimetables, savedLoaded,
    /** For the Details pop-ups: staff as stored (lunch not filled in), and every branch's subjects and classes. */
    rawTeachers, allSubjects, allClassrooms, lunchDefault,
    /** Who is planned: blocks on someone who isn't (by block, and as a summary), planned staff's upcoming last days. */
    notPlanned, lastDays, isPlanned, staffLoading: staffQ.isLoading, staffError: staffQ.isError, retryStaff: () => { void staffQ.refetch(); },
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
    // mutateAsync, not mutate(…, { onSuccess }): React Query drops per-call callbacks once the page has gone, and the
    // save made on leaving the editor must still resolve (so the Planner home learns the working copy is saved).
    save: (name: string, id?: string): Promise<{ id: string; name: string; status: TimetableStatus } | null> => save.mutateAsync({ name, id }).catch(() => null),
    /**
     * Publish now, or schedule for `at`. A NOT_PLANNED or OUTSIDE_SUBJECT_TIME refusal comes back (for its dialog) rather
     * than as a toast.
     */
    publish: async (id: string, at?: Date | null): Promise<true | false | { notPlanned: NotPlanned } | { outsideTime: OutsideSubjectTimeRefused }> => {
      try { await publishTimetable(id, at); await qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] }); return true; }
      catch (e) {
        const refused = notPlannedRefusalOf(e);
        // Fresh reasons first, so the markers and "Go to the first" have the blocks the server named.
        if (refused) { await qc.invalidateQueries({ queryKey: ['planner-staff'] }); return { notPlanned: refused }; }
        // Fresh subjects first — the allowed time may have changed in Settings — so the markers match the server's count.
        const outside = outsideSubjectTimeRefusalOf(e);
        if (outside) { await qc.invalidateQueries({ queryKey: ['planner-subjects'] }); return { outsideTime: outside }; }
        fail(e); return false;
      }
    },
    saving: save.isPending,
    /** Loads a saved timetable into the working copy — what it left out (deleted tasks) and who on it isn't planned, or null when it failed. */
    load: (id: string): Promise<{ leftOut: LeftOut[]; notPlanned: NotPlanned | null } | null> =>
      load.mutateAsync(id).then(r => ({ leftOut: r.leftOut ?? [], notPlanned: r.notPlanned ?? null }), () => null),
    /** The working copy as fetched right now (after a load has resolved). */
    currentBlocks: (): ScheduleBlock[] => qc.getQueryData<ScheduleBlock[]>(blocksKey) ?? [],
    deleteSaved: (id: string) => deleteSaved.mutate(id),
  };
}

export type PlannerData = ReturnType<typeof usePlannerData>;

