import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The staff app's bottom tab bar on a phone, drawn for real (staff-noticeboard.md BR-NB-25, AC-NB-24; points-rewards.md
// BR-PTS-28, 29, AC-PTS-15, 43): Home · Timetable · Notices · Ranking · Guides — Notices took Career's place for every staff
// member, whatever their roles; Ranking (the Leaderboard) for everyone; Guides for every staff member too (ADR 0068; user,
// 2026-12-29), last. The Notices tab carries the unread count. Every tab opens the signed-in person's own pages.
// The unread request, screen width and permissions are faked.

const fake = vi.hoisted(() => ({ modules: new Set<string>(), unread: 0 }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: fake.modules.size > 0, hasModule: (m: string) => fake.modules.has(m), hasView: () => false, loading: false }),
}));
vi.mock('../../api/staffNotices.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNotices.js')>()),
  fetchUnread: async () => ({ unread: fake.unread, waiting: 0 }),
}));
const { default: TeacherMobileNav, TEACHER_NAV_TOP, pillStretch } = await import('../../components/common/TeacherMobileNav.js');
const { default: TeacherFab } = await import('../../components/common/TeacherFab.js');

let path = '';
let state: { focusNow?: number } | null = null;
function Where() { const at = useLocation(); path = at.pathname; state = at.state as typeof state; return null; }
const openAt = (address: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[address]}>
      <Routes><Route path="*" element={<><TeacherMobileNav /><Where /></>} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const tabs = () => screen.getAllByRole('button').map(b => b.textContent);

beforeEach(() => {
  fake.modules = new Set(['OPERATION']);
  fake.unread = 0;
  path = '';
  state = null;
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', teacherId: 't-me' }));
});
afterEach(() => localStorage.removeItem('user'));

