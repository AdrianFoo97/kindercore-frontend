import { useEffect, useRef, useState } from 'react';
import { useNow } from './useNow.js';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarXmark, faChevronDown, faPlus, faTriangleExclamation, faUser, faUserGroup } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  TIMETABLE_CLASSES_KEY, classTimetableKey, fetchClassTimetable, fetchMyShadowing, fetchStaffTimetable, fetchTimetableClasses, fetchTimetableTeam,
  staffShadowingKey, staffTimetableKey, timetableTeamKey, type ClassTimetableBlock, type MyShadowing, type MyTimetableBlock, type OpenHours, type WorkHours,
} from '../../api/staffTimetable.js';
import { SHADOW_CHOICE, shadowEmpty, shadowItems, shadowLine, shadowedByLine, type ShadowPerson } from './shadowing.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { viewedStaffId } from '../../utils/staffAppWindow.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import PersonalTaskSheet, { type SheetTarget } from './PersonalTaskSheet.js';
import ShortBlockButton, { SHORT_BLOCK_MINUTES } from './ShortBlockButton.js';
import FormModal from '../../components/common/FormModal.js';
import { outsideHours } from './personalTaskForm.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { taskIcon } from '../planner/taskIcons.js';
import { PERSONAL_BLOCK, blockFill } from '../../utils/blockFill.js';
import { ApiError } from '../../api/client.js';
import { fetchPersonalTasks, personalTasksKey, type PersonalTask } from '../../api/personalTasks.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { categoryTone } from '../../components/common/categoryTone.js';
import { clock } from '../planner/timeline.js';
import { WEEK_DAYS, blocksOn, clashLabels, classNowOrNext, dayFromParam, hourSpan, offHours, schoolHours, sideBySide, teacherLine, timeRange } from './timetableView.js';
import { CALM } from '../../api/refresh.js';
import { TEACHER_WASH_FULL } from '../../components/common/teacherPageBg.js';
import { BLOCK_RADIUS, ClashMark, ClassChip, DAY_C, DayCard, NowPill, OFF_HOURS, hidesUnderNowPill, type GridItem } from './DayCard.js';
import { STAFF, STAFF_CARD, STAFF_H1, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { DayCalendar } from './DayCalendar.js';
import { DayList } from './DayList.js';
import { useFocusNow, type FocusNow } from './focusNow.js';

// Staff app → Timetable (a tab): the branch's PUBLISHED timetable, read-only, plus the person's own personal tasks
// (personal-tasks.md; shown to them and the people above them in the reporting line, never part of the school timetable).
//  • Mine — only your own lessons and tasks (every branch you work at), and your personal tasks.
//  • By class — a class's lessons and who teaches them. Opens on the class they're teaching now or next (user, 2026-12-21).
//  • My team — shown only to someone with people below them in the reporting line: each team member is a choice in the
//    same dropdown (its "My team" group), the address `?view=team&who=<id>`.
//  • Shadowing — each colleague you shadow (ADR 0079), on your own Timetable only: their lessons, read-only.
// The view, class, person and day are in the address, so Back returns to them.

/** The page in the staff app's tokens (staffTheme.ts). `bg`: a computer's flat page (teacherPageBg); a phone has the wash. */
const C = {
  bg: '#f8fafc', card: STAFF.card, hairline: STAFF.hairline, strong: STAFF.plum, text: STAFF.ink, muted: STAFF.dusk,
  accent: STAFF.violet, accentText: STAFF.violetText, field: STAFF.lilac,
};
type View = 'mine' | 'class' | 'team' | 'shadow';
/** A team member's choice in the dropdown: `team:<id>` (as Shadowing's `shadow:<id>`). */
const TEAM_CHOICE = 'team:';

export default function TeacherTimetablePage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const [params, setParams] = useSearchParams();
  const team = useQuery({ queryKey: timetableTeamKey(id), queryFn: () => fetchTimetableTeam(id), enabled: !!id });
  const hasTeam = (team.data?.length ?? 0) > 0;
  // Only the person themselves adds or changes their personal tasks (BR-PTASK-4); a manager reads them in My team.
  const me = useSignedInUser();
  const isOwn = !!id && me?.teacherId === id;
  // Shadowing (ADR 0079): on your own Timetable only — an admin's View Staff App window sees it as the person does (BR-PLAN-146).
  const ownDay = isOwn || (!!id && viewedStaffId() === id);
  const shadowing = useShadowing(id, ownDay);
  const asked = params.get('view');
  // My team: while the team loads, the choice waits ("My team", busy) — never Mine first and then a jump. Failed or
  // nobody below them: no group, Mine.
  const teamWaiting = asked === 'team' && team.isPending;
  const view: View = asked === 'class' || (asked === 'team' && (hasTeam || teamWaiting)) ? asked : shadowing.shown ? 'shadow' : 'mine';
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
  };
  // A team member: their id in the address. Mine and By class carry no person, so it's dropped.
  const pick = (v: string) => set(v.startsWith(SHADOW_CHOICE) ? { view: 'shadow', who: v.slice(SHADOW_CHOICE.length) }
    : v.startsWith(TEAM_CHOICE) ? { view: 'team', who: v.slice(TEAM_CHOICE.length) }
      : { view: v === 'mine' ? null : v, who: null });
  // The team member shown: the address's, or — no `who`, or one no longer in the team — the first, put in the address
  // in place (no Back step).
  const askedWho = params.get('who');
  const teamWho = view === 'team' && hasTeam
    ? (team.data!.some(p => p.id === askedWho) ? askedWho! : team.data![0].id)
    : null;
  useEffect(() => {
    if (teamWho && teamWho !== askedWho) setParams(p => { const next = new URLSearchParams(p); next.set('who', teamWho); return next; }, { replace: true });
  }, [teamWho, askedWho, setParams]);
  const teamChoices: Choice[] = teamWaiting ? [{ value: TEAM_CHOICE + (askedWho ?? ''), label: 'My team' }]
    : (team.data ?? []).map(p => ({ value: TEAM_CHOICE + p.id, label: p.name }));
  const whose = view === 'shadow' ? shadowing.choice : view === 'team' ? TEAM_CHOICE + (teamWho ?? askedWho ?? '') : view;
  // The day is in the address too, so tapping the Timetable tab (its bare address) opens Mine, today.
  const day = dayFromParam(params.get('day'));
  // Opens at now when the page opens or the Timetable tab is tapped (TeacherMobileNav sends focusNow) — never when the
  // view, class, person or day changes (user, 2026-12-01). The page holds what's been focused, so a grid that mounts
  // again for another view doesn't scroll.
  const { state } = useLocation() as { state: { focusNow?: number } | null };
  const focused = useRef<string | null>(null);
  const scrolledOnce = useRef(false);
  // Only the timetable shown when the tab was tapped opens at now: once the view, class, person or day changes, that
  // tap is used up — even if this grid only now appears (e.g. after picking a class).
  const focusKey = String(state?.focusNow ?? 'opened');
  const shownNow = [day, view, params.get('class') ?? '', params.get('who') ?? ''].join('|');
  const [arrival, setArrival] = useState({ key: focusKey, shown: shownNow });
  if (arrival.key !== focusKey) setArrival({ key: focusKey, shown: shownNow }); // React's "state from a changed prop" pattern
  const focus: FocusNow = { key: focusKey, done: focused, scrolledOnce, active: arrival.key !== focusKey || arrival.shown === shownNow };

  const chosenClass = params.get('class');
  const own = useClassNowOrNext(id, view === 'class' && !chosenClass);
  const classId = chosenClass ?? own.classId;

  const canAdd = view === 'mine' && isOwn;
  const [sheet, setSheet] = useState<{ teacherId: string; target: SheetTarget } | null>(null);
  const addTask = () => setSheet({ teacherId: id, target: { kind: 'add', day } });
  const planTask = (startMinute: number, durationMinutes: number) => setSheet({ teacherId: id, target: { kind: 'add', day, startMinute, durationMinutes } });
  // A phone shows the day as a list: the Schedule (what's on — the default), or, on your own Mine, the Planner (the free
  // time and Add task too). The choice is remembered on this device (user, 2026-12-28); the hour grid is a desktop's.
  const [mode, setMode] = useTimetableMode();
  const look: Look = { phone: isMobile, planner: isMobile && canAdd && mode === 'planner' };
  const shadowedBy = view === 'mine' ? shadowing.shadowedBy : null;
  const person = view === 'shadow' ? shadowing.person : undefined;

  const views: Choice[] = [{ value: 'mine', label: 'Mine' }, { value: 'class', label: 'By class' }];
  const groups: ChoiceGroup[] = [{ label: 'My team', choices: teamChoices }, { label: 'Shadowing', choices: shadowing.choices }];
  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: 40,
      minHeight: '100vh', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: C.text,
      // A phone: violet all the way down, as the Leaderboard (user's mock-up, 2026-12-27).
      background: isMobile ? TEACHER_WASH_FULL : C.bg,
    }} data-own-wash={isMobile || undefined}>
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1 style={{ ...STAFF_H1, flex: isMobile ? 'none' : 1, paddingLeft: 4 }}>Timetable</h1>
          {canAdd && !isMobile && (
            <button type="button" onClick={addTask} className="kc-addtask kc-press" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 16px', border: 'none', borderRadius: 999, background: C.accent, color: '#fff', fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>
              <FontAwesomeIcon icon={faPlus} aria-hidden />Add task
            </button>
          )}
          <WhoseSelect plain={isMobile} options={views} groups={groups} value={whose} busy={(view === 'shadow' && shadowing.waiting) || teamWaiting} onChange={pick} />
        </div>
        {shadowedBy && <QuietLine text={shadowedBy} />}
        {person && <QuietLine text={shadowLine(person.name)} />}
        {view === 'class' && <ClassPicker value={classId} loading={own.loading} onChange={c => set({ class: c })} />}
        <DayStrip value={day} onChange={d => set({ day: String(d) })} />
        {/* 12 from the strip and from the day card (the column's 16, less 4 each side). */}
        {isMobile && canAdd && (
          <div style={{ margin: '-4px 0' }}>
            <SegmentedControl<Mode> ariaLabel="Schedule or planner" tone="staff" value={mode} onChange={setMode}
              segments={[{ key: 'schedule', label: 'Schedule' }, { key: 'planner', label: 'Planner' }]} />
          </div>
        )}
        {/* Who you shadow didn't load: your day stays, with this line above it. A 403 means nobody to show, never an error. */}
        {view === 'mine' && shadowing.failed && <LoadFailed what="who you shadow" busy={shadowing.retrying} onRetry={shadowing.retry} />}
        {view === 'mine' && <PersonDay teacherId={id} day={day} whose="your" focus={focus} look={look} onPlan={canAdd ? planTask : undefined}
          onOpen={isOwn ? task => setSheet({ teacherId: id, target: { kind: 'edit', task } }) : undefined} onAdd={canAdd ? addTask : undefined} />}
        {view === 'team' && teamWho && (
          <PersonDay teacherId={teamWho} day={day} whose="their" focus={focus} look={look} onOpen={task => setSheet({ teacherId: teamWho, target: { kind: 'view', task } })} />
        )}
        {view === 'team' && teamWaiting && <LoadingSpinner delay={250} />}
        {view === 'shadow' && (person ? <ShadowDay person={person} teacherId={id} day={day} focus={focus} look={look} /> : <LoadingSpinner delay={250} />)}
        {view === 'class' && !own.loading && <ClassDay classId={classId} day={day} focus={focus} look={look} />}
      </div>
      <style>{PTASK_CSS}</style>
      {sheet && <SheetHost teacherId={sheet.teacherId} target={sheet.target} onClose={() => setSheet(null)} />}
    </div>
  );
}

