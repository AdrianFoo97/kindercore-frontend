import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The top bar on a computer, for a staff member signed in to their own app: the same four places as the phone's tab
// bar — Home, Timetable, Notices, Guides (Guides only with the Operation module) — and no My Pay or My Career, which open
// from Home (the "My pay" tile, the identity card). Notices carries a red pill with the unread count. Exactly one of them is lit, the same one the phone's tab bar lights (teacherNavMatch), and only
// on their OWN pages: HR opening a colleague's pages lights none. The Navbar renders for real; what it asks the server
// for (permissions, settings, the bell) is faked, and jsdom draws nothing, so the bar is given room to show in full.

const perms = vi.hoisted(() => ({ modules: new Set<string>(), views: new Set<string>() }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: perms.modules.size > 0, hasModule: (m: string) => perms.modules.has(m), hasView: (v: string) => perms.views.has(v), loading: false }),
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
const notices = vi.hoisted(() => ({ unread: 0, asked: 0 }));
vi.mock('../../api/staffNotices.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/staffNotices.js')>()),
  fetchUnread: async () => { notices.asked += 1; return { unread: notices.unread, waiting: 0 }; },
}));
vi.mock('../../components/common/MyAvatar.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../components/common/MyAvatar.js')>()),
  default: () => null,
}));
const { default: Navbar } = await import('../../components/common/Navbar.js');

const ME = 't-me';
const STAFF = ['Home', 'Timetable', 'Notices', 'Guides', 'My Career', 'My Pay'];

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
  perms.views = new Set();
  notices.unread = 0;
  notices.asked = 0;
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'mei@example.test', name: 'Mei', role: 'TEACHER', teacherId: ME }));
});
afterEach(() => localStorage.removeItem('user'));

const openAt = (address: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[address]}><Navbar /></MemoryRouter>
  </QueryClientProvider>,
);
/** A link's own label — its text, without the unread pill. */
const labelOf = (el: Element) => [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent).join('').trim();
/** The staff links, in the order shown. */
const staffLinks = () => screen.getAllByRole('link').filter(a => STAFF.includes(labelOf(a)));
/** Every lit link in the bar, by name. */
const lit = () => [...document.querySelectorAll('[aria-current="page"]')].map(labelOf);

