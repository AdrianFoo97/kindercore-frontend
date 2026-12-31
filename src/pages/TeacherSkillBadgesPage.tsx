import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { faMedal } from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherCareer } from '../api/career-missions.js';
import { SkillBadgeTile, useBadgeViews } from '../components/career/AchievementStrip.js';
import { RING_TILE_CSS } from '../components/career/RingTile.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { StaffStateCard } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_CARD } from '../components/common/staffTheme.js';
import { RewardsFrame } from './rewards/rewardsUi.js';

// Skill badges (/teachers/:id/my-career/skill-badges, My career's "View all"): every badge, in My career's own tile, on
// one white card — 3 across on a phone, 4 wider. A badge opens its missions: the Mission board on that category.

export default function TeacherSkillBadgesPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const career = useQuery({
    queryKey: ['teacher-career', id],
    queryFn: () => fetchTeacherCareer(id),
    enabled: !!id,
  });
  const { failed, retrying, retry } = useFailedLoad(career);
  const badges = useBadgeViews(career.data?.missions ?? []);
  const earned = badges.filter(b => b.state === 'unlocked').length;

  return (
    <RewardsFrame title="Skill badges">
      {failed ? (
        <StaffStateCard tone="error" title="Couldn’t load your skill badges." action={{ label: 'Retry', onClick: retry, busy: retrying }} />
      ) : !career.data ? (
        <LoadingSpinner delay={250} label="Loading skill badges" />
      ) : badges.length === 0 ? (
        <StaffStateCard icon={faMedal} title="No missions set for you yet." />
      ) : (
        <>
          <p style={{ margin: '-8px 2px 16px', fontSize: 15, fontWeight: 600, color: STAFF.dusk }}>
            {earned} of {badges.length} earned
          </p>
          <style>{RING_TILE_CSS}</style>
          <ul style={{
            ...STAFF_CARD, listStyle: 'none', margin: 0, padding: isMobile ? '20px 8px' : 24,
            display: 'grid', gridTemplateColumns: `repeat(${isMobile ? 3 : 4}, minmax(0, 1fr))`, rowGap: 20, columnGap: 4,
          }}>
            {badges.map(b => (
              <li key={b.category} style={{ minWidth: 0 }}>
                <SkillBadgeTile
                  badge={b}
                  size={72}
                  to={`/teachers/${id}/career/missions?category=${encodeURIComponent(b.category)}`}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </RewardsFrame>
  );
}
