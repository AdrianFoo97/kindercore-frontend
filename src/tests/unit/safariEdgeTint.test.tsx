import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React, { useState } from 'react';
import MAIN from '../../main.tsx?raw';
import TOPBAR from '../../components/common/TeacherTopBar.tsx?raw';
import { useScrollLock } from '../../hooks/useScrollLock.js';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// iPhone Safari (iOS 26) colours its status-bar area from a solid element fixed at the top edge of the page, and ignores
// theme-color; with none there (the staff app's glass bar is see-through) it showed the page scrolling through (the user,
// 2027-01-01). So the staff top bar puts a strip at the top in the colour already there: the bar's violet wash, the paler
// violet once the bar has collapsed on scroll — and the collapsed bar is that same solid pale violet, so the two join with no
// line (the user, 2027-01-02, comparing with the Manager view). There is no strip at the bottom: Safari shows the page
// behind its floating address bar there, as in the Manager view. The bar and tab bar run for real; the bell and the menu
// are stand-ins. The page's scrolling is played by hand, as in scrollParentPage.test.tsx.

vi.mock('../../components/common/NotificationBell.js', () => ({ default: () => <span>BELL</span>, OffBell: () => <span>OFF BELL</span> }));
vi.mock('../../components/common/StaffMoreMenu.js', () => ({ default: () => <span>MENU</span> }));
vi.mock('../../pages/manage/useManagerAreas.js', () => ({ useManagerAreas: () => ({ groups: [], loading: false }), MANAGER_HOME: '/manage' }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../api/staffNotices.js', async orig => ({ ...(await orig<object>()), fetchUnread: async () => ({ unread: 0 }) }));
const { default: TeacherTopBar, TEACHER_TOPBAR_SPACE } = await import('../../components/common/TeacherTopBar.js');
const { default: TeacherMobileNav } = await import('../../components/common/TeacherMobileNav.js');

/** A pop-up that holds the page still while open, as the app's pop-ups do. */
function PopUp() {
  const [open, setOpen] = useState(false);
  useScrollLock(open);
  return <button type="button" onClick={() => setOpen(o => !o)}>{open ? 'Close pop-up' : 'Open pop-up'}</button>;
}

const WASH = 'rgb(237, 233, 254)'; // TEACHER_WASH #ede9fe, the top bar's violet
const PALE = 'rgb(245, 243, 255)'; // TEACHER_PALE #f5f3ff, the page's paler violet

let pageTop = 0;
const root = document.documentElement;
const saved = {
  scrollY: Object.getOwnPropertyDescriptor(window, 'scrollY'),
  scrollingElement: Object.getOwnPropertyDescriptor(document, 'scrollingElement'),
};
beforeAll(() => {
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => pageTop });
  Object.defineProperty(document, 'scrollingElement', { configurable: true, get: () => root });
  Object.defineProperty(root, 'scrollTop', { configurable: true, get: () => pageTop, set: (v: number) => { pageTop = Math.max(0, v); } });
});
afterAll(() => {
  if (saved.scrollY) Object.defineProperty(window, 'scrollY', saved.scrollY); else delete (window as unknown as Record<string, unknown>).scrollY;
  if (saved.scrollingElement) Object.defineProperty(document, 'scrollingElement', saved.scrollingElement);
  else delete (document as unknown as Record<string, unknown>).scrollingElement;
  delete (root as unknown as Record<string, unknown>).scrollTop;
});
beforeEach(() => {
  pageTop = 0;
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId: 't-me' }));
});
afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.removeAttribute('data-popup-open'); document.documentElement.style.overflow = ''; });

const scrollPageTo = (top: number) => act(() => { pageTop = top; fireEvent.scroll(document); });
const strip = (edge: 'top' | 'bottom') => {
  const found = document.querySelectorAll<HTMLElement>(`[data-safari-tint="${edge}"]`);
  expect(found, edge).toHaveLength(1);
  return found[0];
};

/** The staff top bar over a long page, with the tab bar: the staff app's chrome on a phone. */
const renderStaffChrome = (middle: React.ReactNode = <div style={{ height: 3000 }} />) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-me/home']}>
      <TeacherTopBar />
      {middle}
      <TeacherMobileNav />
    </MemoryRouter>
  </QueryClientProvider>,
);
const bottomStrips = () => document.querySelectorAll('[data-safari-tint="bottom"]').length;
/** The top bar's see-through (now solid) layer that fades in once the page has scrolled. */
const glassLayer = () => {
  const el = document.querySelector<HTMLElement>('.kc-topbar-glass');
  expect(el, 'the top bar’s collapsed layer').not.toBeNull();
  return el!;
};