describe('Staff app — the tab bar on a phone', () => {
  it('shows Home, Timetable, Notices, Ranking and Guides in that order — no Career tab (AC-NB-24, AC-PTS-15)', () => {
    openAt('/teachers/t-me/home');
    expect(tabs()).toEqual(['Home', 'Timetable', 'Notices', 'Ranking', 'Guides']);
    expect(screen.queryByRole('button', { name: /career/i })).toBeNull();
  });

  it('shows every tab, Guides included, to someone without the Operation module too — the bar is the same for everyone (ADR 0068)', () => {
    fake.modules = new Set();
    openAt('/teachers/t-me/home');
    expect(tabs()).toEqual(['Home', 'Timetable', 'Notices', 'Ranking', 'Guides']);
    fireEvent.click(screen.getByRole('button', { name: /Guides/ }));
    expect(path).toBe('/operations/sops');
  });

  it('lights Home on My Career, and Notices on a notice — and the Notices tab opens the board', () => {
    const career = openAt('/teachers/t-me/my-career');
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Home');
    career.unmount();
    openAt('/teachers/t-me/notices/n-1');
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Notices');
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(path).toBe('/teachers/t-me/home');
    fireEvent.click(screen.getByRole('button', { name: 'Notices' }));
    expect(path).toBe('/teachers/t-me/notices');
  });

  it('opens your own Leaderboard from the Ranking tab, and lights Ranking while it is open (AC-PTS-43)', () => {
    const home = openAt('/teachers/t-me/home');
    fireEvent.click(screen.getByRole('button', { name: 'Ranking' }));
    expect(path).toBe('/teachers/t-me/leaderboard');
    home.unmount();
    openAt('/teachers/t-me/leaderboard');
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Ranking');
  });

  it('asks the Leaderboard to start again when Ranking is tapped while on it — and not when it is tapped from Home', () => {
    const home = openAt('/teachers/t-me/home');
    fireEvent.click(screen.getByRole('button', { name: 'Ranking' }));
    expect(state?.focusNow).toBeUndefined();
    home.unmount();
    openAt('/teachers/t-me/leaderboard');
    fireEvent.click(screen.getByRole('button', { name: 'Ranking' }));
    expect(path).toBe('/teachers/t-me/leaderboard');
    expect(state?.focusNow).toEqual(expect.any(Number));
  });

  it('lights no tab on a colleague’s Leaderboard or the Settings preview, and every tab still opens your own pages', () => {
    for (const address of ['/teachers/t-other/leaderboard', '/teachers/t-me/leaderboard?preview=1']) {
      for (const [name, page] of [['Home', '/teachers/t-me/home'], ['Timetable', '/teachers/t-me/timetable'], ['Notices', '/teachers/t-me/notices'], ['Ranking', '/teachers/t-me/leaderboard']]) {
        const r = openAt(address); // each tab tapped from that page itself
        expect(screen.queryByRole('button', { current: 'page' }), address).toBeNull();
        fireEvent.click(screen.getByRole('button', { name }));
        expect(path, `${address} → ${name}`).toBe(page);
        expect(state?.focusNow, `${address} → ${name}`).toBeUndefined();
        r.unmount();
      }
    }
  });

  it('opens your own Home from a colleague’s Rewards page, not theirs', () => {
    openAt('/teachers/t-other/rewards');
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(path).toBe('/teachers/t-me/home');
  });

  it('keeps the tab bar on Guides in an admin’s View Staff App window, every tab opening the person’s own pages', () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-ada', role: 'ADMIN', teacherId: null }));
    window.name = 'kc-staff-app-t-amy';
    try {
      for (const [name, page] of [['Home', '/teachers/t-amy/home'], ['Timetable', '/teachers/t-amy/timetable'], ['Notices', '/teachers/t-amy/notices'], ['Ranking', '/teachers/t-amy/leaderboard']]) {
        const r = openAt('/operations/sops?app=teacher');
        expect(tabs()).toEqual(['Home', 'Timetable', 'Notices', 'Ranking', 'Guides']);
        fireEvent.click(screen.getByRole('button', { name }));
        expect(path, name).toBe(page);
        r.unmount();
      }
    } finally { window.name = ''; }
  });

  it('puts the unread count on the Notices tab, read out as “Notices, 3 unread”', async () => {
    fake.unread = 3;
    openAt('/teachers/t-me/home');
    const tab = await screen.findByRole('button', { name: 'Notices, 3 unread' });
    await waitFor(() => expect(tab.textContent).toBe('3Notices'));
  });

  it('lights the tab of the page it is on, for each of the five, and slides one pill under it (UI-CONVENTIONS §5)', () => {
    for (const [address, lit, index] of [
      ['/teachers/t-me/home', 'Home', 0], ['/teachers/t-me/timetable', 'Timetable', 1], ['/teachers/t-me/notices', 'Notices', 2],
      ['/teachers/t-me/leaderboard', 'Ranking', 3], ['/operations/sops?app=teacher', 'Guides', 4],
    ] as const) {
      const r = openAt(address);
      expect(screen.getByRole('button', { current: 'page' }).textContent, address).toBe(lit);
      const pill = r.container.querySelector<HTMLElement>('.tnav-pill')!;
      expect(pill.style.transform, address).toBe(`translateX(calc(${index} * 100%))`);
      expect(pill.style.opacity, address).toBe('1');
      r.unmount();
    }
  });

  it('fades the pill out where it is when no tab is lit (a colleague’s Leaderboard)', () => {
    const r = openAt('/teachers/t-other/leaderboard');
    expect(r.container.querySelector<HTMLElement>('.tnav-pill')!.style.opacity).toBe('0');
  });

  it('lights Ranking on the person’s own Leaderboard in a View Staff App window — and for an admin with no staff app of their own', () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-ada', role: 'ADMIN', teacherId: null }));
    window.name = 'kc-staff-app-t-amy';
    try {
      const inWindow = openAt('/teachers/t-amy/leaderboard');
      expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Ranking');
      inWindow.unmount();
      // Someone else's board in that window lights nothing: the Ranking tab opens Amy's.
      const other = openAt('/teachers/t-ben/leaderboard');
      expect(screen.queryByRole('button', { current: 'page' })).toBeNull();
      other.unmount();
    } finally { window.name = ''; }
    // No window name: the tabs open the pages' own person, so their board is the Ranking tab's.
    openAt('/teachers/t-amy/leaderboard');
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Ranking');
    fireEvent.click(screen.getByRole('button', { name: 'Ranking' }));
    expect(path).toBe('/teachers/t-amy/leaderboard');
  });
});

