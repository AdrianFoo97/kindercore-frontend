import { useEffect } from 'react';
import { PAGE_BG, TEACHER_WASH } from '../components/common/teacherPageBg.js';
import { TEACHER_NAV_SPACE } from '../components/common/TeacherMobileNav.js';

/**
 * Phone width, where the page itself scrolls (UI-CONVENTIONS §5):
 * - the bounce above and below the page shows the view's own colour, never white;
 * - a focused field or scrollIntoView target never lands under the bar stuck to the top, nor under the staff tab bar
 *   (scroll-padding, WCAG 2.4.11);
 * - `--sticky-top` on <html> is the height of that top bar, so anything else sticky or fixed near the top sits under it
 *   (`top: calc(var(--sticky-top, 0px) + 8px)`).
 * All cleared again at computer width, where the scroll box scrolls instead.
 */
export function usePhonePageChrome(active: boolean, { staffView, topSpace }: { staffView: boolean; topSpace: string }) {
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    const colour = staffView ? TEACHER_WASH : PAGE_BG;
    html.style.backgroundColor = colour;
    document.body.style.backgroundColor = colour;
    html.style.scrollPaddingTop = topSpace;
    html.style.setProperty('--sticky-top', topSpace);
    if (staffView) html.style.scrollPaddingBottom = TEACHER_NAV_SPACE;
    return () => {
      html.style.backgroundColor = '';
      document.body.style.backgroundColor = '';
      html.style.scrollPaddingTop = '';
      html.style.scrollPaddingBottom = '';
      html.style.removeProperty('--sticky-top');
    };
  }, [active, staffView, topSpace]);
}