/** A choice in the "Whose timetable" dropdown. */
type Choice = { value: string; label: string };
/** A named group of people in it (My team, Shadowing) — drawn only when it has someone. */
type ChoiceGroup = { label: string; choices: Choice[] };

/**
 * The colleagues you shadow (ADR 0079), as the dropdown's choices, and the one the address asks for
 * (`?view=shadow&who=<id>`). Your own Timetable only (`ownDay`). While the read loads, the choice waits — never Mine
 * first; once in, a link that's gone (removed, or they left) goes back to Mine in place, with no history entry. So does a
 * failed read: Mine shows with its Retry line, and the colleague leaves the address — else a later background read would
 * count as loading and pull Mine onto their lessons unasked.
 */
function useShadowing(teacherId: string, ownDay: boolean) {
  const [params, setParams] = useSearchParams();
  // A 403 (they may not read it) is read as shadowing nobody: Mine, no Shadowing group, no message.
  const q = useQuery({ queryKey: staffShadowingKey(teacherId), queryFn: () => fetchMyShadowing(teacherId).catch(forbiddenAsNobody), enabled: ownDay, retry: false, ...CALM });
  // `errorUpdateCount`, not `isError`: React Query 5 clears the error while a query with no data refetches, so the failed
  // line would vanish on Retry and never show "Trying again…". It stays until a read succeeds.
  const failed = ownDay && !q.data && q.errorUpdateCount > 0;
  const people = ownDay ? q.data?.people ?? [] : [];
  const who = params.get('who') ?? '';
  const asked = ownDay && params.get('view') === 'shadow';
  const person = asked ? people.find(p => p.teacherId === who) : undefined;
  // A cached list may be old (a colleague added since — the bell's link opens them): while it is being read again, the
  // choice waits; only a list read since the page opened, or still fresh, can say the link is gone.
  const waiting = asked && !person && (q.isPending || q.isFetching);
  const gone = asked && !!q.data && !person && !q.isFetching && (q.isFetchedAfterMount || !q.isStale);
  const unread = asked && failed && !q.isFetching;
  const leave = gone || unread;
  useEffect(() => {
    if (!leave) return;
    setParams(p => { const next = new URLSearchParams(p); next.delete('view'); next.delete('who'); return next; }, { replace: true });
  }, [leave, setParams]);
  // In the read's order (A–Z). While it loads, the chosen one waits under the group's name — the select holds a choice it shows.
  const choices: Choice[] = waiting ? [{ value: SHADOW_CHOICE + who, label: 'Shadowing' }]
    : people.map(p => ({ value: SHADOW_CHOICE + p.teacherId, label: p.name }));
  return {
    person, choices, choice: SHADOW_CHOICE + who, waiting, shown: !!person || waiting,
    shadowedBy: ownDay ? shadowedByLine((q.data?.shadowedBy ?? []).map(x => x.name)) : null,
    failed, retry: () => void q.refetch(), retrying: q.isFetching,
  };
}

