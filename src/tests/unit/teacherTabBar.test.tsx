import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The staff app's bottom tab bar on a phone, drawn for real (staff-noticeboard.md BR-NB-25, AC-NB-24): Home · Timetable ·
// Notices · Guides — Notices took Career's place for every staff member, whatever their roles; Guides only with the
// Operation module. The Notices tab carries the unread count. The unread request, screen width and permissions are faked.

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
function Where() { path = useLocation().pathname; return null; }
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
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', teacherId: 't-me' }));
});
afterEach(() => localStorage.removeItem('user'));

describe('Staff app — the tab bar on a phone', () => {
  it('shows Home, Timetable, Notices and Guides in that order — no Career tab (AC-NB-24)', () => {
    openAt('/teachers/t-me/home');
    expect(tabs()).toEqual(['Home', 'Timetable', 'Notices', 'Guides']);
    expect(screen.queryByRole('button', { name: /career/i })).toBeNull();
  });

  it('shows Notices to someone without the Operation module too — only Guides goes', () => {
    fake.modules = new Set();
    openAt('/teachers/t-me/home');
    expect(tabs()).toEqual(['Home', 'Timetable', 'Notices']);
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

  it('puts the unread count on the Notices tab, read out as “Notices, 3 unread”', async () => {
    fake.unread = 3;
    openAt('/teachers/t-me/home');
    const tab = await screen.findByRole('button', { name: 'Notices, 3 unread' });
    await waitFor(() => expect(tab.textContent).toBe('3Notices'));
  });
});
