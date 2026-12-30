import { useParams, useSearchParams } from 'react-router-dom';
import SegmentedControl from '../components/common/SegmentedControl.js';
import type { PoolQuarter } from '../api/finance.js';
import { useTeamPoolSummary } from '../hooks/useTeamPoolSummary.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { PoolDetail } from './profitSharing/PoolDetail.js';
import { LoadState } from './rewards/rewardsUi.js';
import { RefreshFailedLine } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_H1 } from '../components/common/staffTheme.js';

// ─────────────────────────────────────────────────────────────────────────────
// Profit Sharing Pool — this quarter's TEAM pool as Finance published it: the
// pool so far, which published months hit target, and one line on whether
// this person is in the split. Never a personal share: it isn't final until
// payout (months not worked yet, people left out, HR corrections), and the
// split is by weight only. The last four quarters can be picked (ADR 0064;
// ?quarter=2026-Q3, opening on the latest one with a published month). No exclude controls, no
// distribution table — the admin ProfitSharingPage.tsx has those. The "!" in
// the top bar (TeacherTopBar.tsx's POOL_INFO) explains the caveats once.
// ─────────────────────────────────────────────────────────────────────────────

const quarterKey = (q: PoolQuarter) => `${q.year}-Q${q.quarterIdx + 1}`;

/** "2026-Q3" → { year: 2026, quarterIdx: 2 }; anything else → undefined (the server's default). */
function parseQuarter(v: string | null): PoolQuarter | undefined {
  const m = v?.match(/^(\d{4})-Q([1-4])$/);
  return m ? { year: Number(m[1]), quarterIdx: Number(m[2]) - 1 } : undefined;
}

export default function TeacherMyCompensationPoolsPage() {
  const { id } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const {
    year, quarterIdx, monthlyPools, poolAmount, hitsCount, elapsedCount,
    quarters, eligibility, appraisal, isLoading, failed, retrying, retry, refreshFailed, refreshing, refresh,
  } = useTeamPoolSummary(id, parseQuarter(params.get('quarter')));
  // The picker marks the quarter on screen, not the one asked for: when a picked quarter can’t load, the last good one
  // stays (usePayPoolsShown) and the picker snaps back to it. ?quarter= keeps what was asked, so Retry reads that quarter;
  // tapping the shown one asks for it again and clears the error.
  const shown = quarterKey({ year, quarterIdx });
  const isCurrent = quarters.length > 0 && quarterKey(quarters[quarters.length - 1]) === shown;
  // Every segment reads the same way: "Q1 · Q2 · Q3 · Q4" in one year (the card below names it), or "Q2 ’26 … Q1 ’27"
  // when the four span two years.
  const oneYear = quarters.every(q => q.year === quarters[0]?.year);
  const segments = quarters.map(q => ({
    key: quarterKey(q),
    label: oneYear ? `Q${q.quarterIdx + 1}` : `Q${q.quarterIdx + 1} ’${String(q.year).slice(2)}`,
  }));
  // Keeps `from` (opened from the board: the Notices tab stays lit).
  const pickQuarter = (key: string) => setParams(p => { const next = new URLSearchParams(p); next.set('quarter', key); return next; }, { replace: true });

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
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4 }}>Profit sharing pool</h1>

        {segments.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <SegmentedControl tone="staff" ariaLabel="Quarter" segments={segments} value={shown} onChange={pickQuarter} />
          </div>
        )}

        <LoadState loading={isLoading} error={failed} busy={retrying} onRetry={retry} what="the profit sharing pool" />

        {/* A quarter that couldn’t load leaves the last one shown: say so, with Retry (it reads the quarter asked for). */}
        {refreshFailed && (
          <div style={{ marginBottom: 12 }}><RefreshFailedLine what="the profit sharing pool" onRetry={refresh} busy={refreshing} /></div>
        )}

        {!isLoading && !failed && (
          <PoolDetail
            pool="teamPool" periodLabel={`Q${quarterIdx + 1} ${year}`} periodWord={isCurrent ? 'this quarter' : `in Q${quarterIdx + 1} ${year}`}
            year={year} months={monthlyPools} poolAmount={poolAmount} hitsCount={hitsCount} publishedCount={elapsedCount}
            eligibility={eligibility} appraisal={appraisal}
          />
        )}
      </div>
    </div>
  );
}
