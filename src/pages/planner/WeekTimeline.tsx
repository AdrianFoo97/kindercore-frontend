import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarDay, faCircleExclamation, faLock, faMagnifyingGlassMinus, faMagnifyingGlassPlus, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { Classroom, PlannerSubject, PlannerTask, ScheduleBlock, Teacher } from '../../types/index.js';
import { NOT_PLANNED_FIX, notPlannedMessage, shortReason } from './plannerStaff.js';
import type { NotPlannedReason } from '../../api/planner.js';
import { busyTimes, clashesIn, laneProblem, missingIn, outsideSubjectTimeIn, subjectWindow, teachersOn, type Interval } from './plannerRules.js';
import type { BranchHours } from '../branches/branchHours.js';
import { hasBranchHours } from '../branches/branchHours.js';
import { DAYS, DAY_END, DAY_START, NONE_LANE, branchOpenOn, dayShown, mergeSpans, visibleRange, clock, hourMarks, laneLabelWidth, lanesOfBlock, minuteAt, nearestMinuteAt, pctOf, stackRows, type Lane, type ViewMode } from './timeline.js';
import QuietFlag from './QuietFlag.js';
import DayFilter from './DayFilter.js';
import { DRAG_MIME, type DragItem } from './ResourceBar.js';
import { TEACHER_BLOCK_MINUTES, dropAction } from './dropAction.js';
import { hoursText, timeLeftByDay } from './teacherTime.js';
import { taskTimeFor } from './taskTime.js';
import { blocksInColumn, blocksInRange, blocksInRows, blocksLike, type ShownRow } from './selection.js';
import { taskIcon } from './taskIcons.js';
import { dropProblem } from './dropCheck.js';
import { hideBlockHover, moveBlockHover, showBlockHover } from './BlockHoverCard.js';
import { missedPreferredDays, preferredLine } from './preferredDays.js';
import { C, hexToRgba } from './plannerStyle.js';
import { blockFill } from '../../utils/blockFill.js';

/** Secondary text on a block's fill — darker than the usual muted grey, so it stays readable on any colour's stripes. */
const ON_FILL = '#475569';

// Operations Planner → the week: a band per day, a lane per class (or
// teacher / task), time running left to right — the whole week on one screen.
// While a teacher is dragged, the times and lanes they can't take are shaded,
// with the reason on hover (the server still makes the final check).

/** The day name, written sideways. The lane (class / teacher) name column beside it sizes to its longest name (laneLabelWidth). */
const DAY_LABEL = 40;
const LABEL_FONT = '600 12px system-ui, -apple-system, "Segoe UI", sans-serif';
const DOT_PX = 14;
/** A task row's icon takes a little more room than a dot. */
const ICON_PX = 20;
/** The name column can be dragged between these widths. */
const NAME_COL_MIN = 60;
const NAME_COL_MAX = 420;

/** How wide each name would be on screen. */
function textWidths(labels: string[]): number[] {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return labels.map(l => l.length * 7);
  ctx.font = LABEL_FONT;
  return labels.map(l => ctx.measureText(l).width);
}
/** The smallest a row gets; rows grow to fill the screen when there's room. */
/** Room for "7.5h" after a teacher's name in the teacher view. */
const HOURS_PX = 40;
/** The time grid: a line every hour, and a lighter, thinner one every half hour (8:30, 9:30…). */
const gridLines = (minutes: number) => { const hour = 100 / (minutes / 60), half = hour / 2; return `repeating-linear-gradient(to right, transparent 0, transparent calc(${hour}% - 1px), #e8edf3 calc(${hour}% - 1px), #e8edf3 ${hour}%), repeating-linear-gradient(to right, transparent 0, transparent calc(${half}% - 0.5px), #f1f4f8 calc(${half}% - 0.5px), #f1f4f8 ${half}%)`; };
const ROW_HEIGHT = 30;
/** Borders the rows add (1 px under each lane, 2 px under each day). */
const LANE_BORDER = 1;
const DAY_BORDER = 2;
/** Amber (4.5:1 on the light block tints) — a block still missing its subject or teacher. */
const MISSING = '#b45309';
/** Room a sideways day name needs per letter (12px bold), plus padding — shorter rows show "Wed" instead of "Wednesday". */
const DAY_NAME_PX_PER_CHAR = 8;
const DAY_NAME_PADDING = 12;
/** Zoom: how many hours fit across the screen — 6 by default (a one-hour lesson then shows subject and teacher on a 13" laptop). */
export const ZOOM_HOURS = [2, 3, 4, 5, 6, 8, (DAY_END - DAY_START) / 60];
const DEFAULT_ZOOM = 6;
const ZOOM_KEY = 'kc-planner-zoom';
/** An hour is never narrower than this, however far out. */
const MIN_HOUR_PX = 60;
/** Open scrolled to just before the first lesson. */
const LEAD_IN_MINUTES = 30;
const HEADER_HEIGHT = 28;

/** The closed parts of a day for a row: not a working / meeting day → all of it; otherwise before it opens and after it closes. No hours set → all of it when `hoursRequired` (teachers), none otherwise (classes). */
function closedTimes(days: number[] | null | undefined, start: number | null | undefined, end: number | null | undefined, day: number, range: { start: number; end: number }, hoursRequired: boolean): { from: number; to: number }[] {
  const whole = [{ from: range.start, to: range.end }];
  if (days?.length && !days.includes(day)) return whole;
  if (start == null || end == null) return hoursRequired ? whole : [];
  return [{ from: range.start, to: Math.max(range.start, start) }, { from: Math.min(range.end, end), to: range.end }].filter(i => i.to > i.from);
}

