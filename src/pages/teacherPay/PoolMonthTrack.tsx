import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { PoolMonthStatus } from '../../api/finance.js';
import { poolTrackLabel, MONTH_NAMES } from '../profitSharing/publishState.js';

// A pool's months as slim bars — one look on the My Pay cards and on the two pool pages. Hit = indigo, missed = red,
// a past month Finance hasn't published = grey, a month still to come = paler. On a quarter each name carries ✓ / ×, so
// the record never rests on colour alone; the year track's legend (pages) and its caption say it in words.

export const POOL_C = {
  p: '#5a67d8',
  pSoft: '#5a67d814',
  gold: '#eab308',
  textStrong: '#334155',
  muted: '#64748b',
  waiting: '#e2e8f0',
  ahead: '#f1f5f9',
  missBar: '#fca5a5',
  miss: '#b91c1c',
  card: '#ffffff',
  cardBorder: '#eceef2',
};

type MonthState = 'hit' | 'missed' | 'waiting' | 'ahead';

/** The month we're in (12 = the period is past, -1 = still ahead) and how many months aren't over yet. */
export function poolTiming(months: PoolMonthStatus[], year: number, today = new Date()) {
  const nowIdx = year === today.getFullYear() ? today.getMonth() : year < today.getFullYear() ? 12 : -1;
  return { nowIdx, left: months.filter(m => m.monthIdx >= nowIdx).length };
}

function stateOf(m: PoolMonthStatus, nowIdx: number): MonthState {
  if (!m.isForecast) return m.hit ? 'hit' : 'missed';
  return m.monthIdx > nowIdx ? 'ahead' : 'waiting';
}

const BAR: Record<MonthState, string> = { hit: POOL_C.p, missed: POOL_C.missBar, waiting: POOL_C.waiting, ahead: POOL_C.ahead };

/** The bars and month names; `large` on the pool pages (taller bars). The month we're in has its name in dark. */
export function PoolMonthTrack({ months, year, large = false }: { months: PoolMonthStatus[]; year: number; large?: boolean }) {
  const today = new Date();
  const { nowIdx } = poolTiming(months, year, today);
  const short = months.length <= 3;
  return (
    <div role="img" aria-label={poolTrackLabel(months, year, today)} style={{ display: 'flex', gap: short ? 6 : 4 }}>
      {months.map(m => {
        const st = stateOf(m, nowIdx);
        const marked = st === 'hit' || st === 'missed';
        const now = m.monthIdx === nowIdx;
        return (
          <div key={m.monthIdx} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div style={{ width: '100%', height: large ? 10 : 8, borderRadius: 999, background: BAR[st] }} />
            <span style={{
              fontSize: 11, fontWeight: marked || now ? 800 : 700, whiteSpace: 'nowrap',
              color: st === 'hit' ? POOL_C.p : st === 'missed' ? POOL_C.miss : now ? POOL_C.textStrong : POOL_C.muted,
              display: 'inline-flex', alignItems: 'center', gap: 4,
            }}>
              {short && marked && <FontAwesomeIcon icon={st === 'hit' ? faCheck : faXmark} style={{ fontSize: 10 }} />}
              {short ? MONTH_NAMES[m.monthIdx].slice(0, 3) : MONTH_NAMES[m.monthIdx][0]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const LEGEND: [MonthState, string][] = [['hit', 'Hit target'], ['missed', 'Missed'], ['waiting', 'Not published'], ['ahead', 'Still to come']];

/** What each bar colour means, in words — under the track on the pool pages; only the kinds the track actually shows. */
export function PoolTrackLegend({ months, year }: { months: PoolMonthStatus[]; year: number }) {
  const { nowIdx } = poolTiming(months, year);
  const shown = new Set(months.map(m => stateOf(m, nowIdx)));
  const items = LEGEND.filter(([st]) => shown.has(st)).map(([st, label]) => [BAR[st], label] as const);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 14 }}>
      {items.map(([color, label]) => (
        <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: POOL_C.muted }}>
          <span aria-hidden style={{ width: 14, height: 6, borderRadius: 999, background: color, border: color === POOL_C.ahead ? '1px solid #e2e8f0' : 'none' }} />
          {label}
        </span>
      ))}
    </div>
  );
}
