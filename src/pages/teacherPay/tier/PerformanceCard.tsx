import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faAward, faChevronRight, faStar } from '@fortawesome/free-solid-svg-icons';
import { TIER_COLORS, tierFor, type TierRules } from './payTier.js';
import { CARD_LINK } from '../CardCue.js';
import { SR_ONLY } from '../../../utils/srOnly.js';

// My Pay → "Performance score" (layout from the user's mock-up, 2026-12-24): the appraisal score out of 100 with the
// tier it puts them on, one slim track filled to the score (a dot where they are, a gold tick at High Performer), and
// how many points to the next tier. The whole card is one link to Benefits & Perks. Benefits & Perks keeps TierCard.
// Not appraised yet (`scored` false): "No score yet" in place of 0/100 and an empty track, so a new joiner doesn't read
// a failing grade (designer review, 2026-12-25).

const C = { card: '#ffffff', border: '#eceef2', text: '#0f172a', strong: '#334155', muted: '#64748b', track: '#e8eaee' };

export default function PerformanceCard({ score, scored = true, month, rules, to }: { score: number; scored?: boolean; month?: string | null; rules: TierRules; to: string }) {
  const tier = tierFor(score, rules);
  const high = tier.key === 'high';
  const pct = Math.max(0, Math.min(100, score));
  const hm = Math.max(0, Math.min(100, rules.highPerformerAppraisalThreshold));
  const fill = high ? TIER_COLORS.gold : TIER_COLORS.primary;
  const next = !scored
    ? <>Your first appraisal sets your tier.</>
    : tier.nextLabel
    ? <><strong style={{ color: '#6d28d9', fontWeight: 800 }}>{tier.pointsToNext} more {tier.pointsToNext === 1 ? 'point' : 'points'}</strong> to reach {tier.nextLabel}</>
    : <strong style={{ color: TIER_COLORS.goldDeep, fontWeight: 800 }}>Top tier reached</strong>;
  return (
    <Link to={to} className={high ? `${CARD_LINK} is-gold` : CARD_LINK} style={{
      display: 'block', position: 'relative', textDecoration: 'none', color: 'inherit', marginBottom: 32,
      background: C.card, border: `1px solid ${C.border}`, borderRadius: 20, padding: '18px 20px 20px',
      boxShadow: '0 1px 2px rgba(15,23,42,0.05), 0 6px 16px rgba(15,23,42,0.06)',
    }}>
      <span style={SR_ONLY}>{scored ? `Performance score ${score} of 100${month ? ` from the ${month} appraisal` : ''}, ${tier.label}. ` : 'No performance score yet. '}See benefits</span>
      <div aria-hidden>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: C.muted }}>Performance score</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {/* The score is their latest appraised month, not an average: say which (user, 2026-12-29). */}
            {scored && month && <span style={{ fontSize: 13, color: C.muted, whiteSpace: 'nowrap' }}>{month} appraisal</span>}
            <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 13, color: C.muted }} />
          </span>
        </div>
        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          {scored ? (
            <div style={{ display: 'flex', alignItems: 'baseline', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ fontSize: 24, lineHeight: 1, fontWeight: 800, color: C.text, letterSpacing: '-0.02em' }}>{score}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: C.muted }}>/100</span>
            </div>
          ) : (
            <span style={{ fontSize: 15, fontWeight: 700, color: C.muted, lineHeight: '24px' }}>No score yet</span>
          )}
          {scored && <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 10,
            background: high ? TIER_COLORS.goldSoft : tier.key === 'performer' ? TIER_COLORS.primarySoft : TIER_COLORS.slateSoft,
            color: high ? TIER_COLORS.goldDeep : tier.key === 'performer' ? '#4f46e5' : C.strong, fontSize: 13, fontWeight: 800,
          }}>
            <FontAwesomeIcon icon={high ? faStar : faAward} />
            {tier.label}
          </span>}
        </div>
        <div style={{ position: 'relative', height: 20, marginTop: 18 }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 6, height: 8, borderRadius: 999, background: C.track }} />
          {scored && <div style={{ position: 'absolute', left: 0, top: 6, height: 8, width: `${pct}%`, borderRadius: 999, background: fill }} />}
          {!high && <div style={{ position: 'absolute', top: 2, left: `${hm}%`, width: 3, height: 16, borderRadius: 2, transform: 'translateX(-50%)', background: TIER_COLORS.gold }} />}
          {scored && <div style={{
            position: 'absolute', top: 0, left: `clamp(10px, ${pct}%, calc(100% - 10px))`, transform: 'translateX(-50%)',
            width: 20, height: 20, boxSizing: 'border-box', borderRadius: 999, background: fill, border: '3px solid #fff',
            boxShadow: '0 1px 4px rgba(15,23,42,0.25)',
          }} />}
        </div>
        <div style={{ marginTop: 12, fontSize: 13, color: C.muted }}>{next}</div>
      </div>
    </Link>
  );
}
