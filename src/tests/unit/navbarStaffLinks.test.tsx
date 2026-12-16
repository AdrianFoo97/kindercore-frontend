import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The top bar on a computer, for a staff member signed in to their own app: the same places as the phone's tab
// bar — Home, Timetable, Notices, Ranking (their own Leaderboard), Guides (Guides only with the Operation module) — and no My Pay or My Career, which open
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
const STAFF = ['Home', 'Timetable', 'Notices', 'Ranking', 'Guides', 'My Career', 'My Pay', 'Leaderboard'];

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
  it('shows Home, Timetable, Notices, Ranking and Guides in that order — and no My Career or My Pay', () => {
    openAt(`/teachers/${ME}/home`);
    expect(staffLinks().map(a => [labelOf(a), a.getAttribute('href')])).toEqual([
      ['Home', `/teachers/${ME}/home`],
      ['Timetable', `/teachers/${ME}/timetable`],
      ['Notices', `/teachers/${ME}/notices`],
      // "Ranking", as on the phone — "Leaderboard" would push a full admin + staff bar into the ☰ menu.
      ['Ranking', `/teachers/${ME}/leaderboard`],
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
    expect(staffLinks().map(labelOf)).toEqual(['Home', 'Timetable', 'Notices', 'Ranking']);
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
      [`/teachers/${ME}/leaderboard`, 'Ranking'],
      [`/teachers/${ME}/rewards`, 'Home'], // Rewards opens from a Home tile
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
    for (const address of ['/teachers/t-other/career/missions', '/teachers/t-other/home', '/teachers/t-other/timetable', '/teachers/t-other/my-compensation', '/teachers/t-other/notices', '/teachers/t-other/leaderboard']) {
      const { unmount } = openAt(address);
      expect(lit(), address).toEqual([]);
      unmount();
    }
  });
});

