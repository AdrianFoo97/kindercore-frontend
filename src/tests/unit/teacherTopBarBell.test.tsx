import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The staff app's top bar on someone else's app (user, 2026-12-28; ADR 0067). Notifications are always the signed-in
// person's, so on another person's /teachers/:id page the bell would show the viewer's own: it is switched off there.
// In a View Staff App window the server answers as the person, so the window shows THEIR bell (read-only). The "⋯"
// menu works on the person shown, and "Manager view" — the viewer's own switch — stays off in someone else's app.
// The bar runs for real; the bell, the menu and the manager areas are stand-ins that say what they were given.

const menu = vi.hoisted(() => ({ props: [] as { teacherId: string | null; viewSwitch: unknown }[] }));
vi.mock('../../components/common/NotificationBell.js', () => ({
  default: () => <span>LIVE BELL</span>,
  OffBell: () => <span>OFF BELL</span>,
}));
vi.mock('../../components/common/StaffMoreMenu.js', () => ({
  default: (p: { teacherId: string | null; viewSwitch: unknown }) => { menu.props.push(p); return <span>MENU</span>; },
}));
vi.mock('../../pages/manage/useManagerAreas.js', () => ({ useManagerAreas: () => ({ groups: [{ key: 'team' }], loading: false }), MANAGER_HOME: '/manage' }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
const { default: TeacherTopBar } = await import('../../components/common/TeacherTopBar.js');

const signInAs = (teacherId: string | null, role = 'USER') =>
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role, teacherId }));
const openAt = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}><TeacherTopBar /></MemoryRouter>
  </QueryClientProvider>,
);
const lastMenu = () => menu.props[menu.props.length - 1];

afterEach(() => {
  cleanup();
  menu.props = [];
  window.name = '';
  localStorage.clear();
});

describe('Staff app top bar — the bell and ⋯ on someone else’s app', () => {
  it('shows their own live bell, and Manager view in ⋯, on their own app', () => {
    signInAs('t-me');
    openAt('/teachers/t-me/home');
    expect(screen.getByText('LIVE BELL')).toBeTruthy();
    expect(screen.queryByText('OFF BELL')).toBeNull();
    expect(lastMenu()).toMatchObject({ teacherId: 't-me', viewSwitch: { to: '/manage', label: 'Manager view' } });
  });

  it('switches the bell off on someone else’s /teachers/:id page in an ordinary window, and leaves Manager view out of ⋯ there', () => {
    signInAs('t-me');
    openAt('/teachers/t-amy/home');
    expect(screen.getByText('OFF BELL')).toBeTruthy();
    expect(screen.queryByText('LIVE BELL')).toBeNull();
    expect(lastMenu()).toMatchObject({ teacherId: 't-amy', viewSwitch: null });
  });

  it('shows the person’s own bell (read-only) in an admin’s View Staff App window, with ⋯ working on the person and no Manager view', () => {
    signInAs(null, 'ADMIN');
    window.name = 'kc-staff-app-t-amy';
    openAt('/teachers/t-amy/home');
    expect(screen.getByText('LIVE BELL')).toBeTruthy();
    expect(screen.queryByText('OFF BELL')).toBeNull();
    expect(lastMenu()).toMatchObject({ teacherId: 't-amy', viewSwitch: null });
  });

  it('on the Guides list (no staff id in its address) in a View Staff App window, ⋯ still works on the person shown', () => {
    signInAs(null, 'ADMIN');
    window.name = 'kc-staff-app-t-amy';
    openAt('/operations/sops?app=teacher');
    expect(lastMenu()).toMatchObject({ teacherId: 't-amy', viewSwitch: null });
  });
});