const NOBODY: MyShadowing = { people: [], shadowedBy: [] };
function forbiddenAsNobody(e: unknown): MyShadowing {
  if (e instanceof ApiError && e.status === 403) return NOBODY;
  throw e;
}

/** One quiet fact under the title row: who shadows you, or whom you're looking at — 12 from the title and from the strip. */
function QuietLine({ text }: { text: string }) {
  return (
    <p style={{ margin: '-4px 0', paddingLeft: 2, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: C.muted, lineHeight: 1.5 }}>
      <span aria-hidden style={{ ...CIRCLE(24), background: STAFF.lilac, color: C.accentText, fontSize: 11 }}><FontAwesomeIcon icon={faUserGroup} /></span>
      <span>{text}</span>
    </p>
  );
}

/** A round icon tile, centred (state cards, the quiet line, the failed line). */
const CIRCLE = (size: number): React.CSSProperties => ({
  flex: 'none', width: size, height: size, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
});

type Mode = 'schedule' | 'planner';
const MODE_KEY = 'kc-timetable-mode';

/**
 * Schedule or Planner on a phone, remembered on this device (user, 2026-12-28) — so a tap of the Timetable tab, or coming
 * back another day, keeps it. Schedule when nothing (or nothing readable) is stored; storage may be blocked.
 */
function useTimetableMode(): [Mode, (m: Mode) => void] {
  const [mode, setMode] = useState<Mode>(() => {
    try { return localStorage.getItem(MODE_KEY) === 'planner' ? 'planner' : 'schedule'; } catch { return 'schedule'; }
  });
  const choose = (m: Mode) => {
    setMode(m);
    try { localStorage.setItem(MODE_KEY, m); } catch { /* not remembered — this visit still switches */ }
  };
  return [mode, choose];
}

/**
 * The class By class opens on while none is chosen (`wanted`). Decided once, when both lists have come or failed, and kept
 * until they leave By class: the class must not change under someone reading it, when the clock moves on or a timetable is
 * published. If their timetable can't be read, they choose one themselves.
 */
function useClassNowOrNext(teacherId: string, wanted: boolean): { classId: string | null; loading: boolean } {
  const mine = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), enabled: wanted && !!teacherId, ...CALM });
  const classes = useQuery({ queryKey: TIMETABLE_CLASSES_KEY, queryFn: fetchTimetableClasses, enabled: wanted });
  const [decided, setDecided] = useState<{ teacherId: string; classId: string | null } | null>(null);
  const known = decided?.teacherId === teacherId;
  // React's "state from a changed prop" pattern, as the page's `arrival`.
  if (!wanted && decided) setDecided(null);
  if (wanted && !known && !mine.isLoading && !classes.isLoading) {
    setDecided({ teacherId, classId: mine.data && classes.data ? classNowOrNext(mine.data.blocks, classes.data.map(c => c.id)) : null });
  }
  return { classId: wanted && known ? decided.classId : null, loading: wanted && !known };
}

