import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faChevronRight, faClockRotateLeft, faHourglassHalf } from '@fortawesome/free-solid-svg-icons';
import type { BoardEvent } from '../../api/staffNotices.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import type { NoticeTheme } from '../staffNotices/NoticeParts.js';
import EventDateTile, { type DateTileTone } from './EventDateTile.js';
import { countdownDetail, countdownLabel, isEventDay, longDatesLabel, shortDatesLabel } from './eventDisplay.js';

// A school event on the staff Notices board and in Past notices (design: event rows; BR-EV-22): Home's Coming up look in
// the board's row frame — unread dot, the date tile (so an event is told from a notice at a glance), the title, then the
// countdown and time ("Today · 3:00 PM"). Postponed / Cancelled say so first, with the reason, then the old date struck
// out; their tile is outlined with the day struck. Past notices: "Ended <date>". The place stays on the event's page.

const AMBER = '#b45309';
const RED = '#b91c1c';
const MUTED = '#64748b';

export default function EventRow({ e, t, onOpen, divider, endedOn }: {
  e: BoardEvent; t: NoticeTheme; onOpen: () => void; divider: boolean;
  /** In Past notices: the day it left the board ("Ended Sat 13 Dec"). */
  endedOn?: string;
}) {
  const today = todayInMalaysia();
  const unread = !e.seen;
  const stopped = e.status === 'POSTPONED' || e.status === 'CANCELLED';
  const countdown = !stopped && !endedOn ? countdownLabel(e, today) : null;
  // Ended while the board stayed open past midnight (until its next refresh): shown as ended on its last day.
  const ended = endedOn ?? (!stopped && !countdown ? e.lastDay : undefined);
  const onDay = !!countdown && isEventDay(e, today);
  const tone: DateTileTone = stopped ? 'off' : ended ? 'ended' : onDay ? 'today' : 'upcoming';
  const more = countdown ? countdownDetail(e, countdown) : '';
  return (
    <button type="button" onClick={onOpen} className="tap" style={{
      display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '12px 14px 12px 6px', minHeight: 44,
      border: 'none', borderTop: divider ? `1px solid ${t.border}` : 'none', background: 'transparent', cursor: 'pointer', font: 'inherit', color: 'inherit',
      WebkitTapHighlightColor: 'transparent',
    }}>
      <span aria-hidden style={{ width: 16, flexShrink: 0, display: 'flex', justifyContent: 'center', alignSelf: 'flex-start', paddingTop: 14 }}>
        {unread && <span style={{ width: 8, height: 8, borderRadius: '50%', background: t.accent }} />}
      </span>
      <span style={{ alignSelf: 'flex-start', marginRight: 4 }}><EventDateTile day={e.firstDay} size={36} tone={tone} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={SR_ONLY}>{unread ? 'Unread. ' : ''}Event. </span>
        <span style={{ display: 'block', fontSize: 15, fontWeight: unread ? 800 : 600, color: unread ? t.strong : t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
        {!stopped && <span style={SR_ONLY}>, {longDatesLabel(e)}</span>}
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: stopped ? 'nowrap' : 'wrap', marginTop: 2, fontSize: 13, minWidth: 0 }}>
          {stopped ? (
            <>
              <span style={{ flexShrink: 0, fontWeight: 700, color: e.status === 'CANCELLED' ? RED : AMBER }}>
                <FontAwesomeIcon icon={e.status === 'CANCELLED' ? faBan : faHourglassHalf} style={{ fontSize: 11 }} /> {e.status === 'CANCELLED' ? 'Cancelled' : 'Postponed'}
              </span>
              {(e.reason || e.status === 'POSTPONED') && (
                <span style={{ color: MUTED, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>· {e.reason || 'New date to come.'}</span>
              )}
            </>
          ) : ended ? (
            <span style={{ fontWeight: 600, color: MUTED }}>Ended {shortDatesLabel({ firstDay: ended, lastDay: ended }, today)}</span>
          ) : (
            <>
              <span style={{ fontWeight: 700, color: onDay ? t.accent : MUTED }}>{countdown}</span>
              {more && <span style={{ color: MUTED }}>· {more}</span>}
              {e.changed && <span style={{ fontSize: 12, fontWeight: 700, color: AMBER }}><FontAwesomeIcon icon={faClockRotateLeft} style={{ fontSize: 11 }} /> Changed</span>}
            </>
          )}
        </span>
        {stopped && <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: MUTED }}>Was <del>{shortDatesLabel(e, today)}</del></span>}
      </span>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8', flexShrink: 0 }} />
    </button>
  );
}
