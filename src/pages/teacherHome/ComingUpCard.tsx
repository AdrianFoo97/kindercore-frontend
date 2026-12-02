import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faClockRotateLeft } from '@fortawesome/free-solid-svg-icons';
import { comingUpKey, fetchComingUp, type ComingUpItem } from '../../api/schoolEvents.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import { useNow } from '../timetable/useNow.js';
import { countdownLabel, isEventDay, longDatesLabel, timeLabel } from '../schoolEvents/eventDisplay.js';

// Teacher Home → "Coming up" (design spec E; BR-EV-26, 27): the nearest 3 school events for this person, each with a date
// tile and a countdown in days — so everyone sees how long they have to prepare. Quiet while loading, on an error or
// with none (the board has the real Retry). The day rolls over with useNow; "See all" opens the board's Events filter.

const VIOLET = '#7c3aed';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayOf = (d: string) => new Date(`${d}T00:00:00Z`);

/** "Sat, 9:00 AM" / "Saturday" / "Sat – Mon" — the detail after the countdown. */
function detail(e: ComingUpItem, countdown: string): string {
  if (countdown.startsWith('On now')) return '';
  const several = e.firstDay !== e.lastDay;
  const dow = DOW[dayOf(e.firstDay).getUTCDay()];
  if (countdown === 'Today' || countdown === 'Tomorrow') return e.startMinute !== null ? timeLabel(e.startMinute) : several ? `until ${DOW[dayOf(e.lastDay).getUTCDay()]}` : '';
  if (several) return `${dow} – ${DOW[dayOf(e.lastDay).getUTCDay()]}`;
  return e.startMinute !== null ? `${dow}, ${timeLabel(e.startMinute)}` : DAY_NAMES[dayOf(e.firstDay).getUTCDay()];
}

export function ComingUpCard({ teacherId, sectionLabelStyle }: { teacherId: string; sectionLabelStyle: React.CSSProperties }) {
  const now = useNow();
  const today = malaysiaDay(now);
  // The day is in the key, so at midnight the list is fetched again (an event that just ended makes room for the next).
  const q = useQuery({ queryKey: [...comingUpKey, today], queryFn: fetchComingUp, retry: false });
  const items = (q.data?.items ?? []).filter(e => e.lastDay >= today);
  if (!items.length) return null;
  const seeAll = q.data?.eventsCategoryId ? `/teachers/${teacherId}/notices?category=${encodeURIComponent(q.data.eventsCategoryId)}` : `/teachers/${teacherId}/notices`;
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={sectionLabelStyle}>Coming up</div>
        <Link to={seeAll} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 4px', marginTop: -14, fontSize: 13, fontWeight: 700, color: VIOLET, textDecoration: 'none' }}>See all</Link>
      </div>
      <ul style={{ listStyle: 'none', margin: '0 0 26px', padding: 0, background: '#ffffff', border: '1px solid #eceef2', borderRadius: 16, overflow: 'hidden' }}>
        {items.map((e, i) => {
          const countdown = countdownLabel(e, today) ?? '';
          const onDay = isEventDay(e, today);
          const d = dayOf(e.firstDay);
          const more = detail(e, countdown);
          const label = `${e.title}, ${longDatesLabel(e)}${e.startMinute !== null ? `, ${timeLabel(e.startMinute)}` : ''}, ${countdown.toLowerCase()}${e.changed ? ', changed' : ''}`;
          return (
            <li key={e.id} style={{ borderTop: i ? '1px solid #eceef2' : 'none' }}>
              <Link to={`/teachers/${teacherId}/notices/events/${e.id}?from=home`} aria-label={label} className="tap" style={{
                display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '10px 16px', textDecoration: 'none', color: 'inherit',
                WebkitTapHighlightColor: 'transparent',
              }}>
                <span aria-hidden style={{
                  width: 44, height: 44, flexShrink: 0, borderRadius: 12, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  background: onDay ? '#f5f3ff' : '#f1f5f9', color: onDay ? VIOLET : '#0f172a', fontVariantNumeric: 'tabular-nums',
                }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: onDay ? VIOLET : '#475569', lineHeight: 1 }}>{MONTHS[d.getUTCMonth()]}</span>
                  <span style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.1 }}>{d.getUTCDate()}</span>
                </span>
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
