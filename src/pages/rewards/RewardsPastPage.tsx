import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { fetchMyRewards, fetchTeacherPoints } from '../../api/points.js';
import { ON_RETURN } from '../../api/refresh.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import RedemptionRow from './RedemptionRow.js';
import { PAGE, RewardsFrame, LoadState, EmptyCard, ViewOnlyBand, card, endedAt, isWaiting, useRewardsViewer } from './rewardsUi.js';

// Rewards → Past rewards (FB-102; BR-PTS-66, 75, 132): received and cancelled, newest first by the day it ended. The
// redemptions query is the one Rewards uses, so it's shared.

export default function RewardsPastPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner, ...ON_RETURN });
  const q = useQuery({ queryKey: ['points-redemptions', id], queryFn: () => fetchMyRewards(id), enabled: !!id, ...ON_RETURN });
  const load = useFailedLoad(q);
  const [count, setCount] = useState(PAGE);
  const name = isOwner ? null : points.data?.name;

  const body = () => {
    if (!q.data) return <LoadState loading={q.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="past rewards" />;
    const past = q.data.filter(r => !isWaiting(r)).sort((a, b) => endedAt(b).localeCompare(endedAt(a)));
    if (past.length === 0) {
      return (
        <EmptyCard line={`Rewards ${name ? `${name} has` : isOwner ? 'you’ve' : 'they’ve'} received show here.`}>
          {name ? `${name} has no past rewards yet.` : 'No past rewards yet.'}
        </EmptyCard>
      );
    }
    return (
      <>
        <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
          {past.slice(0, count).map((r, i) => <RedemptionRow key={r.id} to={link(`/teachers/${id}/rewards/my/${r.id}`)} r={r} first={i === 0} isMobile={isMobile} />)}
        </ul>
        {past.length > count && <LoadMoreSentinel key={count} onReach={() => setCount(c => c + PAGE)} />}
      </>
    );
  };
  return (
    <RewardsFrame title="Past rewards">
      {!isOwner && <ViewOnlyBand name={points.data?.name} preview={preview} what="past rewards" />}
      {body()}
    </RewardsFrame>
  );
}
