import { useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBookOpen, faChalkboardTeacher, faCheck, faCircleExclamation, faListCheck, faPen, faPlus, faTriangleExclamation, faUserClock } from '@fortawesome/free-solid-svg-icons';
import type { Classroom, PlannerSubject, PlannerTask, ScheduleBlock, Teacher } from '../../types/index.js';
import { DAYS } from './timeline.js';
import { hoursText, timeLeftByDay } from './teacherTime.js';
import { lessonsByClass, lessonsLeft } from './subjectLessons.js';
import { tasksLeft, weeklyTarget } from './taskRules.js';
import { taskIcon } from './taskIcons.js';
import { C } from './plannerStyle.js';
import { lastDayLine, lastDayText } from './plannerStaff.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { chipLines, type LunchFlags } from './lunchFlags.js';
import QuietFlag, { QUIET_FLAG } from './QuietFlag.js';

/** The quiet lunch flag's amber (FB-126) — never refused, never stops Publish. */

// Operations Planner → the resources, as a row above the timetable: who and
// what can be planned at this branch. Drag one onto the week. Each chip shows
// what's left to plan (hours for a teacher, lessons for a subject, times for a
// task) with a thin progress line; when nothing's left it's DONE — greyed, a ✓,
// and it can't be dragged — and it moves to the end, so what still needs
// planning comes first.

export type DragItem = { type: 'teacher' | 'subject' | 'task'; id: string } | { type: 'block'; id: string; grabOffset: number };
export const DRAG_MIME = 'application/x-kc-planner';

type Tab = 'teachers' | 'subjects' | 'tasks';
const OVER_BOOKED = '#b91c1c';
const DONE = '#15803d';

interface Row { key: string; label: string; value: React.ReactNode; over?: boolean }
/** What a chip shows about what's left. */
interface Progress {
  /** "3" / "4.5h". */
  left: string;
  /** 0–1 planned so far (for the line under the chip). */
  share: number;
  done: boolean;
  /** What the ✓ means — the first line of the chip's hover breakdown (the chip shows only the ✓ — user, 2026-11-30). */
  doneHint: string;
  over?: boolean;
  /** Per day / per class / per teacher, on hover. */
  rows: Row[];
  /** A total line under the rows (a teacher's whole week). */
  total?: Row;
}

