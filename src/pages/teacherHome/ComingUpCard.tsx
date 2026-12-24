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
import { HOME_CARD, SectionHeader, SectionLink } from './SectionHeader.js';

// Teacher Home → "Upcoming events" (design spec E; BR-EV-26, 27): the nearest 3 school events for this person, each with a date
// tile and a countdown in days — so everyone sees how long they have to prepare. Quiet while loading, on an error or
// with none (the board has the real Retry). The day rolls over with useNow; "See all" opens the board's Events filter.
// The tile and the line after the countdown are shared with the board's event rows.

const VIOLET = '#7c3aed';

export function ComingUpCard({ teacherId }: { teacherId: string }) {
  const now = useNow();
  const today = malaysiaDay(now);
  // The day is in the key, so at midnight the list is fetched again (an event that just ended makes room for the next).
  const q = useQuery({ queryKey: [...comingUpKey, today], queryFn: fetchComingUp, retry: false, ...CALM });
  const items = (q.data?.items ?? []).filter(e => e.lastDay >= today);
  if (!items.length) return null;
  const seeAll = q.data?.eventsCategoryId ? `/teachers/${teacherId}/notices?category=${encodeURIComponent(q.data.eventsCategoryId)}` : `/teachers/${teacherId}/notices`;
  return (
    <section aria-labelledby="home-events" style={{ marginBottom: 24 }}>
      <SectionHeader id="home-events" title="Upcoming events" right={<SectionLink to={seeAll} ariaLabel="See all events">See all</SectionLink>} />
      <ul style={{ ...HOME_CARD, listStyle: 'none', margin: 0, padding: 0, overflow: 'hidden' }}>
        {items.map((e, i) => {
          const countdown = countdownLabel(e, today) ?? '';
          const onDay = isEventDay(e, today);
          const more = countdownDetail(e, countdown);
          const label = `${e.title}, ${longDatesLabel(e)}${e.startMinute !== null ? `, ${timeLabel(e.startMinute)}` : ''}, ${countdown.toLowerCase()}${e.changed ? ', changed' : ''}`;
          return (
            <li key={e.id} style={{ borderTop: i ? '1px solid #eef0f3' : 'none' }}>
              <Link to={`/teachers/${teacherId}/notices/events/${e.id}?from=home`} aria-label={label} className="tap" style={{
                display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '10px 16px', textDecoration: 'none', color: 'inherit',
                WebkitTapHighlightColor: 'transparent',
              }}>
                <EventDateTile day={e.firstDay} size={44} tone={onDay ? 'today' : 'accent'} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
                  <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2, fontSize: 13 }}>
                    <span style={{ fontWeight: onDay ? 700 : 400, color: onDay ? VIOLET : '#64748b' }}>{countdown}</span>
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
    </section>
  );
}