describe('iPhone Safari — a strip at the top edge of the staff app that Safari reads, and the collapsed bar it joins (the user, 2027-01-01 and 2027-01-02)', () => {
  // The user compared the staff pages with the Manager view on the iPhone (2027-01-02): the Manager view joins cleanly —
  // a solid bar at the top, no strip at the bottom. So the bottom strip is gone (Safari shows the page behind its floating
  // address bar, as in the Manager view; the tab bar stays Liquid Glass) and only the top strip remains.
  it('puts a strip fixed at the top in the top bar’s violet — the paler violet, marked as collapsed, once the bar collapses on scroll — hidden from screen readers, and none at the bottom', () => {
    renderStaffChrome();
    const s = strip('top');
    expect(s.style.position).toBe('fixed');
    expect(s.style.top).toBe('0px');
    expect(s.getAttribute('aria-hidden')).toBe('true');
    expect(s.style.background).toBe(WASH);
    expect(bottomStrips(), 'no strip at the bottom').toBe(0);
    // Marked while collapsed, so Reduce Transparency and Increase Contrast can repaint it with the solid bar.
    expect(strip('top').hasAttribute('data-collapsed')).toBe(false);
    scrollPageTo(120);
    expect(strip('top').style.background, 'collapsed').toBe(PALE);
    expect(strip('top').hasAttribute('data-collapsed'), 'collapsed').toBe(true);
    expect(bottomStrips(), 'no strip at the bottom, collapsed').toBe(0);
    scrollPageTo(0);
    expect(strip('top').style.background, 'back at the top').toBe(WASH);
    expect(strip('top').hasAttribute('data-collapsed'), 'back at the top').toBe(false);
  });

  // Still showing the page behind the clock on the user's iPhone (2027-01-02): Safari only samples a fixed element at an
  // edge that is taller than 10px, and only the frontmost one there, so a 6px strip under the see-through glass bar was
  // never read. It must be tall enough and on top of everything, yet never cover or catch a tap meant for what's under it:
  // its paint is clipped to its (empty) text, so nothing shows, while Safari still reads its colour. Kept in a new element
  // when its colour changes, so Safari samples it again.
  it('makes the top strip one Safari reads — over 10px tall, in front of everything, full width at the top — yet invisible and never in the way of a tap', () => {
    renderStaffChrome();
    const s = strip('top').style;
    expect(parseFloat(s.height), 'taller than Safari’s 10px cut-off').toBeGreaterThan(10);
    expect(Number(s.zIndex), 'in front of the glass bar, the tab bar and pop-ups').toBe(2147483647);
    expect(s.pointerEvents, 'taps go through to what’s under it').toBe('none');
    expect(s.backgroundClip, 'its colour painted only inside its (empty) text, so nothing shows').toBe('text');
    const webkit = (s as unknown as Record<string, string>).WebkitBackgroundClip ?? (s as unknown as Record<string, string>).webkitBackgroundClip;
    expect(webkit, 'the same for Safari’s own property').toBe('text');
    expect([s.position, s.left, s.right, s.top], 'fixed, full width, touching the top').toEqual(['fixed', '0px', '0px', '0px']);
    const before = strip('top');
    scrollPageTo(120);
    expect(strip('top'), 'a new strip once the colour changes, so Safari samples it again').not.toBe(before);
  });

  // With the strip frontmost, Safari would keep the pale violet round the clock over a dimmed pop-up (the code review,
  // 2027-01-02). So while any pop-up holds the page still (useScrollLock), <html> is marked and the app's global style
  // (main.tsx) hides the strip; Safari then takes its colour from the overlay. The rule is read from main.tsx and applied
  // here, so this checks the rule the app ships with.
  it('hides the top strip while a pop-up is open, so Safari takes its colour from the dimmed pop-up, and brings it back when it closes', () => {
    const rule = MAIN.match(/html\[data-popup-open\][^{,]*\[data-safari-tint\][^{]*\{[^}]*\}/);
    expect(rule, 'main.tsx’s global style has a rule for the strips while a pop-up is open').not.toBeNull();
    expect(rule![0], 'it hides them').toMatch(/display:\s*none/);
    const style = document.createElement('style');
    style.textContent = rule![0];
    document.head.appendChild(style);
    try {
      renderStaffChrome(<PopUp />);
      const shown = () => getComputedStyle(strip('top')).display !== 'none';
      expect(shown(), 'no pop-up').toBe(true);
      fireEvent.click(screen.getByRole('button', { name: 'Open pop-up' }));
      expect(shown(), 'pop-up open').toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Close pop-up' }));
      expect(shown(), 'pop-up closed').toBe(true);
    } finally {
      style.remove();
    }
  });

  // The user's choice (2027-01-02): once collapsed, the staff top bar is solid pale violet instead of see-through glass,
  // the colour Safari takes from the top strip, so the area behind the clock and the bar read as one with no line. A blur,
  // a light rim along its top or a diagonal sheen would each draw a line at the join. Then (the user, 2027-01-02, on the
  // iPhone): fully solid, with no fade at its lower edge either — a straight edge exactly the bar's own height, marked by a hairline.
  it('turns the top bar solid pale violet once it collapses on scroll — the strip’s own colour, with no blur — exactly as tall as the bar, with a straight lower edge, no fade and a hairline under it', () => {
    renderStaffChrome();
    scrollPageTo(120);
    const glass = glassLayer().style;
    expect(glass.backgroundColor, 'solid, not see-through').toMatch(/^rgb\(/);
    expect(glass.backgroundColor, 'the same colour as the strip Safari reads').toBe(strip('top').style.backgroundColor);
    expect(glass.backgroundColor).toBe(PALE);
    const webkitBlur = (glass as unknown as Record<string, string>).WebkitBackdropFilter ?? (glass as unknown as Record<string, string>).webkitBackdropFilter;
    for (const [name, value] of [['backdropFilter', glass.backdropFilter], ['WebkitBackdropFilter', webkitBlur]] as const) {
      expect(['', 'none', undefined], `${name}: no blur`).toContain(value);
    }
    const webkitMask = (glass as unknown as Record<string, string>).WebkitMaskImage ?? (glass as unknown as Record<string, string>).webkitMaskImage;
    for (const [name, value] of [['maskImage', glass.maskImage], ['WebkitMaskImage', webkitMask]] as const) {
      expect(['', 'none', undefined], `${name}: no fade at its lower edge`).toContain(value);
    }
    expect(glass.height, 'exactly the bar’s own space: its height plus the status bar').toBe(TEACHER_TOPBAR_SPACE);
    // The designer (2027-01-02): a hairline in STAFF.outline under the solid bar, on the layer that only shows while collapsed.
    expect(glass.boxShadow, 'a hairline under it').toMatch(/^0(px)? 1px 0(px)? (#e2e8f0|rgb\(226, 232, 240\))$/);
  });

  // The bottom (the user, 2027-01-02, comparing with the Manager view on the iPhone): a flat band still showed round
  // Safari's address bar. Safari paints that band from the frontmost element fixed at the bottom edge; the Manager view has
  // none there, so the page shows behind the address bar. The staff app's soft fade layer under the tab bar was that element.
  // The tab bar itself floats above the edge, so it isn't one.
  it('leaves nothing fixed at the bottom edge except the floating tab bar — no fade layer under it — so Safari shows the page behind its address bar, as in the Manager view', () => {
    renderStaffChrome();
    const atBottomEdge = () => [...document.querySelectorAll<HTMLElement>('body *')]
      .filter(el => el.style.position === 'fixed' && /^0(px)?$/.test(el.style.bottom))
      .map(el => el.outerHTML.slice(0, 120));
    expect(document.querySelector('.tnav-edge'), 'no fade layer under the tab bar').toBeNull();
    expect(atBottomEdge(), 'at the top of the page').toEqual([]);
    scrollPageTo(120);
    expect(atBottomEdge(), 'scrolled').toEqual([]);
    expect(screen.getByRole('navigation', { name: 'Teacher navigation' }), 'the tab bar is still there').toBeInTheDocument();
  });

  it('gives the collapsed top bar no light rim along its top and no sheen, which would draw a line where it meets the area behind the clock', () => {
    const at = TOPBAR.indexOf('const TOPBAR_CSS = `');
    expect(at, 'TeacherTopBar’s own style').toBeGreaterThanOrEqual(0);
    const css = TOPBAR.slice(at, TOPBAR.indexOf('`;', at));
    expect(css, 'no top rim').not.toContain('GLASS_RIM_TOP');
    expect(css, 'no sheen').not.toContain('GLASS_SHEEN');
    // The bar's own rules (the accessibility fallbacks after them may still switch things off).
    const own = css.slice(0, css.indexOf('@media') < 0 ? undefined : css.indexOf('@media'));
    const glassRules = [...own.matchAll(/\.kc-topbar-glass(::before)?\s*\{([^}]*)\}/g)].map(m => m[0]);
    for (const r of glassRules) {
      expect(r, 'no shadow along its top').not.toMatch(/box-shadow/);
      expect(r, 'no drawn layer over it').not.toMatch(/content:/);
    }
  });
});
