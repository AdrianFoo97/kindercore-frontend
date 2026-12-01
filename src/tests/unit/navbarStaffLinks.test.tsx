import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The top bar on a computer, for a staff member signed in to their own app: the same four places as the phone's tab
// bar — Home, Timetable, My Career, Guides (Guides only with the Operation module) — and no My Pay, which opens from
// Home's "My pay" tile. Exactly one of them is lit, the same one the phone's tab bar lights (teacherNavMatch), and only
// on their OWN pages: HR opening a colleague's pages lights none. The Navbar renders for real; what it asks the server
// for (permissions, settings, the bell) is faked, and jsdom draws nothing, so the bar is given room to show in full.

const perms = vi.hoisted(() => ({ modules: new Set<string>() }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: perms.modules.size > 0, hasModule: (m: string) => perms.modules.has(m), hasView: () => false, loading: false }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1400 }) }));
vi.mock('../../hooks/useIsTestServer.js', () => ({ useIsTestServer: () => false }));
vi.mock('../../pages/settings/useSettingsAccess.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../pages/settings/useSettingsAccess.js')>()),
  useSettingsGroups: () => ({ groups: [], loading: false }),
}));
vi.mock('../../api/settings.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => ({}),
}));
vi.mock('../../api/candidates.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/candidates.js')>()),
  fetchCandidateFormOptions: async () => ({ referralSources: [] }),
}));
vi.mock('../../components/common/NotificationBell.js', () => ({ default: () => null }));
vi.mock('../../components/common/MyAvatar.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../components/common/MyAvatar.js')>()),
  default: () => null,
}));
const { default: Navbar } = await import('../../components/common/Navbar.js');

const ME = 't-me';
const STAFF = ['Home', 'Timetable', 'My Career', 'Guides', 'My Pay'];

// The bar measures whether its row fits; jsdom has no sizes, so give the bar a wide screen.
let savedWidth: PropertyDescriptor | undefined;
beforeAll(() => {
  savedWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return this.tagName === 'NAV' ? 2000 : 0; } });
});
afterAll(() => {
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
  if (savedWidth) Object.defineProperty(Element.prototype, 'clientWidth', savedWidth);
});
beforeEach(() => {
  perms.modules = new Set(['OPERATION']);
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'mei@example.test', name: 'Mei', role: 'TEACHER', teacherId: ME }));
});
afterEach(() => localStorage.removeItem('user'));

const openAt = (address: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[address]}><Navbar /></MemoryRouter>
  </QueryClientProvider>,
);
/** The staff links, in the order shown. */
const staffLinks = () => screen.getAllByRole('link').filter(a => STAFF.includes(a.textContent ?? ''));
/** Every lit link in the bar, by name. */
const lit = () => [...document.querySelectorAll('[aria-current="page"]')].map(el => el.textContent);

describe('Top bar — a staff member’s own links', () => {
  it('shows Home, Timetable, My Career and Guides in that order — and no My Pay', () => {
    openAt(`/teachers/${ME}/home`);
    expect(staffLinks().map(a => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Home', `/teachers/${ME}/home`],
      ['Timetable', `/teachers/${ME}/timetable`],
      ['My Career', `/teachers/${ME}/my-career`],
      ['Guides', '/operations/sops?app=teacher'],
    ]);
    expect(screen.queryByRole('link', { name: 'My Pay' })).toBeNull();
  });

  it('leaves out Guides for someone without the Operation module', () => {
    perms.modules = new Set();
    openAt(`/teachers/${ME}/home`);
    expect(staffLinks().map(a => a.textContent)).toEqual(['Home', 'Timetable', 'My Career']);
  });

  it('lights exactly one link — the one the phone’s tab bar lights for the page they are on', () => {
    const cases: [string, string][] = [
      [`/teachers/${ME}/home`, 'Home'],
      [`/teachers/${ME}/timetable`, 'Timetable'],
      [`/teachers/${ME}/timetable?view=class&day=3`, 'Timetable'],
      [`/teachers/${ME}/my-career`, 'My Career'],
      [`/teachers/${ME}/career/missions`, 'My Career'],
      [`/teachers/${ME}/my-compensation`, 'Home'], // My pay opens from a Home tile
      [`/teachers/${ME}/my-compensation/pools`, 'Home'],
      [`/teachers/${ME}/incidents`, 'Home'],
      ['/operations/sops?app=teacher', 'Guides'],
      ['/operations/sops/g-1?app=teacher', 'Guides'],
    ];
    for (const [address, expected] of cases) {
      const { unmount } = openAt(address);
      expect(lit(), address).toEqual([expected]);
      // The lit one also looks lit: it alone differs from the others.
      const on = staffLinks().find(a => a.textContent === expected)!;
      const off = staffLinks().filter(a => a !== on);
      for (const o of off) expect(o.getAttribute('style'), address).not.toBe(on.getAttribute('style'));
      expect(new Set(off.map(o => o.getAttribute('style'))).size, address).toBe(1);
      unmount();
    }
  });

  it('lights Home, not Guides, on My guide ideas — it opens from Home', () => {
    for (const address of ['/operations/sops/my-suggestions?app=teacher', '/operations/sops/my-suggestions/r-9?app=teacher']) {
      const { unmount } = openAt(address);
      expect(lit(), address).toEqual(['Home']);
      unmount();
    }
  });

  it('still lights Guides for a guide opened from the Operation menu, outside the staff app', () => {
    openAt('/operations/sops/g-1');
    expect(lit()).toEqual(['Guides']);
  });

  it('lights none of their links on a colleague’s pages (HR opening someone else’s record)', () => {
    for (const address of ['/teachers/t-other/career/missions', '/teachers/t-other/home', '/teachers/t-other/timetable', '/teachers/t-other/my-compensation']) {
      const { unmount } = openAt(address);
      expect(lit(), address).toEqual([]);
      unmount();
    }
  });
});
