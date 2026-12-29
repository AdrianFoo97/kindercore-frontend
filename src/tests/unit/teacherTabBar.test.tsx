import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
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
const { default: TeacherMobileNav } = await import('../../components/common/TeacherMobileNav.js');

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
});
