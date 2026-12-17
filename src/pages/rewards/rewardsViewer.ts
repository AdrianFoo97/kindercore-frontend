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

/** Rewards' three views (BR-PTS-62); the chosen one is kept in the address as ?view=. */
export type RewardsView = 'all' | 'past' | 'history';

/** The view in the address (`?view=past|history`); no param, or anything else, is All rewards. */
export function parseView(raw: string | null): RewardsView {
  return raw === 'past' || raw === 'history' ? raw : 'all';
}
