import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { TASK_CATEGORIES_KEY, fetchTaskCategories, invalidateTaskData, invalidateTaskDataForList } from '../../api/taskCategories.js';
import { useCanOpenSettingsPath } from '../settings/useSettingsAccess.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { createPlaceholder, deletePlaceholder, replacePlaceholder, updatePlaceholder, createTask, deleteTask, updateBlock, deleteBlock, updateTask, swapBlocks, fetchTaskPlannedWhere, type PlannedPlace, type SavedTimetable } from '../../api/planner.js';
import { ApiError } from '../../api/client.js';
import { deleteHint, deletePlaces, leftOutNotice } from './plannedWhere.js';
import { notPlannedRefusal, notPlannedToast, plannedTeachers, publishBlockedReason } from './plannerStaff.js';
import type { PlannerTask, ScheduleBlock } from '../../types/index.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useBranch } from '../branches/useBranch.js';
import { PLANNER_WEEK, usePlannerData } from './usePlannerData.js';
import { FULL_DAY, dayShown, lanesFor, lanesOfBlock, toggleFilter, type ViewMode } from './timeline.js';
import EditDurationDialog from './EditDurationDialog.js';
import { missingIn, outsideSubjectTimeIn, outsideSubjectTimeReason, teachersOn } from './plannerRules.js';
import { outsideSubjectTimeDialog, type OutsideFirst } from './subjectTimeRefusal.js';
import { laneFlagsOf, lunchFlagsFor, restRows as restRowsOf } from './lunchFlags.js';
import BlockMenu from './BlockMenu.js';
import { bulkChanges, durationChanges, type BulkAction } from './bulkActions.js';
import { dropAction } from './dropAction.js';
import PlannerHeader from './PlannerHeader.js';
import ResourceBar, { type DragItem } from './ResourceBar.js';
import WeekTimeline, { type DropTarget } from './WeekTimeline.js';
import EditTaskModal from './EditTaskModal.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { MODULES } from '../../constants/authModules.js';
import PlanningDetailsModal from './PlanningDetailsModal.js';
import StaffToPlanModal from './StaffToPlanModal.js';
import { nextAfterRemoval, untilScreenHasSaved } from './keepOpen.js';
import type { DetailsKind } from './planningDetails.js';
import PlaceholderModal from './PlaceholderModal.js';
import { taskForm, type TaskTab } from './taskRules.js';
import BlockHoverCard from './BlockHoverCard.js';
import { exportTimetable } from './exportTimetable.js';
import { C, TASK_COLORS_GLOBAL } from './plannerStyle.js';
import { readOpenTimetable, workingCopyIs, writeOpenTimetable, writeSynced } from './openTimetable.js';
import { snapshotKey, snapshotOf } from './undoHistory.js';
import { useAutoSave } from './useAutoSave.js';
import PublishDialog from './PublishDialog.js';
import { draftLimitProblem, publishesOn } from './publishing.js';
import { AutoPlanBanner, AutoPlanResultModal } from './AutoPlanResult.js';
import { hasReport, lessonsPlaced } from './autoPlanReport.js';
import type { AutoPlanResult, MissedPreference } from '../../api/planner.js';

// Operations Planner — full screen (its own tab, no nav bar). One branch at a
// time: the resources in a row on top, the week below as day rows with time
// across. The parts only draw; data and changes live in usePlannerData.

const UNASSIGNED_KEY = 'kc-planner-show-unassigned';

type Confirm = { title: string; message: React.ReactNode; label: string; destructive?: boolean; onConfirm: () => void } | null;

