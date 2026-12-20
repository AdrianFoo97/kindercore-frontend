import { Navigate, useParams } from 'react-router-dom';
import { FROM_OLD_ADDRESS, LIST_PATH, editItemPath, newItemPath } from './pointsSettings.js';

/**
 * The old Points & rewards page and its forms (`add/:kind`, `edit/:kind/:id`) → the page each became (BR-PTS-142), so
 * old links and bookmarks keep working. The page itself opens Earning rules.
 */
export default function PointsRewardsRedirect() {
  const [action, kindText, id] = (useParams()['*'] ?? '').split('/');
  const kind = kindText === 'reward' ? 'reward' : 'rule';
  const to = action === 'add' ? newItemPath(kind) : action === 'edit' && id ? editItemPath(kind, id) : LIST_PATH[kind];
  return <Navigate to={to} replace state={FROM_OLD_ADDRESS} />;
}
