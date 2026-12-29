import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { usePermissions } from '../../hooks/usePermissions.js';
import { MODULES, ModuleKey } from '../../constants/authModules.js';
import { readSignedInUser } from '../../utils/signedInUser.js';
import { viewedStaffId } from '../../utils/staffAppWindow.js';
import { AccessCheckFailed } from './AccessCard.js';

// Server-side enforcement already exists via requireModule() on the API
// routes — this only stops a direct URL nav from momentarily rendering a
// page the user has no module grant for. Renders nothing while permissions
// are still loading rather than flashing the page then redirecting.
//
// Redirects to /no-access, not "/" — "/" is the public marketing page,
// which shows no sign of being logged in and looks identical to a failed
// login for an authenticated user who just has zero module grants. A failed
// permissions read is not "no access": it says so in place, so the address
// stays and Retry opens the page asked for.
/**
 * The guide pages: every staff member reads the guides (the Guides tab is the same for everyone; user, 2026-12-29),
 * anyone else needs the Operation module. Writing and approving guides keep their own gates.
 */
export function RequireGuides({ children }: { children: ReactNode }) {
  const { hasModule, loading, failed } = usePermissions();
  if (viewedStaffId() ?? readSignedInUser()?.teacherId) return <>{children}</>;
  if (loading) return null;
  if (failed) return <AccessCheckFailed />;
  if (!hasModule(MODULES.OPERATION)) return <Navigate to="/no-access" replace />;
  return <>{children}</>;
}

export function RequireModule({ module, children }: { module: ModuleKey; children: ReactNode }) {
  const { hasModule, loading, failed } = usePermissions();
  if (loading) return null;
  if (failed) return <AccessCheckFailed />;
  if (!hasModule(module)) return <Navigate to="/no-access" replace />;
  return <>{children}</>;
}