/** How long the pointer rests on a chip before its breakdown shows. */
const TIP_DELAY_MS = 1000;
export default function ResourceBar({ teachers, subjects, classrooms, tasks, everyBlock, branchBlocks, onDragStart, onDragEnd, onNewTask, onEditPlaceholder, onNewPlaceholder, onOpenSettings, onOpenStaffRecord, onOpenStaffToPlan, lastDays = {}, staffLoading, staffError, onRetryStaff, lunchFlags }: {
  teachers: Teacher[]; subjects: PlannerSubject[]; classrooms: Classroom[]; tasks: PlannerTask[]; everyBlock: ScheduleBlock[];
  /** This branch's blocks (a task's times a week for the branch counts these). */
  branchBlocks: ScheduleBlock[];
  onDragStart: (item: DragItem) => void; onDragEnd: () => void;
  /** Tasks are set up in Details → Tasks (BR-PLAN-45) — the tray only lists them to drag; with none, it offers "Add a task". */
  onNewTask: () => void;
  /** Placeholder teachers (planning ahead): edit one, or add one on the spot. */
  onEditPlaceholder: (id: string) => void; onNewPlaceholder: () => void;
  onOpenSettings: (type: 'teachers' | 'subjects') => void;
  /** Open a teacher's staff record at Operations — offered only on someone whose record the reader may change (BR-PLAN-98). */
  onOpenStaffRecord?: (teacherId: string) => void;
  /** Details → Staff to plan (who is planned, person by person) — from the empty Teachers tab. */
  onOpenStaffToPlan: () => void;
  /** Planned staff leaving soon: id → Last Working Day (Malaysian date) — a quiet "Last day 31 Dec" on their chip (BR-PLAN-71). */
  lastDays?: Record<string, string>;
  /** Who is planned couldn't be loaded — show the error with Retry, never everyone. */
  staffLoading?: boolean; staffError?: boolean; onRetryStaff?: () => void;
  /** This week's quiet lunch flags by teacher (FB-126): an amber icon after the name, one line each in the breakdown. */
  lunchFlags?: Map<string, LunchFlags>;
}) {
  const today = todayInMalaysia();
  const { isMobile } = useIsMobile();
  const [tab, setTab] = useState<Tab>('teachers');
  // A–Z, so a name is easy to find without searching — with what's done at the end.
  const order = <T extends { id: string; name: string }>(list: T[], done: (x: { id: string }) => boolean) => [...list].sort((a, b) => Number(done(a)) - Number(done(b)) || a.name.localeCompare(b.name));

  const teacherProgress = useMemo(() => new Map(teachers.map(t => {
    const days = timeLeftByDay(t, everyBlock);
    if (!days) return [t.id, null] as const;
    const work = days.reduce((s, d) => s + d.workMinutes, 0);
    const left = days.reduce((s, d) => s + d.leftMinutes, 0);
    const p: Progress = {
      left: hoursText(left), share: work ? 1 - Math.max(0, left) / work : 1, done: left === 0, doneHint: left < 0 ? 'Over their working time this week' : 'No working time left this week', over: left < 0,
      rows: days.map(d => ({ key: String(d.day), label: DAYS[d.day], value: <><b>{hoursText(d.leftMinutes)}</b> of {hoursText(d.workMinutes)}</>, over: d.leftMinutes < 0 })),
      total: { key: 'week', label: 'Whole week', value: <><b>{hoursText(left)}</b> of {hoursText(work)}</>, over: left < 0 },
    };
    return [t.id, p] as const;
  })), [teachers, everyBlock]);

  const subjectProgress = useMemo(() => new Map(subjects.map(s => {
    const rows = lessonsByClass(s, classrooms, everyBlock);
    if (!rows.length) return [s.id, null] as const;
    const wanted = rows.reduce((n, r) => n + r.wanted, 0);
    const left = lessonsLeft(rows);
    const p: Progress = {
      left: String(left), share: wanted ? 1 - left / wanted : 1, done: left === 0, doneHint: 'All lessons planned this week',
      rows: rows.map(r => ({ key: r.classId, label: r.className, value: <><b>{r.planned}</b> of {r.wanted} planned</> })),
    };
    return [s.id, p] as const;
  })), [subjects, classrooms, everyBlock]);

  const taskProgress = useMemo(() => new Map(tasks.map(t => {
    const left = tasksLeft(t, branchBlocks, everyBlock, teachers);
    if (!left) return [t.id, null] as const;
    const target = (weeklyTarget(t) ?? 0) * (t.requiredForAll ? teachers.length : 1);
    const p: Progress = {
      left: String(left.total), share: target ? 1 - left.total / target : 1, done: left.total === 0, doneHint: 'All planned this week',
      rows: left.byTeacher.length ? left.byTeacher.map(r => ({ key: r.name, label: r.name, value: <><b>{r.left}</b> left</> })) : [{ key: 'b', label: 'This branch', value: <><b>{left.total}</b> left of {target}</> }],
    };
    return [t.id, p] as const;
  })), [tasks, branchBlocks, everyBlock, teachers]);

  const isDone = (m: Map<string, Progress | null>) => (x: { id: string }) => !!m.get(x.id)?.done;
  const drag = { onDragStart, onDragEnd };
  // While who-is-planned can't load, the Teachers tab shows no count (it would be placeholders only — not true).
  const tabs: { key: Tab; label: string; count: number | null; icon: typeof faPen }[] = [
    { key: 'teachers', label: 'Teachers', count: staffError ? null : teachers.length, icon: faChalkboardTeacher },
    { key: 'subjects', label: 'Subjects', count: subjects.length, icon: faBookOpen },
    { key: 'tasks', label: 'Tasks', count: tasks.length, icon: faListCheck },
  ];

  return (
    // Phone: the tabs alone on the first line; the chips get their own full-width line.
    <div style={{ display: 'flex', flexWrap: isMobile ? 'wrap' : 'nowrap', rowGap: 8, alignItems: 'center', gap: 12, padding: '8px 16px', background: C.card, borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
      <div role="tablist" aria-label="Resources" style={{ display: 'flex', gap: 2, padding: 2, background: '#f1f5f9', borderRadius: 8, flexShrink: 0 }}>
        {tabs.map(t => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            title={t.key === 'teachers' ? 'Staff who have left or aren’t planned aren’t listed' : undefined}
            style={{ minHeight: 28, padding: '0 10px', border: 'none', borderRadius: 6, background: tab === t.key ? '#fff' : 'transparent', boxShadow: tab === t.key ? '0 1px 2px rgba(15,23,42,0.08)' : 'none', fontSize: 12, fontWeight: 600, color: tab === t.key ? C.text : C.muted, cursor: 'pointer', fontFamily: 'inherit' }}>
            <FontAwesomeIcon icon={t.icon} style={{ fontSize: 11, marginRight: 6 }} />{t.label}{t.count !== null && <> <span style={{ color: C.muted, fontWeight: 500 }}>{t.count}</span></>}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flex: 1, minWidth: 0, padding: '2px 0 4px', ...(isMobile ? { order: 3, flexBasis: '100%' } : {}) }}>
        {tab === 'teachers' && [...order(teachers.filter(t => !t.isPlaceholder), isDone(teacherProgress)), ...order(teachers.filter(t => t.isPlaceholder), isDone(teacherProgress))].map(t => (
          <Chip key={t.id} item={{ type: 'teacher', id: t.id }} label={t.name} color={t.color} placeholder={!!t.isPlaceholder} {...drag}
            progress={teacherProgress.get(t.id) ?? null}
            // Working hours are HR's (BR-PLAN-96 to 99): a way to set them only for someone who may change this person's
            // record; a placeholder's are the Planner's own, in its pop-up.
            {...missingHoursOf(t, teacherProgress.get(t.id), onOpenStaffRecord, onEditPlaceholder)}
            onEdit={t.isPlaceholder ? () => onEditPlaceholder(t.id) : undefined}
            note={lastDays[t.id] ? lastDayText(lastDays[t.id], today) : undefined}
            noteLine={lastDays[t.id] ? lastDayLine(lastDays[t.id], today) : undefined}
            flagLines={lunchFlags?.get(t.id) ? chipLines(t.name, lunchFlags.get(t.id)!) : undefined} />
        ))}
        {tab === 'teachers' && (
          <AddButton label="Placeholder" title="A stand-in teacher for planning ahead — replace with a real teacher later" onClick={onNewPlaceholder} />
        )}
        {tab === 'teachers' && staffError && (
          <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 28, fontSize: 13, color: C.muted, whiteSpace: 'nowrap' }}>Couldn’t load who’s planned.{onRetryStaff && <TextLink onClick={onRetryStaff}>Retry</TextLink>}</span>
        )}
        {tab === 'teachers' && !staffError && !staffLoading && teachers.length === 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 28, fontSize: 13, color: C.muted, whiteSpace: 'nowrap' }}>No staff to plan here.
            <TextLink onClick={onOpenStaffToPlan}>Choose who’s planned</TextLink>
          </span>
        )}
        {tab === 'subjects' && order(subjects, isDone(subjectProgress)).map(s => (
          <Chip key={s.id} item={{ type: 'subject', id: s.id }} label={s.name} color={s.color} {...drag} progress={subjectProgress.get(s.id) ?? null} />
        ))}
        {tab === 'subjects' && subjects.length === 0 && (
          <button type="button" onClick={() => onOpenSettings('subjects')} style={{ border: 'none', background: 'none', color: C.primary, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Add subjects in Settings</button>
        )}
        {tab === 'tasks' && order(tasks, isDone(taskProgress)).map(t => (
          <Chip key={t.id} item={{ type: 'task', id: t.id }} label={t.name} color={t.color} icon={taskIcon(t.icon)} {...drag}
            progress={taskProgress.get(t.id) ?? null} />
        ))}
        {/* Tasks are set up in Details → Tasks… (no link here — user, 2026-11-30); only the empty state offers a way in. */}
        {tab === 'tasks' && !tasks.length && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 0, fontSize: 13, color: C.muted }}>No tasks yet.<TextLink onClick={onNewTask}>Add a task</TextLink></span>
        )}
      </div>
      {/* No Staff to plan button here (user, 2026-12-22): Details → Staff to plan… is the way in. */}
    </div>
  );
}