describe('Top bar — a staff member’s own links', () => {
  it('shows Home, Timetable, Notices and Guides in that order — and no My Career or My Pay', () => {
    openAt(`/teachers/${ME}/home`);
    expect(staffLinks().map(a => [labelOf(a), a.getAttribute('href')])).toEqual([
      ['Home', `/teachers/${ME}/home`],
      ['Timetable', `/teachers/${ME}/timetable`],
      ['Notices', `/teachers/${ME}/notices`],
      ['Guides', '/operations/sops?app=teacher'],
    ]);
    expect(screen.queryByRole('link', { name: 'My Pay' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'My Career' })).toBeNull();
  });

  it('shows a red pill with the unread count on Notices, read out as “Notices, 4 unread” — and none when all is read', async () => {
    notices.unread = 4;
    const { unmount } = openAt(`/teachers/${ME}/home`);
    // The pill is its own box, so the name comes out as “Notices , 4 unread” — the same words aloud.
    const link = await screen.findByRole('link', { name: /^Notices\s*, 4 unread$/ });
    expect(link.getAttribute('href')).toBe(`/teachers/${ME}/notices`);
    expect(link.querySelector('span[aria-hidden="true"]')?.textContent).toBe('4'); // what's seen: just the number
    unmount();

    notices.unread = 0;
    openAt(`/teachers/${ME}/home`);
    await waitFor(() => expect(notices.asked).toBe(2));
    await act(async () => { await new Promise(r => setTimeout(r, 20)); }); // the answer drawn
    const plain = staffLinks().find(a => labelOf(a) === 'Notices')!;
    expect(plain.textContent).toBe('Notices');
  });

  it('leaves out Guides for someone without the Operation module', () => {
    perms.modules = new Set();
    openAt(`/teachers/${ME}/home`);
    expect(staffLinks().map(labelOf)).toEqual(['Home', 'Timetable', 'Notices']);
  });

  it('lights exactly one link — the one the phone’s tab bar lights for the page they are on', () => {
    const cases: [string, string][] = [
      [`/teachers/${ME}/home`, 'Home'],
      [`/teachers/${ME}/timetable`, 'Timetable'],
      [`/teachers/${ME}/timetable?view=class&day=3`, 'Timetable'],
      [`/teachers/${ME}/my-career`, 'Home'], // My Career opens from Home's identity card
      [`/teachers/${ME}/career/missions`, 'Home'],
      [`/teachers/${ME}/notices`, 'Notices'],
      [`/teachers/${ME}/notices/n-1`, 'Notices'],
      [`/teachers/${ME}/notices/past`, 'Notices'],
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
      const on = staffLinks().find(a => labelOf(a) === expected)!;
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
    for (const address of ['/teachers/t-other/career/missions', '/teachers/t-other/home', '/teachers/t-other/timetable', '/teachers/t-other/my-compensation', '/teachers/t-other/notices']) {
      const { unmount } = openAt(address);
      expect(lit(), address).toEqual([]);
      unmount();
    }
  });
});

describe('Top bar — Operation → Planning → Event Planning and Upcoming Events', () => {
  const operation = () => screen.getByRole('button', { name: /Operation/ });

  it('lists Event Planning and Upcoming Events under Planning in the Operation menu for someone who plans events, and lights Operation on their pages (AC-EV-47)', () => {
    perms.views = new Set(['OPERATION_EVENTS_MANAGE']);
    const r = openAt('/operations/school-events/e1/edit');
    expect(operation().style.background).toContain('0.18');
    fireEvent.click(operation());
    expect(screen.getByRole('link', { name: 'Event Planning' }).getAttribute('href')).toBe('/operations/school-events/planning');
    expect(screen.getByRole('link', { name: 'Upcoming Events' }).getAttribute('href')).toBe('/operations/school-events');
    expect(screen.queryByRole('link', { name: 'School Events' })).toBeNull();
    expect(screen.getByText('Planning')).toBeTruthy();
    r.unmount();
    openAt('/teachers/t-me');
    expect(operation().style.background).not.toContain('0.18');
  });

  it('lists only Upcoming Events for someone who only tracks events — a Supervisor or an Operations Manager (AC-EV-46, AC-EV-48)', () => {
    perms.views = new Set(['OPERATION_EVENTS_TRACK']);
    openAt('/teachers/t-me');
    fireEvent.click(operation());
    expect(screen.getByRole('link', { name: 'Upcoming Events' }).getAttribute('href')).toBe('/operations/school-events');
    expect(screen.queryByRole('link', { name: 'Event Planning' })).toBeNull();
  });

  it('leaves both pages — and an empty Planning heading — out for someone with neither function (AC-EV-48)', () => {
    openAt('/teachers/t-me');
    fireEvent.click(operation());
    expect(screen.queryByRole('link', { name: 'Event Planning' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Upcoming Events' })).toBeNull();
    expect(screen.queryByText('Planning')).toBeNull();
  });
});

describe('Top bar — HRMS → Performance Management', () => {
  it('lists the Talent matrix (not “Appraisal analysis”) for someone with the HR module, opening the matrix’s address', () => {
    perms.modules = new Set(['HR']);
    openAt('/hr/appraisals');
    fireEvent.click(screen.getByRole('button', { name: /HRMS/ }));
    const matrix = screen.getByRole('link', { name: 'Talent matrix' });
    expect(matrix.getAttribute('href')).toBe('/hr/appraisal-analysis');
    expect(matrix.querySelector('svg')?.getAttribute('data-icon')).toBe('table-cells');
    expect(screen.queryByRole('link', { name: /Appraisal analysis/i })).toBeNull();
  });
});
