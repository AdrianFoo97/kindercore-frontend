import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/common/Toast.js';

// Staff app → My Profile no longer has the favourite icon for the Home card (staff-records.md §19, BR-STAFF-71;
// AC-STAFF-56; retired by the user 2026-12-31): no "Favourite icon" row and no "Icon for your Home card" picker — on a
// phone, on a computer, and in an admin's View Staff App window. The real page runs; only the server's answers and the
// screen size are faked.

const fake = vi.hoisted(() => ({ isMobile: true }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.isMobile, isTablet: fake.isMobile, width: fake.isMobile ? 390 : 1280 }) }));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()), fetchStandings: async () => ({ onBoard: true, rows: [], me: null }),
}));
vi.mock('../../api/profilePhoto.js', async orig => ({ ...(await orig<typeof import('../../api/profilePhoto.js')>()), fetchMyPhoto: async () => null }));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => ({ currentPosition: { name: 'Class Teacher' } }),
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()), fetchTeachers: async () => [{ id: 't-1', name: 'Tina Tan', color: '#10b981' }],
}));
const { default: TeacherMySettingsPage } = await import('../../pages/TeacherMySettingsPage.js');

const TINA = { id: 'u-1', email: 'tina@kindertech.test', name: 'Tina Tan', role: 'USER', teacherId: 't-1' };
const openProfile = async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/teachers/t-1/settings']}>
          <Routes><Route path="/teachers/:id/settings" element={<TeacherMySettingsPage />} /></Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  await screen.findAllByText('Class Teacher');
};
/** Nothing on the page about a favourite or Home card icon. */
const noIconRow = () => {
  expect(screen.queryByRole('button', { name: /favourite icon/i })).toBeNull();
  expect(screen.queryByText(/favourite icon/i)).toBeNull();
  expect(screen.queryByText(/icon for your home card/i)).toBeNull();
  expect(screen.queryByRole('listbox')).toBeNull();
};

beforeEach(() => { fake.isMobile = true; localStorage.setItem('user', JSON.stringify(TINA)); });
afterEach(() => { cleanup(); localStorage.clear(); window.name = ''; });

describe('My Profile — no favourite icon for the Home card (AC-STAFF-56)', () => {
  it('has no “Favourite icon” row on a phone', async () => {
    await openProfile();
    noIconRow();
  });

  it('has no “Favourite icon” row on a computer', async () => {
    fake.isMobile = false;
    await openProfile();
    noIconRow();
  });

  it('has none in an admin’s View Staff App window either', async () => {
    window.name = 'kc-staff-app-t-1';
    localStorage.setItem('user', JSON.stringify({ id: 'u-admin', email: 'admin@kindertech.test', name: 'Admin', role: 'ADMIN', teacherId: null }));
    await openProfile();
    noIconRow();
  });
});