// ── Parts (module scope — no remounting on every render) ──

/** A quiet text action in the tray (e.g. "Add a task" in the empty Tasks tab). */
function TextLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      style={{ minHeight: 32, padding: '0 8px', border: 'none', borderRadius: 6, background: 'none', color: C.primary, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0, whiteSpace: 'nowrap' }}>
      {children}
    </button>
  );
}

function AddButton({ label, title, onClick }: { label: string; title?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} title={title}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 10px', borderRadius: 999, border: `1px dashed ${C.border}`, background: 'none', color: C.primary, fontSize: 13, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}>
      <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> {label}
    </button>
  );
}

/** What a chip says when a teacher has no working hours, and where it goes (UI-CONVENTIONS §5 "A setup flag"). */
function missingHoursOf(t: Teacher, progress: Progress | null | undefined, openRecord: ((id: string) => void) | undefined, editPlaceholder: (id: string) => void) {
  if (progress) return {};
  if (t.isPlaceholder) return { missing: 'Set working hours', missingHint: 'No working hours yet — set them in its details', onMissing: () => editPlaceholder(t.id) };
  if (t.canEditRecord && openRecord) {
    return { missing: 'Set working hours', missingHint: 'No working hours yet — set them on their staff record', onMissing: () => openRecord(t.id) };
  }
  return { missing: 'No working hours — ask HR' };
}

