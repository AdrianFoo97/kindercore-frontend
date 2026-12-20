import { useParams, useSearchParams, Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherPoints, fetchMyRewards, type RewardRedemption } from '../api/points.js';
import { ON_RETURN } from '../api/refresh.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import RedemptionRow from './rewards/RedemptionRow.js';
import { oldViewPath } from './rewards/rewardsViewer.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, ViewOnlyBand, card, sectionGap, fmtPts, useRewardsViewer, isInProgress,
} from './rewards/rewardsUi.js';

// Rewards (FB-102; UI-CONVENTIONS §5; BR-PTS-132 to 137): a hub — the balance with its ways out (All rewards, Past
// rewards, Point history, How to earn), then what's on its way. Each list is its own screen. Opened from Home's Rewards
// tile. Only the owner redeems; anyone else sees the same page with a band.

type PointsQuery = ReturnType<typeof useQuery<Awaited<ReturnType<typeof fetchTeacherPoints>>>>;
type RedemptionsQuery = ReturnType<typeof useQuery<RewardRedemption[]>>;
type LinkFn = (path: string) => string;

/** The balance card's rows, in the user's order (2026-12-18). */
const SPOKES: { path: string; label: string }[] = [
  { path: 'catalog', label: 'All rewards' },
  { path: 'past', label: 'Past rewards' },
  { path: 'history', label: 'Point history' },
  { path: 'earn', label: 'How to earn' },
];

export default function TeacherRewardsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const [params] = useSearchParams();
  // An old link to a former tab (notifications already sent carry ?view=history) opens that screen (BR-PTS-136) —
  // without fetching the hub's data first.
  const old = oldViewPath(params.get('view'));
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !old, ...ON_RETURN });
  const redemptions = useQuery({ queryKey: ['points-redemptions', id], queryFn: () => fetchMyRewards(id), enabled: !!id && !old, ...ON_RETURN });

  if (old) return <Navigate replace to={link(`/teachers/${id}/rewards/${old}`)} />;

  return (
    <RewardsFrame title="Rewards">
      {!isOwner && <ViewOnlyBand name={points.data?.name} preview={preview} />}
      <Balance teacherId={id} points={points} link={link} />
      <InProgress teacherId={id} q={redemptions} link={link} isMobile={isMobile} />
    </RewardsFrame>
  );
}

/** The balance, and under it the ways out — always drawn, so the links never wait on the points (BR-PTS-134). */
function Balance({ teacherId, points, link }: { teacherId: string; points: PointsQuery; link: LinkFn }) {
  const b = points.data?.balance;
  return (
    <section aria-label="Points" style={{ ...card, ...sectionGap }}>
      <div style={{ padding: '20px 20px 16px' }}>
        {/* The same 66 px in every state, so the links don't move when the balance lands. */}
        <div style={{ minHeight: 66, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {b ? (
            <>
              <div style={{ fontSize: 36, lineHeight: '44px', fontWeight: 800, color: RC.text, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                {fmtPts(b.current)} <span style={{ fontSize: 17, lineHeight: 1, fontWeight: 700, color: RC.muted }}>pts</span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: '18px', color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
                {b.earnedThisMonth > 0 ? `+${fmtPts(b.earnedThisMonth)} this month` : 'None this month'} · {fmtPts(b.lifetimeEarned)} earned in total
              </p>
            </>
          ) : <LoadState bare loading={points.isLoading} error={points.isError} onRetry={() => points.refetch()} what="the points" />}
        </div>
      </div>
      <nav aria-label="Rewards pages">
        <ul style={{ listStyle: 'none', margin: 0, padding: '0 20px' }}>
          {SPOKES.map(s => (
            <li key={s.path} style={{ borderTop: `1px solid ${RC.hairline}` }}>
              <Link to={link(`/teachers/${teacherId}/rewards/${s.path}`)} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48,
                fontSize: 15, fontWeight: 600, color: RC.text, textDecoration: 'none',
              }}>
                {s.label}
                <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: RC.muted }} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

/** Every reward still on its way, newest first; not shown at all when there are none (BR-PTS-64). */
function InProgress({ teacherId, q, link, isMobile }: { teacherId: string; q: RedemptionsQuery; link: LinkFn; isMobile: boolean }) {
  if (!q.data) {
    if (!q.isError) return null;
    return (
      <div style={sectionGap}>
        <LoadState loading={false} error onRetry={() => q.refetch()} what="rewards in progress" />
      </div>
    );
  }
  const open = q.data.filter(isInProgress)
    .sort((a, b) => b.redeemedDate.localeCompare(a.redeemedDate) || b.createdAt.localeCompare(a.createdAt));
  if (open.length === 0) return null;
  return (
    <section aria-labelledby="rw-open" style={sectionGap}>
      <SectionLabel id="rw-open">In progress · {open.length}</SectionLabel>
      <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
        {open.map((r, i) => <RedemptionRow key={r.id} to={link(`/teachers/${teacherId}/rewards/my/${r.id}`)} r={r} first={i === 0} isMobile={isMobile} />)}
      </ul>
    </section>
  );
}
