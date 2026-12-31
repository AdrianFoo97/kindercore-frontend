// The staff app's page background in the staff view (user, 2026-12-01: every page has Guides' colour design; 2026-12-27: violet
// all the way down): a soft violet wash behind the title, settling into a pale violet — never the grey. The one copy — the layout applies it to every staff-app page
// (ProtectedLayout, `.teacher-wash`); a page with a taller hero (Home, Pay, the Mission board) asks for `hero` and marks
// its root `data-own-wash`. The staff view has it at every width (ADR 0094: the staff view is a view of its own);
// the manager view stays flat grey.
//
// Ramps up from 0 and back down — never two stops at one point, which would be an instant colour jump and read as a
// hard line under the title however well the colours either side match.

export const PAGE_BG = '#f8fafc';
export const TEACHER_WASH = '#ede9fe';
/** Where the wash settles: a pale violet, all the way down every staff page and under the bottom nav (user,
 *  2026-12-27: "other staff pages should get the violet background too… bottom should have the violet too"). */
export const TEACHER_PALE = '#f5f3ff';

const DEPTH = { title: [90, 120, 190], hero: [160, 220, 290] } as const;

/** The wash as a CSS gradient: `title` sits behind a page title; `hero` reaches further, behind Home's or Pay's hero card. */
export function teacherWash(depth: keyof typeof DEPTH = 'title'): string {
  const [, b, c] = DEPTH[depth];
  const safe = (px: number) => `calc(${px}px + env(safe-area-inset-top))`;
  return `linear-gradient(to bottom, ${TEACHER_WASH} 0, ${TEACHER_WASH} ${safe(b)}, ${TEACHER_PALE} ${safe(c + 120)}, ${TEACHER_PALE} 100%)`;
}

/** A page washed in violet all the way down (the Leaderboard, user's mock-up 2026-12-27): deeper behind the title,
 *  easing to a pale violet that never turns grey. The page marks its root data-own-wash and fills the screen. */
export const TEACHER_WASH_FULL = `linear-gradient(to bottom, ${TEACHER_WASH} 0, ${TEACHER_WASH} calc(120px + env(safe-area-inset-top)), ${TEACHER_PALE} calc(420px + env(safe-area-inset-top)), ${TEACHER_PALE} 100%)`;

/** A page's background: the wash in the staff view (every width), flat grey in the manager view. */
export const teacherPageBg = (staffView: boolean, depth: keyof typeof DEPTH = 'title'): string => (staffView ? teacherWash(depth) : PAGE_BG);