describe('Top bar — Ranking', () => {
  it('lights no link on the Settings preview of their own Leaderboard — a view-only page, not their own', () => {
    openAt(`/teachers/${ME}/leaderboard?preview=1`);
    expect(lit()).toEqual([]);
  });

  it('keeps every staff link pointing at their own pages on a colleague’s Leaderboard', () => {
    openAt('/teachers/t-other/leaderboard');
    expect(staffLinks().filter(a => a.getAttribute('href')?.startsWith('/teachers/')).map(a => a.getAttribute('href')))
      .toEqual([`/teachers/${ME}/home`, `/teachers/${ME}/timetable`, `/teachers/${ME}/notices`, `/teachers/${ME}/leaderboard`]);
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

describe('Top bar — Operation → Planning → Planner (BR-PLAN-58)', () => {
  const operation = () => screen.getByRole('button', { name: /Operation/ });
  const SUPERVISOR = ['OPERATION_SOP_APPROVE', 'OPERATION_INCIDENT_MANAGE', 'OPERATION_PURCHASE_MANAGE', 'OPERATION_EVENTS_TRACK', 'OPERATION_TIMETABLE_PLAN'];

  it('lists Planner and Upcoming Events under Planning for a Supervisor — not Event Planning, and no Tools menu, bug reports or feature requests (AC-PLAN-54, 55, 66)', () => {
    perms.views = new Set(SUPERVISOR);
    openAt('/teachers/t-me');
    fireEvent.click(operation());
    const planner = screen.getByRole('link', { name: 'Planner' });
    expect(planner.getAttribute('href')).toBe('/tools/operations-planner');
    expect(planner.querySelector('svg')?.getAttribute('data-icon')).toBe('calendar-week');
    expect(screen.getByRole('link', { name: 'Upcoming Events' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Event Planning' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Tools/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(screen.queryByRole('link', { name: 'Bug Reports' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Feature Requests' })).toBeNull();
  });

  it('shows no Planner link to a Teacher (AC-PLAN-56)', () => {
    openAt('/teachers/t-me');
    fireEvent.click(operation());
    expect(screen.queryByRole('link', { name: 'Planner' })).toBeNull();
  });

  it('shows the Tools module alone its own menu — WhatsApp, templates and forms — but no Planner anywhere (AC-PLAN-61)', () => {
    perms.modules = new Set(['OPERATION', 'TOOLS']);
    openAt('/teachers/t-me');
    fireEvent.click(operation());
    expect(screen.queryByRole('link', { name: 'Planner' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }));
    for (const name of ['WhatsApp', 'Message Templates', 'Enquiry Form', 'Job Application Form', 'Form Links']) {
      expect(screen.getByRole('button', { name }), name).toBeTruthy();
    }
    expect(screen.queryByRole('link', { name: 'Planner' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Planner' })).toBeNull();
  });
});

describe('Top bar — Analysis → Talent Matrix (AC-AA-63)', () => {
  const MATRIX = '/hr/appraisal-analysis';
  const named = { Analysis: /^Analysis/, HRMS: /^HRMS/ }; // a menu's button, with its arrow
  const menu = (name: 'Analysis' | 'HRMS') => screen.getByRole('button', { name: named[name] });
  /** A menu's own links, top to bottom. */
  const linksIn = (name: 'Analysis' | 'HRMS') => {
    fireEvent.click(menu(name));
    const links = [...menu(name).parentElement!.querySelectorAll('a')];
    fireEvent.click(menu(name)); // closed again
    return links;
  };
  const isLit = (name: 'Analysis' | 'HRMS') => menu(name).style.background.includes('0.18');

  it('shows someone with HR but not Analysis an Analysis menu with only the Talent Matrix in it, opening the matrix’s old address', () => {
    perms.modules = new Set(['HR']);
    openAt('/hr/appraisals');
    const links = linksIn('Analysis');
    expect(links.map(a => [a.textContent, a.getAttribute('href')])).toEqual([['Talent Matrix', MATRIX]]);
    expect(links[0].querySelector('svg')?.getAttribute('data-icon')).toBe('table-cells');
  });

  it('shows someone with both every Analysis page, then the Talent Matrix last', () => {
    perms.modules = new Set(['HR', 'ANALYSIS']);
    openAt('/analysis/finance');
    const hrefs = linksIn('Analysis').map(a => a.getAttribute('href'));
    expect(hrefs.length).toBeGreaterThan(2);
    expect(hrefs.slice(0, -1).every(h => h!.startsWith('/analysis/'))).toBe(true);
    expect(hrefs[hrefs.length - 1]).toBe(MATRIX);
  });

  it('leaves the Talent Matrix out for someone with Analysis but not HR — they get the Analysis pages alone', () => {
    perms.modules = new Set(['ANALYSIS']);
    openAt('/analysis/finance');
    const hrefs = linksIn('Analysis').map(a => a.getAttribute('href'));
    expect(hrefs.length).toBeGreaterThan(1);
    expect(hrefs.every(h => h!.startsWith('/analysis/'))).toBe(true);
    expect(screen.queryByRole('button', { name: named.HRMS })).toBeNull();
  });

  it('shows no Analysis menu to someone with neither module', () => {
    openAt('/teachers/t-me'); // the Operation module only
    expect(screen.queryByRole('button', { name: named.Analysis })).toBeNull();
  });

  it('no longer lists it in the HRMS menu, by either name', () => {
    perms.modules = new Set(['HR', 'ANALYSIS']);
    openAt('/hr/appraisals');
    const links = linksIn('HRMS');
    expect(links.length).toBeGreaterThan(2);
    expect(links.map(a => a.getAttribute('href'))).not.toContain(MATRIX);
    expect(links.filter(a => /talent matrix|appraisal analysis/i.test(a.textContent ?? ''))).toEqual([]);
  });

  it('lights Analysis, not HRMS, on the Talent matrix page — and HRMS, not Analysis, on other HR pages', () => {
    for (const modules of [['HR'], ['HR', 'ANALYSIS']]) {
      perms.modules = new Set(modules);
      const onMatrix = openAt(`${MATRIX}?forms=fa&box=2`);
      expect([isLit('Analysis'), isLit('HRMS')], modules.join()).toEqual([true, false]);
      fireEvent.click(menu('Analysis'));
      expect(screen.getByRole('link', { name: 'Talent Matrix' }).getAttribute('aria-current')).toBe('page');
      onMatrix.unmount();
      for (const address of ['/hr/appraisals', '/hr/appraisal-schedule']) {
        const onHr = openAt(address);
        expect([isLit('Analysis'), isLit('HRMS')], address).toEqual([false, true]);
        onHr.unmount();
      }
    }
  });
});
