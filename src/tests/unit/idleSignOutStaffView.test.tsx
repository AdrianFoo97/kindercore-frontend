import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LAST_ACTIVITY_KEY } from '../../utils/idleTimeout.js';

// Admin screens sign out after 15 minutes without a click, tap, key or scroll in ANY open tab (IdleSignOut, shared through
// the last-activity time in localStorage). The user, 2027-01-01: "If user is looking at staff app view, admin shouldn't be
// signed out" — using the staff view (in its own tab, or a View Staff App window) is activity too, so an admin tab left
// open beside it must not sign the whole session out. The real App, its layout and its idle sign-out run; the page shown,
// the bars around it and the screen size are faked, and only the clock is moved by hand.

vi.setConfig({ testTimeout: 30_000 });

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../components/common/Navbar.js', () => ({ default: () => <nav>Admin bar</nav> }));
vi.mock('../../components/common/TeacherTopBar.js', async orig => ({ ...(await orig<object>()), default: () => <header>Staff top bar</header> }));
vi.mock('../../components/common/TeacherMobileNav.js', async orig => ({ ...(await orig<object>()), default: () => <nav>Staff tab bar</nav> }));
vi.mock('../../pages/manage/ManagerTopBar.js', () => ({ default: () => <header>Manager bar</header> }));
vi.mock('../../pages/TeacherLeaderboardPage.js', () => ({ default: () => <div>The staff page</div> }));
vi.mock('../../pages/NoAccessPage.js', () => ({ default: () => <div>The admin page</div> }));
// Signing out reloads the whole app; here it only notes that it was asked.
const signedOut = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../utils/signOut.js', async orig => ({ ...(await orig<object>()), signOut: signedOut }));
const { default: App } = await import('../../App.js');

// jsdom has no scrollTo on elements; the layout puts its scroll area back at the top on each page.
Element.prototype.scrollTo = function scrollTo() { /* nothing to scroll in jsdom */ } as typeof Element.prototype.scrollTo;

const MINUTE = 60_000;
const START = new Date('2027-01-01T02:00:00Z').getTime();
/** The clock jumps to `minutes` in; the sign-out's once-a-second check gets a real moment to run. */
const leftAlone = async (minutes: number) => {
  vi.setSystemTime(START + minutes * MINUTE);
  await act(async () => { await new Promise(r => setTimeout(r, 1_200)); });
};
const stored = () => Number(localStorage.getItem(LAST_ACTIVITY_KEY));

function open(path: string) {
  window.history.pushState({}, '', path);
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
}

beforeEach(() => {
  signedOut.mockClear();
  // Only the clock's date is moved by hand; timers run as usual, so the page loads as in a browser.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'ada@kindertech.test', name: 'Ada', role: 'ADMIN', teacherId: 't-1' }));
  // The admin tab's last activity: at the start.
  localStorage.setItem(LAST_ACTIVITY_KEY, String(START));
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); window.history.pushState({}, '', '/'); });

describe('Using the staff view keeps the admin side signed in (the user, 2027-01-01)', () => {
  it('counts a tap or a key on a staff-view page as activity for every tab, so an admin tab left open isn’t signed out while the staff view is in use', async () => {
    open('/teachers/t-1/leaderboard');
    expect(await screen.findByText('The staff page')).toBeTruthy();
    // Ten minutes on the staff view, then a tap: that's the latest activity every tab now sees.
    vi.setSystemTime(START + 10 * MINUTE);
    fireEvent.pointerDown(document.body);
    expect(stored(), 'a tap').toBe(START + 10 * MINUTE);
    // Another ten minutes, then a key.
    vi.setSystemTime(START + 20 * MINUTE);
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    expect(stored(), 'a key').toBe(START + 20 * MINUTE);
  });

  it('never warns or signs out on the staff view itself, however long it is left — at 14½ minutes or at 16', async () => {
    open('/teachers/t-1/leaderboard');
    expect(await screen.findByText('The staff page')).toBeTruthy();
    await leftAlone(14.5);
    expect(screen.queryByText('Still there?'), 'no warning at 14½ minutes').toBeNull();
    await leftAlone(16);
    expect(screen.queryByText('Still there?'), 'no warning at 16 minutes').toBeNull();
    expect(signedOut).not.toHaveBeenCalled();
  });

  it('still warns on an admin page at 14½ minutes without activity in any tab, and signs out at 16', async () => {
    open('/no-access');
    expect(await screen.findByText('The admin page')).toBeTruthy();
    await leftAlone(14.5);
    expect(screen.getByText('Still there?')).toBeTruthy();
    await leftAlone(16);
    expect(signedOut).toHaveBeenCalledTimes(1);
  });
});
