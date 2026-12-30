import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMedal, faStar } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_RADIUS } from '../../../components/common/staffTheme.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import { TIER_COLORS, tierFor, type TierRules } from './payTier.js';
import { GOLD } from '../benefits/benefitsTheme.js';
import CardCue, { CARD_CUE_ROOM, CARD_LINK } from '../CardCue.js';

// Pay → "Current tier": the tier they're on and the next one, then ONE 0–100
// appraisal track with the two settings-driven thresholds and a "you are
// here" marker at their score. Zones are sized to the real ranges (track
// 0→Performer, violet Performer→High, gold High→100), so a score at or above
// the high threshold clearly reads as High. A High Performer's card is dressed in
// gold, like the high-performer benefits. Used by the Pay hub — with `to`, the whole card is one link to Benefits &
// perks, ending "See benefits ›" — and by Benefits & perks itself, a plain section that never links to its own page.
// The staff look (v5): the page's hero — white, radius 28, no border or shadow; gold text is GOLD.deep, never the ring.

const C = { card: STAFF.card, muted: STAFF.dusk, track: STAFF.track };

/** The hero frame: white at radius 28, or the High Performer's gold dressing (meaning, as on Home's card). */
const frameOf = (premium: boolean, style?: React.CSSProperties): React.CSSProperties => ({
  background: premium ? GOLD.wash : C.card, border: premium ? `1px solid ${GOLD.border}` : 'none', borderRadius: STAFF_RADIUS.hero,
  padding: '20px 16px 16px', boxShadow: premium ? GOLD.glow : 'none', ...style,
});

const label: React.CSSProperties = { fontSize: 13, fontWeight: 700, color: C.muted, marginBottom: 4 };
const tick: React.CSSProperties = { position: 'absolute', fontSize: 12, fontVariantNumeric: 'tabular-nums' };

