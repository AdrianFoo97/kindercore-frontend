import { fetchMyPermissions, type MyPermissions } from '../api/me.js';
import type { QueryClient } from '@tanstack/react-query';
import { ALL_MODULE_KEYS, type ModuleKey } from '../constants/authModules.js';
import { PHONE_MAX_WIDTH } from '../constants/layout.js';
import { visibleManagerGroups, type ManagerAreaGroup } from '../pages/manage/managerAreas.js';
import { SETTINGS_GROUPS, visibleGroups } from '../pages/settings/settingsNav.js';
import { accessOf, myPermissionsKey, settingsViewer } from './access.js';

// The first page after login — also where "back to KinderTech" links go
// (e.g. from the full-screen Planner), so people return to their own start.
// On a computer a linked account who manages something opens the manager
// view (ADR 0094); on a phone, always its staff app.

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

/** Phone or computer, by the window's width (BR-VIEW-19), as useIsMobile. */
export type Device = 'phone' | 'computer';
export const deviceNow = (): Device => (typeof window !== 'undefined' && window.innerWidth < PHONE_MAX_WIDTH ? 'phone' : 'computer');

/** An unlinked account's first page: Admin → Leads, otherwise the first module's page, else No access. */
export function adminStartPath(perms: MyPermissions): string {
  if (perms.isAdmin) return '/leads';
  const firstModule = ALL_MODULE_KEYS.find(m => perms.modules.includes(m));
  // No module at all (unlinked account, or a Position with no AuthRole)
  // — land on /no-access directly rather than /leads, which RequireModule
  // would just bounce away from anyway.
  return firstModule ? MODULE_HOME[firstModule] : NO_ACCESS_PATH;
}

/**
 * The Manager view tiles this account may open, from its permissions alone — the same rule as useManagerAreas, for
 * sign-in, which has no hooks. Test-server-only Settings pages don't count (not known at sign-in; Admin has more anyway).
 */
export function managerGroupsFor(perms: MyPermissions): ManagerAreaGroup[] {
  const access = accessOf(perms);
  const hasSettings = visibleGroups(false, SETTINGS_GROUPS, settingsViewer(access)).length > 0;
  return visibleManagerGroups({ hasModule: access.hasModule, hasView: access.hasView, hasSettings });
}

/**
 * Where "Manager view" goes on a computer (BR-VIEW-7): the admin start page — or, for someone whose only manager areas
 * have no module page (function-gated Settings pages), their first tile, so it never opens No access.
 */
export function managerStartPath(perms: MyPermissions, groups: ManagerAreaGroup[]): string {
  const start = adminStartPath(perms);
  return start === NO_ACCESS_PATH && groups[0]?.areas[0] ? groups[0].areas[0].path : start;
}

const staffHome = (teacherId: string) => `/teachers/${teacherId}/home`;

/**
 * The first page for this account, from its permissions (the one rule login and /no-access share; BR-VIEW-3). A linked
 * account opens its staff app on a phone, and on a computer when it has nothing to manage; otherwise the manager view on
 * its admin start page. `device` left out is a phone.
 */
export function landingPathFor(perms: MyPermissions, teacherId: string | null | undefined, device: Device = 'phone'): string {
  if (!teacherId) return adminStartPath(perms);
  if (device === 'phone') return staffHome(teacherId);
  const groups = managerGroupsFor(perms);
  return groups.length > 0 ? managerStartPath(perms, groups) : staffHome(teacherId);
}

/**
 * The first page after signing in. `device` left out is a phone. Given the app's query client, the permissions read
 * is kept in its cache (usePermissions' key), so the page it lands on doesn't read them again.
 */
export async function resolveLandingPath(teacherId?: string | null, device: Device = 'phone', client?: QueryClient): Promise<string> {
  // On a phone staff land on their own app whatever they hold, so no read is needed.
  if (teacherId && device === 'phone') return staffHome(teacherId);
  const queryKey = client ? myPermissionsKey() : [];
  try {
    const perms = client ? await client.fetchQuery({ queryKey, queryFn: fetchMyPermissions }) : await fetchMyPermissions();
    return landingPathFor(perms, teacherId, device);
  } catch {
    // Not left as a cached failure: the page reads access afresh (usePermissions doesn't retry a failed read on mount).
    client?.removeQueries({ queryKey, exact: true });
    // Access unknown: a linked account opens its staff app (Q10), the dropdown appearing once access is known.
    return teacherId ? staffHome(teacherId) : '/leads';
  }
}

/** The signed-in person's teacher record id, as remembered at login (null when not linked). */
export function storedTeacherId(): string | null {
  try {
    const raw = localStorage.getItem('user');
    return raw ? ((JSON.parse(raw) as { teacherId?: string | null }).teacherId ?? null) : null;
  } catch { return null; }
}
