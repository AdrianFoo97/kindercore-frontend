import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchRewardCatalog, fetchTeacherPoints } from '../../api/points.js';
import { ON_RETURN } from '../../api/refresh.js';
import RewardCatalogList from './RewardCatalogList.js';
import { RC, RewardsFrame, LoadState, ViewOnlyBand, fmtPts, useRewardsViewer } from './rewardsUi.js';

// Rewards → All rewards (FB-102; BR-PTS-65, 132; UI-CONVENTIONS §5): the catalogue, cheapest first, with the balance
// beside its heading — "N more points needed" reads against it. A row opens the reward, where the owner redeems.

export default function RewardsAllPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id, ...ON_RETURN });
  const catalog = useQuery({ queryKey: ['points-rewards'], queryFn: fetchRewardCatalog, ...ON_RETURN });
  const name = points.data?.name;
  const balance = points.data?.balance.current;
  return (
    <RewardsFrame title="All rewards">
      {!isOwner && <ViewOnlyBand name={name} preview={preview} />}
      {!catalog.data || balance === undefined
        ? <LoadState loading={catalog.isLoading || points.isLoading} error={catalog.isError || points.isError}
            onRetry={() => { void catalog.refetch(); void points.refetch(); }} what="the rewards" />
        : <RewardCatalogList rewards={catalog.data} balance={balance}
            to={rewardId => link(`/teachers/${id}/rewards/catalog/${rewardId}`)}
            aside={
              <span style={{ fontSize: 13, fontWeight: 600, color: RC.sub, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {isOwner ? 'You have' : `${name ?? 'They'} ${name ? 'has' : 'have'}`} {fmtPts(balance)} pts
              </span>
            } />}
    </RewardsFrame>
  );
}