/** One resource: drag it onto the week — unless it's done (nothing left to plan). */
function Chip({ item, label, color, icon, placeholder, progress, missing, missingHint, onMissing, onEdit, onDragStart, onDragEnd, note, noteLine, flagLines }: {
  item: DragItem; label: string; color: string; icon?: typeof faPen; placeholder?: boolean;
  progress: Progress | null; missing?: string; missingHint?: string;
  /** Where `missing` gets fixed (e.g. the staff record) — the text becomes a button. */
  onMissing?: () => void;
  onEdit?: () => void; onDragStart: (item: DragItem) => void; onDragEnd: () => void;
  /** A neutral fact last on the chip, after a hairline ("Last day 31 Dec") — never amber: nothing is wrong yet. */
  note?: string;
  /** The same fact in full, as the breakdown's first line ("Last day: Wed 31 Dec"). */
  noteLine?: string;
  /** Quiet amber flags (FB-126 lunch): an icon after the name, and one line each in the breakdown. */
  flagLines?: string[];
}) {
  const flagged = !!flagLines?.length;
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  // The breakdown shows after resting on the chip for a second — not while the pointer just passes over (or drags).
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTip = () => { if (tipTimer.current) clearTimeout(tipTimer.current); tipTimer.current = null; setTip(null); };
  useEffect(() => hideTip, []);
  const done = !!progress?.done;
  // Nothing more can be planned: finished (✓), or a teacher already over their working time (⚠ — a problem, not finished).
  const over = !!progress?.over;
  const blocked = done || over;
  // Done: the ✓ itself explains on hover (its own tooltip), so the chip adds none.
  const title = progress ? undefined : `Drag ${label} onto the timetable`;
  return (
    <div draggable={!blocked} aria-disabled={blocked} title={title}
      onDragStart={e => { hideTip(); if (blocked) { e.preventDefault(); return; } e.dataTransfer.setData(DRAG_MIME, JSON.stringify(item)); e.dataTransfer.effectAllowed = 'copyMove'; onDragStart(item); }}
      onDragEnd={onDragEnd}
      onMouseEnter={e => {
        if (!progress?.rows.length && !flagged) return;
        const el = e.currentTarget;
        tipTimer.current = setTimeout(() => { const r = el.getBoundingClientRect(); setTip({ x: r.left, y: r.bottom + 6 }); }, TIP_DELAY_MS);
      }}
      onMouseLeave={hideTip}
      style={{
        position: 'relative', overflow: 'hidden', display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 10px', flexShrink: 0,
        borderRadius: 999, border: placeholder ? '1px dashed #94a3b8' : `1px solid ${C.border}`, background: done ? '#f8fafc' : placeholder ? '#f8fafc' : '#fff',
        cursor: 'default', fontSize: 13, color: done ? C.muted : C.text, userSelect: 'none',
      }}>
      {placeholder
        ? <FontAwesomeIcon icon={faUserClock} aria-label="Placeholder" style={{ fontSize: 11, color, opacity: done ? 0.5 : 1 }} />
        : icon ? <FontAwesomeIcon icon={icon} aria-hidden style={{ fontSize: 11, color, opacity: done ? 0.5 : 1 }} />
        : <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: color, opacity: done ? 0.5 : 1 }} />}
      {label}
      {/* Desktop: the chip's breakdown on hover lists the lines; phone: the icon is its own tap target with a card. */}
      {flagged && <QuietFlag lines={flagLines!} tooltip={false} />}
      {progress && (done
        // No tooltip of its own — the chip's breakdown (on hover) says what the ✓ means, as its first line: one tooltip, not two.
        ? <span role="img" aria-label={progress.doneHint} style={{ display: 'inline-flex', alignItems: 'center', fontSize: 11, color: DONE }}>
            <FontAwesomeIcon icon={faCheck} aria-hidden style={{ fontSize: 11 }} />
          </span>
        : over
          ? <span role="img" aria-label={progress.doneHint} style={{ display: 'inline-flex', alignItems: 'center', fontSize: 11, color: OVER_BOOKED }}><FontAwesomeIcon icon={faTriangleExclamation} aria-hidden style={{ fontSize: 11 }} /></span>
          : <span style={{ fontSize: 11, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}><b style={{ fontWeight: 700 }}>{progress.left}</b> left</span>)}
      {!progress && missing && (onMissing
        ? <button type="button" draggable={false} title={missingHint} aria-label={`Set ${label}'s working hours`} onClick={e => { e.stopPropagation(); onMissing(); }}
            onMouseEnter={e => { e.currentTarget.style.background = '#fffbeb'; }} onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
            style={{ minHeight: 28, padding: '0 4px', border: 'none', borderRadius: 6, background: 'none', fontSize: 11, fontWeight: 600, color: '#b45309', cursor: 'pointer', fontFamily: 'inherit' }}>{missing}</button>
        : <span title={missingHint} style={{ fontSize: 11, fontWeight: 600, color: '#b45309' }}>{missing}</span>)}
      {note && (
        <>
          <span aria-hidden style={{ width: 1, height: 12, background: C.border, margin: '0 2px', flexShrink: 0 }} />
          <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>{note}</span>
        </>
      )}
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label={`Edit ${label}`} title={`Edit ${label}`}
          style={{ width: 22, height: 22, marginRight: -6, border: 'none', background: 'none', color: C.muted, cursor: 'pointer', borderRadius: 6, fontSize: 10 }}>
          <FontAwesomeIcon icon={faPen} />
        </button>
      )}
      {/* How much is planned — a thin line along the bottom. */}
      {progress && !done && (
        <span aria-hidden style={{ position: 'absolute', left: 10, right: 10, bottom: 2, height: 2, borderRadius: 1, background: '#eef2f7' }}>
          <span style={{ display: 'block', width: `${Math.round(Math.min(1, Math.max(0, progress.share)) * 100)}%`, height: '100%', borderRadius: 1, background: color }} />
        </span>
      )}
      {tip && (progress || flagged) && (
        // Fixed, so the scrolling chip row doesn't clip it.
        <span role="tooltip" style={{ position: 'fixed', left: tip.x, top: tip.y, zIndex: 50, display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 12, rowGap: 2, padding: '8px 10px', background: '#fff', border: `1px solid ${C.border}`, borderRadius: 8, boxShadow: '0 4px 14px rgba(15,23,42,0.12)', fontSize: 12, color: C.text, pointerEvents: 'none' }}>
          {noteLine && <span style={{ gridColumn: '1 / -1', color: '#475569', paddingBottom: 4, marginBottom: 2, borderBottom: `1px solid ${C.border}` }}>{noteLine}</span>}
          {flagged && flagLines!.map(line => (
            <span key={`f:${line}`} style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'baseline', gap: 6, color: C.text, maxWidth: 280, whiteSpace: 'normal', paddingBottom: 2 }}>
              <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 11, color: QUIET_FLAG, flexShrink: 0 }} />{line}
            </span>
          ))}
          {flagged && progress && <span style={{ gridColumn: '1 / -1', height: 1, background: C.border, margin: '2px 0 4px' }} />}
          {progress && blocked && <span style={{ gridColumn: '1 / -1', fontWeight: 700, color: over ? OVER_BOOKED : DONE, marginBottom: 2 }}>{progress.doneHint}</span>}
          {progress && progress.rows.map(r => [
            <span key={`n${r.key}`} style={{ color: C.muted }}>{r.label}</span>,
            <span key={`v${r.key}`} style={{ textAlign: 'right', color: r.over ? OVER_BOOKED : C.text }}>{r.value}</span>,
          ])}
          {progress?.total && [
            <span key="tl" style={{ gridColumn: '1 / -1', height: 1, background: C.border, margin: '4px 0' }} />,
            <span key="tn" style={{ color: C.text, fontWeight: 700 }}>{progress.total.label}</span>,
            <span key="tv" style={{ textAlign: 'right', color: progress.total.over ? OVER_BOOKED : C.text }}>{progress.total.value}</span>,
          ]}
        </span>
      )}
    </div>
  );
}
