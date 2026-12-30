import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { fetchRewardCatalog, fetchTeacherPoints } from '../../api/points.js';
import { ON_RETURN } from '../../api/refresh.js';
import RewardCatalogList from './RewardCatalogList.js';
import { useRedeem } from './useRedeem.js';
import { RC, RewardsFrame, LoadState, ViewOnlyBand, fmtPts, useRewardsViewer } from './rewardsUi.js';

// Rewards → Catalogue (FB-102; BR-PTS-65, 132, 201 to 203; UI-CONVENTIONS §5): the catalogue's cards, with the balance beside
// their heading — "N more points needed" reads against it. The owner redeems on a card and stays here.

export default function RewardsAllPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id, ...ON_RETURN });
  const catalog = useQuery({ queryKey: ['points-rewards'], queryFn: fetchRewardCatalog, ...ON_RETURN });
  const load = useFailedLoad(catalog, points);
  const navigate = useNavigate();
  const name = points.data?.name;
  const balance = points.data?.balance.current;
  const { ask, problem, view, dialog } = useRedeem({
    teacherId: id, balance: balance ?? 0, rewards: catalog.data, stay: true,
    open: created => navigate(link(`/teachers/${id}/rewards/my/${created.id}`)),
  });
  return (
    <RewardsFrame title="Rewards catalogue">
      {!isOwner && <ViewOnlyBand name={name} preview={preview} />}
      {!catalog.data || balance === undefined
        ? <LoadState loading={catalog.isLoading || points.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="the catalogue" />
        : <RewardCatalogList rewards={catalog.data} balance={balance} isOwner={isOwner} onRedeem={ask} problem={problem} onView={view}
            to={rewardId => link(`/teachers/${id}/rewards/catalog/${rewardId}`)}
            aside={
              <span style={{ fontSize: 13, fontWeight: 600, color: RC.sub, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {isOwner ? 'You have' : `${name ?? 'They'} ${name ? 'has' : 'have'}`} {fmtPts(balance)} pts
              </span>
            } />}
      {dialog}
    </RewardsFrame>
  );
}
