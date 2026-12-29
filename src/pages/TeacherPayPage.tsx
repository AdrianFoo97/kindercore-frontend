import { useParams, Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faSackDollar } from '@fortawesome/free-solid-svg-icons';
import { uploadUrl } from '../api/upload.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { TEACHER_TOPBAR_SPACE } from '../components/common/TeacherTopBar.js';
import {
  compensationData,
  computeMonthlyTotal, formatService,
  benefitRules,
  useCompensationData,
} from './TeacherCompensationPage.js';
import PerformanceCard from './teacherPay/tier/PerformanceCard.js';
import PoolPreviews from './teacherPay/PoolPreviews.js';
import { CARD_LINK } from './teacherPay/CardCue.js';
import { SR_ONLY } from '../utils/srOnly.js';
import { teacherPageBg } from '../components/common/teacherPageBg.js';
import { SHOW_TEACHER_POOLS_ON_PAY } from '../config/releaseFlags.js';

// ─────────────────────────────────────────────────────────────────────────────
// NEW teacher-facing compensation experience — a gamified, mobile-first
// hub that mirrors the career hub's hub-and-spoke pattern:
//
//   Pay Breakdown  ↔  Career Journey   (the anatomy / "where am I")
//   Benefits       ↔  Skill Badges     (the unlockable gallery)
//
// "Grow My Pay" (earning levers: promotion, qualifications, commission)
// used to have its own hub-level spoke + a "Next Pay Quest" callout
// here, styled with quest/bolt framing. Pulled both: growing pay is an
// occasional, slow-moving thing, not something that should read as a
// daily-check quest — that vocabulary belongs to Rewards/Leaderboard,
// not this honest-money hub. The content itself now lives as a quieter
// section on Pay Breakdown instead (see MoneyQuests usage there); the
// standalone /my-compensation/earn-more route still exists (the legacy
// TeacherMyCompensationPage still links to it) but nothing here does.
//
// Honest-money gamification only: a real Tier ladder (driven by the
// appraisal score gates) + real-RM deltas. No points/XP layered on
// top of salary, no peer comparison. The legacy TeacherMyCompensation*
// pages and the HR-facing TeacherCompensationPage are left untouched —
// this only reads their shared data hook.
// ─────────────────────────────────────────────────────────────────────────────

const FONT =
  '"Segoe UI", Roboto, Arial, sans-serif';

// Shared soft palette — same dialect as the career hub so the two
// teacher surfaces read as one app. Money accents (gold = the bright
// yellow we standardised on the Mission Board; green = guaranteed).
const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eceef2',
  cardBorderSoft: '#f1f3f7',
  divider: '#eef0f3',
  text: '#475569',          // soft slate-600 (matches career hub)
  textStrong: '#334155',
  muted: '#64748b',
  mutedSoft: '#64748b',
  primary: '#5a67d8',
  primarySoft: '#eef2ff',
  primaryBorder: '#c7d2fe',
  primaryDeep: '#4338ca',
  gold: '#eab308',
  goldDeep: '#a16207',
  goldSoft: '#fef9c3',
  goldBorder: '#fde047',
  successBorder: '#bbf7d0',
};

// Sky-blue hero tint with the same soft fade we tuned on the Mission
// Board — solid to 195px, eases to the page bg by 245px.