/** The task sheet, fed from the same (cached) timetable and tasks the grid shows. */
function SheetHost({ teacherId, target, onClose }: { teacherId: string; target: SheetTarget; onClose: () => void }) {
  const q = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), ...CALM });
  const t = useQuery({ queryKey: personalTasksKey(teacherId), queryFn: () => fetchPersonalTasks(teacherId), retry: false });
  // Still loading (it's normally cached already): nothing yet. Failed: say so, with Retry — never a dead Add.
  // Only when there's nothing to show: a failed background refetch keeps the cached data, and the sheet opens on it.
  if ((q.isError && !q.data) || (t.isError && !t.data)) {
    const retry = () => { if (q.isError) void q.refetch(); if (t.isError) void t.refetch(); };
    return (
      <FormModal title={target.kind === 'add' ? 'New task' : target.kind === 'edit' ? 'Edit task' : 'Task'} onClose={onClose} width={480}
        primary={{ label: q.isFetching || t.isFetching ? 'Retrying…' : 'Retry', onClick: retry, busy: q.isFetching || t.isFetching, tone: C.accent }}
        problemText={`Couldn’t load ${target.kind === 'view' ? 'their' : 'your'} timetable and tasks.`} />
    );
  }
  if (!q.data || !t.data) return null;
  const blocks = q.data.branches.length ? q.data.blocks : [];
  const many = new Set(blocks.map(b => b.branchName)).size > 1;
  const schoolOn = (d: number) => blocksOn(blocks, d).map(b => myItem(b, many));
  return <PersonalTaskSheet teacherId={teacherId} target={target} work={q.data.workHours} managersCanSee={t.data.managersCanSee} tasks={t.data.tasks} schoolOn={schoolOn} onClose={onClose} />;
}

/** One person's day (yours, or a team member's): their school blocks and their personal tasks on this weekday. */
function PersonDay({ teacherId, day, whose, focus, look, onOpen, onAdd, onPlan }: {
  teacherId: string; day: number; whose: 'your' | 'their'; focus: FocusNow; look: Look;
  /** Tapping a personal task: your own opens to change it; a team member's opens read-only. */
  onOpen?: (task: PersonalTask) => void;
  /** Your own Mine: the empty day offers "Add task". */
  onAdd?: () => void;
  /** Your own Mine: the Planner's free time offers "Add task" on it. */
  onPlan?: (startMinute: number, durationMinutes: number) => void;
}) {
  const q = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), enabled: !!teacherId, ...CALM });
  const t = useQuery({ queryKey: personalTasksKey(teacherId), queryFn: () => fetchPersonalTasks(teacherId), enabled: !!teacherId, retry: false });
  const load = useFailedLoad(q);
  if (load.failed) return <ErrorState busy={load.retrying} onRetry={load.retry} />;
  if (!q.data || t.isPending) return <LoadingSpinner delay={250} />;
  // Someone who may see the school timetable but not personal tasks (an admin, a planner, HR outside the line) gets a
  // refusal: for them there are simply none, never an error.
  const tasksFailed = t.isError && !(t.error instanceof ApiError && t.error.status === 403);
  const tasks = (t.data?.tasks ?? []).filter(x => x.dayOfWeek === day);
  const published = q.data.branches.length > 0;
  const blocks = published ? blocksOn(q.data.blocks, day) : [];
  const offDay = q.data.workHours.days.length > 0 && !q.data.workHours.days.includes(day);
  const they = whose === 'your' ? 'You don’t' : 'They don’t';
  const notice = !published ? 'No timetable published yet.' : offDay ? `${they} work on ${WEEK_DAYS[day]}s.` : null;
  const failedLine = tasksFailed && <TasksFailed whose={whose} busy={t.isFetching} onRetry={() => void t.refetch()} />;
  if (!blocks.length && !tasks.length) {
    // Tasks work without a published timetable (BR-PTASK-20), so your own empty day offers Add: on a computer on a day you
    // work; on a phone in the Planner, on any day (BR-PTASK-21) — the Schedule only shows what's on, never Add.
    const add = onAdd && (look.phone ? look.planner : !offDay) ? { label: 'Add task', onClick: onAdd } : undefined;
    // Tasks didn't load: don't claim the day is free — only that it has no lessons.
    const freeTitle = tasksFailed ? `No lessons on ${WEEK_DAYS[day]}.` : `Nothing planned on ${WEEK_DAYS[day]}.`;
    const empty = !published
      ? <Empty title="No timetable published yet." action={add}
          body={whose === 'your' ? 'Your lessons show here once it’s published. You can still add your own tasks.' : 'Their lessons show here once it’s published.'} />
      : <Empty title={notice ?? freeTitle} action={add} />;
    return <>{failedLine}{empty}</>;
  }
  const manyBranches = new Set(q.data.blocks.map(b => b.branchName)).size > 1;
  // School blocks first, so where they overlap a personal task sits to their right.
  const items = [...blocks.map(b => myItem(b, manyBranches)), ...tasks.map(x => personalItem(x, whose, q.data.workHours, onOpen))];
  const clashes = clashLabels(items, it => it.kind === 'personal');
  const shown = items.map((it, i) => ({ ...it, clashes: clashes[i] }));
  const { startMinute: from, endMinute: to } = q.data.workHours;
  // Their working hours on a day they work: the Schedule reaches them and shades the rest; the Planner shows the free time in them.
  const work = !offDay && from != null && to != null ? { from, to } : null;
  return (
    <>
      {failedLine}
      <Day day={day} look={look} onAdd={onAdd}
        phone={() => (look.planner && onPlan
          ? <DayList items={shown} day={day} notice={notice} focus={focus} work={work} onAdd={onPlan} />
          : <DayCalendar items={shown} day={day} notice={notice} focus={focus} work={work} />)}
        grid={() => <DayGrid day={day} hours={published ? q.data.branches : [NO_HOURS]} work={q.data.workHours} offLabel="Not working" notice={notice} focus={focus} items={shown} />} />
    </>
  );
}

