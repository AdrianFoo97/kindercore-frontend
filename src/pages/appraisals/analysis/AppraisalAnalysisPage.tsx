import { useQuery } from '@tanstack/react-query';
import { fetchSettings } from '../../../api/settings.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { branchesFrom } from '../../branches/useBranch.js';
import { ADMIN as p } from '../runTheme.js';
import { useAnalysisFilters } from './analysisUi.js';
import TalentMatrixView from './TalentMatrixView.js';

// HRMS → Performance Management → Talent matrix (address /hr/appraisal-analysis; appraisal-analysis.md Part B):
// Performance up, Values across, nine named boxes. The only appraisal analysis — "Two sections" was removed on
// 2026-12-06, and an old ?view= in a link is simply ignored. Filters live in the address.

export default function AppraisalAnalysisPage() {
  const { isMobile } = useIsMobile();
  const f = useAnalysisFilters();
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const branches = branchesFrom(settings.data as Record<string, unknown> | undefined);

  return (
    <div style={{ padding: isMobile ? 16 : '24px 32px 48px', fontFamily: p.font, background: p.bg, minHeight: '100%' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <TalentMatrixView f={f} branches={branches} branchesReady={settings.data !== undefined} isMobile={isMobile} />
      </div>
    </div>
  );
}