export default function PlannerPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  // Task categories (Settings → Task categories): the task editor's Category list, in order.
  const { data: taskCategories = [] } = useQuery({ queryKey: TASK_CATEGORIES_KEY, queryFn: fetchTaskCategories });
  const canManageCategories = useCanOpenSettingsPath('/settings/task-categories').allowed;
  const { showToast } = useToast();
  const { branches, branchId, branchName, branch, pick } = useBranch();
  const data = usePlannerData(branchId, msg => showToast(msg, 'error'));

  const [view, setView] = useState<ViewMode>('classroom');
  const [shown, setShown] = useState<string[]>([]); // filter chips on (none = all) — display only
  const [shownDays, setShownDays] = useState<number[]>([]); // day filter (none = every day) — kept across views, display only
  const toggleDay = (day: number | null) => setShownDays(d => (day === null ? [] : d.includes(day) ? d.filter(x => x !== day) : [...d, day].sort()));
  const [showUnassigned, setShowUnassigned] = useState(() => { try { return localStorage.getItem(UNASSIGNED_KEY) !== 'off'; } catch { return true; } });
  const [dragging, setDragging] = useState<DragItem | null>(null);
  // Selected blocks: a click picks one; Ctrl / ⌘ / Shift + click adds or removes one.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  /** The name pop-up: saving as a new draft (nothing open yet, or "Save as new…"). */
  const [saveName, setSaveName] = useState<string | null>(null);
  /** The saved timetable the editor has open (null = a new, unsaved one). */
  const [timetable, setTimetable] = useState<{ id: string; name: string } | null>(null);
  /** The last Auto-plan's report, while its banner is up (FB-121): gone on close, the next run, Undo, another branch or timetable. */
  const [report, setReport] = useState<AutoPlanResult | null>(null);
  // A run with nothing else to report waits one render for the new week, then says whether any day now runs over
  // 5 hours without a break (worked out in the browser — FB-126; ADR 0053) before falling back to the toast.
  const [afterRun, setAfterRun] = useState<AutoPlanResult | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const closeReport = () => { setReport(null); setReportOpen(false); };
  const [params, setParams] = useSearchParams();
  /** The task pop-up: the id of the task being edited, or 'new'. An id, never a copy: the pop-up stays open after Save and
   * always shows the task list's copy (the server's). */
  const [editTask, setEditTask] = useState<string | 'new' | null>(null);
  /** The task pop-up's tab — kept while switching task (e.g. to compare two tasks' When); Basics each time it opens. */
  const [taskTab, setTaskTab] = useState<TaskTab>('basics');
  /** Said in the task pop-up's Saved slot when it opens — "Task deleted" after a delete moved it to the next task. */
  const [taskNote, setTaskNote] = useState<string | null>(null);
  const openTask = (id: string | 'new') => { setTaskTab('basics'); setTaskNote(null); setEditTask(id); };
  /** The placeholder-teacher pop-up: one to edit (by id), or 'new'. */
  const [editPlaceholder, setEditPlaceholder] = useState<string | 'new' | null>(null);

  useEffect(() => { document.title = `Planner${branchName ? ` · ${branchName}` : ''} — KinderTech`; }, [branchName]);
  // Which timetable is open: ?t= (opened from the Planner home), else the one last open here — once its list has loaded.
  const resolvedFor = useRef<string | null>(null);
  const [resolvedBranch, setResolvedBranch] = useState<string | null>(null);
  useEffect(() => { setShown([]); setTimetable(null); setSelectedIds([]); resolvedFor.current = null; setResolvedBranch(null); setReport(null); setReportOpen(false); }, [branchId]);
  useEffect(() => {
    // Both answers (the week and which saved timetable it matches) must be fresh — a cached one may be another browser's past.
    if (!branchId || resolvedFor.current === branchId || !data.savedLoaded || data.savedFetching || data.loading || data.blocksFetching) return;
    resolvedFor.current = branchId;
    setResolvedBranch(branchId);
    const wanted = params.get('t') ?? readOpenTimetable(branchId)?.id;
    const found = data.savedTimetables.find(t => t.id === wanted);
    // The working copy is shared (another browser or planner may have loaded something else into it): open the
    // remembered timetable only when the copy really is it — else as a new one, so nothing is saved over it.
    const isIt = !!found && (!!found.matchesWorkingCopy || workingCopyIs(branchId, found.id, snapshotKey(snapshotOf(data.blocks))));
    setTimetable(found && isIt ? { id: found.id, name: found.name } : null);
    if (found && !isIt && data.blocks.length) showToast(`The working copy has changed since “${found.name}” — changes will save as a new draft.`);
  }, [branchId, data.savedLoaded, data.savedFetching, data.savedTimetables, data.loading, data.blocksFetching, params]); // eslint-disable-line react-hooks/exhaustive-deps
  // Keep the address and the Planner home in step with what's open — only once this branch's timetable is resolved.
  // (Checks the resolvedBranch STATE, not the ref: in the render where it's resolved, `timetable` is still the old
  // null — writing that would wipe what the Planner home shows as "in the editor", and it then said "Not saved yet".)
  useEffect(() => {
    if (!branchId || resolvedBranch !== branchId) return;
    writeOpenTimetable(branchId, timetable);
    if ((params.get('t') ?? null) !== (timetable?.id ?? null)) setParams(timetable ? { t: timetable.id } : {}, { replace: true });
  }, [timetable, branchId, resolvedBranch]); // eslint-disable-line react-hooks/exhaustive-deps
  const openInfo = data.savedTimetables.find(t => t.id === timetable?.id) ?? null;
  // Every change is saved as a draft a moment later; the published timetable only changes by Publish.
  const autoSave = useAutoSave({
    branchId, ready: resolvedBranch === branchId && !data.loading && !data.blocksFetching, blocks: data.blocks,
    open: timetable, status: openInfo?.status ?? null,
    save: (name, id) => data.save(name, id),
    onNewDraft: (t, fromPublished) => {
      setTimetable(t); latestOpen.current = t; // Publish right after the first save must see it at once
      if (fromPublished) showToast('Changes saved as a new draft — the live timetable is unchanged until you publish');
    },
  });
  const selectedBlocks = useMemo(() => data.blocks.filter(b => selectedIds.includes(b.id)), [data.blocks, selectedIds]);
  const selectBlock = (b: ScheduleBlock, additive: boolean) =>
    setSelectedIds(ids => (additive ? (ids.includes(b.id) ? ids.filter(x => x !== b.id) : [...ids, b.id]) : [b.id]));
  /** Right-click: on a selected block → acts on the whole selection; otherwise on just that block. */
  const openMenu = (b: ScheduleBlock, x: number, y: number) => {
    if (!selectedIds.includes(b.id)) setSelectedIds([b.id]);
    setMenu({ x, y });
  };
  const runBulk = (action: BulkAction) => {
    void data.bulk(bulkChanges(selectedBlocks, action));
    if (action === 'delete') setSelectedIds([]);
  };

  const hasMarked = data.notPlanned.byBlock.size > 0;
  // The quiet lunch flags (FB-126), once per week view: every branch's blocks, this branch's teachers.
  const lunchFlags = useMemo(() => lunchFlagsFor(data.teachers, data.everyBlock, data.tasks), [data.teachers, data.everyBlock, data.tasks]);
  const laneFlags = useMemo(() => laneFlagsOf(data.teachers, lunchFlags), [data.teachers, lunchFlags]);
  const restRows = useMemo(() => restRowsOf(data.teachers, lunchFlags), [data.teachers, lunchFlags]);
  const lanes = useMemo(() => lanesFor(view, shown, data.classrooms, data.teachers, data.tasks, showUnassigned, hasMarked), [view, shown, data.classrooms, data.teachers, data.tasks, showUnassigned, hasMarked]);
  // The staff list (Open staff records) is behind the HR module. One person's record — where their working hours are set —
  // is offered per person, by each row's canEditRecord (BR-PLAN-98).
  const { hasModule } = usePermissions();
  const canOpenStaffRecords = hasModule(MODULES.HR);
  // The empty week, shown once: "nothing yet" (with the action that adds it) vs "nothing matches these filters".
  const actionLink = (to: string, text: string) => <Link to={to} style={{ fontSize: 13, fontWeight: 600, color: C.primary }}>{text}</Link>;
  const actionBtn = (text: string, onClick: () => void) => (
    <button type="button" onClick={onClick} style={{ minHeight: 32, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>{text}</button>
  );
  const empty: { title: string; body?: string; action?: React.ReactNode } = shown.length > 0
    ? { title: 'Nothing matches these filters.', action: actionBtn('Clear filters', () => setShown([])) }
    : view === 'classroom' && !data.classrooms.length
      ? { title: 'No classes at this branch yet.', body: 'Add them in Settings, then plan their week.', action: actionLink('/settings/timetable/classes', 'Add classes') }
      : view === 'teacher' && !data.teachers.length
        ? { title: 'No teachers at this branch yet.', body: 'Tick this branch on a staff record, or plan with a placeholder.',
            action: <>{actionBtn('Add a placeholder', () => setEditPlaceholder('new'))}{canOpenStaffRecords && actionLink('/teachers', 'Open staff records')}</> }
        : view === 'task' && !data.tasks.length
          ? { title: 'No tasks yet.', action: actionBtn('Add a task', () => openTask('new')) }
          : { title: 'Nothing to show yet.' };
  const filters = useMemo(() => [{ id: 'all', label: 'All' }, ...[...(view === 'teacher' ? data.teachers : view === 'task' ? data.tasks : data.classrooms)].sort((a, b) => a.name.localeCompare(b.name)).map(x => ({ id: x.id, label: x.name }))],
    [view, data.teachers, data.tasks, data.classrooms]);

  // ── Drops ──
  const onDrop = useCallback((item: DragItem, target: DropTarget) => {
    setDragging(null);
    const plan = dropAction(item, target, { view, blocks: data.blocks, subjects: data.subjects, tasks: data.tasks });
    if (plan.kind === 'create') data.create(plan.data);
    else if (plan.kind === 'update') data.update(plan.id, plan.data);
    else if (plan.kind === 'merge') void data.together([() => updateBlock(plan.id, plan.data), ...(plan.removeId ? [() => deleteBlock(plan.removeId!)] : [])]);
    // Two blocks change places in one checked step — refused (with the reason) if it would double-book anyone.
    else if (plan.kind === 'swap') void data.together([() => swapBlocks(plan.a.id, plan.b.id)]);
  }, [view, data]);

  // Blocks are planned by drag and drop; the right-click menu changes the length, locks, takes the teacher or
  // subject off (the block stays, flagged as needing one), or deletes (Undo brings it back — no warning).
  /** The Edit duration pop-up: the blocks it changes and the length chosen (starts at the first one's). */
  const [lengthOf, setLengthOf] = useState<{ blocks: ScheduleBlock[]; minutes: number } | null>(null);
  /** Details menu → which pop-up is open. */
  const [details, setDetails] = useState<DetailsKind | null>(null);
  // After a Staff to plan save, a filter chip on someone just switched off would leave "Nothing matches" — once the
  // lists have caught up, chips that are gone are dropped (only then, so a chip set before its list loads is kept).
  const [pruneShown, setPruneShown] = useState(false);
  useEffect(() => {
    if (!pruneShown) return;
    setPruneShown(false);
    const ids = new Set(filters.map(f => f.id));
    setShown(s => (s.every(id => ids.has(id)) ? s : s.filter(id => ids.has(id))));
  }, [pruneShown, filters]);
  /** Details → Staff to plan (ADR 0041) — also opened once by ?open=staff-to-plan (the old Settings address redirects here). */
  const [staffToPlan, setStaffToPlan] = useState(() => params.get('open') === 'staff-to-plan');
  useEffect(() => {
    if (params.get('open') !== 'staff-to-plan') return;
    const next = new URLSearchParams(params);
    next.delete('open');
    setParams(next, { replace: true });
  }, [params, setParams]);
  /** Details → Tasks…: edit the tasks, starting on the first (the menu item is off while there are none). */
  const openTasks = () => { if (data.tasks[0]) openTask(data.tasks[0].id); };
  const taskInEditor = editTask && editTask !== 'new' ? data.tasks.find(t => t.id === editTask) : undefined;
  // The task open in Tasks… was deleted elsewhere (another tab, a colleague): close it and say so, rather than vanish.
  const taskGone = !!editTask && editTask !== 'new' && data.tasksLoaded && !taskInEditor;
  useEffect(() => {
    if (!taskGone) return;
    setEditTask(null);
    showToast('That task was deleted.');
  }, [taskGone, showToast]);
  const { confirm: confirmDelete } = useDeleteDialog();

  // Delete a task (BR-PLAN-34): the server says where it's planned first — the editor waits ("Checking…"), then closes
  // and the dialog opens refused (with where) or as a normal confirm. One pop-up at a time.
  const [deleteChecking, setDeleteChecking] = useState(false);
  /** Back to Tasks… on the task the delete was for, on the tab it was on — the delete didn't happen. */
  const reopenTask = (t: PlannerTask) => { setTaskNote(null); setEditTask(t.id); };
  const refuseTaskDelete = async (t: PlannerTask, places: PlannedPlace[]) => {
    let showedWhere = false;
    await confirmDelete({
      entityType: 'Task', entityName: t.name, title: `Can’t delete “${t.name}”`, intro: 'It’s planned on these timetables:',
      places: deletePlaces(places, branchId), blockedHint: deleteHint(places),
      // The one jump: this branch's working copy — its blocks shown By task, this task only, every day.
      blockedAction: places.some(p => p.kind === 'working' && p.branchId === branchId)
        ? { label: 'Show in this week', onClick: () => { showedWhere = true; setView('task'); setShown([t.id]); setShownDays([]); } } : undefined,
      onConfirm: () => {},
    });
    // Closed: back to the task — unless the planner went to see where it's planned.
    if (!showedWhere) reopenTask(t);
  };
  const askDeleteTask = async (t: PlannerTask) => {
    setDeleteChecking(true);
    let places: PlannedPlace[], usedInPast = false;
    try { ({ places, usedInPast } = await fetchTaskPlannedWhere(t.id)); }
    catch (e) {
      // Deleted meanwhile (e.g. in another tab): close and refresh rather than "couldn't check".
      if (e instanceof ApiError && e.status === 404) { setEditTask(null); void invalidateTaskData(qc); showToast('That task was already deleted.'); return; }
      showToast('Couldn’t check the timetables.', 'error'); return;
    }
    finally { setDeleteChecking(false); }
    setEditTask(null);
    if (places.length) { void refuseTaskDelete(t, places); return; }
    // Once deleted, Tasks… opens again on the next task, saying so — or, with none left, stays closed (BR-PLAN-127).
    const next = nextAfterRemoval(data.tasks, t.id);
    const deleted = await confirmDelete({
      entityType: 'Task', entityName: t.name, title: `Delete “${t.name}”?`,
      consequence: usedInPast ? 'It’s deleted for good. Past timetables keep its name.' : 'It’s deleted for good.',
      onConfirm: async () => {
        try { await deleteTask(t.id); await invalidateTaskData(qc); }
        catch (e) {
          // Someone planned it meanwhile: say where, instead of a generic error.
          const where = e instanceof ApiError && e.status === 409 ? (e.body?.places as PlannedPlace[] | undefined) : undefined;
          if (where?.length) void refuseTaskDelete(t, where); else showToast('Couldn’t delete that task.', 'error');
          // Rethrow: DeleteDialog keeps the dialog open when onConfirm throws — the blocked options above replace it in place.
          throw e;
        }
      },
    });
    // Cancelled: back to the task, on the same tab.
    if (!deleted) { reopenTask(t); return; }
    // Opened only once the dialog has gone — one pop-up at a time.
    if (next) { setTaskNote('Task deleted'); setEditTask(next.id); } else showToast('Task deleted');
  };

  /** Every block shown in this view (its rows and days, with the filters applied) — Ctrl+A / Edit → Select all shown. */
  const selectAllShown = () => { const shownRows = new Set(lanes.map(l => l.id)); setSelectedIds(data.blocks.filter(b => dayShown(shownDays, b.dayOfWeek) && lanesOfBlock(b, view, data.isPlanned).some(l => shownRows.has(l))).map(b => b.id)); };
  // ── Keyboard: undo / redo, delete the selected block ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, select');
      if (typing || saveName !== null) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void autoSave.saveNow(); }
      // Ctrl/⌘+A: every block shown in this view (its rows, with the filter chips applied).
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAllShown(); }
      else if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); data.undo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); data.redo(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBlocks.length) { e.preventDefault(); runBulk('delete'); }
      else if (e.key === 'Escape' && selectedIds.length) setSelectedIds([]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ── Blocks missing a subject / teacher: counted in the header; tap to go to each in turn (by day, then time) ──
  // Same day and time: in class-row order, so the chips walk the week top to bottom as it is drawn.
  const walkOrder = useMemo(() => {
    const row = new Map(data.classrooms.map((c, i) => [c.id, i]));
    const rowOf = (b: ScheduleBlock) => (b.classroomId ? row.get(b.classroomId) ?? row.size : row.size);
    return (a: ScheduleBlock, b: ScheduleBlock) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute || rowOf(a) - rowOf(b);
  }, [data.classrooms]);
  const incomplete = useMemo(() => data.blocks.filter(b => missingIn(b)).sort(walkOrder), [data.blocks, walkOrder]);
  // ── Blocks that break a rule — on someone who isn't planned (left / position unticked), or a lesson outside its
  // subject's allowed time (BR-PLAN-121; never moved): they stop Publish; the red chip goes to each ──
  const outsideTime = useMemo(() => outsideSubjectTimeIn(data.blocks, data.subjects), [data.blocks, data.subjects]);
  const broken = useMemo(() => data.blocks.filter(b => data.notPlanned.byBlock.has(b.id) || outsideTime.has(b.id)).sort(walkOrder), [data.blocks, data.notPlanned, outsideTime, walkOrder]);
  /** Select the next block of `list` (or its first) and bring it into view — By class, or By task for a block with no class. */
  const goToNextOf = (list: ScheduleBlock[], first = false) => {
    if (!list.length) return;
    const at = !first && selectedIds.length ? list.findIndex(b => b.id === selectedIds[0]) : -1;
    const next = list[(at + 1) % list.length];
    if (!next.classroomId && next.taskId) {
      if (view !== 'task' || (shown.length && !shown.includes(next.taskId))) { setView('task'); setShown([next.taskId]); }
    } else if (view !== 'classroom' || (shown.length && next.classroomId && !shown.includes(next.classroomId))) { setView('classroom'); setShown([]); }
    if (!dayShown(shownDays, next.dayOfWeek)) setShownDays([]); // its day is filtered out — show every day again
    setSelectedIds([next.id]);
    requestAnimationFrame(() => document.querySelector(`[data-block-id="${next.id}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }));
  };
  const goToNextBroken = () => goToNextOf(broken);
  /** "Show" in the Auto-plan result: those lessons selected, the first brought into view. */
  const lessonsOf = (m: MissedPreference) => data.blocks.filter(b => m.blockIds.includes(b.id)).sort(walkOrder);
  const showLessons = (m: MissedPreference) => {
    const list = lessonsOf(m);
    if (!list.length) return;
    setReportOpen(false);
    goToNextOf(list, true);
    setSelectedIds(list.map(b => b.id));
  };
  /** "Show" on a lunch row of the Auto-plan result: By teacher, that teacher, their blocks that day selected. */
  const showTeacherDay = (teacherId: string, day: number) => {
    setReportOpen(false);
    setView('teacher'); setShown([teacherId]);
    if (!dayShown(shownDays, day)) setShownDays([]);
    const theirs = data.blocks.filter(b => b.dayOfWeek === day && teachersOn(b).includes(teacherId)).sort(walkOrder);
    setSelectedIds(theirs.map(b => b.id));
    if (theirs[0]) requestAnimationFrame(() => document.querySelector(`[data-block-id="${theirs[0].id}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }));
  };
  const goToNextIncomplete = () => goToNextOf(incomplete);
  // A dialog's action runs later — through a ref, so it sees the list as it is then (not when the dialog opened).
  const goToFirstBrokenRef = useRef(() => goToNextOf(broken, true));
  goToFirstBrokenRef.current = () => goToNextOf(broken, true);
  /** "Go to the first" after an OUTSIDE_SUBJECT_TIME refusal: the lesson the server named, else the first outside here. */
  const goToFirstOutsideRef = useRef((_first: OutsideFirst | null) => {});
  goToFirstOutsideRef.current = first => {
    const here = broken.filter(b => outsideTime.has(b.id));
    const named = first && here.find(b => b.dayOfWeek === first.dayOfWeek && b.startMinute === first.startMinute
      && b.subjectId === first.subjectId && (b.classroomId ?? null) === first.classroomId);
    goToNextOf(named ? [named] : here.length ? here : broken, true);
  };

  /** Task view opens on the first task (A–Z) — one task at a time is easiest to read; All shows every task. */
  const firstTask = () => { const t = [...data.tasks].sort((x, y) => x.name.localeCompare(y.name))[0]; return t ? [t.id] : []; };

  // ── Header actions ──
  const unsaved = autoSave.dirty;
  const clearAll = () => setConfirm({
    title: `Clear ${branchName ?? 'this branch'}’s timetable?`, message: 'Every block comes off this branch’s week. Undo brings it back.', label: 'Clear all', destructive: true,
    onConfirm: () => { void data.clearAll(); },
  });
  // New / open: finish saving what's here first (it's a draft), then switch — nothing is lost.
  const startNew = async () => {
    if (!(await autoSave.saveNow())) return;
    closeReport();
    if (!(await data.clearAll())) return; // the old week is still there — don't take an empty week as the starting point
    autoSave.startFrom([]); writeSynced(branchId, null); setTimetable(null);
  };
  const loadSaved = async (t: SavedTimetable) => {
    if (!(await autoSave.saveNow())) return;
    const loaded = await data.load(t.id);
    if (!loaded) return;
    closeReport();
    // One heads-up: who on it isn't planned (their blocks are kept and marked), then any deleted tasks left out.
    const notice = [notPlannedToast(loaded.notPlanned), leftOutNotice(loaded.leftOut)].filter(Boolean).join(' ');
    if (notice) showToast(notice, 'info');
    // Start from exactly the loaded week — the working copy is now that timetable.
    writeSynced(branchId, { id: t.id, key: autoSave.startFrom(data.currentBlocks()) });
    setTimetable({ id: t.id, name: t.name });
  };
  // Publish: save any change, then publish now or schedule it (only one is ever published).
  const [publishing, setPublishing] = useState<{ id: string; name: string } | null>(null);
  const publishNow = async () => {
    if (!(await autoSave.saveNow())) return;
    if (latestOpen.current) setPublishing(latestOpen.current);
  };
  // Rename the open timetable (drafts get an automatic name until renamed).
  const [renaming, setRenaming] = useState<string | null>(null);
  const latestOpen = useRef(timetable);
  latestOpen.current = timetable;

  // Auto-plan: just a short note — the timetable itself shows what was planned (Undo takes it back).
  // Anything it couldn't place, or put off a preferred day: a banner instead, until closed.
  const runAutoPlan = async () => {
    closeReport();
    const r = await data.autoPlan();
    if (!r) return;
    if (hasReport(r)) { setReport(r); return; }
    setAfterRun(r);
  };
  useEffect(() => {
    if (!afterRun || data.blocksFetching) return;
    const r = afterRun;
    setAfterRun(null);
    if (restRows.length) { setReport(r); return; }
    const n = lessonsPlaced(r);
    const parts = [n && `${n} lesson${n === 1 ? '' : 's'} planned`, r.completed && `${r.completed} locked filled in`].filter(Boolean);
    showToast(parts.length ? parts.join(', ') : 'Nothing more to plan');
  }, [afterRun, data.blocksFetching, restRows.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: C.bg, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' }}
      onClick={() => setSelectedIds([])}>
      <PlannerHeader
        branches={branches} branchId={branchId} onBranch={id => void (async () => { if (await autoSave.saveNow()) pick(id); })()} timetableName={timetable?.name ?? null} timetableStatus={openInfo?.status ?? null}
        saveState={autoSave.state} onRetrySave={() => void autoSave.saveNow()}
        branchUnpublished={data.savedLoaded && !data.savedTimetables.some(t => t.status === 'published')}
        incomplete={incomplete.length} onNextIncomplete={goToNextIncomplete}
        broken={broken.length} onNextBroken={goToNextBroken} publishBlocked={publishBlockedReason(data.notPlanned.summary) ?? outsideSubjectTimeReason(outsideTime, data.blocks, data.subjects)}
        view={view} onView={v => { setView(v); setShown(v === 'task' ? firstTask() : []); }}
        filters={filters} shown={shown} onFilter={id => setShown(s => toggleFilter(s, id))}
        showUnassigned={showUnassigned} onShowUnassigned={on => { setShowUnassigned(on); try { localStorage.setItem(UNASSIGNED_KEY, on ? 'on' : 'off'); } catch { /* fine */ } }}
        unassignedLabel="Show blocks without a teacher"
        canUndo={data.canUndo} canRedo={data.canRedo} onUndo={() => { closeReport(); data.undo(); }} onRedo={data.redo}
        autoPlanning={data.autoPlanning} onAutoPlan={runAutoPlan}
        onNew={() => void startNew()} onClear={clearAll} onSave={() => void autoSave.saveNow()} onSaveAs={() => setSaveName(timetable ? `${timetable.name} copy` : '')} saving={data.saving}
        onRename={() => timetable && setRenaming(timetable.name)}
        onRenameTo={name => void (async () => {
          // Naming a new (unsaved) timetable saves it as a draft with that name — after any save already waiting,
          // so the two can't race into two drafts (auto-save may itself have just made the draft).
          if (!(await autoSave.saveNow())) return;
          const open = latestOpen.current;
          const r = await data.save(name, open?.id);
          if (!r) return;
          writeSynced(branchId, { id: r.id, key: snapshotKey(snapshotOf(data.blocks)) }); // saved exactly what's on screen
          setTimetable({ id: r.id, name: r.name });
        })()}
        onSelectAll={selectAllShown}
        onDetails={setDetails}
        onStaffToPlan={() => setStaffToPlan(true)}
        onTasks={openTasks} onNewTask={() => openTask('new')} taskCount={data.tasks.length}
        staffError={data.staffError}
        detailCounts={{ class: data.classrooms.length, subject: data.subjects.length, teacher: data.teachers.filter(t => !t.isPlaceholder).length }}
        onPublish={() => void publishNow()} canPublish={data.blocks.length > 0 && (openInfo?.status !== 'published' || autoSave.dirty)} isPublished={openInfo?.status === 'published' && !autoSave.dirty}
        draftLimit={draftLimitProblem(data.savedTimetables.filter(t => t.status === 'draft').length)}
        saved={data.savedTimetables} onLoad={loadSaved} hasBlocks={data.blocks.length > 0}
        onDeleteSaved={() => timetable && setConfirm({ title: `Delete “${timetable.name}”?`, message: 'The saved copy is deleted. The week on screen stays.', label: 'Delete', destructive: true, onConfirm: () => { data.deleteSaved(timetable.id); setTimetable(null); } })}
        onExport={() => exportTimetable(data.blocks, data.classrooms, data.allTeachers, timetable?.name ?? null, data.isPlanned)}
      />
      {report && <AutoPlanBanner result={report} restDays={restRows.length} onDetails={() => setReportOpen(true)} onClose={closeReport} />}
      {report && reportOpen && <AutoPlanResultModal result={report} onClose={() => setReportOpen(false)} onShow={showLessons} canShow={m => lessonsOf(m).length > 0}
        restRows={restRows} onShowTeacherDay={showTeacherDay} />}
      <ResourceBar
        teachers={data.teachers} subjects={data.subjects} classrooms={data.classrooms} tasks={data.tasks} everyBlock={data.everyBlock} branchBlocks={data.blocks}
        onDragStart={setDragging} onDragEnd={() => setDragging(null)}
        onNewTask={() => openTask('new')}
        onEditPlaceholder={id => setEditPlaceholder(id)} onNewPlaceholder={() => setEditPlaceholder('new')}
        onOpenSettings={type => navigate(`/settings/timetable/${type}`)}
        onOpenStaffRecord={id => navigate(`/teachers/${id}?tab=operations`)}
        onOpenStaffToPlan={() => setStaffToPlan(true)}
        lastDays={data.lastDays} staffLoading={data.staffLoading} staffError={data.staffError} onRetryStaff={data.retryStaff}
        lunchFlags={lunchFlags}
      />
      {data.loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><LoadingSpinner /></div>
      ) : data.loadError ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b91c1c' }}>Couldn’t load the timetable. Refresh to try again.</div>
      ) : (
        <WeekTimeline
          view={view} lanes={lanes} blocks={data.blocks} everyBlock={data.everyBlock} branchId={branchId} branch={branch} days={shownDays} onDay={toggleDay} empty={empty}
          teachers={data.allTeachers} subjects={data.subjects} tasks={data.tasks} tasksLoaded={data.tasksLoaded} classrooms={data.classrooms}
          dragging={dragging} selectedIds={selectedIds}
          onDrop={onDrop} onRefused={reason => { setDragging(null); showToast(reason, 'error'); }} onBlockDragStart={setDragging} onDragEnd={() => setDragging(null)}
          onSelectBlock={selectBlock}
          onSelectMany={(ids, add) => setSelectedIds(cur => (add ? [...new Set([...cur, ...ids])] : ids))}
          onBlockMenu={openMenu}
          notPlanned={data.notPlanned.byBlock} isPlanned={data.isPlanned}
          laneFlags={laneFlags}
        />
      )}

      {menu && selectedBlocks.length > 0 && (
        <BlockMenu blocks={selectedBlocks} x={menu.x} y={menu.y} inTeacherView={view === 'teacher'} onClose={() => setMenu(null)} onAction={runBulk}
          onEditDuration={bs => setLengthOf({ blocks: bs, minutes: bs[0].durationMinutes })} />
      )}


      {confirm && (
        <ConfirmDialog title={confirm.title} message={confirm.message} confirmLabel={confirm.label} destructive={confirm.destructive}
          onConfirm={() => { const go = confirm.onConfirm; setConfirm(null); go(); }} onCancel={() => setConfirm(null)} />
      )}
      {saveName !== null && (
        <ConfirmDialog title={timetable ? 'Save as a new draft' : 'Save this timetable'} confirmLabel="Save" disabled={!saveName.trim()} loading={data.saving}
          message={
            <>
              <label htmlFor="tt-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Name</label>
              <input id="tt-name" autoFocus value={saveName} onChange={e => setSaveName(e.target.value)} maxLength={191} placeholder="e.g. Term 1 2027"
                style={{ width: '100%', boxSizing: 'border-box', minHeight: 36, padding: '6px 10px', fontSize: 14, border: '1px solid #cbd5e1', borderRadius: 8, fontFamily: 'inherit' }} />
              <p style={{ margin: '8px 0 0', fontSize: 13, color: C.muted }}>Saves {branchName ?? 'this branch'}’s week as it is now, as a draft.</p>
            </>
          }
          onConfirm={async () => { const r = await data.save(saveName.trim()); if (r) { autoSave.rebaseline(); setTimetable({ id: r.id, name: r.name }); showToast('Saved as a new draft'); } setSaveName(null); }}
          onCancel={() => setSaveName(null)} />
      )}
      {publishing && (
        <PublishDialog name={publishing.name} branchName={branchName}
          current={data.savedTimetables.find(t => t.status === 'published' && t.id !== publishing.id)?.name ?? null}
          onCancel={() => setPublishing(null)}
          onPublish={async at => {
            const { id, name } = publishing; setPublishing(null);
            const r = await data.publish(id, at);
            if (r === true) showToast(at ? publishesOn(at.toISOString()) : 'Published');
            else if (r && 'outsideTime' in r) {
              // Lessons outside their subject's allowed time (BR-PLAN-121 (3)).
              const d = outsideSubjectTimeDialog(r.outsideTime, { name, scheduling: !!at, inEditor: true, subjects: data.allSubjects });
              setConfirm({ title: d.title, message: d.message, label: 'Go to the first', onConfirm: () => goToFirstOutsideRef.current(r.outsideTime.first) });
            } else if (r && 'notPlanned' in r) {
              const d = notPlannedRefusal(r.notPlanned, { name, scheduling: !!at, inEditor: true });
              setConfirm({ title: d.title, message: d.message, label: 'Go to the first', onConfirm: () => goToFirstBrokenRef.current() });
            }
          }} />
      )}
      {renaming !== null && timetable && (
        <ConfirmDialog title="Rename timetable" confirmLabel="Rename" disabled={!renaming.trim() || renaming.trim() === timetable.name}
          message={
            <>
              <label htmlFor="tt-rename" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Name</label>
              <input id="tt-rename" autoFocus value={renaming} onChange={e => setRenaming(e.target.value)} maxLength={191}
                style={{ width: '100%', boxSizing: 'border-box', minHeight: 36, padding: '6px 10px', fontSize: 14, border: '1px solid #cbd5e1', borderRadius: 8, fontFamily: 'inherit' }} />
            </>
          }
          onConfirm={async () => { const r = await data.save(renaming.trim(), timetable.id); if (r) setTimetable({ id: r.id, name: r.name }); setRenaming(null); }}
          onCancel={() => setRenaming(null)} />
      )}
      {details && (
        <PlanningDetailsModal kind={details}
          teachers={plannedTeachers(data.rawTeachers, data.isPlanned, branchId)} subjects={data.subjects} classes={data.classrooms}
          allSubjects={data.allSubjects} allClasses={data.allClassrooms} lunchDefault={data.lunchDefault} onClose={() => setDetails(null)} lastDays={data.lastDays}
          onOpenStaffToPlan={() => { setDetails(null); setStaffToPlan(true); }}
          lunchTaskMarked={data.tasks.some(t => t.isLunch)} onOpenTasks={() => { setDetails(null); openTasks(); }} />
      )}
      {staffToPlan && (
        <StaffToPlanModal blocks={data.blocks} showBranches={branches.length > 1} branchId={branchId ?? null} branchName={branchName ?? null} onClose={() => setStaffToPlan(false)}
          onOpenStaffRecords={canOpenStaffRecords ? () => navigate('/teachers') : undefined}
          onSaved={() => setPruneShown(true)} />
      )}
      {lengthOf && (
        <EditDurationDialog blocks={lengthOf.blocks} minutes={lengthOf.minutes} onMinutes={minutes => setLengthOf({ ...lengthOf, minutes })}
          check={{ every: data.everyBlock, teachers: data.allTeachers, classes: data.classrooms, subjects: data.subjects,
            tasks: data.tasksLoaded === false ? undefined : data.tasks, branchId: branchId ?? null, branch, dayStart: FULL_DAY.start, dayEnd: FULL_DAY.end }}
          onSave={() => { void data.bulk(durationChanges(lengthOf.blocks, lengthOf.minutes)); setLengthOf(null); }}
          onCancel={() => setLengthOf(null)} />
      )}
      {editPlaceholder && branchId && (
        <PlaceholderModal lunchDefault={data.lunchDefault}
          placeholder={editPlaceholder === 'new' ? null : data.placeholders.find(x => x.id === editPlaceholder) ?? null}
          branchId={branchId} subjects={data.subjects} classrooms={data.classrooms}
          realTeachers={data.teachers.filter(t => !t.isPlaceholder)}
          takenColors={data.allTeachers.map(t => t.color)}
          onClose={() => setEditPlaceholder(null)}
          onSave={d => {
            const done = () => { qc.invalidateQueries({ queryKey: ['planner-placeholders'] }); setEditPlaceholder(null); };
            const fail = (e: unknown) => showToast(e instanceof Error && e.message ? e.message : 'Couldn’t save the placeholder.', 'error');
            if (editPlaceholder === 'new') void createPlaceholder(d).then(done).catch(fail);
            else void updatePlaceholder(editPlaceholder, d).then(done).catch(fail);
          }}
          onReplace={editPlaceholder === 'new' ? undefined : async teacherId => {
            try {
              const r = await replacePlaceholder(editPlaceholder, teacherId, PLANNER_WEEK, branchId);
              await qc.invalidateQueries({ queryKey: ['planner-blocks'] });
              showToast(`${r.replaced} block${r.replaced === 1 ? '' : 's'} handed over`); setEditPlaceholder(null);
            } catch (e) { showToast(e instanceof Error && e.message ? e.message : 'Couldn’t hand those over.', 'error'); }
          }}
          onDelete={editPlaceholder === 'new' ? undefined : () => {
            const ph = data.placeholders.find(x => x.id === editPlaceholder);
            setEditPlaceholder(null);
            setConfirm({
              title: `Delete “${ph?.name ?? 'this placeholder'}”?`, label: 'Delete', destructive: true,
              message: 'Its lessons stay on the timetable, marked as needing a teacher.',
              onConfirm: async () => { await deletePlaceholder(editPlaceholder); await qc.invalidateQueries({ queryKey: ['planner-placeholders'] }); await qc.invalidateQueries({ queryKey: ['planner-blocks'] }); },
            });
          }}
        />
      )}
      {(editTask === 'new' || taskInEditor) && (
        // Switching task keeps the same pop-up (no remount — the sheet doesn't slide up again, focus stays on ‹ ›);
        // the pop-up resets its form to the task shown.
        <EditTaskModal
          key={editTask === 'new' ? 'new' : 'edit'}
          task={taskInEditor ? { id: taskInEditor.id, ...taskForm(taskInEditor) } : taskForm(null, taskCategories[0])}
          categories={taskCategories} canManageCategories={canManageCategories}
          picker={{ tasks: data.tasks, onPick: setEditTask }}
          tab={taskTab} onTabChange={setTaskTab} savedNote={taskNote}
          onClose={() => setEditTask(null)}
          onSave={body => (taskInEditor
            // Editing stays open (BR-PLAN-125): resolves once the task list holds the server's copy; rejects when refused.
            // The answer is the saved task, in the list's own shape: it goes into the list at once, so the form shows
            // it even when the refetch is slow (which still runs, for what other tasks and blocks show).
            ? updateTask(taskInEditor.id, body).then(saved => {
              qc.setQueryData<PlannerTask[]>(['planner-tasks'], list => list?.map(x => (x.id === saved.id ? saved : x)));
              return untilScreenHasSaved(invalidateTaskDataForList(qc)).then(() => true);
            })
              .catch(e => { showToast('Couldn’t save that task.', 'error'); throw e; })
            // "Add task" still closes (BR-PLAN-128).
            : createTask(body).then(() => { void invalidateTaskData(qc); showToast('Task added'); setEditTask(null); })
              .catch(() => showToast('Couldn’t add that task.', 'error')))}
          deleteBusy={deleteChecking}
          onDelete={taskInEditor ? () => void askDeleteTask(taskInEditor) : undefined}
        />
      )}
      <BlockHoverCard />
    </div>
  );
}


