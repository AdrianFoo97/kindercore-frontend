import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronRight, faSackDollar,
  faMedal, faReceipt, faArrowTrendUp, faStar, faNotesMedical,
} from '@fortawesome/free-solid-svg-icons';
import { uploadUrl } from '../api/upload.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { TEACHER_TOPBAR_SPACE } from '../components/common/TeacherTopBar.js';
import {
  compensationData,
  computeMonthlyTotal, rewardStreamSummary, formatService,
  benefitRules, rm,
  useCompensationData,
} from './TeacherCompensationPage.js';
import TierCard from './teacherPay/tier/TierCard.js';
import { tierFor } from './teacherPay/tier/payTier.js';
import { teacherPageBg } from '../components/common/teacherPageBg.js';
import { SHOW_TEACHER_POOLS_ON_PAY } from '../config/releaseFlags.js';
import { fetchMyClaims, myMedicalKey } from '../api/medicalClaims.js';
import { leftSummary, onlyOwnerSees } from './medicalClaims/claimWords.js';
import { useRewardsViewer } from './rewards/rewardsUi.js';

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
  success: '#16a34a',
  successSoft: '#dcfce7',
  successBorder: '#bbf7d0',
  slateSoft: '#f1f5f9',
};

// Sky-blue hero tint with the same soft fade we tuned on the Mission
// Board — solid to 195px, eases to the page bg by 245px.

