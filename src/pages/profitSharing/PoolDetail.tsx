import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import type { PoolAppraisal, PoolEligibility, PoolMonthStatus } from '../../api/finance.js';
import { eligibilityLine } from './publishState.js';
import { POOL_C, PoolMonthTrack, PoolTrackLegend, poolTiming } from '../teacherPay/PoolMonthTrack.js';

// The body of a staff pool page (Profit Sharing Pool, Annual Bonus), in the My Pay cards' look: the TEAM pool as
// Finance published it with its months, then the person's average appraisal against the minimum (ADR 0066, FB-145 —
// display only: it never says they will or won't be paid). Never a personal share.

const cardStyle: React.CSSProperties = {
  background: POOL_C.card, border: `1px solid ${POOL_C.cardBorder}`, borderRadius: 18,
  padding: '16px 16px 18px', boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
};
const eyebrow: React.CSSProperties = { fontSize: 11, fontWeight: 800, color: POOL_C.muted, textTransform: 'uppercase', letterSpacing: '0.1em' };

export function PoolDetail({ pool, periodLabel, periodWord, year, months, poolAmount, hitsCount, publishedCount, eligibility, appraisal }: {
  pool: 'teamPool' | 'annualBonus';
  /** "Q2 2026" or "2026". */
  periodLabel: string;
  /** "this quarter", "this year", "in Q3 2026"… */
  periodWord: string;
  year: number; months: PoolMonthStatus[];
  poolAmount: number; hitsCount: number; publishedCount: number;
  eligibility: PoolEligibility | null; appraisal: PoolAppraisal | null;
}) {
  const { left } = poolTiming(months, year);
  const unit = pool === 'teamPool' ? 'Quarter' : 'Year';
  const status = left > 0 ? `${left} ${left === 1 ? 'month' : 'months'} to go` : `${unit} ended`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section style={cardStyle}>
        <div style={eyebrow}>Team pool · {periodLabel}</div>
        <div style={{ marginTop: 3, fontSize: 12, fontWeight: 600, color: POOL_C.muted }}>{status}</div>
        {publishedCount === 0 ? (
          <div style={{ marginTop: 16, fontSize: 17, fontWeight: 800, color: POOL_C.textStrong }}>Nothing published yet</div>
        ) : (
          <>
            <div style={{ marginTop: 14, display: 'flex', alignItems: 'baseline', gap: 7, fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: POOL_C.gold }}>RM</span>
              <span style={{ fontSize: 38, fontWeight: 800, color: POOL_C.textStrong, letterSpacing: '-0.03em', lineHeight: 1 }}>
                {poolAmount.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div style={{ marginTop: 6, fontSize: 13, fontWeight: 600, color: POOL_C.muted }}>
              {hitsCount} of {publishedCount} published {publishedCount === 1 ? 'month' : 'months'} hit target
            </div>
          </>
        )}
        <div style={{ marginTop: 18 }}>
          <PoolMonthTrack months={months} year={year} large />
        </div>
        <PoolTrackLegend months={months} year={year} />
      </section>

      {eligibility && (eligibility === 'excluded' || !appraisal
        ? <p style={{ margin: '2px 4px 0', fontSize: 13, fontWeight: 600, color: '#475569' }}>{eligibilityLine(eligibility, pool, periodWord)}</p>
        : <AppraisalCard appraisal={appraisal} periodWord={periodWord} />)}
    </div>
  );
}

/** The person's average appraisal for the period on a 0–100 bar, with the minimum marked — the tier card's look. */
function AppraisalCard({ appraisal, periodWord }: { appraisal: PoolAppraisal; periodWord: string }) {
  const { min, average, met } = appraisal;
  return (
    <section style={cardStyle} aria-label="Average appraisal">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <div style={eyebrow}>Average appraisal</div>
          <div style={{ marginTop: 3, fontSize: 12, fontWeight: 600, color: POOL_C.muted }}>{periodWord[0].toUpperCase() + periodWord.slice(1)}</div>
        </div>
        <span style={{ fontSize: 30, fontWeight: 800, color: average === null ? POOL_C.muted : POOL_C.textStrong, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
          {average ?? '–'}
        </span>
      </div>
      <div style={{ position: 'relative', marginTop: 14, height: 10, borderRadius: 999, background: POOL_C.ahead }}>
        {average !== null && (
          <div style={{ position: 'absolute', inset: 0, width: `${Math.min(100, Math.max(0, average))}%`, borderRadius: 999, background: met ? POOL_C.p : POOL_C.missBar }} />
        )}
        <div aria-hidden style={{ position: 'absolute', top: -4, bottom: -4, left: `calc(${min}% - 1px)`, width: 2, borderRadius: 1, background: POOL_C.textStrong }} />
      </div>
      <div style={{ position: 'relative', height: 16, marginTop: 6 }}>
        <span style={{ position: 'absolute', left: `${min}%`, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 800, color: POOL_C.textStrong, whiteSpace: 'nowrap' }}>
          {min} needed
        </span>
      </div>
      <div style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: met ? '#047857' : POOL_C.muted, display: 'flex', alignItems: 'center', gap: 6 }}>
        {met && <FontAwesomeIcon icon={faCircleCheck} />}
        {average === null ? `No appraisal yet ${periodWord}` : met ? `Meets the ${min} needed` : `Below the ${min} needed`}
      </div>
    </section>
  );
}
