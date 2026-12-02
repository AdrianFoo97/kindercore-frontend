import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faChevronRight, faClockRotateLeft, faHourglassHalf } from '@fortawesome/free-solid-svg-icons';
import type { BoardEvent } from '../../api/staffNotices.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import CategoryTile from '../staffNotices/CategoryTile.js';
import type { NoticeTheme } from '../staffNotices/NoticeParts.js';
import { countdownLabel, isEventDay, shortDatesLabel, timesLabel } from './eventDisplay.js';

// A school event on the staff Notices board and in Past notices (design spec F; BR-EV-22): the same frame as a notice
// row — unread dot, the Events tile, the title — then the event's DATE (never a posted time, so "Today" always means the
// event day), and its status and countdown. Postponed / Cancelled show the old date struck out and the reason.

const AMBER = '#b45309';
const RED = '#b91c1c';

/** "Sat 13 Dec · 9:00 AM · Hall, Branch A". */
const whenLine = (e: BoardEvent, today: string) => [shortDatesLabel(e, today), timesLabel(e), e.place].filter(Boolean).join(' · ');

export default function EventRow({ e, t, onOpen, divider, endedOn }: {
  e: BoardEvent; t: NoticeTheme; onOpen: () => void; divider: boolean;
  /** In Past notices: the day it left the board ("Ended Sat 13 Dec"). */
  endedOn?: string;
}) {
  const today = todayInMalaysia();
  const unread = !e.seen;
  const stopped = e.status === 'POSTPONED' || e.status === 'CANCELLED';
  const countdown = !stopped && !endedOn ? countdownLabel(e, today) : null;
  return (
    <button type="button" onClick={onOpen} className="tap" style={{
      display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '12px 14px 12px 6px', minHeight: 44,
      border: 'none', borderTop: divider ? `1px solid ${t.border}` : 'none', background: 'transparent', cursor: 'pointer', font: 'inherit', color: 'inherit',
      WebkitTapHighlightColor: 'transparent',
    }}>
      <span aria-hidden style={{ width: 16, flexShrink: 0, display: 'flex', justifyContent: 'center', alignSelf: 'flex-start', paddingTop: 14 }}>
        {unread && <span style={{ width: 8, height: 8, borderRadius: '50%', background: t.accent }} />}
      </span>
      {e.category && <span style={{ alignSelf: 'flex-start', marginRight: 4 }}><CategoryTile color={e.category.color} icon={e.category.icon} size={36} /></span>}
      <span style={{ flex: 1, minWidth: 0 }}>
        {unread && <span style={SR_ONLY}>Unread. </span>}
        <span style={{ display: 'block', fontSize: 15, fontWeight: unread ? 800 : 600, color: unread ? t.strong : t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          {stopped
            ? <>Was <del>{shortDatesLabel(e, today)}</del> · <span style={{ fontWeight: 400 }}>{e.reason || (e.status === 'POSTPONED' ? 'New date to come.' : '')}</span></>
            : whenLine(e, today)}
        </span>
        <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12, color: t.muted, marginTop: 4 }}>
          <span>{e.category?.name ?? 'Events'}</span>
          {e.status === 'CANCELLED' && <span style={{ color: RED, fontWeight: 700 }}>· <FontAwesomeIcon icon={faBan} style={{ fontSize: 11 }} /> Cancelled</span>}
          {e.status === 'POSTPONED' && <span style={{ color: AMBER, fontWeight: 700 }}>· <FontAwesomeIcon icon={faHourglassHalf} style={{ fontSize: 11 }} /> Postponed</span>}
          {!stopped && !endedOn && e.changed && <span style={{ color: AMBER, fontWeight: 700 }}>· <FontAwesomeIcon icon={faClockRotateLeft} style={{ fontSize: 11 }} /> Changed</span>}
          {endedOn && e.status !== 'CANCELLED' && <span>· Ended {shortDatesLabel({ firstDay: endedOn, lastDay: endedOn }, today)}</span>}
          {countdown && <span style={{ fontWeight: 700, color: isEventDay(e, today) ? t.accent : t.muted }}>· {countdown}</span>}
        </span>
      </span>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8', flexShrink: 0 }} />
    </button>
  );
}
