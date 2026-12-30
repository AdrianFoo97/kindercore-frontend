import { useParams } from 'react-router-dom';
import { useAnnualBonusSummary } from '../hooks/useAnnualBonusSummary.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { PoolDetail } from './profitSharing/PoolDetail.js';
import { LoadState } from './rewards/rewardsUi.js';
import { RefreshFailedLine } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_H1 } from '../components/common/staffTheme.js';

// ─────────────────────────────────────────────────────────────────────────────
// Annual Bonus — this year's TEAM bonus pool as Finance published it: the
// pool so far, which published months hit target, and one line on whether
// this person is in the split. Never a personal share: it isn't final until
// payout, and the split is by weight only. Same shape as
// TeacherMyCompensationPoolsPage.tsx, year-scoped (12 months, rows of 4). The
// admin AnnualBonusPage.tsx has the picker, exclusions and distribution table.
// ─────────────────────────────────────────────────────────────────────────────

export default function TeacherMyAnnualBonusPage() {
  const { id } = useParams<{ id: string }>();
  const {
    year, monthlyPools, poolAmount, hitsCount, elapsedCount,
    eligibility, appraisal, isLoading, failed, retrying, retry, refreshFailed, refreshing, refresh,
  } = useAnnualBonusSummary(id);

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

        {refreshFailed && (
          <div style={{ marginBottom: 12 }}><RefreshFailedLine what="the annual bonus" onRetry={refresh} busy={refreshing} /></div>
        )}

        {!isLoading && !failed && (
          <PoolDetail
            pool="annualBonus" periodLabel={String(year)} periodWord={year === new Date().getFullYear() ? 'this year' : `in ${year}`}
            year={year} months={monthlyPools} poolAmount={poolAmount} hitsCount={hitsCount} publishedCount={elapsedCount}
            eligibility={eligibility} appraisal={appraisal}
          />
        )}
      </div>
    </div>
  );
}
