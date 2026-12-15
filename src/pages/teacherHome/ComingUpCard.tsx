import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faClockRotateLeft } from '@fortawesome/free-solid-svg-icons';
import { comingUpKey, fetchComingUp } from '../../api/schoolEvents.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import { useNow } from '../timetable/useNow.js';
import EventDateTile from '../schoolEvents/EventDateTile.js';
import { countdownDetail, countdownLabel, isEventDay, longDatesLabel, timeLabel } from '../schoolEvents/eventDisplay.js';
import { CALM } from '../../api/refresh.js';

// Teacher Home → "Coming up" (design spec E; BR-EV-26, 27): the nearest 3 school events for this person, each with a date
// tile and a countdown in days — so everyone sees how long they have to prepare. Quiet while loading, on an error or
// with none (the board has the real Retry). The day rolls over with useNow; "See all" opens the board's Events filter.
// The tile and the line after the countdown are shared with the board's event rows.

const VIOLET = '#7c3aed';

export function ComingUpCard({ teacherId, sectionLabelStyle }: { teacherId: string; sectionLabelStyle: React.CSSProperties }) {
  const now = useNow();
  const today = malaysiaDay(now);
  // The day is in the key, so at midnight the list is fetched again (an event that just ended makes room for the next).
  const q = useQuery({ queryKey: [...comingUpKey, today], queryFn: fetchComingUp, retry: false, ...CALM });
  const items = (q.data?.items ?? []).filter(e => e.lastDay >= today);
  if (!items.length) return null;
  const seeAll = q.data?.eventsCategoryId ? `/teachers/${teacherId}/notices?category=${encodeURIComponent(q.data.eventsCategoryId)}` : `/teachers/${teacherId}/notices`;
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={sectionLabelStyle}>Coming up</h2>
        <Link to={seeAll} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 4px', marginTop: -14, fontSize: 13, fontWeight: 700, color: VIOLET, textDecoration: 'none' }}>See all</Link>
      </div>
      <ul style={{ listStyle: 'none', margin: '0 0 24px', padding: 0, background: '#ffffff', border: '1px solid #eceef2', borderRadius: 16, overflow: 'hidden' }}>
        {items.map((e, i) => {
          const countdown = countdownLabel(e, today) ?? '';
          const onDay = isEventDay(e, today);
          const more = countdownDetail(e, countdown);
          const label = `${e.title}, ${longDatesLabel(e)}${e.startMinute !== null ? `, ${timeLabel(e.startMinute)}` : ''}, ${countdown.toLowerCase()}${e.changed ? ', changed' : ''}`;
          return (
            <li key={e.id} style={{ borderTop: i ? '1px solid #eceef2' : 'none' }}>
              <Link to={`/teachers/${teacherId}/notices/events/${e.id}?from=home`} aria-label={label} className="tap" style={{
                display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '10px 16px', textDecoration: 'none', color: 'inherit',
                WebkitTapHighlightColor: 'transparent',
              }}>
                <EventDateTile day={e.firstDay} size={44} tone={onDay ? 'today' : 'upcoming'} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
                  <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2, fontSize: 13 }}>
                    <span style={{ fontWeight: 700, color: onDay ? VIOLET : '#64748b' }}>{countdown}</span>
                    {more && <span style={{ color: '#64748b' }}>· {more}</span>}
                    {e.changed && <span style={{ fontSize: 12, fontWeight: 700, color: '#b45309' }}><FontAwesomeIcon icon={faClockRotateLeft} /> Changed</span>}
                  </span>
                </span>
                <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8' }} />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
