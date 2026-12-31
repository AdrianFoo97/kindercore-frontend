// Page-layout numbers shared by hooks, the layout and sign-in. A module of its own, so tests that mock a hook (e.g.
// useIsMobile) still get these.

/** Narrower than this is a phone (the phone look, and where a phone opens after signing in: BR-VIEW-19). */
export const PHONE_MAX_WIDTH = 768;
/** Narrower than this is a tablet: the top bar folds into ☰. */
export const TABLET_MAX_WIDTH = 1024;
/** A staff page's top padding under the computer's top bar (TEACHER_CONTENT_TOP there), as Home's. */
export const STAFF_PAGE_TOP_ON_COMPUTER = '28px';
