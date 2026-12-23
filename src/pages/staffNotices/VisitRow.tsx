import type { BoardVisit } from '../../api/staffNotices.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import EventDateTile from '../schoolEvents/EventDateTile.js';
import { countdownDetail, countdownLabel, longDayLabel, shortDatesLabel, timeLabel } from '../schoolEvents/eventDisplay.js';
import type { NoticeTheme } from './NoticeParts.js';
import { visitTitle } from './noticeDisplay.js';

// A booked school visit on the staff board (design: UI-CONVENTIONS "Booked school visits on the board"; BR-NB-88..95):
// an event row's frame with nothing to open — no unread dot, no chevron, not a link. The date tile, "School visit" (or
// "2 school visits"), then the countdown and time ("In 3 days · Thu, 10:00 AM"). Only the day and time — the server sends
// nothing about the family.

const MUTED = '#64748b';

export default function VisitRow({ v, t, divider }: { v: BoardVisit; t: NoticeTheme; divider: boolean }) {
  const today = todayInMalaysia();
  const when = { firstDay: v.day, lastDay: v.day, startMinute: v.startMinute };
  const countdown = countdownLabel(when, today);
  const onDay = countdown === 'Today';
  // Its day ended while the board stayed open past midnight (until the next refresh): the date, as it was.
  const detail = countdown ? countdownDetail(when, countdown) : `${shortDatesLabel(when, today)}, ${timeLabel(v.startMinute)}`;
  const title = visitTitle(v.count);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px 12px 6px', minHeight: 44, borderTop: divider ? `1px solid ${t.border}` : 'none' }}>
      {/* The dot gutter stays empty: a visit is looked at, never unread (BR-NB-92). */}
      <span aria-hidden style={{ width: 16, flexShrink: 0 }} />
      <span style={{ alignSelf: 'flex-start', marginRight: 4 }}><EventDateTile day={v.day} size={36} tone={!countdown ? 'ended' : onDay ? 'today' : 'upcoming'} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={SR_ONLY}>{title}, {longDayLabel(v.day)}, {timeLabel(v.startMinute)}{countdown ? `, ${countdown.toLowerCase()}` : ''}.</span>
        <span aria-hidden style={{ display: 'block', fontSize: 15, fontWeight: 600, color: t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        <span aria-hidden style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2, fontSize: 13 }}>
          {countdown && <span style={{ fontWeight: 700, color: onDay ? t.accent : MUTED }}>{countdown}</span>}
          {detail && <span style={{ color: MUTED }}>{countdown ? '· ' : ''}{detail}</span>}
        </span>
      </span>
    </div>
  );
}
