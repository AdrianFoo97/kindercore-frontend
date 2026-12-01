// The staff app's page background on a phone (user, 2026-12-01: every page has Guides' colour design): a soft violet
// wash behind the title, fading into the page grey. The one copy — the layout applies it to every staff-app page
// (ProtectedLayout, `.teacher-wash`); a page with a taller hero (Home, Pay, the Mission board) asks for `hero` and marks
// its root `data-own-wash`. Desktop stays flat grey.
//
// Ramps up from 0 and back down — never two stops at one point, which would be an instant colour jump and read as a
// hard line under the title however well the colours either side match.

export const PAGE_BG = '#f8fafc';
export const TEACHER_WASH = '#ede9fe';

const DEPTH = { title: [90, 120, 190], hero: [160, 220, 290] } as const;

/** The wash as a CSS gradient: `title` sits behind a page title; `hero` reaches further, behind Home's or Pay's hero card. */
export function teacherWash(depth: keyof typeof DEPTH = 'title'): string {
  const [a, b, c] = DEPTH[depth];
  const safe = (px: number) => `calc(${px}px + env(safe-area-inset-top))`;
  return `linear-gradient(to bottom, ${PAGE_BG} 0, ${TEACHER_WASH} ${safe(a)}, ${TEACHER_WASH} ${safe(b)}, ${PAGE_BG} ${safe(c)}, ${PAGE_BG} 100%)`;
}

/** A staff page's background: the wash on a phone, flat grey on a wider screen. */
export const teacherPageBg = (isMobile: boolean, depth: keyof typeof DEPTH = 'title'): string => (isMobile ? teacherWash(depth) : PAGE_BG);
