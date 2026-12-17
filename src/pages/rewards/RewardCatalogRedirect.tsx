import { Navigate, useLocation, useParams } from 'react-router-dom';
import { isPreview } from './rewardsViewer.js';

/** The old Redeem rewards page: the catalogue is on Rewards → All rewards now (BR-PTS-71), so old links land there. */
export default function RewardCatalogRedirect() {
  const { id = '' } = useParams<{ id: string }>();
  const { search } = useLocation();
  return <Navigate to={`/teachers/${id}/rewards${isPreview(search) ? '?preview=1' : ''}`} replace />;
}
