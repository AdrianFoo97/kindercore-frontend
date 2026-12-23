import { useParams } from 'react-router-dom';
import { useTeamPoolSummary } from '../hooks/useTeamPoolSummary.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { eligibilityLine, staffMonthState } from './profitSharing/publishState.js';
import { StaffMonthChip } from './profitSharing/StaffMonthChip.js';
import { LoadState } from './rewards/rewardsUi.js';
import { formatMoney } from '../utils/money.js';

// ─────────────────────────────────────────────────────────────────────────────
// Profit Sharing Pool — this quarter's TEAM pool as Finance published it: the
// pool so far, which published months hit target, and one line on whether
// this person is in the split. Never a personal share: it isn't final until
// payout (months not worked yet, people left out, HR corrections), and the
// split is by weight only. No year/quarter picker, no exclude controls, no
// distribution table — the admin ProfitSharingPage.tsx has those. The "!" in
// the top bar (TeacherTopBar.tsx's POOL_INFO) explains the caveats once.
// ─────────────────────────────────────────────────────────────────────────────

const FONT =
  '"Segoe UI", Roboto, Arial, sans-serif';

const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eceef2',
  text: '#475569',
  textStrong: '#334155',
  muted: '#64748b',
  pDeep: '#5b21b6',
};

export default function TeacherMyCompensationPoolsPage() {
  const { id } = useParams<{ id: string }>();
  const {
    year, quarterIdx, monthlyPools, poolAmount, hitsCount, elapsedCount,
    eligibility, isLoading, isError, refetch,
  } = useTeamPoolSummary(id);
  const nothingPublished = elapsedCount === 0;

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
          Profit Sharing Pool
        </h1>

        <LoadState loading={isLoading} error={isError} onRetry={refetch} what="the profit sharing pool" />

        {!isLoading && !isError && (
          <>
            <div style={{
              background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 16,
              padding: 16, boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
            }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Team pool so far · Q{quarterIdx + 1} {year}
              </div>
              {nothingPublished ? (
                <div style={{ marginTop: 8, fontSize: 15, fontWeight: 700, color: C.text }}>
                  Nothing published yet
                </div>
              ) : (
                <>
                  <div style={{ marginTop: 4, fontSize: 30, fontWeight: 800, color: C.pDeep, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                    {formatMoney(poolAmount)}
                  </div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 600, color: C.muted }}>
                    {hitsCount} of {elapsedCount} published {elapsedCount === 1 ? 'month' : 'months'} hit target
                  </div>
                </>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 16 }}>
                {monthlyPools.map(m => (
                  <StaffMonthChip key={m.monthIdx} monthIdx={m.monthIdx} state={staffMonthState(m, year, new Date())} />
                ))}
              </div>
            </div>

            {eligibility && (
              <p style={{ margin: '16px 4px 0', fontSize: 13, fontWeight: 600, color: C.text }}>
                {eligibilityLine(eligibility, 'teamPool')}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
