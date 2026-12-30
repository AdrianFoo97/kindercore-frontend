import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSackDollar } from '@fortawesome/free-solid-svg-icons';
import { uploadUrl } from '../api/upload.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { useDelayedFlag } from '../hooks/useDelayedFlag.js';
import { TEACHER_TOPBAR_SPACE } from '../components/common/TeacherTopBar.js';
import {
  compensationData,
  computeMonthlyTotal, formatService,
  MonthlySalaryBreakdown,
  useCompensationData,
} from './TeacherCompensationPage.js';
import { GrowMyPayLink } from './teacherPay/GrowMyPayLink.js';
import PoolPreviews from './teacherPay/PoolPreviews.js';
import { teacherPageBg } from '../components/common/teacherPageBg.js';
import { SHOW_TEACHER_POOLS_ON_PAY } from '../config/releaseFlags.js';
import { StaffStateCard } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_CARD, STAFF_H1, STAFF_RADIUS } from '../components/common/staffTheme.js';

// The staff app's My pay (v5): "what do I earn each month, and how can it grow?" Real money only — no points or scores
// on a salary screen, no estimate shown as RM. The Monthly pay card is the answer; the breakdown follows straight under
// it (user, 2026-12-30), then the way to grow it, then the team pools. Benefits & perks opens from Home's My benefits
// tile; no Medical Claims row (claims are HR's, user 2026-12-24); no My appraisal row (Home's tile is the one way in).

const HERO: React.CSSProperties = {
  ...STAFF_CARD, borderRadius: STAFF_RADIUS.hero, padding: '20px 16px 20px 20px', marginBottom: 24,
  display: 'flex', alignItems: 'center', gap: 12,
};
const HERO_LABEL: React.CSSProperties = { fontSize: 15, fontWeight: 700, color: STAFF.dusk };
const HERO_META: React.CSSProperties = {
  marginTop: 8, fontSize: 14, fontWeight: 600, color: STAFF.dusk, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
};

export default function TeacherPayPage() {
  const { id } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { teacher, teacherSalary, salary } = useCompensationData(id);
  const load = useFailedLoad(salary);

  return (
    <div data-own-wash style={{
      // Clears just the back / "⋯" row: the page's own <h1> is the title, and the top bar shows it only once scrolled.
      paddingTop: isMobile ? TEACHER_TOPBAR_SPACE : 28,
      paddingRight: isMobile ? 16 : 32,
      paddingBottom: isMobile ? 28 : 32,
      paddingLeft: isMobile ? 16 : 32,
      minHeight: '100vh',
      color: STAFF.ink,
      // The staff app's violet wash, reaching behind the pay hero on a phone.
      background: teacherPageBg(isMobile, 'hero'),
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ ...STAFF_H1, paddingLeft: 4, margin: '0 0 16px', fontSize: isMobile ? 30 : 24 }}>My pay</h1>
        {load.failed ? (
          <div style={{ marginBottom: 24 }}>
            <StaffStateCard
              tone="error"
              title="Couldn’t load your pay."
              body="Check your connection and try again."
              action={{ label: 'Retry', onClick: load.retry, busy: load.retrying }}
            />
          </div>
        ) : !teacherSalary ? (
          <MonthlyPayLoading />
        ) : (
          <>
            <MonthlyPayHero
              meta={payMeta(compensationData.positionName || teacher?.name)}
              badgeUrl={teacherSalary.position?.badgeUrl}
            />
            <MonthlySalaryBreakdown embedded look="staff" />
          </>
        )}
        {id && <GrowMyPayLink teacherId={id} />}
        {/* The team pools at the foot: guaranteed pay first, a variable pool never above it. */}
        {SHOW_TEACHER_POOLS_ON_PAY && id && <PoolPreviews teacherId={id} />}
      </div>
    </div>
  );
}

/** "Junior EI · Level 2 · 1 yr 6 mo": their role, their level when they have one, their service. */
function payMeta(role: string | undefined): string {
  const level = compensationData.level > 0 ? ` · Level ${compensationData.level}` : '';
  return `${role || 'Teacher'}${level} · ${formatService(compensationData.yearsOfService)}`;
}

/** The page's answer (layout from the user's mock-up, 2026-12-24): the amount, their role and service, their badge. */
function MonthlyPayHero({ meta, badgeUrl }: { meta: string; badgeUrl: string | null | undefined }) {
  return (
    <div style={HERO}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={HERO_LABEL}>Monthly pay</div>
        <div style={{ marginTop: 4, display: 'flex', alignItems: 'baseline', gap: 6, color: STAFF.plum, fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ fontSize: 20, fontWeight: 800 }}>RM</span>
          <span style={{ fontSize: 44, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1 }}>
            {computeMonthlyTotal().toLocaleString('en-MY')}
          </span>
        </div>
        <div style={HERO_META}>{meta}</div>
      </div>
      <PositionBadge url={badgeUrl} />
    </div>
  );
}

/** Their position's badge art; a lilac circle with a money bag when there's none (or it fails to load). */
function PositionBadge({ url }: { url: string | null | undefined }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    return (
      <img src={uploadUrl(url)} alt="" aria-hidden onError={() => setBroken(true)} style={{
        width: 64, height: 64, objectFit: 'contain', flexShrink: 0, filter: 'drop-shadow(0 6px 14px rgba(46,16,101,.16))',
      }} />
    );
  }
  return (
    <span aria-hidden style={{
      width: 56, height: 56, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: STAFF.lilac, color: STAFF.violet, fontSize: 24,
    }}>
      <FontAwesomeIcon icon={faSackDollar} />
    </span>
  );
}

/** While the pay is on its way: the hero at its real height, a bar where the amount goes — never "RM 0", which would
 *  read as real pay. The bar shows only once loading has lasted 250 ms, so a fast load never flashes it. */
function MonthlyPayLoading() {
  const late = useDelayedFlag(true);
  return (
    <div role="status" aria-label="Loading your pay" style={HERO}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={HERO_LABEL}>Monthly pay</div>
        <div aria-hidden style={{
          marginTop: 4, height: 44, width: '55%', borderRadius: STAFF_RADIUS.pill,
          background: late ? STAFF.hairline : 'transparent',
        }} />
        <div aria-hidden style={HERO_META}>&nbsp;</div>
      </div>
      <span aria-hidden style={{ width: 64, height: 64, flexShrink: 0 }} />
    </div>
  );
}
