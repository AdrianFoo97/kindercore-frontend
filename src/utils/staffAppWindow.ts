import { readSignedInUser } from './signedInUser.js';

/**
 * "View Staff App" (HRMS → Staff → ⋯, admins) opens a person's staff app in its own window named `kc-staff-app-<id>`.
 * Pages without a staff id in their address (Guides: /operations/sops?app=teacher) read whose app the window shows from
 * that name, so the bottom tabs stay in that person's app and every API call carries viewAsHeaders(), so the
 * server answers as that person, read-only (ADR 0067; user, 2026-12-28).
 */
export const STAFF_APP_WINDOW_PREFIX = 'kc-staff-app-';

export const staffAppWindowName = (teacherId: string): string => `${STAFF_APP_WINDOW_PREFIX}${teacherId}`;

/** The staff member this window is showing through View Staff App, or null in an ordinary window. */
export function viewedStaffId(): string | null {
  try {
    const name = typeof window === 'undefined' ? '' : window.name;
    return name.startsWith(STAFF_APP_WINDOW_PREFIX) ? name.slice(STAFF_APP_WINDOW_PREFIX.length) || null : null;
  } catch {
    return null;
  }
}

/**
 * True when the staff app on screen belongs to someone other than the signed-in person: a View Staff App window, or a
 * /teachers/:id page for another id. Then the viewer's OWN data, counts and actions (their notices, reports, requests,
 * profile, scoring rights) must not show — the app shows the person as they are, read-only (user, 2026-12-28).
 * `teacherId` is the page's :id when it has one; leave it out on pages without one (Guides, an appraisal run).
 */
export function isOthersStaffApp(teacherId: string | null | undefined, signedInTeacherId: string | null | undefined): boolean {
  const viewed = viewedStaffId();
  if (viewed) return viewed !== signedInTeacherId;
  // Outside a View Staff App window, only a KNOWN different person counts. If the signed-in staff id isn't known (an
  // older sign-in that didn't save it), treat the page as their own rather than locking someone out of their own app.
  return !!teacherId && !!signedInTeacherId && teacherId !== signedInTeacherId;
}

/**
 * Whose staff app this is: the person a View Staff App window shows, else the signed-in person. For pages that work
 * out "me" without a staff id in their address.
 */
export function appTeacherId(): string | null {
  return viewedStaffId() ?? readSignedInUser()?.teacherId ?? null;
}

/**
 * The header that makes the server answer as the person shown, read-only (ADR 0067): sent on every API call from a
 * View Staff App window. Empty in an ordinary window.
 */
export function viewAsHeaders(): Record<string, string> {
  const viewed = viewedStaffId();
  return viewed ? { 'X-View-As': viewed } : {};
}

/** The server's answer to anything but a read from the window. */
export const VIEW_AS_READ_ONLY = 'VIEW_AS_READ_ONLY';
export const VIEW_ONLY_MESSAGE = 'View only — nothing can be changed here';
/** Fired when the server refused a change from the window, so the window says why (whatever the page itself says). */
export const VIEW_ONLY_REFUSED_EVENT = 'kc-staff-app-view-only';

/**
 * The admin's session ended (signed out in the main window, or it timed out). The window never offers a login — signing
 * in there would replace the admin's saved sign-in, which the main window shares — so it says to close it instead.
 */
export const STAFF_APP_SIGNED_OUT_EVENT = 'kc-staff-app-signed-out';
