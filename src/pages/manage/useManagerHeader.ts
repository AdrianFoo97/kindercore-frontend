import { useLocation } from 'react-router-dom';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { isTeacherSurface } from '../../teacherSurface.js';
import { useSignedInUser } from '../../utils/signedInUser.js';

/**
 * Whose Manager view header shows (ManagerTopBar, in place of the admin bar): a linked account on a phone, on a page
 * off the staff app. Its staff id, else null. The one copy of that test (ProtectedLayout, and pages that then draw no
 * Back of their own).
 */
export function managerHeaderTeacherId(isMobile: boolean, pathname: string, search: string, teacherId: string | null | undefined): string | null {
  return isMobile && !isTeacherSurface(pathname, search) ? teacherId ?? null : null;
}

/** The Manager view header is showing, with its own ‹ — so a page draws no second Back. */
export function useManagerHeader(): boolean {
  const { isMobile } = useIsMobile();
  const { pathname, search } = useLocation();
  return !!managerHeaderTeacherId(isMobile, pathname, search, useSignedInUser()?.teacherId);
}
