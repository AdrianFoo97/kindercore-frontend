// Whose points pages these are, decided once for the page and the bars around it (the view-only band, the lit tab,
// the back chevron). Plain .ts, so the tab bar can use it without pulling in page components.

/** The Settings preview of the staff pages (?preview=1). */
export const isPreview = (search: string): boolean => new URLSearchParams(search).get('preview') === '1';

/**
 * The signed-in person is looking at their own points pages: the page's `teacherId` is theirs and it isn't the Settings
 * preview. Anyone else — a manager, HR, an admin, the preview — sees them view-only (BR-PTS-33, 34).
 */
export function isOwnRewardsView(teacherId: string | undefined, signedInTeacherId: string | null | undefined, search: string): boolean {
  return !!teacherId && teacherId === signedInTeacherId && !isPreview(search);
}

/**
 * An old link to one of Rewards' former tabs (`?view=past|history`, kept in notifications already sent) → the screen it
 * is now (BR-PTS-136); null for anything else, which stays on Rewards.
 */
export function oldViewPath(raw: string | null): 'past' | 'history' | null {
  return raw === 'past' || raw === 'history' ? raw : null;
}
