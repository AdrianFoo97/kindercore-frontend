import { useEffect, useRef, useState } from 'react';
import { useNow } from './useNow.js';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarXmark, faChevronDown } from '@fortawesome/free-solid-svg-icons';
import {
  TIMETABLE_CLASSES_KEY, classTimetableKey, fetchClassTimetable, fetchStaffTimetable, fetchTimetableClasses, fetchTimetableTeam,
  staffTimetableKey, timetableTeamKey, type ClassTimetableBlock, type MyTimetableBlock, type OpenHours, type WorkHours,
} from '../../api/staffTimetable.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { taskIcon } from '../planner/taskIcons.js';
import { blockFill } from '../../utils/blockFill.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { clock } from '../planner/timeline.js';
import { WEEK_DAYS, blocksOn, dayFromParam, hourSpan, offHours, schoolHours, sideBySide, teacherLine, timeRange } from './timetableView.js';

// Staff app → Timetable (a tab): the branch's PUBLISHED timetable, read-only.
//  • Mine — only your own lessons and tasks (every branch you work at).
//  • By class — pick a class: its lessons and who teaches them.
//  • My team — shown only to someone with people below them in the reporting
//    line: pick a team member to see theirs.
// The view, class, person and day are in the address, so Back returns to them.

const C = {
  bg: '#f8fafc', card: '#ffffff', border: '#eceef2', strong: '#334155', text: '#475569', muted: '#64748b',
  accent: '#7c3aed', accentSoft: '#f5f3ff', red: '#b91c1c',
};
type View = 'mine' | 'class' | 'team';

export default function TeacherTimetablePage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const [params, setParams] = useSearchParams();
  const team = useQuery({ queryKey: timetableTeamKey(id), queryFn: () => fetchTimetableTeam(id), enabled: !!id });
  const hasTeam = (team.data?.length ?? 0) > 0;
  const asked = params.get('view') as View | null;
  const view: View = asked === 'class' || (asked === 'team' && hasTeam) ? asked : 'mine';
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
  };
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

  const views: { key: View; label: string }[] = [{ key: 'mine', label: 'Mine' }, { key: 'class', label: 'By class' }, ...(hasTeam ? [{ key: 'team' as View, label: 'My team' }] : [])];
  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: 40,
      minHeight: '100vh', fontFamily: '"Nunito", "Segoe UI", Roboto, Arial, sans-serif', color: C.text, background: C.bg,
    }}>
      <div style={{ maxWidth: isMobile ? 640 : 560, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1 style={{ flex: 1, margin: 0, paddingLeft: 4, fontSize: isMobile ? 30 : 24, fontWeight: 800, color: C.strong, letterSpacing: '-0.02em' }}>Timetable</h1>
          <WhoseSelect options={views} value={view} onChange={v => set({ view: v === 'mine' ? null : v })} />
        </div>
        {view === 'class' && <ClassPicker value={params.get('class')} onChange={c => set({ class: c })} />}
        {view === 'team' && (
          <Picker label="Team member" value={params.get('who') ?? team.data?.[0]?.id ?? ''} onChange={w => set({ who: w })}
            options={(team.data ?? []).map(p => ({ value: p.id, label: p.name }))} />
        )}
        <DayStrip value={day} onChange={d => set({ day: String(d) })} />
        {view === 'mine' && <PersonDay teacherId={id} day={day} whose="your" focus={focus} />}
        {view === 'team' && hasTeam && <PersonDay teacherId={params.get('who') ?? team.data![0].id} day={day} whose="their" focus={focus} />}
        {view === 'class' && <ClassDay classId={params.get('class')} day={day} focus={focus} />}
      </div>
    </div>
  );
}

