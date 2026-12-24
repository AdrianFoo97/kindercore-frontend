import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import Segmented from './Segmented.js';
import { checkSubjectPeriod } from '../../api/planner.js';
import type { Classroom, PlannerSubject } from '../../types/index.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { timeChoicesWith } from '../../utils/timeChoices.js';
import { clock } from './timeline.js';
import { classesWithoutRoom, outsideNotice, periodChanged, periodProblem, pickOnly, type SubjectPeriod } from './subjectPeriod.js';

// A subject's "Allowed times" (FB-135; ADR 0058; UI-CONVENTIONS § "A subject's allowed times") — the one copy for both
// subject forms: Settings → Timetable → Subjects and the Planner's Details → Subjects. "Any time" · "Only between",
// then the two times; under them the problem (red, Save off — the form reads `periodProblem`) and the classes with no
// room then (amber, a must-know caveat; it still saves). Before Save, `useOutsideCount` + `OutsideNotice`: how many
// planned lessons the new window puts outside it (BR-PLAN-121 (1)), and the primary reads "Save anyway".

const DESKTOP_H = 36;
const labelLook: React.CSSProperties = { display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600, color: '#334155' };

export default function SubjectPeriodFields({ value, onChange, lessonMinutes, subjectName, branchClasses, subjectClasses, labelStyle = labelLook, fill }: {
  value: SubjectPeriod; onChange: (p: SubjectPeriod) => void;
  /** The lesson length as the form has it now (null = not set → 60 min). */
  lessonMinutes: number | null;
  subjectName: string;
  /** The branch's classes — "Only between" starts at their earliest start and latest end. */
  branchClasses: Pick<Classroom, 'startMinute' | 'endMinute'>[];
  /** The subject's classes (with lessons a week) — named when they have no room then. */
  subjectClasses: Pick<Classroom, 'id' | 'name' | 'startMinute' | 'endMinute'>[];
  /** The form's own label look (Settings' is smaller). */
  labelStyle?: React.CSSProperties;
  /** In a column of its own (the Planner's two-column pop-up): both lines fill the column, edge to edge. */
  fill?: boolean;
}) {
  const { isMobile } = useIsMobile();
  const H = isMobile ? 44 : DESKTOP_H;
  const problemId = useId();
  const problem = periodProblem(value, lessonMinutes);
  const noRoom = classesWithoutRoom(value, lessonMinutes, subjectName, subjectClasses);
  const select: React.CSSProperties = {
    height: H, padding: '0 8px', fontSize: 13, border: `1px solid ${problem ? '#b91c1c' : '#e2e8f0'}`, borderRadius: 6, background: '#fff',
    color: '#0f172a', fontFamily: 'inherit', boxSizing: 'border-box', ...(isMobile || fill ? { flex: 1, minWidth: 0 } : { minWidth: 112 }),
  };
  const time = (which: 'start' | 'end', label: string) => (
    <select aria-label={label} value={value[which] ?? ''} aria-invalid={problem ? true : undefined} aria-describedby={problem ? problemId : undefined}
      onChange={e => onChange({ ...value, [which]: e.target.value === '' ? null : Number(e.target.value) })} style={select}>
      {value[which] == null && <option value="">Not set</option>}
      {timeChoicesWith(value[which]).map(m => <option key={m} value={m}>{clock(m)}</option>)}
    </select>
  );
  return (
    <div>
      <span style={labelStyle}>Allowed times</span>
      <Segmented label="Allowed times" fit={!isMobile && !fill} height={isMobile ? 44 : undefined}
        options={[{ key: 'any', text: 'Any time' }, { key: 'only', text: 'Only between' }]}
        isOn={k => (k === 'only') === value.only} onPick={k => { if ((k === 'only') !== value.only) onChange(pickOnly(k === 'only', branchClasses)); }} />
      {value.only && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          {time('start', 'Allowed from')}
          <span style={{ fontSize: 13, color: '#64748b' }}>and</span>
          {time('end', 'Allowed until')}
        </div>
      )}
      {problem && <div id={problemId} role="alert" style={{ marginTop: 6, fontSize: 12, color: '#b91c1c' }}>{problem}</div>}
      {noRoom.map(line => (
        <p key={line} style={{ margin: '6px 0 0', display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 12, color: '#b45309' }}>
          <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ marginTop: 2, flexShrink: 0 }} />{line}
        </p>
      ))}
    </div>
  );
}

/**
 * How many planned lessons Save would put outside the window (the working copy, published and scheduled — ADR 0058), asked
 * only when the window changed and has no problem. `count` 0 = none (or nothing to ask); null while asking
 * (`checking` — the primary reads "Checking…" and is off) or after a failed check (`failed`, with `retry`) — the primary
 * then reads "Save anyway" all the same.
 */
export function useOutsideCount(subject: Pick<PlannerSubject, 'id' | 'allowedStartMinute' | 'allowedEndMinute'> | null | undefined, p: SubjectPeriod, lessonMinutes: number | null) {
  const ask = !!subject && p.only && p.start != null && p.end != null && !periodProblem(p, lessonMinutes) && periodChanged(subject, p);
  const q = useQuery({
    queryKey: ['planner-subject-period-check', subject?.id ?? '', p.start, p.end],
    queryFn: () => checkSubjectPeriod(subject!.id, p.start, p.end),
    enabled: ask, staleTime: 0, gcTime: 0, retry: false,
  });
  if (!ask) return { count: 0, checking: false, failed: false, retry: () => {} };
  return { count: q.data ? q.data.count : null, checking: q.isPending && q.fetchStatus === 'fetching', failed: q.isError && !q.data, retry: () => void q.refetch() };
}

/** The §6 "save with side effects" notice: "3 Music lessons fall outside 8 AM–10 AM." + what follows; or the failed check. */
export function OutsideNotice({ count, failed, retry, subjectName, period }: { count: number | null; checking?: boolean; failed: boolean; retry: () => void; subjectName: string; period: SubjectPeriod }) {
  const words = count != null ? outsideNotice(count, subjectName, period) : null;
  if (!words && !failed) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px', background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, fontSize: 12, lineHeight: 1.4, color: '#334155', textAlign: 'left' }}>
      <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden style={{ marginTop: 2, color: '#b45309', flexShrink: 0 }} />
      {words ? (
        <span><b style={{ fontWeight: 700, color: '#0f172a' }}>{words.lead}</b> {words.rest}</span>
      ) : (
        <span>
          Couldn’t check the timetable.{' '}
          <button type="button" onClick={retry} style={{ border: 'none', background: 'none', padding: 0, color: '#5a67d8', fontWeight: 600, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>Retry</button>
        </span>
      )}
    </div>
  );
}