/**
 * A colleague you shadow (ADR 0079): their lessons that weekday, read-only, in the Schedule (a phone) or the hour grid —
 * no tasks, breaks or working hours (the read doesn't send them), so no Add, no Planner, no off-hours shade.
 */
function ShadowDay({ person, teacherId, day, focus, look }: { person: ShadowPerson; teacherId: string; day: number; focus: FocusNow; look: Look }) {
  // Your own lessons only mark the ones you teach together; if they don't load, their day still shows, unmarked.
  const q = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), enabled: !!teacherId, ...CALM });
  if (q.isPending) return <LoadingSpinner delay={250} />;
  const items = shadowItems(person, day, q.data?.branches.length ? q.data.blocks : []);
  if (!items.length) return <Empty title={shadowEmpty(person, day)} />;
  // No opening hours given: the grid's hours come from their lessons alone, as the phone's Schedule does.
  return <Day day={day} look={look} phone={() => <DayCalendar items={items} day={day} notice={null} focus={focus} work={null} />}
    grid={() => <DayGrid day={day} hours={[]} work={NO_WORK} offLabel="Not working" notice={null} focus={focus} items={items} />} />;
}

/** `phone`: the day in a card — the Schedule's calendar, or your own Mine's Planner list (`planner`); else a computer's grid. */
type Look = { phone: boolean; planner: boolean };

/** The day as the phone shows it (the day card with the Schedule or the Planner), or a computer's hour grid. */
function Day({ day, look, onAdd, phone, grid }: {
  day: number; look: Look;
  /** Your own Mine: the Planner's day card offers Add task. */
  onAdd?: () => void;
  phone: () => React.ReactNode; grid: () => React.ReactNode }) {
  if (!look.phone) return <>{grid()}</>;
  return <DayCard day={day} onAdd={look.planner ? onAdd : undefined}>{phone()}</DayCard>;
}

/** No published timetable: the grid spans the default school day (7 AM–7 PM), stretched to fit the tasks (BR-PTASK-20). */
const NO_HOURS: OpenHours = { openMinute: null, closeMinute: null };
/** Hours that aren't known (someone you shadow — the read doesn't send theirs): no grey band. */
const NO_WORK: WorkHours = { startMinute: null, endMinute: null, days: [] };

/** One class's day. */
function ClassDay({ classId, day, focus, look }: { classId: string | null; day: number; focus: FocusNow; look: Look }) {
  const q = useQuery({ queryKey: classTimetableKey(classId ?? ''), queryFn: () => fetchClassTimetable(classId!), enabled: !!classId, ...CALM });
  const load = useFailedLoad(q);
  if (!classId) return <Empty title="Pick a class." body="Its lessons and who teaches them show here." />;
  if (load.failed) return <ErrorState busy={load.retrying} onRetry={load.retry} />;
  if (!q.data) return <LoadingSpinner delay={250} />;
  const blocks = blocksOn(q.data.blocks, day);
  const offDay = q.data.workHours.days.length > 0 && !q.data.workHours.days.includes(day);
  const notice = offDay ? `${q.data.className} doesn’t run on ${WEEK_DAYS[day]}s.` : null;
  if (!blocks.length) return <Empty title={notice ?? `No lessons on ${WEEK_DAYS[day]}.`} />;
  const items = blocks.map(classItem);
  return <Day day={day} look={look} phone={() => <DayCalendar items={items} day={day} notice={notice} focus={focus} work={null} />}
    grid={() => <DayGrid day={day} hours={[q.data]} work={q.data.workHours} offLabel="Outside class hours" notice={notice} focus={focus} items={items} />} />;
}

function ClassPicker({ value, loading, onChange }: { value: string | null; loading: boolean; onChange: (id: string) => void }) {
  const q = useQuery({ queryKey: TIMETABLE_CLASSES_KEY, queryFn: fetchTimetableClasses });
  const load = useFailedLoad(q);
  if (load.failed) return <ErrorState busy={load.retrying} onRetry={load.retry} />;
  if (!q.data || loading) return <LoadingSpinner delay={250} />;
  if (!q.data.length) return <Empty title="No class timetables yet." body="They show here once a timetable is published." />;
  const branches = new Set(q.data.map(c => c.branchName)).size > 1;
  return <Picker label="Class" value={value ?? ''} placeholder="Choose a class" onChange={onChange}
    options={q.data.map(c => ({ value: c.id, label: branches ? `${c.name} · ${c.branchName}` : c.name }))} />;
}

const myItem = (b: MyTimetableBlock, showBranch: boolean): GridItem => ({
  startMinute: b.startMinute, durationMinutes: b.durationMinutes, color: b.color, kind: b.kind === 'task' ? 'task' : 'lesson',
  label: [b.title, b.className].filter(Boolean).join(' · '),
  name: b.title, chip: b.className, where: showBranch ? b.branchName : null, icon: b.kind === 'task' ? taskIcon(b.icon) : undefined,
  // A task: the phone's soft lilac-grey block + its icon in its category's deepened colour (BR-TCAT-17); "Task" is said to
  // screen readers, not shown.
  title: <>{b.kind === 'task' && <><FontAwesomeIcon icon={taskIcon(b.icon)} aria-hidden style={{ fontSize: 12, color: categoryTone(b.color).fg, marginRight: 6 }} /><span style={SR_ONLY}>Task, </span></>}{b.title}</>,
  sub: [b.className, showBranch ? b.branchName : null].filter(Boolean).join(' · ') || null,
});