/** One person's day (yours, or a team member's). */
function PersonDay({ teacherId, day, whose, focus }: { teacherId: string; day: number; whose: 'your' | 'their'; focus: FocusNow }) {
  const q = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), enabled: !!teacherId });
  if (q.isPending) return <LoadingSpinner />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data.branches.length) return <Empty title="No timetable published yet." body={`${whose === 'your' ? 'Your' : 'Their'} lessons show here once the timetable is published.`} />;
  const blocks = blocksOn(q.data.blocks, day);
  const offDay = q.data.workHours.days.length > 0 && !q.data.workHours.days.includes(day);
  const notice = offDay ? `${whose === 'your' ? 'You don’t' : 'They don’t'} work on ${WEEK_DAYS[day]}s.` : null;
  if (!blocks.length) return <Empty title={notice ?? `Nothing planned on ${WEEK_DAYS[day]}.`} />;
  const manyBranches = new Set(q.data.blocks.map(b => b.branchName)).size > 1;
  return <DayGrid day={day} hours={q.data.branches} work={q.data.workHours} offLabel="Not working" notice={notice} focus={focus} items={blocks.map(b => myItem(b, manyBranches))} />;
}

/** One class's day. */
function ClassDay({ classId, day, focus }: { classId: string | null; day: number; focus: FocusNow }) {
  const q = useQuery({ queryKey: classTimetableKey(classId ?? ''), queryFn: () => fetchClassTimetable(classId!), enabled: !!classId });
  if (!classId) return <Empty title="Pick a class." body="Its lessons and who teaches them show here." />;
  if (q.isPending) return <LoadingSpinner />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  const blocks = blocksOn(q.data.blocks, day);
  const offDay = q.data.workHours.days.length > 0 && !q.data.workHours.days.includes(day);
  const notice = offDay ? `${q.data.className} doesn’t run on ${WEEK_DAYS[day]}s.` : null;
  if (!blocks.length) return <Empty title={notice ?? `No lessons on ${WEEK_DAYS[day]}.`} />;
  return <DayGrid day={day} hours={[q.data]} work={q.data.workHours} offLabel="Outside class hours" notice={notice} focus={focus} items={blocks.map(classItem)} />;
}

function ClassPicker({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  const q = useQuery({ queryKey: TIMETABLE_CLASSES_KEY, queryFn: fetchTimetableClasses });
  if (q.isPending) return <LoadingSpinner />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data.length) return <Empty title="No class timetables yet." body="They show here once a timetable is published." />;
  const branches = new Set(q.data.map(c => c.branchName)).size > 1;
  return <Picker label="Class" value={value ?? ''} placeholder="Choose a class" onChange={onChange}
    options={q.data.map(c => ({ value: c.id, label: branches ? `${c.name} · ${c.branchName}` : c.name }))} />;
}

type GridItem = { startMinute: number; durationMinutes: number; color: string; title: React.ReactNode; sub: string | null; subMuted?: boolean; isTask?: boolean };

const myItem = (b: MyTimetableBlock, showBranch: boolean): GridItem => ({
  startMinute: b.startMinute, durationMinutes: b.durationMinutes, color: b.color, isTask: b.kind === 'task',
  // A task: striped block (blockFill) + its icon in the text colour; "Task" is said to screen readers, not shown.
  title: <>{b.kind === 'task' && <><FontAwesomeIcon icon={taskIcon(b.icon)} aria-hidden style={{ fontSize: 12, color: 'inherit', marginRight: 6 }} /><span style={SR_ONLY}>Task, </span></>}{b.title}</>,
  sub: [b.className, showBranch ? b.branchName : null].filter(Boolean).join(' · ') || null,
});

