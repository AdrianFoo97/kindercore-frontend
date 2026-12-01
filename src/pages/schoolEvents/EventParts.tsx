import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowUpRightFromSquare, faBan, faCircleCheck, faCircleExclamation, faClock, faHourglassHalf, faPen, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import type { EventAudience, EventClash, EventPhase, EventStatus } from '../../api/schoolEvents.js';
import { fetchDepartments } from '../../api/salary.js';
import { fetchSettings } from '../../api/settings.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { branchesFrom } from '../branches/useBranch.js';
import { StatusPill } from '../staffNotices/NoticeParts.js';
import { audienceLabel } from '../staffNotices/noticeDisplay.js';
import { shortDatesLabel } from './eventDisplay.js';

// Pieces the school-events screens share (design spec B–D): the status pill, the audience label, the clash list.

export const EVENTS_PATH = '/operations/school-events';
export const eventPath = (id: string) => `${EVENTS_PATH}/${id}`;

/** The status pill — always icon + word (design spec D). Past shows "Ended <date>". */
export function EventStatusPill({ status, phase, lastDay, today }: { status: EventStatus; phase: EventPhase; lastDay: string; today: string }) {
  if (status === 'CANCELLED') return <StatusPill icon={faBan} label="Cancelled" fg="#b91c1c" bg="#fef2f2" />;
  if (phase === 'PAST') return <StatusPill icon={faClock} label={`Ended ${shortDatesLabel({ firstDay: lastDay, lastDay }, today)}`} fg="#475569" bg="#f1f5f9" />;
  if (status === 'PLANNING') return <StatusPill icon={faPen} label="Planning" fg="#475569" bg="#f1f5f9" />;
  if (status === 'POSTPONED') return <StatusPill icon={faHourglassHalf} label="Postponed" fg="#b45309" bg="#fffbeb" />;
  return <StatusPill icon={faCircleCheck} label="Confirmed" fg="#047857" bg="#ecfdf5" />;
}

/** "Everyone", "Branch A", "Academic at Branch A"… — from the school's branches and departments. */
export function useAudienceLabel(): (a: EventAudience) => string {
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const departments = useQuery({ queryKey: ['departments'], queryFn: fetchDepartments });
  const branches = branchesFrom(settings.data as Record<string, unknown>);
  return a => audienceLabel(a, id => branches.find(b => b.id === id)?.name, id => departments.data?.find(d => d.departmentId === id)?.name);
}

/** "Clashes with Sports day" / "Clashes with 2 events" — amber, never blocking (BR-EV-12). */
export function ClashMark({ clashes }: { clashes: EventClash[] }) {
  if (!clashes.length) return null;
  const text = clashes.length === 1 ? `Clashes with ${clashes[0].title}` : `Clashes with ${clashes.length} events`;
  return (
    <span title={clashes.map(c => c.title).join(', ')} style={{ fontSize: 12, fontWeight: 600, color: '#b45309' }}>
      <FontAwesomeIcon icon={faCircleExclamation} /> {text}
    </span>
  );
}

const STATUS_WORD: Record<EventStatus, string> = { PLANNING: 'Planning', CONFIRMED: 'Confirmed', POSTPONED: 'Postponed', CANCELLED: 'Cancelled' };

/** The amber clash box (form and detail): each other event, opening in a new tab so a form isn't lost. */
export function ClashBox({ clashes, today, dimmed = false, note }: {
  clashes: EventClash[]; today: string; dimmed?: boolean;
  /** The last line: that it doesn't block ("You can still save." / "You can still confirm."), or none. */
  note?: string;
}) {
  if (!clashes.length) return null;
  return (
    <div role="status" style={{ padding: '12px 14px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fcd34d', color: '#78350f', fontSize: 13, lineHeight: 1.5, opacity: dimmed ? 0.5 : 1 }}>
      <div style={{ fontWeight: 700 }}>
        <FontAwesomeIcon icon={faTriangleExclamation} style={{ color: '#b45309', marginRight: 6 }} />
        {clashes.length === 1 ? 'Same day as another event' : `Same day as ${clashes.length} other events`}
      </div>
      <ul style={{ margin: '6px 0 0', padding: 0, listStyle: 'none' }}>
        {clashes.map(c => (
          <li key={c.id}>
            <Link to={eventPath(c.id)} target="_blank" rel="noopener noreferrer" style={{ color: '#92400e', fontWeight: 600 }}>
              {c.title} · {shortDatesLabel(c, today)} · {STATUS_WORD[c.status]} <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 10 }} />
              <span style={SR_ONLY}>(opens in a new tab)</span>
            </Link>
          </li>
        ))}
      </ul>
      {note && <div style={{ marginTop: 4 }}>{note}</div>}
    </div>
  );
}
