import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faCoins, faTrophy, type IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { useTeamPoolSummary } from '../../hooks/useTeamPoolSummary.js';
import { useAnnualBonusSummary } from '../../hooks/useAnnualBonusSummary.js';
import { poolTiming, serverToday } from './PoolMonthTrack.js';
import type { PoolMonthStatus, PoolQuarter } from '../../api/finance.js';
import { LoadState } from '../rewards/rewardsUi.js';
import { RefreshFailedLine } from '../../components/common/StaffStateCard.js';
import { STAFF, STAFF_CARD, STAFF_H2 } from '../../components/common/staffTheme.js';

// The TEAM pools on My Pay (UI-CONVENTIONS §5 "Team pools on Pay"; layout from the user's mock-up, 2026-12-24): a
// "Team pools" heading, then one card with two rows — Profit sharing (its latest published quarter) and Annual bonus
// (this year) — each the pool's published total and one link to its page, where the months are shown. Never a personal
// share — it isn't final until payout. Behind SHOW_TEACHER_POOLS_ON_PAY (the caller checks).

export default function PoolPreviews({ teacherId }: { teacherId: string }) {
  const team = useTeamPoolSummary(teacherId);
  const annual = useAnnualBonusSummary(teacherId);
  // "Now" is the server's quarter, never the phone's clock.
  const thisQuarter = team.quarters[team.quarters.length - 1] ?? annual.thisQuarter;
  return (
    <section aria-labelledby="pay-pools">
      {/* Heading and the one line under it are the user's words (2026-12-30): the RM figures are the team's, not theirs. */}
      <h2 id="pay-pools" style={STAFF_H2}>Team incentive pools</h2>
      <p style={{ margin: '-8px 2px 12px', fontSize: 13, color: STAFF.dusk }}>Amounts shown are team totals.</p>
      {team.isLoading || team.failed ? (
        <LoadState loading={team.isLoading} error={team.failed} busy={team.retrying} onRetry={team.retry} what="the pools" />
      ) : (
        <ul style={{ ...STAFF_CARD, listStyle: 'none', margin: 0, padding: '0 16px' }}>
          <PoolRow first to={`/teachers/${teacherId}/my-compensation/pools`} icon={faCoins} title="Profit sharing"
            period={`Q${team.quarterIdx + 1} ${team.year}`} year={team.year} months={team.monthlyPools} thisQuarter={thisQuarter}
            poolAmount={team.poolAmount} publishedCount={team.elapsedCount} />
          <PoolRow to={`/teachers/${teacherId}/my-compensation/annual-bonus`} icon={faTrophy} title="Annual bonus"
            period={String(annual.year)} year={annual.year} months={annual.monthlyPools} thisQuarter={thisQuarter}
            poolAmount={annual.poolAmount} publishedCount={annual.elapsedCount} />
        </ul>
      )}
      {team.refreshFailed && (
        <div style={{ marginTop: 8 }}><RefreshFailedLine what="the pools" onRetry={team.refresh} busy={team.refreshing} /></div>
      )}
    </section>
  );
}

/** One pool: icon, name, "Q2 2026 · Quarter ended", the published team total (or "Not published yet"), ›. */
function PoolRow({ to, icon, title, period, year, months, thisQuarter, poolAmount, publishedCount, first = false }: {
  to: string; icon: IconDefinition; title: string; period: string; year: number; months: PoolMonthStatus[]; thisQuarter: PoolQuarter | null;
  poolAmount: number; publishedCount: number; first?: boolean;
}) {
  const { left } = poolTiming(months, year, serverToday(thisQuarter));
  const status = left > 0 ? 'In progress' : months.length <= 3 ? 'Quarter ended' : 'Year ended';
  const amount = publishedCount === 0 ? null : `RM ${amountText(poolAmount)}`;
  return (
    <li style={{ position: 'relative' }}>
      {!first && <span aria-hidden style={{ position: 'absolute', top: 0, left: 54, right: 0, height: 1, background: STAFF.hairline }} />}
      <Link to={to} aria-label={`${title}, ${period}, ${status}, ${amount ? `team total ${amount}` : 'not published yet'}`} style={{
        display: 'flex', alignItems: 'center', gap: 14, minHeight: 64, padding: '12px 0', textDecoration: 'none', color: 'inherit',
      }}>
        <span aria-hidden style={{ width: 40, height: 40, borderRadius: '50%', background: STAFF.lilac, color: STAFF.violet, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17 }}>
          <FontAwesomeIcon icon={icon} />
        </span>
        <span aria-hidden style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: STAFF.plum }}>{title}</span>
          <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: STAFF.dusk }}>{period} · {status}</span>
        </span>
        <span aria-hidden style={{ fontSize: amount ? 15 : 13, fontWeight: amount ? 800 : 600, color: amount ? STAFF.plum : STAFF.dusk, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          {amount ?? 'Not published yet'}
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: STAFF.chevron }} />
      </Link>
    </li>
  );
}

/** Ringgit with thousands separators: whole ringgit when there are no sen. */
function amountText(rm: number): string {
  const whole = Number.isInteger(rm);
  return rm.toLocaleString('en-MY', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}