/** A personal task: the person icon leads the title; "Your task" / "Their task" is said to screen readers (BR-PTASK-13). */
const personalItem = (x: PersonalTask, whose: 'your' | 'their', work: WorkHours, onOpen?: (task: PersonalTask) => void): GridItem => ({
  startMinute: x.startMinute, durationMinutes: x.durationMinutes, color: '#7c3aed', kind: 'personal', label: x.title, name: x.title, sub: null,
  outside: outsideHours(x, work), onOpen: onOpen && (() => onOpen(x)), whose,
  title: <><FontAwesomeIcon icon={faUser} aria-hidden style={{ fontSize: 12, color: 'inherit', marginRight: 6 }} /><span style={SR_ONLY}>{whose === 'your' ? 'Your' : 'Their'} task, </span>{x.title}</>,
});

const classItem = (b: ClassTimetableBlock): GridItem => ({
  startMinute: b.startMinute, durationMinutes: b.durationMinutes, color: b.color, kind: 'lesson', label: b.subject, name: b.subject, title: b.subject,
  sub: teacherLine(b.teachers), beside: teacherLine(b.teachers), subMuted: !b.teachers.length,
});

const HOUR_PX = 64;
const GUTTER = 56;

/** One day as a time grid: hour lines down the side, each block at its time and as tall as it lasts. */
function DayGrid({ items, day, hours, work, offLabel, notice, focus }: {
  items: GridItem[]; day: number; hours: OpenHours[]; work: WorkHours;
  /** When to open at now — see useFocusNow. */
  focus: FocusNow;
  /** Names the grey time ("Not working") for screen readers only — the band itself has no visible label. */
  offLabel: string;
  /** Said above the grid when the whole day is off. */
  notice: string | null;
}) {
  const { from, to } = hourSpan(items, hours.map(schoolHours));
  const off = offHours(day, work, { from, to });
  const date = useNow();
  const now = { day: (date.getDay() + 6) % 7, minute: date.getHours() * 60 + date.getMinutes() };
  const y = (minute: number) => ((minute - from) / 60) * HOUR_PX;
  const hourMarks: number[] = [];
  for (let m = from; m <= to; m += 60) hourMarks.push(m);
  const showNow = now.day === day && now.minute >= from && now.minute <= to;
  const nowY = showNow ? y(now.minute) : null;
  const anchor = useFocusNow(focus, nowY);
  return (
    <div style={{ ...STAFF_CARD, overflow: undefined, padding: '16px 12px 16px 8px' }}>
      {notice && <div role="note" style={{ margin: '0 0 12px 16px', fontSize: 13, fontWeight: 700, color: C.strong }}>{notice}</div>}
      <div style={{ position: 'relative', height: y(to) }}>
        {/* Outside working hours — a plain light-grey band behind the hour lines and blocks, no visible label (user,
            2026-12-01); screen readers hear what it is and when */}
        {off.map(s => (
          <div key={s.from} style={{ position: 'absolute', top: y(s.from), height: y(s.to) - y(s.from), left: GUTTER, right: 0, background: OFF_HOURS, borderRadius: 12 }}>
            <span style={SR_ONLY}>{offLabel}, {timeRange(s.from, s.to - s.from)}</span>
          </div>
        ))}
        {hourMarks.map(m => (
          <div key={m} aria-hidden style={{ position: 'absolute', top: y(m), left: 0, right: 0, display: 'flex', alignItems: 'center', transform: 'translateY(-50%)' }}>
            {/* The label beside the now pill hides, so the two never overlap. */}
            <span style={{ width: GUTTER, paddingRight: 8, boxSizing: 'border-box', textAlign: 'right', fontSize: 12, fontWeight: 600, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', visibility: hidesUnderNowPill(y(m), nowY) ? 'hidden' : undefined }}>{clock(m)}</span>
            <span style={{ flex: 1, height: 1, background: C.hairline }} />
          </div>
        ))}
        {/* The now line crosses over the blocks — never hidden behind one — with the time in a pill in the gutter. */}
        {showNow && <div aria-hidden style={{ position: 'absolute', top: y(now.minute) - 1, left: GUTTER, right: 0, height: 2, background: C.accent, pointerEvents: 'none', zIndex: 2 }} />}
        {showNow && <div ref={anchor} aria-hidden style={{ position: 'absolute', top: y(now.minute), height: 0 }} />}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, position: 'absolute', top: 0, bottom: 0, left: GUTTER, right: 0, zIndex: 1 }}>
          {gridBlocks(items, y)}
        </ol>
        {/* The now marker: the pill (decorative) and, for screen readers, the time. */}
        {showNow && (
          <div style={{ position: 'absolute', top: y(now.minute), left: 0, zIndex: 3, pointerEvents: 'none' }}>
            <NowPill top={0} minute={now.minute} />
            <span style={SR_ONLY}>Now, {clockTime(now.minute)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** The grid's blocks, side by side where they overlap; a lesson you teach with someone you shadow says "With you". */
function gridBlocks(items: GridItem[], y: (minute: number) => number) {
  const lanes = sideBySide(items);
  return items.map((it, i) => {
    const { lane, lanes: of } = lanes[i];
    const short = it.durationMinutes < 45;
    // Under 30 min (a 15-min block is 16 px): one line, the name only — its time is one tap away (BR-PLAN-116).
    const tiny = it.durationMinutes < SHORT_BLOCK_MINUTES;
    const time = timeRange(it.startMinute, it.durationMinutes);
    const pad = tiny ? '1px 6px' : short ? '2px 8px' : '6px 10px 6px 12px';
    // "With you" leads the time line, as on the phone: in a half lane the end of the line is cut first (UI-CONVENTIONS §5).
    const together = it.withYou && <><FontAwesomeIcon icon={faUserGroup} aria-hidden style={{ fontSize: 11, color: C.text }} /> With you · </>;
    const mark = <ClashMark clashes={it.clashes} outside={it.outside} whose={it.whose ?? 'your'} />;
    // As on the phone: the class is a pill after the name; who teaches it (By class) stays text, after the time.
    const chip = it.chip && <ClassChip name={it.chip} color={it.color} />;
    const tail = it.beside ? <span style={{ fontStyle: it.subMuted ? 'italic' : 'normal' }}> · {it.beside}</span> : it.where && ` · ${it.where}`;
    const body = tiny ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <div style={{ flex: '0 1 auto', minWidth: it.withYou ? 28 : 0, fontSize: 11, fontWeight: 600, lineHeight: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
        {/* No time line here: "With you" sits on the name line, never cut (the name gives way). */}
        {it.withYou && (
          <span style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', fontSize: 12, fontWeight: 700, color: C.text }}>
            <FontAwesomeIcon icon={faUserGroup} aria-hidden style={{ fontSize: 11 }} />With you
          </span>
        )}
        <span style={{ flex: 1 }} />
        {mark}
      </div>
    ) : short ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: '20px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          <b style={{ fontWeight: 800 }}>{it.title}</b>{chip && <> {chip}</>}<span style={{ color: C.text }}>, {together}{time}{tail}</span>
        </div>
        {mark}
      </div>
    ) : (
      <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div style={{ flex: '0 1 auto', minWidth: 0, fontSize: 14, fontWeight: 800, lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
          {chip}
          <span style={{ flex: 1 }} />
          {mark}
        </div>
        <div style={{ marginTop: 2, fontSize: 13, fontWeight: 500, color: C.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {together}{time}{tail}
        </div>
      </>
    );
    // A short school block is a button (school blocks are otherwise inert); a personal task opens its sheet as ever.
    const shortButton = tiny && !it.onOpen;
    const spoken = `${it.label}, ${time.replace('–', ' to ')}${it.withYou ? ', with you' : ''}`;
    return (
      <li key={i} style={{
        position: 'absolute', top: y(it.startMinute) + 1, height: Math.max(y(it.startMinute + it.durationMinutes) - y(it.startMinute) - 2, 12),
        left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)`,
        boxSizing: 'border-box', padding: it.onOpen || shortButton ? 0 : pad, overflow: 'hidden',
        // A school task (a break) is the phone's soft lilac-grey with its name in ink, its category's colour on the bar.
        ...(it.kind === 'personal' ? PERSONAL_BLOCK
          : it.kind === 'task' ? { background: DAY_C.taskFill, borderLeft: `4px solid ${it.color}` }
          : { background: blockFill(it.color, false), borderLeft: `4px solid ${it.color}` }),
        borderRadius: BLOCK_RADIUS, color: it.kind === 'task' ? C.text : C.strong,
      }}>
        {shortButton
          ? <ShortBlockButton spoken={spoken} name={it.title} time={time} where={it.kind === 'task' ? 'Task' : it.sub} padding={pad}>{body}</ShortBlockButton>
          : <Tappable onOpen={it.onOpen} padding={pad}>{body}</Tappable>}
      </li>
    );
  });
}

/** "3:07 PM". */
const clockTime = (minute: number) => {
  const h = Math.floor(minute / 60);
  return `${h % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/**
 * Whose timetable — a small pill dropdown beside the title. `plain` (a phone): a white pill with no edge, on the violet
 * wash (user's mock-up, 2026-12-27). The colleagues you shadow (ADR 0079) are a "Shadowing" group under the views, only
 * when there are any — never a dropdown inside the dropdown (at most 3). The pill hugs the chosen name (UI-CONVENTIONS §4
 * "A select that must hug the chosen text"): the name as text, the chevron 8 after it, and the real select laid invisibly
 * over the pill — native, so the phone's own picker opens (never a sheet). `busy`: the people are still loading with one
 * in the address — "Shadowing", grey, with no press give, until the name comes; the select still works, so Mine can always
 * be picked (offline the read waits). Pressed, the pill gives (`kc-press`) and deepens its tint at once. It shows the
 * select's keyboard focus (`kc-select-pill`).
 */
/** One dropdown for whose timetable: Mine, By class, then each group's people. The pill shows the name alone. */
function WhoseSelect({ options, groups, value, onChange, plain, busy }: {
  options: Choice[]; groups: ChoiceGroup[]; value: string; onChange: (v: string) => void; plain: boolean; busy: boolean;
}) {
  const option = (o: Choice) => <option key={o.value} value={o.value}>{o.label}</option>;
  const chosen = [...options, ...groups.flatMap(g => g.choices)].find(o => o.value === value)?.label ?? '';
  const ink = busy ? C.muted : C.accentText;
  return (
    <span className={busy ? 'kc-select-pill' : 'kc-select-pill kc-press kc-whose-pill'} style={{
      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, minHeight: 44, padding: '0 16px', boxSizing: 'border-box',
      border: 'none', borderRadius: STAFF_RADIUS.pill, background: C.card, color: ink, fontSize: 15, fontWeight: busy ? 600 : 800,
    }}>
      <span style={{ maxWidth: plain ? 200 : 260, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{chosen}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ flex: 'none', fontSize: 11 }} />
      {/* fontSize 16: iOS zooms into a focused field under 16 px. */}
      <select aria-label="Whose timetable" aria-busy={busy || undefined} value={value} onChange={e => onChange(e.target.value)} className="in-frame kc-whose-select"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none', fontSize: 16, cursor: 'pointer' }}>
        {options.map(option)}
        {groups.map(g => g.choices.length > 0 && <optgroup key={g.label} label={g.label}>{g.choices.map(option)}</optgroup>)}
      </select>
    </span>
  );
}

/** Mon–Fri in a white capsule; the chosen day is a solid violet pebble. Today's dot shows on it too (white). */
function DayStrip({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  const now = useNow();
  const today = (now.getDay() + 6) % 7;
  return (
    <div role="tablist" aria-label="Day" style={{ display: 'flex', padding: 4, borderRadius: STAFF_RADIUS.pill, background: C.card }}>
      {WEEK_DAYS.map((d, i) => {
        const on = i === value;
        return (
          <button key={d} type="button" role="tab" aria-selected={on} aria-label={i === today ? `${d}, today` : d} aria-current={i === today ? 'date' : undefined} onClick={() => onChange(i)} className="kc-press"
            style={{ flex: 1, minWidth: 0, minHeight: 44, padding: 0, border: 'none', borderRadius: STAFF_RADIUS.pill, background: on ? C.accent : 'transparent', color: on ? '#fff' : C.muted,
              fontSize: 15, fontWeight: on ? 800 : 600, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
              transition: 'background-color 150ms ease-out, color 150ms ease-out' }}>
            <span>{d.slice(0, 3)}</span>
            {/* Today is always findable — white on the chosen pebble. */}
            <span aria-hidden style={{ width: 4, height: 4, borderRadius: '50%', background: i === today ? (on ? '#fff' : C.accent) : 'transparent' }} />
          </button>
        );
      })}
    </div>
  );
}

function Picker({ label, value, options, onChange, placeholder }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 700, color: C.strong }}>
      {label}
      <select value={value} onChange={e => onChange(e.target.value)}
        style={{ minHeight: 44, padding: '0 12px', fontSize: 16, border: `1px solid ${C.field}`, borderRadius: 12, background: '#fff', color: C.strong, fontFamily: 'inherit' }}>
        {placeholder && !value && <option value="" disabled>{placeholder}</option>}
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** The shared state card: white, a round icon, the title, an optional line under it, then the action. */
/** Nothing to show; your own empty day offers Add task as an outline pill. */
function Empty({ title, body, action }: { title: string; body?: string; action?: { label: string; onClick: () => void } }) {
  return (
    <StaffStateCard icon={faCalendarXmark} title={title} body={body}>
      {action && <StaffStatePill variant="outline" icon={faPlus} onClick={action.onClick}>{action.label}</StaffStatePill>}
    </StaffStateCard>
  );
}

/**
 * A block you can open looks pressable (UI-CONVENTIONS §2): a violet wash on hover, a touch darker when pressed, and a
 * focus ring drawn inside — the block clips anything outside it. !important: they beat the inline styles and the
 * app-wide ring (main.tsx), which sits outside. Press feedback is the shared kit's (main.tsx: kc-press, kc-press-row); the
 * whose pill adds its deeper tint, and its select no tap delay.
 */
const PTASK_CSS = `@media (hover: hover){.kc-ptask:hover{background:${STAFF.lilacSoft}!important}.kc-addtask:hover{background:${STAFF.violetText}!important}.kc-plan-text:hover{background:${STAFF.lilac}!important}}.kc-ptask:focus-visible{outline:2px solid ${STAFF.violet}!important;outline-offset:-2px!important;border-radius:${STAFF_RADIUS.block}px}.kc-shortblock:focus-visible{outline:2px solid ${STAFF.violet}!important;outline-offset:-2px!important;border-radius:${STAFF_RADIUS.block}px}.kc-whose-select{-webkit-tap-highlight-color:transparent;touch-action:manipulation}.kc-whose-pill:active{background:${STAFF.lilac}!important}`;

/** A personal task opens when tapped: the whole block is the button (its padding moves inside). Other blocks are inert. */
function Tappable({ onOpen, padding, children }: { onOpen?: () => void; padding: string; children: React.ReactNode }) {
  if (!onOpen) return <>{children}</>;
  return (
    <button type="button" onClick={onOpen} className="kc-ptask kc-press-row" style={{ display: 'block', width: '100%', height: '100%', boxSizing: 'border-box', padding, border: 'none', background: 'none',
      textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer' }}>
      {children}
    </button>
  );
}

/** Personal tasks didn't load while the timetable did: the day still shows, with this line above it. */
function TasksFailed({ whose, busy, onRetry }: { whose: 'your' | 'their'; busy: boolean; onRetry: () => void }) {
  return <LoadFailed what={`${whose} tasks`} busy={busy} onRetry={onRetry} />;
}

/**
 * Something beside the timetable didn't load (tasks, who you shadow): the day still shows, with this white capsule 12 above
 * it. `busy`: a retry is under way — "Trying again…", the button kept focusable but doing nothing.
 */
function LoadFailed({ what, busy, onRetry }: { what: string; busy: boolean; onRetry: () => void }) {
  return (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: -4, padding: 8, borderRadius: STAFF_RADIUS.pill, background: C.card, fontSize: 13, fontWeight: 600, color: C.text }}>
      <span aria-hidden style={{ ...CIRCLE(28), background: STAFF.errorBg, color: STAFF.errorText, fontSize: 12 }}><FontAwesomeIcon icon={faTriangleExclamation} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>Couldn’t load {what}.</span>
      <button type="button" aria-disabled={busy || undefined} onClick={busy ? undefined : onRetry} className="kc-press-text"
        style={{ flex: 'none', minHeight: 44, margin: '-8px 0', padding: '0 8px', border: 'none', background: 'none', color: busy ? C.muted : C.accentText, fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: busy ? 'default' : 'pointer' }}>
        {busy ? 'Trying again…' : 'Retry'}
      </button>
    </div>
  );
}

/** The timetable itself didn't load. `busy`: as LoadFailed's — "Trying again…", focusable but doing nothing. */
function ErrorState({ busy, onRetry }: { busy: boolean; onRetry: () => void }) {
  return <StaffStateCard tone="error" title="Couldn’t load the timetable." action={{ label: 'Retry', onClick: onRetry, busy }} />;
}
