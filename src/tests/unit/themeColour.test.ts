import { describe, it, expect } from 'vitest';
import { themeColourFor } from '../../utils/themeColour.js';

// The browser bar's colour (theme-color) matches whatever is at the very top of the screen (the user, 2027-01-01: "match
// each page"; UI-CONVENTIONS §5 "Staff-app page", the Safari bullets): the staff app's pale violet wash under its clear top
// bar on a phone, the admin bar's blue wherever the admin Navbar shows, white under the Manager view's and the Planner's
// white headers, and the login page's own background. One pure function decides it from where you are and the screen
// width; the expected colours are the spec's.

const at = (path: string, isMobile: boolean, managerView = false) => {
  const [pathname, query = ''] = path.split('?');
  return themeColourFor({ pathname, search: query ? `?${query}` : '', isMobile, managerView });
};
const STAFF_WASH = '#ede9fe';
const ADMIN_BAR = '#5a79c8';
const WHITE = '#ffffff';

describe('The browser bar’s colour matches the top of each page (the user, 2027-01-01)', () => {
  it('is the staff app’s pale violet on a phone, under its clear top bar — Home, and Guides opened from the staff app', () => {
    expect(at('/teachers/t1/home', true)).toBe(STAFF_WASH);
    expect(at('/operations/sops?app=teacher', true)).toBe(STAFF_WASH);
  });

  it('is the admin bar’s blue wherever the admin bar shows — admin pages at every width, and the staff app on a computer', () => {
    expect(at('/hr/staff', true)).toBe(ADMIN_BAR);
    expect(at('/hr/staff', false)).toBe(ADMIN_BAR);
    expect(at('/teachers/t1/home', false)).toBe(ADMIN_BAR);
    expect(at('/operations/sops', true), 'Guides opened from the admin site').toBe(ADMIN_BAR);
  });

  it('is white under the Manager view’s white header, on every manager page', () => {
    expect(at('/hr/staff', true, true)).toBe(WHITE);
    expect(at('/teachers/t1/my-career', true, true)).toBe(WHITE);
  });

  it('is white on the Operations Planner, which brings its own white header, at every width', () => {
    for (const isMobile of [true, false]) {
      expect(at('/tools/operations-planner', isMobile)).toBe(WHITE);
      expect(at('/tools/operations-planner/edit', isMobile)).toBe(WHITE);
    }
  });

  it('is white on the login page on a phone, and its pale grey wider', () => {
    expect(at('/login', true)).toBe(WHITE);
    expect(at('/login', false)).toBe('#f8fafc');
  });

  it('is white on pages outside the signed-in app, such as Apply and the privacy policy, at every width', () => {
    for (const isMobile of [true, false]) {
      expect(at('/apply', isMobile)).toBe(WHITE);
      expect(at('/privacy', isMobile)).toBe(WHITE);
    }
  });

  it('is white on the enquiry pages, at every width', () => {
    for (const isMobile of [true, false]) {
      expect(at('/enquiry', isMobile)).toBe(WHITE);
      expect(at('/enquiry/form', isMobile)).toBe(WHITE);
    }
  });
});