/** Room the drop ghost's dashed border and padding take beside its label. */
const GHOST_CHROME_PX = 16;
/** The drop ghost's words: the exact range ("9:15 AM–10:15 AM"), or its start alone when the range doesn't fit (a 15-min ghost) — the range is then its title. */
function ghostLabel(minute: number, duration: number, widthPx: number): { text: string; title: string } {
  const range = `${clock(minute)}–${clock(minute + duration)}`;
  // Measured at the name column's 12 px (the ghost's 11 px is a little narrower, so a range that fits always fits).
  return { text: textWidths([range])[0] + GHOST_CHROME_PX <= widthPx ? range : clock(minute), title: range };
}

/** The subject being dragged — a subject chip, or a lesson — so the time outside its allowed time is greyed (ADR 0058). */
function draggedSubjectWindow(d: DragItem | null, blocks: ScheduleBlock[], subjects: Map<string, PlannerSubject>): { start: number; end: number } | null {
  if (d?.type === 'subject') return subjectWindow(subjects.get(d.id));
  if (d?.type !== 'block') return null;
  const b = blocks.find(x => x.id === d.id);
  return b?.subjectId && !b.taskId ? subjectWindow(subjects.get(b.subjectId)) : null;
}

export interface DropTarget { day: number; laneId: string; minute: number; onBlockId?: string }

interface Props {
  view: ViewMode;
  lanes: Lane[];
  blocks: ScheduleBlock[];
  everyBlock: ScheduleBlock[];
  branchId: string | null;
  /** Day filter: only these days are shown (none = every day). */
  days?: number[];
  /** Turn a day on / off in the filter (null = every day) — the filter sits in the corner above the day column. */
  onDay?: (day: number | null) => void;
  /** The empty state, shown once in place of the week when there are no rows: "nothing yet" (with the action that adds
   *  it) vs "nothing matches these filters" (with Clear filters) — the caller knows which. */
  empty?: { title: string; body?: string; action?: React.ReactNode };
  /** The branch's opening days / hours (set on the branch, Settings → Company → Branches) — closed time is grey on every row and can't be planned. */
  branch?: (BranchHours & { name: string }) | null;
  teachers: Teacher[];
  subjects: PlannerSubject[];
  tasks: PlannerTask[];
  /** The task list has arrived — until then an empty list isn't "every task was deleted" (the drop check skips task rules). */
  tasksLoaded?: boolean;
  classrooms: Classroom[];
  dragging: DragItem | null;
  selectedIds: string[];
  onDrop: (item: DragItem, target: DropTarget) => void;
  /** A drop the rules don't allow — say why (nothing is changed). */
  onRefused: (reason: string) => void;
  onBlockDragStart: (item: DragItem) => void;
  onDragEnd: () => void;
  /** additive: Ctrl / ⌘ / Shift was held — add or remove it from the selection. */
  onSelectBlock: (block: ScheduleBlock, additive: boolean) => void;
  /** Select many at once (a row, a day, a column, a Shift-click range); add = keep what's selected too. */
  onSelectMany: (ids: string[], add: boolean) => void;
  onBlockMenu: (block: ScheduleBlock, x: number, y: number) => void;
  /** Blocks on someone who isn't planned (left, or position unticked): block id → who and why — marked red (BR-PLAN-62). */
  notPlanned?: Map<string, { name: string; reason: NotPlannedReason }>;
  /** Planned staff and placeholders — anyone else has no lane in By teacher. */
  isPlanned?: (id: string) => boolean;
  /** By teacher only: each teacher's quiet lunch flag by day — the reason (FB-126). An amber icon after the lane's name. */
  laneFlags?: Map<string, Map<number, string[]>>;
}

/** The teacher being dragged (a teacher chip, or a block's teacher), for shading where they can't go. */
function draggedTeacher(d: DragItem | null, blocks: ScheduleBlock[], teachers: Teacher[]): { teacher: Teacher; excludeBlockId?: string; subjectId?: string | null } | null {
  if (!d) return null;
  if (d.type === 'teacher') { const t = teachers.find(x => x.id === d.id); return t ? { teacher: t } : null; }
  if (d.type === 'block') {
    const b = blocks.find(x => x.id === d.id);
    const t = b?.teacherId ? teachers.find(x => x.id === b.teacherId) : undefined;
    return b && t ? { teacher: t, excludeBlockId: b.id, subjectId: b.subjectId } : null;
  }
  return null;
}

