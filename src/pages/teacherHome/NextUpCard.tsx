import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { fetchStaffTimetable, staffTimetableKey, type MyTimetableBlock } from '../../api/staffTimetable.js';
import { taskIcon } from '../planner/taskIcons.js';
import { clock } from '../planner/timeline.js';
import { nextUp, nextUpHeading } from '../timetable/timetableView.js';
import { useNow } from '../timetable/useNow.js';

// Teacher Home → "Next up": the lesson or task on now (and what follows), else
// the next one — from the published timetable. Most of the time it answers
// "what am I doing next?" without opening the Timetable; tapping it opens it.
// Quiet when there's nothing to show (no published timetable, still loading, error).

const where = (b: MyTimetableBlock) => b.className ?? (b.kind === 'task' ? 'Task' : null);

export function NextUpCard({ teacherId, sectionLabelStyle }: { teacherId: string; sectionLabelStyle: React.CSSProperties }) {
  const now = useNow();
  const q = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), retry: false });
  const next = q.data ? nextUp(q.data.blocks, now) : null;
  if (!next) return null;
  const b = next.block;
  const sub = where(b);
  return (
    <>
      <div style={sectionLabelStyle}>Next up</div>
      <Link to={`/teachers/${teacherId}/timetable`} style={{
        display: 'flex', alignItems: 'stretch', gap: 12, marginBottom: 26, padding: 16, textDecoration: 'none', color: 'inherit',
        background: '#ffffff', border: '1px solid #eceef2', borderRadius: 16, WebkitTapHighlightColor: 'transparent',
      }}>
        <span aria-hidden style={{ width: 4, borderRadius: 2, background: b.color, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: next.when === 'now' ? '#7c3aed' : '#64748b', fontVariantNumeric: 'tabular-nums' }}>
            {nextUpHeading(next, now)}
          </div>
          <div style={{ marginTop: 2, fontSize: 17, fontWeight: 800, color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {b.kind === 'task' && <FontAwesomeIcon icon={taskIcon(b.icon)} style={{ fontSize: 14, color: b.color, marginRight: 6 }} />}
            {b.title}{sub && <span style={{ fontWeight: 600, color: '#64748b' }}> · {sub}</span>}
          </div>
          {next.then && (
            <div style={{ marginTop: 4, fontSize: 13, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Then {next.then.title}{where(next.then) ? ` · ${where(next.then)}` : ''}, {clock(next.then.startMinute)}
            </div>
          )}
        </div>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ alignSelf: 'center', fontSize: 13, color: '#94a3b8' }} />
      </Link>
    </>
  );
}
