import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CompanyGoalRewards, benefitRules, compensationData, useCompensationData } from './TeacherCompensationPage.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { RefreshFailedLine, StaffStateCard, StaffStatePill } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_H1 } from '../components/common/staffTheme.js';
import { SHOW_TEACHER_POOLS } from '../config/releaseFlags.js';
import { fetchTeacherAppraisals } from '../api/teacher-appraisals.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { useDelayedFlag } from '../hooks/useDelayedFlag.js';
import TierCard, { TierCardSkeleton } from './teacherPay/tier/TierCard.js';
import BenefitTierList from './teacherPay/benefits/BenefitTierList.js';
import { benefitTiers } from './teacherPay/benefits/benefitsCatalog.js';
import { useMedicalBenefit } from './teacherPay/benefits/useMedicalBenefit.js';

// ─────────────────────────────────────────────────────────────────────────────
// Benefits & perks — teacher app (phone first), from Home's My benefits tile.
//
// Answer first: your appraisal score and what it unlocks. Then each tier as a
// short list — the tier says once whether it's unlocked, each row is just the
// benefit and what it's worth (plus its own extra condition, if any), and a
// tap opens the details. The benefits themselves come from benefitsCatalog.ts,
// the same list the admin compensation page shows.
// The tier is drawn only once the appraisals have come: until then the module's
// placeholder score (0) would show a Standard tier — wrong money information.
// ─────────────────────────────────────────────────────────────────────────────

export default function TeacherMyCompensationBenefitsPage() {
  const { id } = useParams<{ id: string }>();
  const { eligibility } = useCompensationData(id);
  // The same read (and cache) useCompensationData scores from — here for its state: loading, failed, refresh failed.
  const appraisals = useQuery({ queryKey: ['teacher-appraisals', id], queryFn: () => fetchTeacherAppraisals(id!), enabled: !!id });
  const load = useFailedLoad(appraisals);
  const showSkeleton = useDelayedFlag(appraisals.isPending && !load.failed);
  const score = compensationData.appraisalScore;
  const medical = useMedicalBenefit(id);
  const tiers = benefitTiers({ score, yearsOfService: compensationData.yearsOfService, rules: benefitRules, medical });

  return (
    <div style={s.page}>
      <div style={s.inner}>
        <h1 style={s.title}>Benefits & perks</h1>
        {load.failed ? (
          <StaffStateCard tone="error" title="Couldn’t load your benefits." body="Check your connection and try again.">
            <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
          </StaffStateCard>
        ) : !appraisals.data ? (
          showSkeleton && <TierCardSkeleton style={{ marginBottom: 24 }} />
        ) : (
          <>
            {/* A failed refresh keeps everything shown, with this line under the title. */}
            {appraisals.isError && (
              <div style={{ margin: '-8px 0 8px' }}>
                <RefreshFailedLine what="your benefits" busy={appraisals.isFetching} onRetry={() => void appraisals.refetch()} />
              </div>
            )}
            {/* Where they stand: the tier, the score and which appraisal it's from. */}
            <TierCard score={score} scored={compensationData.appraisalScored} month={compensationData.appraisalMonth} rules={benefitRules} style={{ marginBottom: 24 }} />
            {tiers.map(tier => <BenefitTierList key={tier.key} tier={tier} />)}
            {/* Profit sharing / annual bonus explain the pools, held back for a future release. */}
            {SHOW_TEACHER_POOLS && <CompanyGoalRewards eligibility={eligibility} />}
          </>
        )}
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  // No background or font of its own: the staff layout paints the wash and sets the font.
  page: { paddingTop: TEACHER_CONTENT_TOP, paddingRight: 16, paddingBottom: 32, paddingLeft: 16, color: STAFF.plum },
  inner: { maxWidth: 640, margin: '0 auto' },
  title: { ...STAFF_H1, paddingLeft: 4, marginBottom: 16 },
};