// Which appraisal the score is from ("Nov 2026 appraisal"), and "No score yet" before the first one — moved here from
// My Pay's old Performance score card (user, 2026-12-29 "if possible show which months"; BR-GMP-23).
export default function TierCard({ score, rules, style, to, scored = true, month }: {
  score: number; rules: TierRules; style?: React.CSSProperties;
  /** False before their first appraised month: the 0 isn't a real score. */ scored?: boolean;
  /** "Nov 2026" — the month the score is from. */ month?: string | null;
  /** Where the card leads (the Pay hub: Benefits & perks). Without it, a plain section. */
  to?: string;
}) {
  const tier = tierFor(score, rules);
  const premium = tier.key === 'high';
  const perfMin = rules.minimumAppraisalForEligibility;
  const highMin = rules.highPerformerAppraisalThreshold;
  const pct = Math.max(0, Math.min(100, score));
  const pm = Math.max(0, Math.min(100, perfMin));
  const hm = Math.max(0, Math.min(100, highMin));

  const frame = frameOf(premium, style);
  const body = !scored ? (
    <>
      <div style={label}>Current tier</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: C.muted, letterSpacing: '-0.01em' }}>No score yet</div>
      <div style={{ marginTop: 4, fontSize: 14, color: C.muted }}>Your first appraisal sets your tier.</div>
    </>
  ) : (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={label}>Current tier</div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 20, fontWeight: 800, lineHeight: '26px', color: tier.text, letterSpacing: '-0.01em' }}>
            <FontAwesomeIcon icon={tier.key === 'high' ? faStar : faMedal} aria-hidden style={{ fontSize: 16, color: tier.accent }} />
            {tier.label}
          </div>
        </div>
        {tier.nextLabel && (
          <div style={{ textAlign: 'right', minWidth: 0 }}>
            <div style={label}>Next</div>
            <div style={{ fontSize: 15, fontWeight: 700, lineHeight: '26px', color: STAFF.ink, whiteSpace: 'nowrap' }}>{tier.nextLabel}</div>
          </div>
        )}
      </div>

      <div role="img" aria-label={`Appraisal score ${score} of 100 — Performer from ${perfMin}, High Performer from ${highMin}`} style={{ position: 'relative', height: 28 }}>
        <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, transform: 'translateY(-50%)', height: 12, borderRadius: 999, overflow: 'hidden' }}>
          {/* The fixed zones, sized to the real thresholds. */}
          <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
            <div style={{ flex: Math.max(1, pm), background: C.track }} />
            <div style={{ flex: Math.max(1, hm - pm), background: `${TIER_COLORS.primary}33` }} />
            <div style={{ flex: Math.max(1, 100 - hm), background: `${GOLD.ring}33` }} />
          </div>
          {/* Filled to their score, in their tier's colour. */}
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${pct}%`, borderRadius: 999, background: tier.accent }} />
          {/* A tick on each threshold they've passed. */}
          {[{ pos: pm, gate: perfMin }, { pos: hm, gate: highMin }].filter(x => score >= x.gate).map(x => (
            <div key={x.gate} style={{ position: 'absolute', top: 0, bottom: 0, left: `${x.pos}%`, width: 2, transform: 'translateX(-50%)', background: '#fff', boxShadow: '0 0 0 1px rgba(46,16,101,.18)' }} />
          ))}
        </div>
        {/* You are here — clamped so it never clips at the edges. A mark floating on the bar, so it keeps its shadow. */}
        <div style={{
          position: 'absolute', top: '50%', left: `clamp(16px, ${pct}%, calc(100% - 16px))`, transform: 'translate(-50%, -50%)',
          minWidth: 32, height: 24, padding: '0 7px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999,
          background: C.card, border: `2px solid ${tier.accent}`, color: tier.text, fontSize: 12, fontWeight: 800, fontVariantNumeric: 'tabular-nums',
          boxShadow: '0 1px 3px rgba(46,16,101,.18)',
        }}>{score}</div>
      </div>
      <div aria-hidden style={{ position: 'relative', height: 16, marginTop: 4 }}>
        <span style={{ ...tick, left: 0, fontWeight: 700, color: C.muted }}>0</span>
        <span style={{ ...tick, left: `${pm}%`, transform: 'translateX(-50%)', fontWeight: 800, color: STAFF.violetText }}>{perfMin}</span>
        <span style={{ ...tick, left: `${hm}%`, transform: 'translateX(-50%)', fontWeight: 800, color: GOLD.deep }}>{highMin}</span>
        <span style={{ ...tick, right: 0, fontWeight: 700, color: C.muted }}>100</span>
      </div>
      {/* The score is their latest appraised month, not an average: say which. */}
      {month && <div style={{ marginTop: 12, fontSize: 13, color: C.muted }}>Score from the {month} appraisal</div>}
    </>
  );
  const name = scored ? `Current tier: ${tier.label}` : 'Current tier: no score yet';
  if (!to) return <section aria-label={name} style={frame}>{body}</section>;
  return (
    <Link to={to} aria-label={`${name}. See benefits`} className={premium ? `${CARD_LINK} is-gold` : CARD_LINK}
      style={{ ...frame, display: 'block', position: 'relative', paddingRight: CARD_CUE_ROOM, textDecoration: 'none', color: 'inherit' }}>
      {body}
      <CardCue>See benefits</CardCue>
    </Link>
  );
}

/**
 * Loading (drawn by the caller after its delay): the card at its real height with two quiet bars — never a tier for a
 * score that hasn't come. Screen readers hear `label` instead of the bars.
 */
export function TierCardSkeleton({ style, label = 'Loading your benefits' }: { style?: React.CSSProperties; label?: string }) {
  const bar = (width: string, height: number, marginTop = 0): React.CSSProperties => ({ width, height, marginTop, borderRadius: 999, background: STAFF.hairline });
  return (
    <div style={{ ...frameOf(false, style), minHeight: 168, boxSizing: 'border-box' }}>
      <span role="status" style={SR_ONLY}>{label}</span>
      <div aria-hidden style={bar('40%', 20, 21)} />
      <div aria-hidden style={bar('100%', 12, 32)} />
    </div>
  );
}
