import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { fetchStaffTimetable, staffTimetableKey, type MyTimetableBlock } from '../../api/staffTimetable.js';
import { taskIcon } from '../planner/taskIcons.js';
import { blockEdge } from '../../utils/blockFill.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { clock } from '../planner/timeline.js';
import { nextUp, nextUpHeading } from '../timetable/timetableView.js';
import { useNow } from '../timetable/useNow.js';
import { CALM } from '../../api/refresh.js';

// Teacher Home → "Next up": the lesson or task on now (and what follows), else
// the next one — from the published timetable. Most of the time it answers
// "what am I doing next?" without opening the Timetable; tapping it opens it.
// Quiet when there's nothing to show (no published timetable, still loading, error).

const where = (b: MyTimetableBlock) => b.className ?? null;

export function NextUpCard({ teacherId, sectionLabelStyle }: { teacherId: string; sectionLabelStyle: React.CSSProperties }) {
  const now = useNow();
  const q = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), retry: false, ...CALM });
  const next = q.data ? nextUp(q.data.blocks, now) : null;
  if (!next) return null;
  const b = next.block;
  const sub = where(b);
  return (
    <>
      <h2 style={sectionLabelStyle}>Next up</h2>
      {/* Opens the timetable on the day this lesson is — tomorrow's, or Monday's on a Friday evening, not today's. */}
      <Link to={`/teachers/${teacherId}/timetable?day=${next.day}`} style={{
        display: 'flex', alignItems: 'stretch', gap: 12, marginBottom: 24, padding: 16, textDecoration: 'none', color: 'inherit',
        background: '#ffffff', border: '1px solid #eceef2', borderRadius: 16, WebkitTapHighlightColor: 'transparent',
      }}>
        {/* A task's bar is dashed (blockEdge) — a task never looks like a lesson of the same colour. */}
        <span aria-hidden style={{ width: 4, borderRadius: 2, background: blockEdge(b.color, b.kind === 'task'), flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: next.when === 'now' ? '#7c3aed' : '#64748b', fontVariantNumeric: 'tabular-nums' }}>
            {nextUpHeading(next, now)}
          </div>
          <div style={{ marginTop: 2, fontSize: 17, fontWeight: 800, color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {b.kind === 'task' && <><FontAwesomeIcon icon={taskIcon(b.icon)} aria-hidden style={{ fontSize: 14, color: 'inherit', marginRight: 6 }} /><span style={SR_ONLY}>Task, </span></>}
            {b.title}{sub && <span style={{ fontWeight: 600, color: '#64748b' }}> · {sub}</span>}
          </div>
          {next.then && (
            <div style={{ marginTop: 4, fontSize: 13, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Then {next.then.kind === 'task' && <><FontAwesomeIcon icon={taskIcon(next.then.icon)} aria-hidden style={{ fontSize: 11, marginRight: 4 }} /><span style={SR_ONLY}>Task, </span></>}{next.then.title}{where(next.then) ? ` · ${where(next.then)}` : ''}, {clock(next.then.startMinute)}
            </div>
          )}
        </div>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ alignSelf: 'center', fontSize: 13, color: '#94a3b8' }} />
      </Link>
    </>
  );
}
