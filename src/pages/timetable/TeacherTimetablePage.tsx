import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarXmark } from '@fortawesome/free-solid-svg-icons';
import {
  TIMETABLE_CLASSES_KEY, classTimetableKey, fetchClassTimetable, fetchStaffTimetable, fetchTimetableClasses, fetchTimetableTeam,
  staffTimetableKey, timetableTeamKey, type ClassTimetableBlock, type MyTimetableBlock,
} from '../../api/staffTimetable.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { taskIcon } from '../planner/taskIcons.js';
import { WEEK_DAYS, blocksOn, openingDay, teacherLine, timeRange } from './timetableView.js';

// Staff app → Timetable (from Home): the branch's PUBLISHED timetable, read-only.
//  • Mine — only your own lessons and tasks (every branch you work at).
//  • By class — pick a class: its lessons and who teaches them.
//  • My team — shown only to someone with people below them in the reporting
//    line: pick a team member to see theirs.
// The view, class and person are in the address, so Back returns to them.

const C = {
  bg: '#f8fafc', card: '#ffffff', border: '#eceef2', strong: '#334155', text: '#475569', muted: '#64748b',
  accent: '#7c3aed', accentSoft: '#f5f3ff', red: '#b91c1c',
};
type View = 'mine' | 'class' | 'team';

export default function TeacherTimetablePage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState(() => openingDay());
  const team = useQuery({ queryKey: timetableTeamKey(id), queryFn: () => fetchTimetableTeam(id), enabled: !!id });
  const hasTeam = (team.data?.length ?? 0) > 0;
  const asked = params.get('view') as View | null;
  const view: View = asked === 'class' || (asked === 'team' && hasTeam) ? asked : 'mine';
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
  };

  const views: { key: View; label: string }[] = [{ key: 'mine', label: 'Mine' }, { key: 'class', label: 'By class' }, ...(hasTeam ? [{ key: 'team' as View, label: 'My team' }] : [])];
  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: 40,
      minHeight: '100vh', fontFamily: '"Nunito", "Segoe UI", Roboto, Arial, sans-serif', color: C.text, background: C.bg,
    }}>
      <div style={{ maxWidth: isMobile ? 640 : 560, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ margin: 0, paddingLeft: 4, fontSize: isMobile ? 30 : 24, fontWeight: 800, color: C.strong, letterSpacing: '-0.02em' }}>Timetable</h1>
        <Segmented<View> label="Whose timetable" options={views} value={view} onChange={v => set({ view: v === 'mine' ? null : v })} />
        {view === 'class' && <ClassPicker value={params.get('class')} onChange={c => set({ class: c })} />}
        {view === 'team' && (
          <Picker label="Team member" value={params.get('who') ?? team.data?.[0]?.id ?? ''} onChange={w => set({ who: w })}
            options={(team.data ?? []).map(p => ({ value: p.id, label: p.name }))} />
        )}
        <Segmented<number> label="Day" options={WEEK_DAYS.map((d, i) => ({ key: i, label: d.slice(0, 3) }))} value={day} onChange={setDay} />
        {view === 'mine' && <PersonDay teacherId={id} day={day} whose="your" />}
        {view === 'team' && hasTeam && <PersonDay teacherId={params.get('who') ?? team.data![0].id} day={day} whose="their" />}
        {view === 'class' && <ClassDay classId={params.get('class')} day={day} />}
      </div>
    </div>
  );
}

/** One person's day (yours, or a team member's). */
function PersonDay({ teacherId, day, whose }: { teacherId: string; day: number; whose: 'your' | 'their' }) {
  const q = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), enabled: !!teacherId });
  if (q.isPending) return <LoadingSpinner />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data.branches.length) return <Empty title="No timetable published yet." body={`${whose === 'your' ? 'Your' : 'Their'} lessons show here once the timetable is published.`} />;
  const blocks = blocksOn(q.data.blocks, day);
  if (!blocks.length) return <Empty title={`Nothing planned on ${WEEK_DAYS[day]}.`} />;
  const manyBranches = new Set(q.data.blocks.map(b => b.branchName)).size > 1;
  return <List>{blocks.map((b, i) => <MyRow key={i} b={b} showBranch={manyBranches} />)}</List>;
}

/** One class's day. */
function ClassDay({ classId, day }: { classId: string | null; day: number }) {
  const q = useQuery({ queryKey: classTimetableKey(classId ?? ''), queryFn: () => fetchClassTimetable(classId!), enabled: !!classId });
  if (!classId) return <Empty title="Pick a class." body="Its lessons and who teaches them show here." />;
  if (q.isPending) return <LoadingSpinner />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  const blocks = blocksOn(q.data.blocks, day);
  if (!blocks.length) return <Empty title={`No lessons on ${WEEK_DAYS[day]}.`} />;
  return <List>{blocks.map((b, i) => <ClassRow key={i} b={b} />)}</List>;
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

function MyRow({ b, showBranch }: { b: MyTimetableBlock; showBranch: boolean }) {
  const where = [b.className, showBranch ? b.branchName : null].filter(Boolean).join(' · ');
  return (
    <Row color={b.color} time={timeRange(b.startMinute, b.durationMinutes)}
      title={<>{b.kind === 'task' && <FontAwesomeIcon icon={taskIcon(b.icon)} style={{ fontSize: 13, color: b.color, marginRight: 6 }} />}{b.title}</>}
      sub={where || (b.kind === 'task' ? 'Task' : null)} />
  );
}

function ClassRow({ b }: { b: ClassTimetableBlock }) {
  return <Row color={b.color} time={timeRange(b.startMinute, b.durationMinutes)} title={b.subject} sub={teacherLine(b.teachers)} subMuted={!b.teachers.length} />;
}

function Row({ color, time, title, sub, subMuted }: { color: string; time: string; title: React.ReactNode; sub: string | null; subMuted?: boolean }) {
  return (
    <li style={{ display: 'flex', gap: 12, padding: '12px 16px', alignItems: 'stretch' }}>
      <span aria-hidden style={{ width: 4, borderRadius: 2, background: color, flexShrink: 0 }} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{time}</div>
        <div style={{ fontSize: 17, fontWeight: 800, color: C.strong, marginTop: 2 }}>{title}</div>
        {sub && <div style={{ fontSize: 14, color: C.muted, marginTop: 2, fontStyle: subMuted ? 'italic' : 'normal' }}>{sub}</div>}
      </div>
    </li>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul style={{ listStyle: 'none', margin: 0, padding: '4px 0', background: C.card, border: `1px solid ${C.border}`, borderRadius: 16 }}>{children}</ul>;
}

/** A segmented control — one of a few equal choices (iOS). */
function Segmented<T extends string | number>({ label, options, value, onChange }: { label: string; options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" aria-label={label} style={{ display: 'flex', gap: 2, padding: 2, background: '#eef0f4', borderRadius: 12 }}>
      {options.map(o => {
        const on = o.key === value;
        return (
          <button key={String(o.key)} type="button" role="tab" aria-selected={on} onClick={() => onChange(o.key)}
            style={{ flex: 1, minHeight: 44, border: 'none', borderRadius: 10, background: on ? '#fff' : 'transparent', boxShadow: on ? '0 1px 3px rgba(15,23,42,0.12)' : 'none',
              fontSize: 15, fontWeight: on ? 800 : 600, color: on ? C.accent : C.text, fontFamily: 'inherit', cursor: 'pointer' }}>
            {o.label}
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
