import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { isTeacherSurface } from '../teacherSurface.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useSignedInUser } from './signedInUser.js';
import { managerHeaderTeacherId } from '../pages/manage/useManagerHeader.js';
import { PAGE_BG, TEACHER_WASH } from '../components/common/teacherPageBg.js';

/** The admin menu bar's blue — the one copy, used by the Navbar and by the browser bar over it. */
export const ADMIN_BAR_BLUE = '#5a79c8';
const WHITE = '#ffffff';

/** Full-screen work pages (the Operations Planner): they bring their own header, with no menu bar or footer. */
export const FULL_SCREEN = /^\/tools\/operations-planner(\/edit)?\/?$/;

/** Pages outside the signed-in app (App.tsx declares their routes; keep the two in step when one is added). */
const PUBLIC_PATHS = new Set(['/', '/login', '/setup', '/privacy', '/terms', '/apply', '/join', '/enquiry', '/enquiry/form']);

/**
 * The browser bar's colour (theme-color) matches the very top of the screen (the user, 2027-01-01; UI-CONVENTIONS §5):
 * a solid top bar's own colour, or the page behind a see-through one.
 */
export function themeColourFor({ pathname, search, isMobile, managerView }: {
  pathname: string; search: string; isMobile: boolean; managerView: boolean;
}): string {
  if (pathname === '/login') return isMobile ? WHITE : PAGE_BG;
  if (PUBLIC_PATHS.has(pathname) || FULL_SCREEN.test(pathname)) return WHITE;
  if (managerView) return WHITE;
  if (isMobile && isTeacherSurface(pathname, search)) return TEACHER_WASH;
  return ADMIN_BAR_BLUE;
}

/**
 * Keeps <meta name="theme-color"> in step with the page. It changes the tag in place and only when the colour changes, so
 * moving between pages of the same kind never touches it; never removed, never reset on leaving (both flash the bar).
 */
export function useThemeColour(): void {
  const { pathname, search } = useLocation();
  const { isMobile } = useIsMobile();
  const user = useSignedInUser();
  const managerView = !!managerHeaderTeacherId(isMobile, pathname, search, user?.teacherId);
  const colour = themeColourFor({ pathname, search, isMobile, managerView });
  useLayoutEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    if (meta.content !== colour) meta.content = colour;
  }, [colour]);
}
