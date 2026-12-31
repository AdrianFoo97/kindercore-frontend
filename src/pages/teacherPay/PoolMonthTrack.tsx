import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { PoolMonthStatus, PoolQuarter } from '../../api/finance.js';
import { poolTrackLabel, MONTH_NAMES, staffMonthState, type StaffMonthState } from '../profitSharing/publishState.js';
import { STAFF } from '../../components/common/staffTheme.js';

// A pool's months as slim bars on the two pool pages (v5, the staff look). Hit = violet, missed = red, a month begun
// that Finance hasn't published (the month we're in too) = the track colour, a month still to come = paler, with a ring.
// On a quarter each name carries ✓ / ×, so the record never rests on colour alone; the legend says it in words.

export const POOL_C = {
  /** Hit bars, the met appraisal fill. */
  p: STAFF.violet,
  /** A hit month's name. */
  pText: STAFF.violetText,
  /** Amounts, headings, the month we're in, the minimum marker. */
  textStrong: STAFF.plum,
  /** Status lines, the legend, other month names. */
  muted: STAFF.dusk,
  /** A month begun that Finance hasn't published (the month we're in included). */
  waiting: STAFF.track,
  /** A month still to come (with AHEAD_RING). */
  ahead: STAFF.lilacSoft,
  /** A missed month / a below-minimum fill. */
  missBar: '#FCA5A5',
  /** A missed month's name. */
  miss: STAFF.errorText,
};

/** The palest bar's edge, so a month still to come is still seen. */
const AHEAD_RING = `inset 0 0 0 1px ${STAFF.track}`;

/** The pool pages' card when the address asks for a quarter or year the server refuses (a 400): no Retry, it can't help. */
export const NOTHING_PUBLISHED = 'Nothing is published for that period.';

/**
 * "Today" inside the server's current quarter (the reply's last `quarters` entry, Malaysia time): the phone's date when it
 * falls in that quarter, else that quarter's first or last day. So a phone set to a wrong date, or a page left open over
 * a quarter's end, never puts "the month we're in" outside the quarter the server says it is. Not known yet: the phone's.
 */
export function serverToday(thisQuarter: PoolQuarter | null | undefined, phone = new Date()): Date {
  if (!thisQuarter) return phone;
  const first = new Date(thisQuarter.year, thisQuarter.quarterIdx * 3, 1);
  const last = new Date(thisQuarter.year, thisQuarter.quarterIdx * 3 + 3, 0);
  if (phone < first) return first;
  return phone > last ? last : phone;
}

/** The month we're in (12 = the period is past, -1 = still ahead) and how many months aren't over yet. */
export function poolTiming(months: PoolMonthStatus[], year: number, today = new Date()) {
  const nowIdx = year === today.getFullYear() ? today.getMonth() : year < today.getFullYear() ? 12 : -1;
  return { nowIdx, left: months.filter(m => m.monthIdx >= nowIdx).length };
}

/** Each month's bar, by the one month rule the screen-reader label uses too (publishState's staffMonthState). */
const BAR: Record<StaffMonthState, string> = { hit: POOL_C.p, missed: POOL_C.missBar, 'not-published': POOL_C.waiting, upcoming: POOL_C.ahead };

/** The bars and month names; `large` on the pool pages (taller bars). The month we're in has its name in dark. */
export function PoolMonthTrack({ months, year, thisQuarter, large = false }: {
  months: PoolMonthStatus[]; year: number; thisQuarter?: PoolQuarter | null; large?: boolean;
}) {
  const today = serverToday(thisQuarter);
  const { nowIdx } = poolTiming(months, year, today);
  const short = months.length <= 3;
  return (
    <div role="img" aria-label={poolTrackLabel(months, year, today)} style={{ display: 'flex', gap: short ? 6 : 4 }}>
      {months.map(m => {
        const st = staffMonthState(m, year, today);
        const marked = st === 'hit' || st === 'missed';
        const now = m.monthIdx === nowIdx;
        return (
          <div key={m.monthIdx} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <div style={{ width: '100%', height: large ? 12 : 8, borderRadius: 999, background: BAR[st], boxShadow: st === 'upcoming' ? AHEAD_RING : undefined }} />
            <span style={{
              fontSize: 12, fontWeight: marked || now ? 800 : 700, whiteSpace: 'nowrap',
              color: st === 'hit' ? POOL_C.pText : st === 'missed' ? POOL_C.miss : now ? POOL_C.textStrong : POOL_C.muted,
              display: 'inline-flex', alignItems: 'center', gap: 4,
            }}>
              {short && marked && <FontAwesomeIcon icon={st === 'hit' ? faCheck : faXmark} style={{ fontSize: 11 }} />}
              {short ? MONTH_NAMES[m.monthIdx].slice(0, 3) : MONTH_NAMES[m.monthIdx][0]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const LEGEND: [StaffMonthState, string][] = [['hit', 'Hit target'], ['missed', 'Missed'], ['not-published', 'Not published'], ['upcoming', 'Still to come']];

/** What each bar colour means, in words — under the track on the pool pages; only the kinds the track actually shows. */
export function PoolTrackLegend({ months, year, thisQuarter }: { months: PoolMonthStatus[]; year: number; thisQuarter?: PoolQuarter | null }) {
  const today = serverToday(thisQuarter);
  const shown = new Set(months.map(m => staffMonthState(m, year, today)));
  const items = LEGEND.filter(([st]) => shown.has(st)).map(([st, label]) => [BAR[st], label] as const);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', marginTop: 16 }}>
      {items.map(([color, label]) => (
        <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: POOL_C.muted }}>
          <span aria-hidden style={{ width: 14, height: 6, borderRadius: 999, background: color, boxShadow: color === POOL_C.ahead ? AHEAD_RING : undefined }} />
          {label}
        </span>
      ))}
    </div>
  );
}
