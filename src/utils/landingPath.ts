import { fetchMyPermissions, type MyPermissions } from '../api/me.js';
import { ALL_MODULE_KEYS, type ModuleKey } from '../constants/authModules.js';

// The first page after login — also where "back to KinderTech" links go
// (e.g. from the full-screen Planner), so people return to their own start.

// Home page for each module, in the same left-to-right priority as the
// Navbar dropdowns — picks the first one this account actually has so a
// non-admin AuthRole (e.g. Teacher: Operation only) doesn't land on /leads
// and immediately get bounced out by RequireModule.
export const MODULE_HOME: Record<ModuleKey, string> = {
  MARKETING: '/leads',
  STUDENTS: '/students',
  HR: '/teachers',
  FINANCE: '/operations/operating-costs',
  OPERATION: '/operations/sops',
  ANALYSIS: '/analysis/sales-marketing',
  // The Planner is an Operation function now (ADR 0034); Tools' own page.
  TOOLS: '/tools/bug-reports',
};

/** Where an account with no access at all lands. */
export const NO_ACCESS_PATH = '/no-access';

/** The first page for this account, from its permissions (the one rule login and /no-access share). */
export function landingPathFor(perms: MyPermissions, teacherId: string | null | undefined): string {
  // A teacher-linked account is staff on the career ladder first — land
  // them in their own Career/Pay/Rewards app, not an admin module. Any
  // admin modules their AuthRole grants are still reachable via the nav
  // from there (see Navbar.tsx's "My Profile" link for the way back).
  if (teacherId) return `/teachers/${teacherId}/home`;
  if (perms.isAdmin) return '/leads';
  const firstModule = ALL_MODULE_KEYS.find(m => perms.modules.includes(m));
  // No module at all (unlinked account, or a Position with no AuthRole)
  // — land on /no-access directly rather than /leads, which RequireModule
  // would just bounce away from anyway.
  return firstModule ? MODULE_HOME[firstModule] : NO_ACCESS_PATH;
}

export async function resolveLandingPath(teacherId?: string | null): Promise<string> {
  // Staff land on their own app whatever they hold (landingPathFor's first rule), so no read is needed.
  if (teacherId) return `/teachers/${teacherId}/home`;
  try {
    return landingPathFor(await fetchMyPermissions(), null);
  } catch {
    return '/leads';
  }
}

/** The signed-in person's teacher record id, as remembered at login (null when not linked). */
export function storedTeacherId(): string | null {
  try {
    const raw = localStorage.getItem('user');
    return raw ? ((JSON.parse(raw) as { teacherId?: string | null }).teacherId ?? null) : null;
  } catch { return null; }
}