export default function TeacherPayPage() {
  const { id } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { teacher, teacherSalary } = useCompensationData(id);
  // Medical claims (FB-137): what's left this period — only the person's own (the server answers no one else).
  // The owner, and not the Settings preview (?preview=1) — as My Pay → Medical Claims decides it.
  const { isOwner } = useRewardsViewer(id);
  const medical = useQuery({ queryKey: myMedicalKey(id ?? ''), queryFn: () => fetchMyClaims(id!), enabled: isOwner });

  // Real appraisal scale + the two configurable thresholds (from the
  // Compensation Settings). The tier bar is drawn against THESE, not
  // even thirds, so the rungs match the actual score ranges.
  const score = compensationData.appraisalScore;
  const perfMin = benefitRules.minimumAppraisalForEligibility;
  const highMin = benefitRules.highPerformerAppraisalThreshold;
  const tier = tierFor(score, benefitRules);
  const monthly = computeMonthlyTotal();
  const basic = compensationData.basicSalary;
  const levelInc = compensationData.levelIncentive;
  const allowanceCount = compensationData.allowances.length;
  const uplift = compensationData.basicSalaryUplift;
  const nextPos = compensationData.nextPositionName;

  const spokes: {
    icon: any; title: string; summary: string; to: string;
  }[] = [
    {
      icon: faReceipt,
      title: 'Pay Breakdown',
      summary: `${rm(basic)} base${levelInc > 0 || allowanceCount > 0 ? ' + extras' : ''}${SHOW_TEACHER_POOLS_ON_PAY ? ' · team pools' : ''}`,
      to: `/teachers/${id}/my-compensation/breakdown`,
    },
    {
      icon: faMedal,
      title: 'Benefits & Perks',
      summary: tier.key === 'high'
        ? 'Top-tier perks unlocked'
        : tier.key === 'performer'
          ? 'Standard benefits active · top tier locked'
          : `Locked — reach ${benefitRules.minimumAppraisalForEligibility} appraisal`,
      to: `/teachers/${id}/my-compensation/benefits`,
    },
    {
      icon: faNotesMedical,
      title: 'Medical Claims',
      summary: !isOwner ? onlyOwnerSees(teacher?.name) : medical.data ? leftSummary(medical.data.current) : medical.isError ? 'Couldn’t load what’s left' : '\u00a0',
      to: `/teachers/${id}/my-compensation/medical`,
    },
    // No "My Appraisal" row (user, 2026-12-01): it opens from Home's "My appraisal" tile — one way in, not two.
  ];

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
      <style>{`
        .tpay-back { -webkit-tap-highlight-color: transparent; }
        .tpay-row { transition: box-shadow 180ms ease, border-color 180ms ease; }
        .tpay-row:active { background: ${C.slateSoft} !important; }
      `}</style>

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

        {/* ── Hero: the teacher's current pay status. Calm white card
            (no heavy gold) so the amount is the single clear focus;
            identity is intentionally secondary. ─────────────────── */}
        <div style={{
          background: C.card,
          border: `1px solid ${C.cardBorder}`,
          borderRadius: 20,
          padding: '18px 18px 20px',
          boxShadow: '0 1px 2px rgba(15,23,42,0.05), 0 6px 16px rgba(15,23,42,0.06)',
          marginBottom: 14,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            {teacherSalary?.position?.badgeUrl ? (
              <img
                src={uploadUrl(teacherSalary.position.badgeUrl)}
                alt={teacherSalary.position?.name ?? 'Position'}
                style={{
                  width: 40, height: 40, objectFit: 'contain', flexShrink: 0,
                  filter: 'drop-shadow(0 3px 8px rgba(15,23,42,0.10))',
                }}
                onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            ) : (
              <div style={{
                width: 40, height: 40, borderRadius: 12, flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: `${C.primary}14`, color: C.primary, fontSize: 17,
              }}>
                <FontAwesomeIcon icon={faSackDollar} />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontSize: 11, fontWeight: 800, color: C.muted,
                textTransform: 'uppercase', letterSpacing: '0.1em',
              }}>
                Your Pay
              </div>
              <div style={{
                marginTop: 3, fontSize: 12, fontWeight: 600, color: C.mutedSoft,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {compensationData.positionName || teacher?.name || 'Teacher'}
                {compensationData.level > 0 ? ` · Level ${compensationData.level}` : ''}
                {' · '}{formatService(compensationData.yearsOfService)}
              </div>
            </div>
          </div>

          {/* The hero number — the answer to "how much am I earning". */}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: C.gold }}>RM</span>
            <span style={{ fontSize: 42, fontWeight: 800, color: C.textStrong, letterSpacing: '-0.03em', lineHeight: 1 }}>
              {monthly.toLocaleString('en-MY')}
            </span>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.mutedSoft, marginLeft: 2 }}>/ mo</span>
          </div>
          {/* The "why" — kept short and plain. */}
          <div style={{ marginTop: 7, fontSize: 12, fontWeight: 600, color: C.muted, lineHeight: 1.4 }}>
            {rewardStreamSummary()}
          </div>
          {nextPos && uplift > 0 && (
            <div style={{
              marginTop: 12, display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '5px 11px', borderRadius: 999,
              background: C.successSoft, color: C.success,
              fontSize: 11.5, fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
            }}>
              <FontAwesomeIcon icon={faArrowTrendUp} style={{ fontSize: 10 }} />
              +{rm(uplift)}/mo within reach
            </div>
          )}
        </div>

        {/* ── Tier card — current tier, next tier, what unlocks it (shared with Benefits & Perks). */}
        <TierCard score={score} rules={benefitRules} />

        {/* ── Spokes ───────────────────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {spokes.map(sp => (
            <Link
              key={sp.title}
              to={sp.to}
              className="tpay-row"
              style={{
                display: 'flex', alignItems: 'center', gap: 14,
                textDecoration: 'none', color: 'inherit',
                background: C.card,
                border: `1px solid ${C.cardBorder}`,
                borderRadius: 14, padding: '15px 16px',
                boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
              }}
            >
              <div style={{
                width: 38, height: 38, borderRadius: 11, flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: `${C.primary}12`, color: C.primary, fontSize: 15,
              }}>
                <FontAwesomeIcon icon={sp.icon} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: C.textStrong, letterSpacing: '-0.008em' }}>
                  {sp.title}
                </div>
                <div style={{
                  marginTop: 3, fontSize: 12, fontWeight: 600, color: C.muted,
                  lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {sp.summary}
                </div>
              </div>
              <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: C.mutedSoft, flexShrink: 0 }} />
            </Link>
          ))}
        </div>

      </div>
    </div>
  );
}
