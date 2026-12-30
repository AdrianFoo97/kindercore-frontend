import { useLocation } from 'react-router-dom';
import { useBodyClass } from './hooks/useBodyClass.js';

// Which addresses are the staff app (its own top bar, tab bar and look), and the staff app's focus colour.

// Any teacher-facing gamified surface (Home, My Career, My Pay,
// Rewards, Leaderboard, Mission Board — hubs AND their spokes). On
// these the admin chrome (top Navbar, footer) is suppressed in favour
// of the teacher app's own floating TeacherTopBar/TeacherMobileNav, so
// they read as a focused phone-first app, not a back-office screen.
// Single source of truth so navbar + footer suppression never drift
// apart from what TeacherMobileNav itself treats as a teacher route.
// `my-onboarding` is only a redirect now: kept so its one frame keeps the staff chrome.
const TEACHER_SURFACE = /\/teachers\/[^/]+\/(home|my-career|my-strengths|my-onboarding|my-compensation|my-training|rewards|leaderboard|career\/missions|settings|incidents|facilities|purchases|timetable|notices|culture)/;
// Mission Board is shared: the gamified teacher app links here with the
// phone chrome, but the HR Career Path page (TeacherCareerPage.tsx) also
// links into this exact same route to let a supervisor browse a teacher's
// missions — and must keep the admin chrome (Navbar + footer, no floating
// teacher bars) there. That admin entry point tags its links with
// `?view=hr` so this one route can stay context-aware on the query string.
const HR_MISSIONS = /\/teachers\/[^/]+\/career\/missions/;
// Guides (How-To Guide library, src/pages/operations/SopLibraryPage.tsx
// and its detail/propose spokes) is the inverse case: a shared admin/HR
// page outside /teachers/:id that the teacher app's bottom nav also
// links into. The plain admin entry point (Navbar's Operation menu) has
// no query tag and keeps the normal admin chrome; only the teacher
// app's own link — tagged ?app=teacher — switches this page over to the
// floating TeacherTopBar/TeacherMobileNav.
const TEACHER_SOP = /^\/operations\/sops(?:\/|$)/;

// One appraisal (scoring / signing off / confirming): opened from the admin
// site as is, and from the teacher app tagged ?app=teacher — same idea as Guides.
// One appraisal, and one of its criteria (opened from the marks).
const TEACHER_APPRAISAL = /^\/appraisals\/[^/]+(\/criteria\/[^/]+)?$/;
export function isTeacherSurface(pathname: string, search: string): boolean {
  if (TEACHER_SOP.test(pathname) || TEACHER_APPRAISAL.test(pathname)) return new URLSearchParams(search).get('app') === 'teacher';
  if (!TEACHER_SURFACE.test(pathname)) return false;
  if (HR_MISSIONS.test(pathname) && new URLSearchParams(search).get('view') === 'hr') return false;
  return true;
}

/** The staff app's violet focus ring (main.tsx `.kc-staff`), on <body> so pop-ups, menus and the top bar get it too. */
export function useStaffFocusColour(): void {
  const { pathname, search } = useLocation();
  useBodyClass('kc-staff', isTeacherSurface(pathname, search));
}