// How the bar moves (UI-CONVENTIONS §5 "The tab bar, redesigned"): the pill doesn't slide on the bar's first paint — only
// from the frame after — and coming from a page that lights no tab it fades back in at the new tab rather than sliding
// there. The browser's next frame is played by hand (requestAnimationFrame held by the test).
describe('Staff app — how the tab bar’s pill and badge move', () => {
  let frames: FrameRequestCallback[] = [];
  let go: (to: string) => void = () => {};
  function Jump() { const nav = useNavigate(); go = nav; return null; }
  const openWithJump = (address: string) => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[address]}>
        <Routes><Route path="*" element={<><TeacherMobileNav /><Jump /></>} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const pillOf = (r: ReturnType<typeof render>) => r.container.querySelector<HTMLElement>('.tnav-pill')!;
  const nextFrame = () => act(() => { const due = frames; frames = []; due.forEach(f => f(0)); });

  beforeEach(() => {
    frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => { frames.push(cb); return frames.length; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('draws the pill under the lit tab without sliding on the bar’s first paint, and slides it to a tapped tab after that', () => {
    const r = openWithJump('/teachers/t-me/timetable');
    expect(pillOf(r).classList.contains('tnav-pill--slide')).toBe(false);
    expect(pillOf(r).style.transform).toBe('translateX(calc(1 * 100%))');
    nextFrame();
    fireEvent.click(screen.getByRole('button', { name: 'Notices' }));
    expect(pillOf(r).classList.contains('tnav-pill--slide')).toBe(true);
    expect(pillOf(r).style.transform).toBe('translateX(calc(2 * 100%))');
  });

  it('fades the pill out where it was on a page that lights no tab, then fades it in at the next tab without sliding there', () => {
    const r = openWithJump('/teachers/t-me/leaderboard');
    nextFrame();
    act(() => go('/teachers/t-other/leaderboard'));
    expect([pillOf(r).style.opacity, pillOf(r).style.transform]).toEqual(['0', 'translateX(calc(3 * 100%))']);
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect([pillOf(r).style.opacity, pillOf(r).style.transform]).toEqual(['1', 'translateX(calc(0 * 100%))']);
    expect(pillOf(r).classList.contains('tnav-pill--slide')).toBe(false);
    // From a lit tab to another, it slides again.
    fireEvent.click(screen.getByRole('button', { name: 'Timetable' }));
    expect(pillOf(r).classList.contains('tnav-pill--slide')).toBe(true);
  });

  it('stretches the pill’s glass more the further it slides — 6 % wider per tab crossed, either way, never past 16 %', () => {
    expect([1, -1, 2, -3, 4].map(pillStretch)).toEqual([1.06, 1.06, 1.12, 1.16, 1.16]);
  });

  it('stretches the pill’s glass once, wider than it is, when it slides from Home to Notices — and not at all under Reduce Motion', () => {
    // jsdom has no Web Animations or matchMedia: the glass's animate() is recorded, and Reduce Motion is set by hand.
    const animate = vi.fn((_frames: Keyframe[]) => ({ cancel() {} }) as unknown as Animation);
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true, writable: true });
    Object.defineProperty(HTMLElement.prototype, 'getAnimations', { value: () => [], configurable: true, writable: true });
    const reduceMotion = (on: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({
      matches: on && q === '(prefers-reduced-motion: reduce)', media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    }));
    const tapHomeToNotices = () => {
      const r = openWithJump('/teachers/t-me/home');
      nextFrame();
      fireEvent.click(screen.getByRole('button', { name: 'Notices' }));
      r.unmount();
    };
    try {
      reduceMotion(true);
      tapHomeToNotices();
      expect(animate).not.toHaveBeenCalled();

      reduceMotion(false);
      tapHomeToNotices();
      expect(animate).toHaveBeenCalledTimes(1);
      const widest = Math.max(...animate.mock.calls[0][0].map(f => Number(/scale\(([\d.]+)/.exec(String(f.transform))?.[1] ?? 1)));
      expect(widest).toBeGreaterThan(1);
    } finally {
      vi.unstubAllGlobals();
      delete (HTMLElement.prototype as { animate?: unknown }).animate;
      delete (HTMLElement.prototype as { getAnimations?: unknown }).getAnimations;
    }
  });

  it('brings the unread badge in with a short grow-and-fade when the count arrives — and none under Reduce Motion', async () => {
    fake.unread = 4;
    const r = openWithJump('/teachers/t-me/home');
    await screen.findByRole('button', { name: 'Notices, 4 unread' });
    const badge = r.container.querySelector<HTMLElement>('.tnav-badge')!;
    expect(badge.textContent).toBe('4');
    const css = r.container.querySelector('style')!.textContent!.replace(/\s+/g, ' ');
    expect(css).toMatch(/\.tnav-badge \{[^}]*animation: tnav-badge-in 200ms/);
    expect(css).toContain('@keyframes tnav-badge-in { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: scale(1); } }');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{.*\.tnav-badge \{ animation: none !important; \}/);
  });
});

// The round + button (TeacherFab) sits 16 px above the tab bar's capsule, whose top is its 64 px height over its gap
// from the screen's foot (12, or 8 above the home indicator's safe area).
describe('Staff app — the round + button above the tab bar', () => {
  it('sits 16 px above the top of the tab bar', () => {
    expect(TEACHER_NAV_TOP).toBe('calc(64px + max(12px, calc(env(safe-area-inset-bottom) + 8px)))');
    render(<TeacherFab label="Report an incident" onClick={() => {}} />);
    const fab = screen.getByRole('button', { name: 'Report an incident' });
    // The browser (here jsdom) rewrites a calc() it is given, so the expected one goes through the same rewriting.
    const expected = document.createElement('div');
    expected.style.bottom = `calc(${TEACHER_NAV_TOP} + 16px)`;
    expect(expected.style.bottom).not.toBe('');
    expect(fab.style.bottom).toBe(expected.style.bottom);
  });
});

// iPhone Safari (iOS 26; the user, 2027-01-02): a bar fixed near the bottom that spans most of the screen's width (the
// reported cut-offs are 80 to 90%) is taken for the page's own bottom bar and painted solid white, gap below it and all.
// At 16px in from each edge the capsule was about 92% of a 390px screen; the user agreed a narrower one, about 78%. The
// designer floored it at 300px and took the tabs' own padding off so "Timetable" still fits on a 375px phone.
describe('Staff app — the tab bar’s width on a phone', () => {
  it('keeps the tab bar to 78% of the screen’s width, never under 300px or over 480px, centred — narrow enough that Safari doesn’t take it for a bottom bar', () => {
    openAt('/teachers/t-me/home');
    const bar = screen.getByRole('navigation', { name: 'Teacher navigation' }).style;
    const clamp = bar.width.match(/^clamp\(\s*([^,]+),\s*([^,]+),\s*([^,)]+)\)$/);
    expect(clamp, `its width is a clamp — floor, share of the screen, most (width "${bar.width}")`).not.toBeNull();
    const [floor, share, most] = clamp!.slice(1).map(s => s.trim());
    expect(floor, 'never under 300px').toBe('300px');
    expect(share, 'a share of the screen').toMatch(/^\d+(\.\d+)?vw$/);
    expect(parseFloat(share), 'no more than 78% of the screen').toBeLessThanOrEqual(78);
    expect(most, 'never over 480px').toMatch(/^\d+px$/);
    expect(parseFloat(most)).toBeLessThanOrEqual(480);
    expect([bar.position, bar.left, bar.right, bar.marginLeft, bar.marginRight], 'fixed, centred between the edges').toEqual(['fixed', '0px', '0px', 'auto', 'auto']);
  });

  it('takes the tabs’ own padding off, so every label, “Timetable” included, fits in the narrower bar', () => {
    openAt('/teachers/t-me/home');
    for (const tab of screen.getAllByRole('button')) {
      expect([tab.style.paddingTop, tab.style.paddingRight, tab.style.paddingBottom, tab.style.paddingLeft], tab.textContent!).toEqual(['0px', '0px', '0px', '0px']);
    }
  });
});