const classItem = (b: ClassTimetableBlock): GridItem => ({
  startMinute: b.startMinute, durationMinutes: b.durationMinutes, color: b.color, title: b.subject, sub: teacherLine(b.teachers), subMuted: !b.teachers.length,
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
  const lanes = sideBySide(items);
  const date = useNow();
  const now = { day: (date.getDay() + 6) % 7, minute: date.getHours() * 60 + date.getMinutes() };
  const y = (minute: number) => ((minute - from) / 60) * HOUR_PX;
  const hourMarks: number[] = [];
  for (let m = from; m <= to; m += 60) hourMarks.push(m);
  const showNow = now.day === day && now.minute >= from && now.minute <= to;
  const anchor = useFocusNow(focus, showNow ? y(now.minute) : null);
  return (
    <div style={{ padding: '16px 12px 16px 0', background: C.card, border: `1px solid ${C.border}`, borderRadius: 16 }}>
      {notice && <div role="note" style={{ margin: '0 0 12px 16px', fontSize: 13, fontWeight: 700, color: C.strong }}>{notice}</div>}
      <div style={{ position: 'relative', height: y(to) }}>
        {/* Outside working hours — a plain light-grey band behind the hour lines and blocks, no visible label (user,
            2026-12-01); screen readers hear what it is and when */}
        {off.map(s => (
          <div key={s.from} style={{ position: 'absolute', top: y(s.from), height: y(s.to) - y(s.from), left: GUTTER, right: 0, background: '#f1f5f9' }}>
            <span style={SR_ONLY}>{offLabel}, {timeRange(s.from, s.to - s.from)}</span>
          </div>
        ))}
        {hourMarks.map(m => (
          <div key={m} aria-hidden style={{ position: 'absolute', top: y(m), left: 0, right: 0, display: 'flex', alignItems: 'center', transform: 'translateY(-50%)' }}>
            <span style={{ width: GUTTER, paddingRight: 8, textAlign: 'right', fontSize: 12, fontWeight: 600, color: C.muted, whiteSpace: 'nowrap' }}>{clock(m)}</span>
            <span style={{ flex: 1, height: 1, background: C.border }} />
          </div>
        ))}
        {/* The now line crosses over the blocks, with its dot (as Apple Calendar) — never hidden behind one. */}
        {showNow && <div aria-hidden style={{ position: 'absolute', top: y(now.minute) - 1, left: GUTTER, right: 0, height: 2, background: C.accent, pointerEvents: 'none', zIndex: 2 }} />}
        {anchor}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, position: 'absolute', top: 0, bottom: 0, left: GUTTER, right: 0, zIndex: 1 }}>
          {items.map((it, i) => {
            const { lane, lanes: of } = lanes[i];
            const short = it.durationMinutes < 45;
            const tiny = it.durationMinutes < 20; // e.g. 15 min: one small line, never taller than its time
            const time = timeRange(it.startMinute, it.durationMinutes);
            return (
              <li key={i} style={{
                position: 'absolute', top: y(it.startMinute) + 1, height: Math.max(y(it.startMinute + it.durationMinutes) - y(it.startMinute) - 2, 12),
                left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)`,
                boxSizing: 'border-box', padding: tiny ? '0 8px' : short ? '2px 8px' : '6px 8px', overflow: 'hidden',
                background: blockFill(it.color, !!it.isTask), borderLeft: `4px solid ${it.color}`, borderRadius: 8, color: C.strong,
              }}>
                {short ? (
                  <div style={{ fontSize: tiny ? 12 : 13, lineHeight: tiny ? '14px' : '20px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <b style={{ fontWeight: 800 }}>{it.title}</b><span style={{ color: C.text }}>, {time}{it.sub ? ` · ${it.sub}` : ''}</span>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: 14, fontWeight: 800, lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
                    <div style={{ marginTop: 2, fontSize: 13, color: C.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {time}{it.sub && <span style={{ fontStyle: it.subMuted ? 'italic' : 'normal' }}> · {it.sub}</span>}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ol>
        {showNow && (
          <div style={{ position: 'absolute', top: y(now.minute) - 5, left: GUTTER - 5, width: 10, height: 10, borderRadius: '50%', background: C.accent, zIndex: 2, pointerEvents: 'none' }}>
            <span style={SR_ONLY}>Now, {clockTime(now.minute)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * `key`: this opening / tab tap; `done`: the key already used; `scrolledOnce`: the page has scrolled before (later ones are
 * smooth) — both held by the page, so a grid rebuilt for another view doesn't forget; `active`: still showing what was
 * tapped into.
 */
type FocusNow = { key: string; done: React.MutableRefObject<string | null>; scrolledOnce: React.MutableRefObject<boolean>; active: boolean };

/**
 * Opens today's grid with the now line in the middle of the screen (user, 2026-12-01: "it should be at the center") —
 * or, late in the day with little timetable left below it, scrolled to the end of the timetable (user: no empty space):
 * once per opening of the page or tap of the tab (`focus.key`; `focus.done` is held by the page, so changing the view,
 * class, person or day never scrolls), and only when now is inside the grid's hours (`top` = the now line, else null). Runs after the layout has reset the scroll for a new page (a frame
 * later), so it isn't undone. Instant on first opening, smooth after (instant under reduced motion). Returns the
 * invisible anchor to put in the grid — scrollIntoView finds the layout's scroll box; never window.scrollTo.
 */
function useFocusNow({ key, done, scrolledOnce, active }: FocusNow, top: number | null) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (done.current === key) return;
    if (!active) { done.current = key; return; } // the view, class, person or day changed since the tap — never scroll
    // Now outside the grid's hours: nothing to show — and this opening is used up, so it never scrolls later on its own.
    if (top === null) { done.current = key; return; }
    // The tap counts as used only once the scroll has happened — a re-run in between (e.g. the minute ticks) tries again.
    const frame = requestAnimationFrame(() => {
      if (done.current === key || !ref.current) return;
      done.current = key;
      const smooth = scrolledOnce.current && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      scrolledOnce.current = true;
      ref.current.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    });
    return () => cancelAnimationFrame(frame);
  }, [key, top, done, scrolledOnce, active]);
  return top === null ? null : <div ref={ref} aria-hidden style={{ position: 'absolute', top, height: 0 }} />;
}

/** "3:07 PM". */
const clockTime = (minute: number) => {
  const h = Math.floor(minute / 60);
  return `${h % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/** Whose timetable — a small pill dropdown beside the title. */
function WhoseSelect({ options, value, onChange }: { options: { key: View; label: string }[]; value: View; onChange: (v: View) => void }) {
  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <select aria-label="Whose timetable" value={value} onChange={e => onChange(e.target.value as View)}
        style={{ appearance: 'none', minHeight: 44, padding: '0 34px 0 16px', border: `1px solid ${C.border}`, borderRadius: 999, background: C.accentSoft,
          color: C.accent, fontSize: 15, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>
        {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ position: 'absolute', right: 14, fontSize: 11, color: C.accent, pointerEvents: 'none' }} />
    </span>
  );
}

/** Mon–Fri as a light row; the chosen day is a filled pill. */
function DayStrip({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  const now = useNow();
  const today = (now.getDay() + 6) % 7;
  return (
    <div role="tablist" aria-label="Day" style={{ display: 'flex', gap: 4 }}>
      {WEEK_DAYS.map((d, i) => {
        const on = i === value;
        return (
          <button key={d} type="button" role="tab" aria-selected={on} aria-label={i === today ? `${d}, today` : d} aria-current={i === today ? 'date' : undefined} onClick={() => onChange(i)}
            style={{ flex: 1, minHeight: 44, padding: 0, border: 'none', background: 'none', fontFamily: 'inherit', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <span style={{ padding: '6px 12px', borderRadius: 999, background: on ? C.accent : 'transparent', color: on ? '#fff' : C.text, fontSize: 15, fontWeight: on ? 800 : 600 }}>
              {d.slice(0, 3)}
            </span>
            {/* Today is always findable */}
            <span aria-hidden style={{ width: 4, height: 4, borderRadius: '50%', background: i === today && !on ? C.accent : 'transparent' }} />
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
        style={{ minHeight: 44, padding: '0 12px', fontSize: 16, border: `1px solid ${C.border}`, borderRadius: 12, background: '#fff', color: C.strong, fontFamily: 'inherit' }}>
        {placeholder && !value && <option value="" disabled>{placeholder}</option>}
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <div style={{ padding: '32px 16px', textAlign: 'center', background: C.card, border: `1px solid ${C.border}`, borderRadius: 16 }}>
      <FontAwesomeIcon icon={faCalendarXmark} style={{ fontSize: 24, color: C.muted }} />
      <div style={{ marginTop: 8, fontSize: 16, fontWeight: 800, color: C.strong }}>{title}</div>
      {body && <div style={{ marginTop: 4, fontSize: 14, color: C.muted }}>{body}</div>}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" style={{ padding: 16, textAlign: 'center', background: C.card, border: `1px solid ${C.border}`, borderRadius: 16, color: C.red, fontSize: 14 }}>
      Couldn’t load the timetable.{' '}
      <button type="button" onClick={onRetry} style={{ minHeight: 44, padding: '0 12px', border: 'none', background: 'none', color: C.accent, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
    </div>
  );
}
