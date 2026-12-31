import { useId } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import type { PoolAppraisal, PoolEligibility, PoolMonthStatus, PoolQuarter } from '../../api/finance.js';
import { eligibilityLine } from './publishState.js';
import { POOL_C, PoolMonthTrack, PoolTrackLegend, poolTiming, serverToday } from '../teacherPay/PoolMonthTrack.js';
import { STAFF_CARD, STAFF_H3, STAFF_RADIUS } from '../../components/common/staffTheme.js';

// The body of a staff pool page (Profit sharing pool, Annual bonus), in the staff look (v5): the TEAM pool as
// Finance published it with its months, then the person's average appraisal against the minimum (ADR 0066, FB-145 —
// display only: it never says they will or won't be paid). Never a personal share.

/** White, radius 24, no border or shadow; the pool card is the page's hero (radius 28). */
const cardStyle: React.CSSProperties = { ...STAFF_CARD, padding: '20px 16px' };
/** A card's heading: the page's first level under its <h1>, styled as H3. */
const cardHeading: React.CSSProperties = { ...STAFF_H3, margin: 0 };
/** Half the widest "needed" label ("100 needed", 12 px bold), so it can be clamped inside the card. */
const NEEDED_HALF = 36;
/** The line under a card's heading. */
const subLine: React.CSSProperties = { marginTop: 4, fontSize: 14, fontWeight: 600, color: POOL_C.muted };

export function PoolDetail({ pool, periodLabel, periodWord, past = false, thisQuarter, year, months, poolAmount, hitsCount, publishedCount, eligibility, appraisal }: {
  pool: 'teamPool' | 'annualBonus';
  /** "Q2 2026" or "2026". */
  periodLabel: string;
  /** "this quarter", "this year", "in Q3 2026"… */
  periodWord: string;
  /** A period that isn't this one: "You were eligible in 2026" (ADR 0092). */
  past?: boolean;
  /** The server's current quarter (the reply's last `quarters` entry): "now" for the months, never the phone's clock. */
  thisQuarter: PoolQuarter | null;
  year: number; months: PoolMonthStatus[];
  poolAmount: number; hitsCount: number; publishedCount: number;
  eligibility: PoolEligibility | null; appraisal: PoolAppraisal | null;
}) {
  const { left } = poolTiming(months, year, serverToday(thisQuarter));
  const unit = pool === 'teamPool' ? 'Quarter' : 'Year';
  const status = left > 0 ? `${left} ${left === 1 ? 'month' : 'months'} to go` : `${unit} ended`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section style={{ ...cardStyle, borderRadius: STAFF_RADIUS.hero }}>
        <h2 style={cardHeading}>Team pool</h2>
        <div style={subLine}>{periodLabel} · {status}</div>
        {publishedCount === 0 ? (
          <div style={{ marginTop: 16, fontSize: 17, fontWeight: 800, color: POOL_C.textStrong }}>Nothing published yet</div>
        ) : (
          <>
            <div style={{ marginTop: 16, display: 'flex', alignItems: 'baseline', gap: 6, fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ fontSize: 18, fontWeight: 800, color: POOL_C.textStrong }}>RM</span>
              <span style={{ fontSize: 40, fontWeight: 800, color: POOL_C.textStrong, letterSpacing: '-0.03em', lineHeight: 1 }}>
                {poolAmount.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: POOL_C.muted }}>
              {hitsCount} of {publishedCount} published {publishedCount === 1 ? 'month' : 'months'} hit target
            </div>
          </>
        )}
        <div style={{ marginTop: 20 }}>
          <PoolMonthTrack months={months} year={year} thisQuarter={thisQuarter} large />
        </div>
        <PoolTrackLegend months={months} year={year} thisQuarter={thisQuarter} />
      </section>

      {eligibility && (eligibility === 'excluded' || !appraisal
        ? <p style={{ margin: '0 4px', fontSize: 14, fontWeight: 600, color: POOL_C.muted }}>{eligibilityLine(eligibility, pool, periodWord, past)}</p>
        : <AppraisalCard appraisal={appraisal} periodWord={periodWord} />)}
    </div>
  );
}

/** The person's average appraisal for the period on a 0–100 bar, with the minimum marked — the tier card's look. */
function AppraisalCard({ appraisal, periodWord }: { appraisal: PoolAppraisal; periodWord: string }) {
  const { min, average, met } = appraisal;
  const headingId = useId();
  return (
    <section style={cardStyle} aria-labelledby={headingId}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <h2 id={headingId} style={cardHeading}>Average appraisal</h2>
          <div style={subLine}>{periodWord[0].toUpperCase() + periodWord.slice(1)}</div>
        </div>
        <span style={{ fontSize: 30, fontWeight: 800, color: average === null ? POOL_C.muted : POOL_C.textStrong, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
          {average ?? '–'}
        </span>
      </div>
      <div style={{ position: 'relative', marginTop: 16, height: 12, borderRadius: 999, background: POOL_C.waiting }}>
        {average !== null && (
          <div style={{ position: 'absolute', inset: 0, width: `${Math.min(100, Math.max(0, average))}%`, borderRadius: 999, background: met ? POOL_C.p : POOL_C.missBar }} />
        )}
        <div aria-hidden style={{ position: 'absolute', top: -4, bottom: -4, left: `calc(${min}% - 1px)`, width: 2, borderRadius: 1, background: POOL_C.textStrong }} />
      </div>
      <div style={{ position: 'relative', height: 16, marginTop: 6 }}>
        {/* Centred on the marker, clamped so "100 needed" or "2 needed" never clips at the card's edge. */}
        <span style={{ position: 'absolute', left: `clamp(${NEEDED_HALF}px, ${min}%, calc(100% - ${NEEDED_HALF}px))`, transform: 'translateX(-50%)', fontSize: 12, fontWeight: 800, color: POOL_C.textStrong, whiteSpace: 'nowrap' }}>
          {min} needed
        </span>
      </div>
      <div style={{ marginTop: 12, fontSize: 14, fontWeight: 700, color: met ? '#047857' : POOL_C.muted, display: 'flex', alignItems: 'center', gap: 6 }}>
        {met && <FontAwesomeIcon icon={faCircleCheck} style={{ fontSize: 14 }} />}
        {average === null ? `No appraisal yet ${periodWord}` : met ? `Meets the ${min} needed` : `Below the ${min} needed`}
      </div>
    </section>
  );
}