// iPhone Safari (iOS 26; the user's screenshots, 2027-01-02, toolbar expanded): a pale wash behind the tab bar, ending in a
// hard line about 8pt under it — the top of the bottom safe area, Safari's toolbar zone. The capsule sat 8px down INTO that
// zone ("the safe area less 8"), and Safari draws its edge effect for a fixed element reaching in there. So it floats a gap
// ABOVE the safe area instead; the space kept free under every page follows, as it is worked out from the same value.
describe('Staff app — the tab bar floats above Safari’s toolbar zone', () => {
  it('sits the tab bar a gap above the bottom safe area — adding to it, never reaching into it — and the capsule uses that same value', () => {
    expect(TEACHER_NAV_TOP, 'never the safe area less a gap').not.toMatch(/env\(safe-area-inset-bottom\)\s*-/);
    const gap = TEACHER_NAV_TOP.match(/env\(safe-area-inset-bottom\)\s*\+\s*(\d+)px/);
    expect(gap, `a gap added to the safe area (${TEACHER_NAV_TOP})`).not.toBeNull();
    expect(Number(gap![1]), 'a real gap above it').toBeGreaterThanOrEqual(8);
    // The capsule's bottom is the same value the clearance is built on: the part of TEACHER_NAV_TOP after its 64px height.
    const barBottom = TEACHER_NAV_TOP.match(/^calc\(64px \+ (.*)\)$/)?.[1];
    expect(barBottom, 'the capsule’s gap from the foot of the screen').toBeTruthy();
    openAt('/teachers/t-me/home');
    const nav = screen.getByRole('navigation', { name: 'Teacher navigation' });
    // jsdom rewrites what it is given, so the expected value goes through the same rewriting.
    const expected = document.createElement('div');
    expected.style.bottom = barBottom!;
    expect(expected.style.bottom).not.toBe('');
    expect(nav.style.bottom).toBe(expected.style.bottom);
  });
});
