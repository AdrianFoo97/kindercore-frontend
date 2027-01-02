import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import MAIN from '../../main.tsx?raw';
import { useScrollLock } from '../../hooks/useScrollLock.js';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// iPhone Safari (iOS 26) colours its status-bar area and the strip behind its toolbar from a solid element fixed at that
// edge of the page, and ignores theme-color; with none there (the staff app's glass bars are see-through) it showed the page
// scrolling through at the top and the bottom (the user, 2027-01-01). So the staff top bar and tab bar each put a thin solid
// strip at their edge in the colour already there: the top one the bar's violet wash, the paler violet once the bar has
// collapsed on scroll; the bottom one the page's pale violet. The bar and tab bar run for real; the bell and the menu are
// stand-ins. The page's scrolling is played by hand, as in scrollParentPage.test.tsx.

vi.mock('../../components/common/NotificationBell.js', () => ({ default: () => <span>BELL</span>, OffBell: () => <span>OFF BELL</span> }));
vi.mock('../../components/common/StaffMoreMenu.js', () => ({ default: () => <span>MENU</span> }));
vi.mock('../../pages/manage/useManagerAreas.js', () => ({ useManagerAreas: () => ({ groups: [], loading: false }), MANAGER_HOME: '/manage' }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../api/staffNotices.js', async orig => ({ ...(await orig<object>()), fetchUnread: async () => ({ unread: 0 }) }));
const { default: TeacherTopBar } = await import('../../components/common/TeacherTopBar.js');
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

describe('iPhone Safari — solid strips at the top and bottom edges of the staff app (the user, 2027-01-01)', () => {
  it('puts a solid strip fixed at the top in the top bar’s violet — the paler violet, marked as collapsed, once the bar collapses on scroll — and one at the bottom in the page’s pale violet, hidden from screen readers', () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teachers/t-me/home']}>
          <TeacherTopBar />
          <div style={{ height: 3000 }} />
          <TeacherMobileNav />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    for (const edge of ['top', 'bottom'] as const) {
      const s = strip(edge);
      expect(s.style.position, edge).toBe('fixed');
      expect(s.style[edge], edge).toBe('0px');
      expect(s.getAttribute('aria-hidden'), edge).toBe('true');
    }
    expect(strip('top').style.background).toBe(WASH);
    expect(strip('bottom').style.background).toBe(PALE);
    // Marked while collapsed, so Reduce Transparency and Increase Contrast can repaint it with the solid bar.
    expect(strip('top').hasAttribute('data-collapsed')).toBe(false);
    scrollPageTo(120);
    expect(strip('top').style.background, 'collapsed').toBe(PALE);
    expect(strip('top').hasAttribute('data-collapsed'), 'collapsed').toBe(true);
    expect(strip('bottom').hasAttribute('data-collapsed')).toBe(false);
    expect(strip('bottom').style.background).toBe(PALE);
    scrollPageTo(0);
    expect(strip('top').style.background, 'back at the top').toBe(WASH);
    expect(strip('top').hasAttribute('data-collapsed'), 'back at the top').toBe(false);
  });
  // Still showing the page behind the clock and a different colour round the address bar on the user's iPhone (2027-01-02):
  // Safari only samples a fixed element at an edge that is taller than 10px, and only the frontmost one there, so a 6px
  // strip under the see-through glass bar was never read. It must be tall enough and on top of everything, yet never cover
  // or catch a tap meant for what's under it: its paint is clipped to its (empty) text, so nothing shows, while Safari still
  // reads its colour. Kept in a new element when its colour changes, so Safari samples it again.
  it('makes each strip one Safari reads — over 10px tall, in front of everything, full width at its edge — yet invisible and never in the way of a tap', () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teachers/t-me/home']}>
          <TeacherTopBar />
          <div style={{ height: 3000 }} />
          <TeacherMobileNav />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    for (const edge of ['top', 'bottom'] as const) {
      const s = strip(edge).style;
      expect(parseFloat(s.height), `${edge}: taller than Safari’s 10px cut-off`).toBeGreaterThan(10);
      expect(Number(s.zIndex), `${edge}: in front of the glass bar, the tab bar and pop-ups`).toBe(2147483647);
      expect(s.pointerEvents, `${edge}: taps go through to what’s under it`).toBe('none');
      expect(s.backgroundClip, `${edge}: its colour painted only inside its (empty) text, so nothing shows`).toBe('text');
      const webkit = (s as unknown as Record<string, string>).WebkitBackgroundClip ?? (s as unknown as Record<string, string>).webkitBackgroundClip;
      expect(webkit, `${edge}: the same for Safari’s own property`).toBe('text');
      expect([s.position, s.left, s.right, s[edge]], `${edge}: fixed, full width, touching its edge`).toEqual(['fixed', '0px', '0px', '0px']);
    }
    const before = strip('top');
    scrollPageTo(120);
    expect(strip('top'), 'a new strip once the colour changes, so Safari samples it again').not.toBe(before);
  });
  // With the strips frontmost, Safari would keep the pale violet round the clock and the toolbar over a dimmed pop-up (the
  // code review, 2027-01-02). So while any pop-up holds the page still (useScrollLock), <html> is marked and the app's
  // global style (main.tsx) hides the strips; Safari then takes its colour from the overlay. The rule is read from main.tsx
  // and applied here, so this checks the rule the app ships with.
  it('hides both strips while a pop-up is open, so Safari takes its colour from the dimmed pop-up, and brings them back when it closes', () => {
    const rule = MAIN.match(/html\[data-popup-open\][^{,]*\[data-safari-tint\][^{]*\{[^}]*\}/);
    expect(rule, 'main.tsx’s global style has a rule for the strips while a pop-up is open').not.toBeNull();
    expect(rule![0], 'it hides them').toMatch(/display:\s*none/);
    const style = document.createElement('style');
    style.textContent = rule![0];
    document.head.appendChild(style);
    try {
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter initialEntries={['/teachers/t-me/home']}>
            <TeacherTopBar />
            <PopUp />
            <TeacherMobileNav />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      const shown = () => (['top', 'bottom'] as const).map(edge => getComputedStyle(strip(edge)).display !== 'none');
      expect(shown(), 'no pop-up').toEqual([true, true]);
      fireEvent.click(screen.getByRole('button', { name: 'Open pop-up' }));
      expect(shown(), 'pop-up open').toEqual([false, false]);
      fireEvent.click(screen.getByRole('button', { name: 'Close pop-up' }));
      expect(shown(), 'pop-up closed').toEqual([true, true]);
    } finally {
      style.remove();
    }
  });
});