function WeekTimeline(p: Props) {
  // The name column fits the longest class / teacher name (up to a maximum).
  // Teacher view: each row also shows the hours that teacher has left that day — so the name column makes room for it.
  const showHours = p.view === 'teacher';
  const autoWidth = useMemo(() => laneLabelWidth(textWidths(p.lanes.map(l => l.label)).map((w, i) => w + (p.lanes[i].kind === 'task' ? ICON_PX : p.lanes[i].color ? DOT_PX : 0) + (showHours ? HOURS_PX : 0))), [p.lanes, showHours]);
  // The name column can be dragged wider / narrower (its right edge) — remembered per view.
  const widthKey = `kc-planner-namecol-${p.view}`;
  const [chosenWidth, setChosenWidth] = useState<number | null>(null);
  useEffect(() => { try { const v = Number(localStorage.getItem(widthKey)); setChosenWidth(v >= NAME_COL_MIN ? v : null); } catch { setChosenWidth(null); } }, [widthKey]);
  const laneWidth = chosenWidth ?? autoWidth;
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX, w0 = laneWidth;
    let last = w0;
    const move = (ev: PointerEvent) => { last = Math.min(NAME_COL_MAX, Math.max(NAME_COL_MIN, w0 + ev.clientX - x0)); setChosenWidth(last); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); try { localStorage.setItem(widthKey, String(Math.round(last))); } catch { /* fine */ } };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const hoursLeft = useMemo(() => new Map(showHours ? p.teachers.map(t => [t.id, timeLeftByDay(t, p.everyBlock)] as const) : []), [showHours, p.teachers, p.everyBlock]);
  const LABEL_WIDTH = DAY_LABEL + laneWidth;
  // The hours shown follow what is on screen (class / working hours), within 6 AM–5 PM.
  // Task rows have no hours of their own: show the branch's working day (its classes' and teachers' hours), not just where blocks are.
  const range = useMemo(() => visibleRange(p.view === 'task' ? [...p.classrooms.map(c => ({ id: c.id, label: c.name, kind: 'class' as const })), ...p.teachers.filter(t => (t.branchIds ?? []).includes(p.branchId ?? '')).map(t => ({ id: t.id, label: t.name, kind: 'teacher' as const }))] : p.lanes, p.classrooms, p.teachers, p.blocks), [p.view, p.lanes, p.classrooms, p.teachers, p.blocks, p.branchId]);
  const rangeHours = (range.end - range.start) / 60;
  // ── Zoom: hours across the screen → pixels per hour ──
  const scrollRef = useRef<HTMLDivElement>(null);
  const [viewWidth, setViewWidth] = useState(0);
  const [viewHeight, setViewHeight] = useState(0);
  const [zoom, setZoom] = useState<number>(() => { try { const z = Number(localStorage.getItem(ZOOM_KEY)); return ZOOM_HOURS.includes(z) ? z : DEFAULT_ZOOM; } catch { return DEFAULT_ZOOM; } });
  useEffect(() => {
    const el = scrollRef.current; if (!el) return;
    const measure = () => { setViewWidth(el.clientWidth); setViewHeight(el.clientHeight); };
    const ro = new ResizeObserver(measure);
    ro.observe(el); measure();
    return () => ro.disconnect();
  }, []);
  const hourPx = Math.max(MIN_HOUR_PX, (Math.max(viewWidth, LABEL_WIDTH + 1) - LABEL_WIDTH) / Math.min(zoom, rangeHours));
  const contentWidth = LABEL_WIDTH + rangeHours * hourPx;
  const zoomTo = (next: number) => {
    const el = scrollRef.current;
    // Keep the time in the middle of the screen in the middle while zooming.
    const track = Math.max(1, viewWidth - LABEL_WIDTH);
    const centreMinute = el ? range.start + ((el.scrollLeft + track / 2) / hourPx) * 60 : range.start;
    setZoom(next);
    try { localStorage.setItem(ZOOM_KEY, String(next)); } catch { /* fine */ }
    const nextPx = Math.max(MIN_HOUR_PX, (Math.max(viewWidth, LABEL_WIDTH + 1) - LABEL_WIDTH) / Math.min(next, rangeHours));
    requestAnimationFrame(() => { if (el) el.scrollLeft = Math.max(0, ((centreMinute - range.start) / 60) * nextPx - track / 2); });
  };
  const zi = ZOOM_HOURS.indexOf(zoom);
  // Open at the first lesson of the week (once).
  // A block that vanishes under the mouse (cleared, undone, re-planned) never fires mouse-leave —
  // so close the hover card whenever the week changes, and on scroll, so it never outlives its block.
  useEffect(() => { hideBlockHover(); }, [p.blocks]);
  useEffect(() => hideBlockHover, []);
  // Each time the view or its filter changes, bring what's shown into the middle of the screen
  // (e.g. Task view → Lunch Break opens on midday, not at 7 AM with the blocks off to the side).
  const shownKey = `${p.view}|${p.lanes.map(l => l.id).join(',')}`;
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (scrolledFor.current === shownKey || !el || !viewWidth) return;
    const laneIds = new Set(p.lanes.map(l => l.id));
    const shown = p.blocks.filter(b => lanesOfBlock(b, p.view, p.isPlanned).some(id => laneIds.has(id)));
    if (!shown.length) return;
    scrolledFor.current = shownKey;
    const first = Math.min(...shown.map(b => b.startMinute));
    const last = Math.max(...shown.map(b => b.startMinute + b.durationMinutes));
    const track = el.clientWidth - LABEL_WIDTH;
    const spanPx = ((last - first) / 60) * hourPx;
    // Fits on screen → centre it; wider → start just before the first block.
    const left = spanPx <= track
      ? ((first - range.start) / 60) * hourPx - (track - spanPx) / 2
      : ((first - LEAD_IN_MINUTES - range.start) / 60) * hourPx;
    el.scrollLeft = Math.max(0, left);
  }, [viewWidth, p.blocks, p.lanes, p.view, hourPx, shownKey, range.start]);

  const [hint, setHint] = useState<{ day: number; laneId: string; minute: number; duration: number; reason: string | null } | null>(null);
  // A refused drop never fires 'drop' — so clear the highlight whenever the drag ends, however it ends.
  useEffect(() => { if (!p.dragging) setHint(null); }, [p.dragging]);
  useEffect(() => { const clear = () => setHint(null); window.addEventListener('dragend', clear); window.addEventListener('drop', clear); return () => { window.removeEventListener('dragend', clear); window.removeEventListener('drop', clear); }; }, []);
  const hours = useMemo(() => hourMarks(range), [range]);
  // For the preferred-day marker: no lookups while a drag redraws the week.
  const subjectById = useMemo(() => new Map(p.subjects.map(s => [s.id, s])), [p.subjects]);
  const dragTeacher = useMemo(() => draggedTeacher(p.dragging, p.blocks, p.teachers), [p.dragging, p.blocks, p.teachers]);
  const classById = useMemo(() => new Map(p.classrooms.map(c => [c.id, c])), [p.classrooms]);
  // Blocks that are double-booked (e.g. saved before the rules) — marked so they can be moved.
  const clashes = useMemo(() => clashesIn(p.blocks, p.everyBlock, p.teachers), [p.blocks, p.everyBlock, p.teachers]);
  // Lessons outside their subject's allowed time (set or narrowed since) — they break a rule, marked red (ADR 0058).
  const outsideTime = useMemo(() => outsideSubjectTimeIn(p.blocks, p.subjects), [p.blocks, p.subjects]);
  const dragWindow = useMemo(() => draggedSubjectWindow(p.dragging, p.blocks, subjectById), [p.dragging, p.blocks, subjectById]);
  // The rows (day + lane) of the selected blocks — their names light up so it's clear which row you're working in.
  const activeRows = useMemo(() => {
    const rows = new Set<string>(); const days = new Set<number>();
    for (const b of p.blocks) if (p.selectedIds.includes(b.id)) for (const lane of lanesOfBlock(b, p.view, p.isPlanned)) { rows.add(`${b.dayOfWeek}|${lane}`); days.add(b.dayOfWeek); }
    return { rows, days };
  }, [p.blocks, p.selectedIds, p.view, p.isPlanned]);
  // Hovering a block lights up its row and day too, so it’s clear which row it’s in.
  const [hoverRow, setHoverRow] = useState<{ day: number; laneId: string } | null>(null);
  const rowLit = (day: number, laneId: string) => activeRows.rows.has(`${day}|${laneId}`) || (hoverRow?.day === day && hoverRow.laneId === laneId);
  const dayLit = (day: number) => activeRows.days.has(day) || hoverRow?.day === day;

  // Blocks per day + lane, stacked when they overlap.
  const byLane = useMemo(() => {
    const map = new Map<string, ScheduleBlock[]>();
    for (const b of p.blocks) for (const lane of lanesOfBlock(b, p.view, p.isPlanned)) {
      const key = `${b.dayOfWeek}|${lane}`;
      map.set(key, [...(map.get(key) ?? []), b]);
    }
    return map;
  }, [p.blocks, p.view, p.isPlanned]);

  // Each day's rows ("No teacher" only on days that have such a block), and how tall a row is:
  // when the week is shorter than the screen, rows stretch so it fills the whole height.
  const dayLayout = useMemo(() => DAYS.map((_, day) => {
    if (!dayShown(p.days ?? [], day)) return { lanes: [] as Lane[], rows: 0 }; // filtered out — not shown
    const lanes = p.lanes.filter(lane => lane.id !== NONE_LANE || (byLane.get(`${day}|${NONE_LANE}`) ?? []).length > 0);
    return { lanes, rows: lanes.reduce((n, lane) => n + stackRows(byLane.get(`${day}|${lane.id}`) ?? []).rows, 0) };
  }), [p.lanes, byLane, p.days]);
  // Selecting many: the rows as shown (top to bottom), and the last block clicked (the Shift-click anchor).
  const shownRows = useMemo<ShownRow[]>(() => dayLayout.flatMap((d, day) => d.lanes.map(l => ({ day, laneId: l.id }))), [dayLayout]);
  const anchor = useRef<{ block: ScheduleBlock; row: ShownRow } | null>(null);
  const pickMany = (e: React.MouseEvent, ids: string[]) => { e.stopPropagation(); p.onSelectMany(ids, e.ctrlKey || e.metaKey); };
  const rowH = useMemo(() => {
    const rows = dayLayout.reduce((n, d) => n + d.rows, 0);
    const borders = dayLayout.filter((_, day) => dayShown(p.days ?? [], day)).reduce((n, d) => n + d.lanes.length * LANE_BORDER + DAY_BORDER, 0);
    return rows ? Math.max(ROW_HEIGHT, Math.floor((viewHeight - HEADER_HEIGHT - 1 - borders) / rows)) : ROW_HEIGHT;
  }, [dayLayout, viewHeight, p.days]);

  const durationOf = (d: DragItem): number => {
    if (d.type === 'block') return p.blocks.find(b => b.id === d.id)?.durationMinutes ?? 60;
    if (d.type === 'subject') return p.subjects.find(s => s.id === d.id)?.defaultDuration ?? 60;
    if (d.type === 'task') return p.tasks.find(t => t.id === d.id)?.defaultDuration || TEACHER_BLOCK_MINUTES; // the task's own length
    return TEACHER_BLOCK_MINUTES; // a teacher on empty time
  };
  /**
   * Why this drop can't happen — or null. Works out what the drop would do (new block, move, merge,
   * swap) and checks the week as it would be afterwards against every rule. The cursor and the drop
   * both ask this, so the "can't drop" cursor always means the drop would be refused.
   */
  const problemOf = (d: DragItem | null, target: DropTarget): string | null => {
    if (!d) return null;
    // A block on someone who isn't planned can't be moved (it would put them at a new time) — the short reason fits a lane.
    const stuck = d.type === 'block' ? p.notPlanned?.get(d.id) : undefined;
    if (stuck) return shortReason(stuck.name, stuck.reason);
    // Task view: its rows are tasks — only a teacher (or a block moved along) can go in.
    if (p.view === 'task' && (d.type === 'subject' || d.type === 'task')) return 'In the Task view, drag a teacher onto a task.';
    const plan = dropAction(d, target, { view: p.view, blocks: p.blocks, subjects: p.subjects, tasks: p.tasks });
    return dropProblem(plan, { every: p.everyBlock, teachers: p.teachers, classes: p.classrooms, subjects: p.subjects, tasks: p.tasksLoaded === false ? undefined : p.tasks, branchId: p.branchId, branch: p.branch, dayStart: range.start, dayEnd: range.end });
  };
  const reasonFor = (d: DragItem | null, day: number, lane: Lane, minute: number) => problemOf(d, { day, laneId: lane.id, minute });
  const reasonAt = (day: number, lane: Lane, minute: number) => reasonFor(p.dragging, day, lane, minute);
  /** Dropping onto an existing block: fill it in, merge or swap — checked the same way. */
  const reasonOnto = (d: DragItem | null, onto: ScheduleBlock, lane: Lane): string | null =>
    d?.type === 'block' && d.id === onto.id ? null : problemOf(d, { day: onto.dayOfWeek, laneId: lane.id, minute: onto.startMinute, onBlockId: onto.id });

  const readDrag = (e: React.DragEvent): DragItem | null => {
    try { return JSON.parse(e.dataTransfer.getData(DRAG_MIME)) as DragItem; } catch { return p.dragging; }
  };
  /** A chip lands on the quarter under the pointer; a block moved by its grab point, on the nearest quarter (AC-PLAN-142). */
  const minuteFromEvent = (e: React.DragEvent, duration: number, grab: number | null = null) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return grab == null ? minuteAt(e.clientX - rect.left, rect.width, duration, range) : nearestMinuteAt(e.clientX - rect.left - grab, rect.width, duration, range);
  };

  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex' }}>
    {/* Zoom — floats at the bottom right, out of the way of the names */}
    <div style={{ position: 'absolute', right: 20, bottom: 20, zIndex: 30, display: 'flex', alignItems: 'center', gap: 4, padding: 4, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: '0 4px 14px rgba(15,23,42,0.12)' }}>
      <button type="button" onClick={() => zoomTo(ZOOM_HOURS[zi + 1])} disabled={zi >= ZOOM_HOURS.length - 1 || zoom >= rangeHours} aria-label="Zoom out — more hours" title="Zoom out — more hours" style={{ width: 28, height: 24, border: `1px solid ${C.border}`, borderRadius: 6, background: '#fff', color: C.text, cursor: zi >= ZOOM_HOURS.length - 1 || zoom >= rangeHours ? 'default' : 'pointer', opacity: zi >= ZOOM_HOURS.length - 1 || zoom >= rangeHours ? 0.35 : 1, fontSize: 11 }}> <FontAwesomeIcon icon={faMagnifyingGlassMinus} /> </button> <span style={{ minWidth: 40, textAlign: 'center', fontSize: 11, fontWeight: 600, color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{zoom >= rangeHours ? 'All day' : `${zoom} h`}</span> <button type="button" onClick={() => zoomTo(ZOOM_HOURS[zi - 1])} disabled={zi <= 0} aria-label="Zoom in — fewer hours" title="Zoom in — fewer hours" style={{ width: 28, height: 24, border: `1px solid ${C.border}`, borderRadius: 6, background: '#fff', color: C.text, cursor: zi <= 0 ? 'default' : 'pointer', opacity: zi <= 0 ? 0.35 : 1, fontSize: 11 }}> <FontAwesomeIcon icon={faMagnifyingGlassPlus} /> </button>
    </div>
    <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflow: 'auto', background: C.card }} onScroll={hideBlockHover} onDragLeave={e => { if (e.currentTarget === e.target) setHint(null); }}>
      <div style={{ width: contentWidth }}>
      {/* Time across the top */}
      <div style={{ display: 'flex', position: 'sticky', top: 0, zIndex: 20, background: C.card, boxShadow: '0 1px 0 #e2e8f0', borderBottom: `1px solid ${C.border}` }}>
        <div style={{ width: LABEL_WIDTH, flexShrink: 0, position: 'sticky', left: 0, zIndex: 21, background: C.card, display: 'flex', alignItems: 'center', padding: '0 4px', boxSizing: 'border-box' }}>
          {p.onDay && <DayFilter days={p.days ?? []} onDay={p.onDay} />}
          {/* Drag to resize the name column; double-click to fit the names again. */}
          <span role="separator" aria-orientation="vertical" aria-label="Resize the name column" title="Drag to resize — double-click to fit"
            onPointerDown={startResize}
            onDoubleClick={() => { setChosenWidth(null); try { localStorage.removeItem(widthKey); } catch { /* fine */ } }}
            style={{ position: 'absolute', top: 0, bottom: 0, right: -3, width: 7, cursor: 'col-resize', zIndex: 22 }}
            onMouseEnter={e => { e.currentTarget.style.background = '#c7d2fe'; }} onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }} />
        </div>

        <div style={{ position: 'relative', flex: 1, height: HEADER_HEIGHT }}>
          {hours.filter(m => m < range.end).map(m => (
            <button key={`z${m}`} type="button" title={`Select everything from ${clock(m)} to ${clock(Math.min(m + 60, range.end))}`} aria-label={`Select ${clock(m)} column`}
              onClick={e => pickMany(e, blocksInColumn(shownRows, byLane, m, m + 60))}
              style={{ position: 'absolute', top: 0, bottom: 0, left: `${pctOf(m, range)}%`, width: `${pctOf(Math.min(m + 60, range.end), range) - pctOf(m, range)}%`, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}
              onMouseEnter={e => { e.currentTarget.style.background = '#f1f5f9'; }} onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }} />
          ))}
          {hours.map(m => (
            <span key={m} style={{ pointerEvents: 'none', position: 'absolute', left: `${pctOf(m, range)}%`, top: 6, transform: m === range.start ? 'none' : m === range.end ? 'translateX(-100%)' : 'translateX(-50%)', fontSize: 11, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {clock(m)}
            </span>
          ))}
        </div>
      </div>

      {p.lanes.length === 0 ? (
        <div role="status" style={{ margin: 24, padding: 16, maxWidth: 480, border: `1px dashed ${C.border}`, borderRadius: 12, background: C.card, position: 'sticky', left: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{p.empty?.title ?? 'Nothing to show yet.'}</div>
          {p.empty?.body && <div style={{ marginTop: 4, fontSize: 13, color: C.muted }}>{p.empty.body}</div>}
          {p.empty?.action && <div style={{ marginTop: 12, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>{p.empty.action}</div>}
        </div>
      ) : DAYS.map((dayName, day) => {
        // The day's height comes from its rows only; the name shortens to fit rather than stretching the day.
        // "No teacher" shows only on days that have a block without one.
        if (!dayShown(p.days ?? [], day)) return null;
        const dayLanes = dayLayout[day].lanes;
        const bandHeight = dayLayout[day].rows * rowH + dayLanes.length * LANE_BORDER;
        const fits = bandHeight >= dayName.length * DAY_NAME_PX_PER_CHAR + DAY_NAME_PADDING;
        return (
        <section key={day} aria-label={dayName} style={{ display: 'flex', borderBottom: `2px solid ${C.border}` }}>
          <div title={`${dayName} — click to select the whole day`} role="button" tabIndex={0} onClick={e => pickMany(e, blocksInRows(shownRows.filter(r => r.day === day), byLane))} style={{ cursor: 'pointer', width: DAY_LABEL, flexShrink: 0, position: 'sticky', left: 0, zIndex: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: dayLit(day) ? C.primary : C.text, background: dayLit(day) ? C.primaryLight : '#f8fafc', borderRight: `1px solid ${C.border}`, writingMode: 'vertical-rl', transform: 'rotate(180deg)', maxHeight: bandHeight, overflow: 'hidden', whiteSpace: 'nowrap' }}>
            {fits ? dayName : dayName.slice(0, 3)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            {dayLanes.map(lane => {
              const laneBlocks = byLane.get(`${day}|${lane.id}`) ?? [];
              const { rowOf, rows } = stackRows(laneBlocks);
              const cls = lane.kind === 'class' ? classById.get(lane.id) : undefined;
              // Grey = closed: outside the class's days / hours, (teacher view) the teacher's working days / hours,
              // or (task view) the branch's opening hours that day — grey time can never be planned.
              const owner = lane.kind === 'teacher' ? p.teachers.find(t => t.id === lane.id) : undefined;
              // The branch's own closed time greys every row once its hours are set (Settings → Company → Branches).
              const branchClosed = lane.kind === 'task' || hasBranchHours(p.branch)
                ? (open => closedTimes(null, open?.start, open?.end, day, range, true))(branchOpenOn(day, p.classrooms, p.teachers, p.branchId, p.branch))
                : [];
              const closed = mergeSpans([...branchClosed, ...(cls ? closedTimes(cls.daysOfWeek, cls.startMinute, cls.endMinute, day, range, false)
                : owner ? closedTimes(owner.workDays, owner.workStartMinute, owner.workEndMinute, day, range, true)
                : []), ...(dragWindow ? closedTimes(null, dragWindow.start, dragWindow.end, day, range, false) : [])]);
              // Where the dragged teacher can't go in this lane.
              let blocked: Interval[] = [];
              if (dragTeacher && (lane.kind !== 'teacher' || lane.id === dragTeacher.teacher.id)) {
                const whole = lane.kind === 'class' ? laneProblem(dragTeacher.teacher, p.branchId, lane.id, dragTeacher.subjectId) : null;
                blocked = whole ? [{ from: range.start, to: range.end, reason: whole }] : busyTimes(dragTeacher.teacher, day, p.everyBlock, p.branchId, range.start, range.end, dragTeacher.excludeBlockId);
              }
              const laneHint = hint && hint.day === day && hint.laneId === lane.id ? hint : null;
              const ghost = laneHint ? ghostLabel(laneHint.minute, laneHint.duration, (laneHint.duration / 60) * hourPx) : null;
              return (
                <div key={lane.id} style={{ display: 'flex', borderBottom: `1px solid #f1f5f9` }}>
                  {/* The name cell: the row's select button, and beside it (never inside it) the quiet lunch flag. */}
                  <div style={{ width: laneWidth, boxSizing: 'border-box', flexShrink: 0, position: 'sticky', left: DAY_LABEL, zIndex: 6, background: rowLit(day, lane.id) ? C.primaryLight : C.card, boxShadow: rowLit(day, lane.id) ? `inset 3px 0 0 ${C.primary}` : 'none', display: 'flex', alignItems: 'stretch', borderRight: `1px solid ${C.border}`, overflow: 'hidden' }}>
                  <div title={`${lane.label} — click to select the whole row`} role="button" tabIndex={0} onClick={e => pickMany(e, blocksInRows([{ day, laneId: lane.id }], byLane))}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }} style={{ cursor: 'pointer', flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', fontSize: 12, fontWeight: rowLit(day, lane.id) ? 700 : 600, color: rowLit(day, lane.id) ? C.primary : lane.kind === 'none' ? C.muted : C.text, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                    {lane.kind === 'task' ? <FontAwesomeIcon icon={taskIcon(lane.icon)} aria-hidden style={{ fontSize: 11, color: lane.color, flexShrink: 0 }} /> : lane.color && <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: lane.color, flexShrink: 0 }} />}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{lane.label}</span>
                    {showHours && lane.kind === 'teacher' && (() => {
                      const d = hoursLeft.get(lane.id)?.find(x => x.day === day);
                      if (!d) return null;
                      return <span title={`${hoursText(d.leftMinutes)} left of ${hoursText(d.workMinutes)} on ${dayName}`} style={{ marginLeft: 'auto', paddingLeft: 6, flexShrink: 0, fontSize: 11, fontWeight: 600, color: d.leftMinutes < 0 ? '#b91c1c' : C.muted, fontVariantNumeric: 'tabular-nums' }}>{hoursText(d.leftMinutes)}</span>;
                    })()}
                  </div>
                  {p.view === 'teacher' && lane.kind === 'teacher' && p.laneFlags?.get(lane.id)?.get(day) && (
                    <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0, paddingRight: 6 }}><QuietFlag lines={p.laneFlags.get(lane.id)!.get(day)!} /></span>
                  )}
                  </div>
                  <div
                    style={{ position: 'relative', flex: 1, height: rows * rowH, background: gridLines(range.end - range.start) }}
                    onDragOver={e => {
                      const d = p.dragging; if (!d) { e.preventDefault(); return; }
                      const duration = durationOf(d);
                      const minute = minuteFromEvent(e, duration, d.type === 'block' ? d.grabOffset : null);
                      const reason = reasonAt(day, lane, minute);
                      // Not accepting the drag (no preventDefault) is what makes the browser show the "can't drop" cursor.
                      if (!reason) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }
                      if (!laneHint || laneHint.minute !== minute || laneHint.reason !== reason) setHint({ day, laneId: lane.id, minute, duration, reason });
                    }}
                    onDrop={e => {
                      e.preventDefault();
                      const d = readDrag(e); setHint(null); if (!d) return;
                      const duration = durationOf(d);
                      const minute = minuteFromEvent(e, duration, d.type === 'block' ? d.grabOffset : null);
                      const refused = reasonFor(d, day, lane, minute);
                      if (refused) { p.onRefused(refused); return; }
                      p.onDrop(d, { day, laneId: lane.id, minute });
                    }}
                    onContextMenu={e => e.preventDefault()}
                  >
                    {closed.map((c, i) => (
                      <div key={`c${i}`} aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, left: `${pctOf(c.from, range)}%`, width: `${pctOf(c.to, range) - pctOf(c.from, range)}%`, background: 'rgba(100,116,139,0.12)' }} />
                    ))}
                    {blocked.map((b, i) => (
                      <div key={`b${i}`} title={b.reason} style={{ position: 'absolute', top: 0, bottom: 0, left: `${pctOf(Math.max(range.start, b.from), range)}%`, width: `${pctOf(Math.min(range.end, b.to), range) - pctOf(Math.max(range.start, b.from), range)}%`, background: 'repeating-linear-gradient(45deg, rgba(239,68,68,0.10) 0 6px, rgba(239,68,68,0.20) 6px 12px)', zIndex: 2 }} />
                    ))}
                    {laneHint && ghost && (
                      <div title={laneHint.reason ?? ghost.title} style={{
                        position: 'absolute', top: 2, height: rowH - 4, left: `${pctOf(laneHint.minute, range)}%`, width: `${pctOf(laneHint.minute + laneHint.duration, range) - pctOf(laneHint.minute, range)}%`, zIndex: 4, pointerEvents: 'none',
                        borderRadius: 6, border: `2px dashed ${laneHint.reason ? '#dc2626' : C.primary}`, background: laneHint.reason ? 'rgba(220,38,38,0.08)' : hexToRgba(C.primary, 0.08),
                        display: 'flex', alignItems: 'center', padding: '0 6px', fontSize: 11, fontWeight: 600, color: laneHint.reason ? '#b91c1c' : C.primary, overflow: 'hidden', whiteSpace: 'nowrap',
                      }}>
                        {laneHint.reason ?? ghost.text}
                      </div>
                    )}
                    {laneBlocks.map(b => {
                      // Task view: the row is the task, so each block takes its TEACHER's colour — teachers tell apart at a glance.
                      const teacherColor = p.teachers.find(t => t.id === teachersOn(b)[0])?.color;
                      const color = (p.view === 'task' && b.taskId && teacherColor) || b.subject?.color || b.task?.color || b.teacher?.color || '#94a3b8';
                      const title = b.subject?.name || b.task?.name || (b.teacher ? 'No subject yet' : 'Unassigned');
                      const people = teachersOn(b).map(id => p.teachers.find(t => t.id === id)?.name ?? (id === b.teacherId ? b.teacher?.name : null)).filter(Boolean) as string[];
                      const left = pctOf(b.startMinute, range);
                      const width = pctOf(b.startMinute + b.durationMinutes, range) - left;
                      const selected = p.selectedIds.includes(b.id);
                      // A broken rule: a double-booking, or (ADR 0058) a lesson outside its subject's allowed time — both red.
                      const outside = outsideTime.get(b.id);
                      const clash = clashes.get(b.id) ?? outside;
                      const off = p.notPlanned?.get(b.id);
                      const offText = off ? `${notPlannedMessage(off.name, off.reason)} ${NOT_PLANNED_FIX}` : null;
                      const missing = missingIn(b);
                      // Off its class's preferred days for the subject: a quiet marker, never a problem (BR-PLAN-86). Never in the Task view.
                      const subject = b.subjectId && p.view !== 'task' ? subjectById.get(b.subjectId) : undefined;
                      const missedDays = missedPreferredDays(subject, b.classroomId, b.dayOfWeek);
                      const preferred = missedDays && subject ? preferredLine(b.classroom?.name ?? (b.classroomId ? classById.get(b.classroomId)?.name : undefined) ?? 'This class', subject.name, missedDays) : null;
                      return (
                        <div key={b.id} draggable data-block-id={b.id}
                          onDragStart={e => {
                            hideBlockHover();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const item: DragItem = { type: 'block', id: b.id, grabOffset: e.clientX - rect.left };
                            e.dataTransfer.setData(DRAG_MIME, JSON.stringify(item));
                            e.dataTransfer.effectAllowed = 'move';
                            p.onBlockDragStart(item);
                          }}
                          onDragEnd={() => { setHint(null); p.onDragEnd(); }}
                          onDragOver={e => {
                            e.stopPropagation();
                            const refused = reasonOnto(p.dragging, b, lane);
                            if (refused) {
                              e.dataTransfer.dropEffect = 'none'; // "can't drop" cursor — and the reason over the block
                              if (!hint || hint.reason !== refused || hint.minute !== b.startMinute || hint.laneId !== lane.id || hint.day !== day) setHint({ day, laneId: lane.id, minute: b.startMinute, duration: p.dragging ? durationOf(p.dragging) : b.durationMinutes, reason: refused });
                              return;
                            }
                            if (hint) setHint(null);
                            e.preventDefault();
                          }}
                          onDrop={e => {
                            e.preventDefault(); e.stopPropagation();
                            const d = readDrag(e); setHint(null);
                            if (!d || (d.type === 'block' && d.id === b.id)) return;
                            const refused = reasonOnto(d, b, lane);
                            if (refused) { p.onRefused(refused); return; }
                            p.onDrop(d, { day, laneId: lane.id, minute: b.startMinute, onBlockId: b.id });
                          }}
                          onClick={e => {
                            e.stopPropagation();
                            const row = { day, laneId: lane.id };
                            if (e.shiftKey && anchor.current) { p.onSelectMany(blocksInRange(shownRows, byLane, anchor.current, { block: b, row }), e.ctrlKey || e.metaKey); return; }
                            anchor.current = { block: b, row };
                            p.onSelectBlock(b, e.ctrlKey || e.metaKey);
                          }}
                          onContextMenu={e => { e.preventDefault(); e.stopPropagation(); p.onBlockMenu(b, e.clientX, e.clientY); }}
                          // Double-click: every block of the same subject (or task) with the same teacher.
                          onDoubleClick={e => { e.stopPropagation(); p.onSelectMany(blocksLike(b, p.blocks), e.ctrlKey || e.metaKey); }}
                          onMouseMove={e => moveBlockHover(e.clientX, e.clientY)}
                          onMouseOver={() => { if (hoverRow?.day !== day || hoverRow.laneId !== lane.id) setHoverRow({ day, laneId: lane.id }); }}
                          onMouseEnter={e => {
                            if (p.dragging) return;
                            showBlockHover({
                              // Task view: the block IS the teacher — their name leads, the task becomes a row.
                              ...(p.view === 'task' && b.taskId ? { title: people.join(', ') || 'Needs a teacher', taskName: b.task?.name ?? title } : { title }),
                              teachers: people, className: b.classroom?.name ?? null,
                              when: `${DAYS[b.dayOfWeek]} · ${clock(b.startMinute)}–${clock(b.startMinute + b.durationMinutes)}`,
                              notes: [b.isLocked && 'Locked — Auto-plan keeps it', b.notes].filter(Boolean).join(' — ') || null, color, preferred,
                              problems: [offText && { tone: 'red' as const, text: offText }, clash && { tone: 'red' as const, text: clash }, outside && outside !== clash && { tone: 'red' as const, text: outside }, missing && { tone: 'amber' as const, text: missing }].filter(x => !!x) as { tone: 'red' | 'amber'; text: string }[],
                              // Task view: how much time each teacher on it spends on this task — each day and the week.
                              taskTime: p.view === 'task' && b.taskId ? teachersOn(b).map(id => {
                                const t = taskTimeFor(id, b.taskId!, p.everyBlock);
                                return { teacher: p.teachers.find(x => x.id === id)?.name ?? 'Teacher', days: t.days.map(d => ({ label: DAYS[d.day].slice(0, 3), hours: hoursText(d.minutes), current: d.day === b.dayOfWeek })), week: hoursText(t.weekMinutes) };
                              }) : undefined,
                            }, e.clientX, e.clientY);
                          }}
                          onMouseLeave={() => { hideBlockHover(); setHoverRow(null); }}
                          style={{
                            position: 'absolute', left: `${left}%`, width: `${width}%`, top: (rowOf.get(b.id) ?? 0) * rowH + 2, height: rowH - 4, zIndex: 3,
                            boxSizing: 'border-box', padding: '0 6px', borderRadius: 6, cursor: 'default', overflow: 'hidden', whiteSpace: 'nowrap',
                            display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, lineHeight: 1,
                            // One look everywhere (utils/blockFill): a task striped, a lesson a light wash; the Task view stays plain (the row is the task).
                            background: blockFill(color, !!b.taskId && p.view !== 'task'),
                            // Something wrong must catch the eye: red for a double-booking or someone not planned, amber dashed for a missing subject / teacher.
                            // Selected + red keeps the red edge, with the selection as a ring just inside it (both inside the block,
                            // so neighbouring selected blocks never overlap).
                            outline: off || clash ? '2px solid #b91c1c' : selected ? `2px solid ${C.primary}` : missing ? `2px dashed ${MISSING}` : 'none', outlineOffset: -2,
                            ...(selected && (off || clash) && { boxShadow: `inset 0 0 0 4px ${C.primary}` }),
                          }}>
                          {(offText || clash) && <FontAwesomeIcon icon={faTriangleExclamation} aria-label={offText ?? clash} style={{ color: '#b91c1c', fontSize: 11, flexShrink: 0 }} />}
                          {b.taskId && p.view !== 'task' && <FontAwesomeIcon icon={taskIcon(p.tasks.find(k => k.id === b.taskId)?.icon ?? b.task?.icon)} aria-label="Task" style={{ color: C.text, fontSize: 10, flexShrink: 0 }} />}
                          {b.isLocked && <FontAwesomeIcon icon={faLock} aria-label="Locked — Auto-plan keeps it" style={{ color: C.muted, fontSize: 9, flexShrink: 0 }} />}
                          {preferred && <FontAwesomeIcon icon={faCalendarDay} aria-label="Not on a preferred day" style={{ color: C.muted, fontSize: 9, flexShrink: 0 }} />}
                          {!clash && !off && missing && <FontAwesomeIcon icon={faCircleExclamation} aria-label={missing} style={{ color: MISSING, fontSize: 11, flexShrink: 0 }} />}
                          {/* Task view: the row is the task — so the block shows WHO (the teacher), not the task name again. */}
                          {p.view === 'task' && b.taskId ? (
                            <span style={{ fontWeight: 700, color: people.length ? C.text : MISSING, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{people.length ? people.join(', ') : 'Needs a teacher'}</span>
                          ) : (
                            <>
                            <span style={{ fontWeight: 700, color: !b.subjectId && !b.taskId ? MISSING : C.text, flexShrink: 0, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{!b.subjectId && !b.taskId ? 'Needs a subject' : title}</span>
                            {/* Teacher view: the row already is the teacher — don't repeat the name. */}
                            {people.length > 0 && (p.view !== 'teacher' || lane.kind === 'none') && <span style={{ color: ON_FILL, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>· {people.join(', ')}</span>}
                            {people.length === 0 && p.view !== 'teacher' && <span style={{ color: MISSING, fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>· Needs a teacher</span>}
                            </>
                          )}
                          {/* Teacher view (and the no-teacher row): the subject shows which class it's for. */}
                          {(lane.id === NONE_LANE || p.view === 'teacher') && b.classroom && <span style={{ color: ON_FILL, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>· {b.classroom.name}</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        );
      })}
      </div>
    </div>
    </div>
  );
}

export default memo(WeekTimeline);
