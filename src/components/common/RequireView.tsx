import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { usePermissions } from '../../hooks/usePermissions.js';
import { ViewKey } from '../../constants/authModules.js';
import { AccessCheckFailed } from './AccessCard.js';

// Same shape as RequireModule.tsx, one View finer-grained — for a route
// that isn't meant for everyone sharing its parent Module (e.g. the
// Improvement Inbox reviewer workbench within Operation). Server-side
// enforcement is the real boundary (see sop-revisions.controller.ts's
// listRevisions scoping); this only stops a direct URL nav from
// momentarily rendering a page the user has no View grant for.
// `anyOf`: a page open to holders of any one of several functions (HR's staff points: "Grant points" or Whole-school HR).
type Gate = { view: ViewKey; anyOf?: never } | { anyOf: ViewKey[]; view?: never };
export function RequireView({ view, anyOf, children }: Gate & { children: ReactNode }) {
  const { hasView, loading, failed } = usePermissions();
  if (loading) return null;
  // Unknown, not "no access" (RequireModule.tsx).
  if (failed) return <AccessCheckFailed />;
  const views = anyOf ?? [view!];
  if (!views.some(hasView)) return <Navigate to="/no-access" replace />;
  return <>{children}</>;
}
