import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faClockRotateLeft } from '@fortawesome/free-solid-svg-icons';
import type { BoardEvent } from '../../api/staffNotices.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import type { NoticeTheme } from '../staffNotices/NoticeParts.js';
import { DotGutter, RowChevron, RowLine, accentText, isStaffLook, rowFrame, tileSlot } from '../staffNotices/boardRow.js';
import EventDateTile, { type DateTileTone } from './EventDateTile.js';
import { countdownDetail, countdownLabel, isEventDay, longDatesLabel, shortDatesLabel } from './eventDisplay.js';

// A school event on the staff Notices board and in Past notices (design: event rows; BR-EV-22): Home's Coming up look in
// the board's row frame — unread dot, the date tile (so an event is told from a notice at a glance), the title, then the
// countdown and time ("Today · 3:00 PM"). Cancelled says so first, with the reason, then the old date struck
// out; their tile is outlined with the day struck. Past notices: "Ended <date>". The place stays on the event's page.
// On the board the tile is in the accent (Home's old look) — in the Upcoming events group, and in Latest with Upcoming
// events switched off (design).

const AMBER = '#b45309';
const RED = '#b91c1c';

export default function EventRow({ e, t, onOpen, divider, endedOn, upcoming = false }: {
  e: BoardEvent; t: NoticeTheme; onOpen: () => void; divider: boolean;
  /** In Past notices: the day it left the board ("Ended Sat 13 Dec"). */
  endedOn?: string;
  /** On the board (Upcoming events, or Latest with the switch off): the accent tile. */
  upcoming?: boolean;
}) {
  const today = todayInMalaysia();
  const unread = !e.seen;
  const stopped = e.status === 'CANCELLED';
  const countdown = !stopped && !endedOn ? countdownLabel(e, today) : null;
  // Ended while the board stayed open past midnight (until its next refresh): shown as ended on its last day.
  const ended = endedOn ?? (!stopped && !countdown ? e.lastDay : undefined);
  const onDay = !!countdown && isEventDay(e, today);
  const tone: DateTileTone = stopped ? 'off' : ended ? 'ended' : onDay ? 'today' : upcoming ? 'accent' : 'upcoming';
  const more = countdown ? countdownDetail(e, countdown) : '';
  const { muted } = t;
  return (
    <button type="button" onClick={onOpen} className="tap" style={{
      border: 'none', ...rowFrame(t, divider), width: '100%', textAlign: 'left', background: 'transparent', cursor: 'pointer', font: 'inherit', color: 'inherit',
      WebkitTapHighlightColor: 'transparent',
    }}>
      <RowLine t={t} show={divider} />
      <DotGutter t={t} unread={unread} />
      <span style={tileSlot(t)}><EventDateTile day={e.firstDay} size={isStaffLook(t) ? 'board' : 36} tone={tone} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={SR_ONLY}>{unread ? 'Unread. ' : ''}Event. </span>
        <span style={{ display: 'block', fontSize: 15, fontWeight: unread ? 800 : 600, color: unread ? t.strong : t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
        {!stopped && <span style={SR_ONLY}>, {longDatesLabel(e)}</span>}
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: stopped ? 'nowrap' : 'wrap', marginTop: 2, fontSize: 13, minWidth: 0 }}>
          {stopped ? (
            <>
              <span style={{ flexShrink: 0, fontWeight: 700, color: RED }}>
                <FontAwesomeIcon icon={faBan} style={{ fontSize: 11 }} /> Cancelled
              </span>
              {e.reason && (
                <span style={{ color: muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>· {e.reason}</span>
              )}
            </>
          ) : ended ? (
            <span style={{ fontWeight: 600, color: muted }}>Ended {shortDatesLabel({ firstDay: ended, lastDay: ended }, today)}</span>
          ) : (
            <>
              <span style={{ fontWeight: 700, color: onDay ? accentText(t) : muted }}>{countdown}</span>
              {more && <span style={{ color: muted }}>· {more}</span>}
              {e.changed && <span style={{ fontSize: 12, fontWeight: 700, color: AMBER }}><FontAwesomeIcon icon={faClockRotateLeft} style={{ fontSize: 11 }} /> Changed</span>}
            </>
          )}
        </span>
        {stopped && <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: muted }}>Was <del>{shortDatesLabel(e, today)}</del></span>}
      </span>
      <RowChevron t={t} />
    </button>
  );
}
