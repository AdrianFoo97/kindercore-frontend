import { Navigate } from 'react-router-dom';
import { faUserLock } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { AccessCard, AccessCheckFailed } from '../components/common/AccessCard.js';
import { useDelayedFlag } from '../hooks/useDelayedFlag.js';
import { usePermissions } from '../hooks/usePermissions.js';
import { NO_ACCESS_PATH, deviceNow, landingPathFor, storedTeacherId } from '../utils/landingPath.js';

const MUTED = '#64748b';

// Shown when a login succeeds but the account has no AuthRole grants yet
// (no Teacher link, or a Position with no AuthRole assigned) — without
// this, RequireModule would bounce such a user to the public marketing
// page, which looks identical to a failed login. Said only once the
// permissions have loaded and really grant nothing: while they load it's
// the loading state, if the read fails it's an error with Retry, and
// someone who does have access is taken to their own first page.
export default function NoAccessPage() {
  const { loading, failed, permissions } = usePermissions();
  const slow = useDelayedFlag(loading);
  if (loading) return slow ? <LoadingSpinner label="Checking your access" /> : null;
  if (failed) return <AccessCheckFailed />;
  const landing = landingPathFor(permissions!, storedTeacherId(), deviceNow());
  if (landing !== NO_ACCESS_PATH) return <Navigate to={landing} replace />;
  return (
    <AccessCard icon={faUserLock} title="You’re logged in, but nothing’s assigned yet">
      <p style={{ margin: 0, fontSize: 14, color: MUTED, lineHeight: 1.6 }}>
        Your account isn’t linked to a position with any access granted. Ask an admin to link your
        account under Manage Users, and assign an access role to your position under Access Roles.
      </p>
    </AccessCard>
  );
}
