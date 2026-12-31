import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The app's layout behind every page (App.tsx ProtectedLayout; user, 2026-12-27: "other staff pages should get the violet
// background too… bottom should have the violet too"): on a phone, the staff app's scroll area and the wrapper round the
// page are pale violet (TEACHER_PALE), so the space kept free under the floating bottom nav is violet too, never a grey
// strip; the admin side, and the staff app on a computer, stay page grey. The real App and layout run; the page shown, the
// bars around it and the screen size are faked.

vi.setConfig({ testTimeout: 30_000 });

const screenSize = vi.hoisted(() => ({ mobile: true }));
vi.mock('../../hooks/useIsMobile.js', () => ({
  useIsMobile: () => ({ isMobile: screenSize.mobile, isTablet: screenSize.mobile, width: screenSize.mobile ? 390 : 1280 }),
}));
vi.mock('../../components/common/Navbar.js', () => ({ default: () => <nav>Admin bar</nav> }));
vi.mock('../../components/common/TeacherTopBar.js', async orig => ({ ...(await orig<object>()), default: () => <header>Staff top bar</header> }));
vi.mock('../../components/common/TeacherMobileNav.js', async orig => ({ ...(await orig<object>()), default: () => <nav>Staff tab bar</nav> }));
vi.mock('../../pages/manage/ManagerTopBar.js', () => ({ default: () => <header>Manager bar</header> }));
vi.mock('../../components/common/IdleSignOut.js', () => ({ default: () => null }));
vi.mock('../../pages/TeacherLeaderboardPage.js', () => ({ default: () => <div>The staff page</div> }));
vi.mock('../../pages/NoAccessPage.js', () => ({ default: () => <div>The admin page</div> }));
const { default: App } = await import('../../App.js');

// jsdom has no scrollTo on elements; the layout puts its scroll area back at the top on each page.
Element.prototype.scrollTo = function scrollTo() { /* nothing to scroll in jsdom */ } as typeof Element.prototype.scrollTo;

const PALE = 'rgb(245, 243, 255)'; // TEACHER_PALE, #f5f3ff
const GREY = 'rgb(248, 250, 252)'; // the page grey, #f8fafc

function open(path: string) {
  window.history.pushState({}, '', path);
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
}
/** The wrapper round the page, and the scroll area round that (the one that keeps room under the tab bar). */
async function layoutOf(pageText: string) {
  const wrapper = (await screen.findByText(pageText)).parentElement as HTMLElement;
  return { wrapper, scroller: wrapper.parentElement as HTMLElement };
}

beforeEach(() => {
  screenSize.mobile = true;
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId: null }));
});
afterEach(() => { localStorage.clear(); window.history.pushState({}, '', '/'); });

describe('The layout behind the pages — pale violet down to the bottom in the staff app, grey on admin pages', () => {
  it('paints the staff app’s page wrapper and scroll area pale violet on a phone — under the bottom tab bar too', async () => {
    open('/teachers/t-1/leaderboard');
    const { wrapper, scroller } = await layoutOf('The staff page');
    expect(screen.getByText('Staff tab bar')).toBeTruthy();
    expect(wrapper.className).toBe('teacher-wash');
    expect(wrapper.style.background).toBe(PALE);
    expect(scroller.style.background).toBe(PALE);
    // The room kept free under the floating tab bar is part of the scroll area, so it shows the same pale violet.
    expect(scroller.style.paddingBottom).not.toBe('');
  });

  it('keeps the admin side page grey, on a phone and on a computer', async () => {
    open('/no-access');
    let { wrapper, scroller } = await layoutOf('The admin page');
    expect(wrapper.className).toBe('');
    expect([wrapper.style.background, scroller.style.background]).toEqual([GREY, GREY]);
    cleanup();

    screenSize.mobile = false;
    open('/no-access');
    ({ wrapper, scroller } = await layoutOf('The admin page'));
    expect([wrapper.style.background, scroller.style.background]).toEqual([GREY, GREY]);
  });

  // The user's rule (2026-12-30): staff pages keep the violet-tinted background. Since ADR 0094 the staff view on a computer
  // is the full-width page under the top bar in its staff view, and it keeps that tint too — only admin pages are grey.
  it('paints the staff app page pale violet on a computer too, under the top bar in its staff view — staff pages keep the violet tint at every width', async () => {
    screenSize.mobile = false;
    open('/teachers/t-1/leaderboard');
    const { wrapper, scroller } = await layoutOf('The staff page');
    expect(screen.getByText('Admin bar')).toBeTruthy(); // the computer's one top bar (Navbar), here in its staff view
    expect(screen.queryByText('Staff tab bar')).toBeNull();
    expect([wrapper.style.background, scroller.style.background]).toEqual([PALE, PALE]);
  });
});
