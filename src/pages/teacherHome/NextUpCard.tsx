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

export function NextUpCard({ teacherId }: { teacherId: string }) {
  const now = useNow();
  const q = useQuery({ queryKey: staffTimetableKey(teacherId), queryFn: () => fetchStaffTimetable(teacherId), retry: false, ...CALM });
  const next = q.data ? nextUp(q.data.blocks, now) : null;
  if (!next) return null;
  const b = next.block;
  const sub = where(b);
  const isTask = b.kind === 'task';
  // "Next class" / "Now" over the title; the day and time on the right ("Tomorrow · 8:30 AM", "Until 9:30 AM").
  const label = next.when === 'now' ? 'Now' : isTask ? 'Next task' : 'Next class';
  const when = next.when === 'now' ? `Until ${clock(b.startMinute + b.durationMinutes)}`
    : next.when === 'today' ? `Today · ${clock(b.startMinute)}` : nextUpHeading(next, now);
  return (
    // One compact card (user's mock-up, 2026-12-24). Opens the timetable on the day this lesson is — tomorrow's, or
    // Monday's on a Friday evening, not today's.
    <Link to={`/teachers/${teacherId}/timetable?day=${next.day}`} className="tap" style={{
      display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24, padding: '12px 14px 12px 12px', minHeight: 64, boxSizing: 'border-box',
      textDecoration: 'none', color: 'inherit', background: '#ffffff', border: '1px solid #eceef2', borderRadius: 18,
      boxShadow: '0 1px 3px rgba(15,23,42,0.05)', WebkitTapHighlightColor: 'transparent',
    }}>
      {/* The lesson's colour; a task's bar is dashed (blockEdge) — a task never looks like a lesson of the same colour. */}
      <span aria-hidden style={{ width: 5, alignSelf: 'stretch', borderRadius: 3, background: blockEdge(b.color, isTask), flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: next.when === 'now' ? '#7c3aed' : '#64748b' }}>{label}</div>
        <div style={{ marginTop: 1, fontSize: 15, fontWeight: 800, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {isTask && <><FontAwesomeIcon icon={taskIcon(b.icon)} aria-hidden style={{ fontSize: 13, color: 'inherit', marginRight: 6 }} /><span style={SR_ONLY}>Task, </span></>}
          {b.title}{sub && <> · {sub}</>}
        </div>
        {next.then && (
          <div style={{ marginTop: 2, fontSize: 13, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Then {next.then.kind === 'task' && <><FontAwesomeIcon icon={taskIcon(next.then.icon)} aria-hidden style={{ fontSize: 11, marginRight: 4 }} /><span style={SR_ONLY}>Task, </span></>}{next.then.title}{where(next.then) ? ` · ${where(next.then)}` : ''}, {clock(next.then.startMinute)}
          </div>
        )}
      </div>
      <span style={{ flexShrink: 0, fontSize: 14, fontWeight: 700, color: '#334155', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{when}</span>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8', flexShrink: 0 }} />
    </Link>
  );
}
