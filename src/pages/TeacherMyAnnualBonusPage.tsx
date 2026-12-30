import { useParams } from 'react-router-dom';
import { useAnnualBonusSummary } from '../hooks/useAnnualBonusSummary.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { PoolDetail } from './profitSharing/PoolDetail.js';
import { LoadState } from './rewards/rewardsUi.js';

// ─────────────────────────────────────────────────────────────────────────────
// Annual Bonus — this year's TEAM bonus pool as Finance published it: the
// pool so far, which published months hit target, and one line on whether
// this person is in the split. Never a personal share: it isn't final until
// payout, and the split is by weight only. Same shape as
// TeacherMyCompensationPoolsPage.tsx, year-scoped (12 months, rows of 4). The
// admin AnnualBonusPage.tsx has the picker, exclusions and distribution table.
// ─────────────────────────────────────────────────────────────────────────────

const FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const C = {
  bg: '#f8fafc',
  text: '#475569',
  textStrong: '#334155',
};

export default function TeacherMyAnnualBonusPage() {
  const { id } = useParams<{ id: string }>();
  const {
    year, monthlyPools, poolAmount, hitsCount, elapsedCount,
    eligibility, appraisal, isLoading, isError, refetch,
  } = useAnnualBonusSummary(id);

  const pageStyle: React.CSSProperties = {
    paddingTop: TEACHER_CONTENT_TOP,
    paddingRight: 16,
    paddingBottom: 40,
    paddingLeft: 16,
    minHeight: '100vh',
    fontFamily: FONT,
    color: C.text,
    background: C.bg,
  };

  return (
    <div style={pageStyle}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {/* Page title — lives here as plain content, not in the shared
            floating bar (which suppresses its own at-rest title for
            every teacher page now — see TeacherTopBar.tsx's
            titleMovedToPage). Same treatment as Home/Pay hub/Guides. */}
        <h1 style={{
          margin: '0 0 16px', paddingLeft: 4, fontSize: 30, fontWeight: 800,
          color: C.textStrong, letterSpacing: '-0.02em',
        }}>
          Annual Bonus
        </h1>

        <LoadState loading={isLoading} error={isError} onRetry={refetch} what="the annual bonus" />

        {!isLoading && !isError && (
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
