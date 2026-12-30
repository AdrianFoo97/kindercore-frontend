import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { fetchMyRewards, fetchTeacherPoints } from '../../api/points.js';
import { ON_RETURN } from '../../api/refresh.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import RedemptionRow from './RedemptionRow.js';
import { RewardsFrame, LoadState, EmptyCard, ViewOnlyBand, card, isWaiting, useRewardsViewer, whoDoes } from './rewardsUi.js';

// Rewards → Pending rewards (user, 2026-12-24: "move pending reward into a button"): every reward still waiting to be
// received (Requested or Being arranged), newest first, each with its status. The redemptions query is the one Rewards
// uses, so it's shared.

export default function RewardsPendingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner, ...ON_RETURN });
  const q = useQuery({ queryKey: ['points-redemptions', id], queryFn: () => fetchMyRewards(id), enabled: !!id, ...ON_RETURN });
  const load = useFailedLoad(q);
  const name = isOwner ? null : points.data?.name;

  const body = () => {
    if (!q.data) return <LoadState loading={q.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="pending rewards" />;
    const waiting = q.data.filter(isWaiting)
      .sort((a, b) => b.redeemedDate.localeCompare(a.redeemedDate) || b.createdAt.localeCompare(a.createdAt));
    if (waiting.length === 0) {
      return (
        <EmptyCard line={`Rewards ${whoDoes(isOwner, name, 'redeem')} show here until they’re received.`}>
          {name ? `${name} has no pending rewards.` : 'No pending rewards.'}
        </EmptyCard>
      );
    }
    return (
      <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
        {waiting.map((r, i) => <RedemptionRow key={r.id} to={link(`/teachers/${id}/rewards/my/${r.id}`)} r={r} first={i === 0} isMobile={isMobile} showPill />)}
      </ul>
    );
  };
  return (
    <RewardsFrame title="Pending rewards">
      {!isOwner && <ViewOnlyBand name={points.data?.name} preview={preview} what="pending rewards" />}
      {body()}
    </RewardsFrame>
  );
}