export default function TeacherPayPage() {
  const { id } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { teacher, teacherSalary } = useCompensationData(id);

  // The appraisal score the tier card draws against the two configurable thresholds (Compensation Settings).
  const score = compensationData.appraisalScore;
  const monthly = computeMonthlyTotal();
  // No Pay Breakdown / Benefits & Perks rows: the Your pay and tier cards are those links (user, 2026-12-24).
  // No Medical Claims row: claims are for HR only (user, 2026-12-24).
  // No "My Appraisal" row (user, 2026-12-01): it opens from Home's "My appraisal" tile — one way in, not two.

  const pageStyle: React.CSSProperties = {
    // Clears just the back/"⋯" row (TEACHER_TOPBAR_SPACE), not the
    // full TEACHER_CONTENT_TOP reservation — the page's own <h1> below
    // is the title now (see titleMovedToPage in TeacherTopBar.tsx), so
    // there's no separate title row to also clear.
    paddingTop: isMobile ? TEACHER_TOPBAR_SPACE : 28,
    paddingRight: isMobile ? 12 : 32,
    paddingBottom: isMobile ? 28 : 32,
    paddingLeft: isMobile ? 12 : 32,
    minHeight: '100vh',
    fontFamily: FONT,
    color: C.text,
    // The staff app's violet wash (teacherPageBg — the one copy), reaching behind the pay hero on a phone.
    background: teacherPageBg(isMobile, 'hero'),
  };

  return (
    <div style={pageStyle} data-own-wash>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {/* Page title — lives here as plain content (same left margin
            as every card below it), not in the shared floating bar.
            TeacherTopBar suppresses its own at-rest title for this
            route to match; it still shows a small centered version
            once scrolled (see TeacherTopBar.tsx's titleMovedToPage). */}
        {isMobile && (
          <h1 style={{
            margin: '0 0 16px', paddingLeft: 4, fontSize: 30, fontWeight: 800,
            color: C.textStrong, letterSpacing: '-0.02em',
          }}>
            My Pay
          </h1>
        )}

        {/* ── Monthly pay (layout from the user's mock-up, 2026-12-24): the amount is the single clear focus, their role
            and service under it, their position badge on the right. The whole card is one link to Pay Breakdown. ── */}
        <Link to={`/teachers/${id}/my-compensation/breakdown`} className={CARD_LINK} style={{
          display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', color: 'inherit',
          background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 20, padding: '18px 16px 18px 20px',
          boxShadow: '0 1px 2px rgba(15,23,42,0.05), 0 6px 16px rgba(15,23,42,0.06)', marginBottom: 16,
        }}>
          <span style={SR_ONLY}>{`Monthly pay RM ${monthly.toLocaleString('en-MY')}. `}See breakdown</span>
          <div aria-hidden style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.muted }}>Monthly pay</div>
            <div style={{ marginTop: 6, display: 'flex', alignItems: 'baseline', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ fontSize: 20, fontWeight: 800, color: C.textStrong }}>RM</span>
              <span style={{ fontSize: 40, fontWeight: 800, color: C.textStrong, letterSpacing: '-0.03em', lineHeight: 1 }}>
                {monthly.toLocaleString('en-MY')}
              </span>
            </div>
            <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {compensationData.positionName || teacher?.name || 'Teacher'}
              {compensationData.level > 0 ? ` · Level ${compensationData.level}` : ''}
              {' · '}{formatService(compensationData.yearsOfService)}
            </div>
          </div>
          {teacherSalary?.position?.badgeUrl ? (
            <img src={uploadUrl(teacherSalary.position.badgeUrl)} alt="" aria-hidden
              style={{ width: 56, height: 56, objectFit: 'contain', flexShrink: 0, filter: 'drop-shadow(0 4px 10px rgba(15,23,42,0.12))' }}
              onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          ) : (
            <span aria-hidden style={{ width: 56, height: 56, borderRadius: 16, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `${C.primary}14`, color: C.primary, fontSize: 24 }}>
              <FontAwesomeIcon icon={faSackDollar} />
            </span>
          )}
          <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: C.muted, flexShrink: 0 }} />
        </Link>

        {/* ── Performance score: their appraisal against the tiers; one link to Benefits & Perks. */}
        <PerformanceCard score={score} scored={compensationData.appraisalScored} month={compensationData.appraisalMonth} rules={benefitRules} to={`/teachers/${id}/my-compensation/benefits`} />

        {/* ── The team pools at the foot: guaranteed pay first, a variable pool never above it. */}
        {SHOW_TEACHER_POOLS_ON_PAY && id && (
          <PoolPreviews teacherId={id} />
        )}

      </div>
    </div>
  );
}
