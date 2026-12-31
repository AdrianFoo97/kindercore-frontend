import { useParams, useSearchParams } from 'react-router-dom';
import { useAnnualBonusSummary } from '../hooks/useAnnualBonusSummary.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { PoolDetail } from './profitSharing/PoolDetail.js';
import { LoadState } from './rewards/rewardsUi.js';
import { NOTHING_PUBLISHED } from './teacherPay/PoolMonthTrack.js';
import { RefreshFailedLine, StaffStateCard } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_H1 } from '../components/common/staffTheme.js';

// ─────────────────────────────────────────────────────────────────────────────
// Annual Bonus — a year's TEAM bonus pool as Finance published it: the
// pool so far, which published months hit target, and one line on whether
// this person is in the split. Never a personal share: it isn't final until
// payout, and the split is by weight only. Same shape as
// TeacherMyCompensationPoolsPage.tsx, year-scoped (12 months, rows of 4). The
// admin AnnualBonusPage.tsx has the picker, exclusions and distribution table.
// This year, or ?year=2026 from a bell or board line on an earlier year (ADR 0092;
// no picker). "This year" is the server's, never the phone's clock.
// ─────────────────────────────────────────────────────────────────────────────

/** "2026" → 2026; anything else → undefined (the server's default: this year). */
const parseYear = (v: string | null): number | undefined => (v && /^\d{4}$/.test(v) ? Number(v) : undefined);

export default function TeacherMyAnnualBonusPage() {
  const { id } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const {
    year, thisYear, thisQuarter, monthlyPools, poolAmount, hitsCount, elapsedCount,
    eligibility, appraisal, isLoading, failed, refused, retrying, retry, refreshFailed, refreshing, refresh,
  } = useAnnualBonusSummary(id, parseYear(params.get('year')));
  const current = thisYear === null || year === thisYear;
  // Keeps `from` (opened from the board: the Notices tab stays lit).
  const seeThisYear = () => setParams(p => { const next = new URLSearchParams(p); next.delete('year'); return next; }, { replace: true });

  // The layout paints the staff wash and sets the font.
  const pageStyle: React.CSSProperties = {
    paddingTop: TEACHER_CONTENT_TOP,
    paddingRight: 16,
    paddingBottom: 40,
    paddingLeft: 16,
    minHeight: '100vh',
    color: STAFF.ink,
  };

  return (
    <div style={pageStyle}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {/* Page title — lives here as plain content, not in the shared
            floating bar (which suppresses its own at-rest title for
            every teacher page now — see TeacherTopBar.tsx's
            collapsed-only title). Same treatment as Home/Pay hub/Guides. */}
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4 }}>Annual bonus</h1>

        <LoadState loading={isLoading} error={failed} busy={retrying} onRetry={retry} what="the annual bonus" />
        {/* ?year= the server refuses (before anything was published, or ahead): Retry can't help. */}
        {refused && <StaffStateCard title={NOTHING_PUBLISHED} action={{ label: 'See this year', onClick: seeThisYear }} />}

        {refreshFailed && (
          <div style={{ marginBottom: 12 }}><RefreshFailedLine what="the annual bonus" onRetry={refresh} busy={refreshing} /></div>
        )}

        {!isLoading && !failed && !refused && (
          <PoolDetail
            pool="annualBonus" periodLabel={String(year)} periodWord={current ? 'this year' : `in ${year}`} past={!current}
            thisQuarter={thisQuarter} year={year} months={monthlyPools} poolAmount={poolAmount} hitsCount={hitsCount} publishedCount={elapsedCount}
            eligibility={eligibility} appraisal={appraisal}
          />
        )}
      </div>
    </div>
  );
}
