import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Teacher } from '../../types/index.js';
import { ToastProvider } from '../../components/common/Toast.js';

// Staff list → a person's ⋯ → "View Staff App" (user, 2026-12-28: "for developer/admin, i need a menu which will open the
// view of the staff"): an admin opens that person's staff app — what they see on their phone — in a phone-sized window;
// nobody else gets the item. The real Staff page and its ⋯ menu run; the staff list requests and the access check are faked.

vi.setConfig({ testTimeout: 15_000 });

const access = vi.hoisted(() => ({ isAdmin: true, views: [] as string[] }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({
    isAdmin: access.isAdmin, loading: false, failed: false, hasAnyModule: true, hasModule: () => true,
    hasView: (v: string) => access.isAdmin || access.views.includes(v),
  }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const staff = (id: string, name: string, over: Partial<Teacher> = {}): Teacher => ({
  id, name, color: '#5a67d8', isActive: true, reportsToTeacherId: null, allowedSubjectIds: [], allowedClassroomIds: [], branchIds: [],
  workStartMinute: 480, workEndMinute: 1020, workDays: [0, 1, 2, 3, 4], lunchBreakMinutes: null, positionId: null, level: 0,
  isFixedSalary: false, fixedSalaryAmount: null, salaryType: null, hourlyRate: null, excludeFromProfitShare: false, excludeFromStaffCost: false,
  overrideProfitShareWeight: false, customProfitShareWeight: null, hasEpf: true, hasSocso: true, hasEis: true, phone: null, dob: null,
  employmentType: 'full-time', resignedAt: null, confirmedAt: null, createdAt: '2025-01-06T00:00:00Z', updatedAt: '2025-01-06T00:00:00Z',
  onLeaderboard: true, onLeaderboardRefusal: null, ...over,
});
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [staff('t-ai', 'Aisyah Rahman')],
}));
vi.mock('../../api/salary.js', async orig => ({
  ...(await orig<typeof import('../../api/salary.js')>()),
  fetchPositions: async () => [], fetchDepartments: async () => [], fetchTeachersWithSalary: async () => [],
}));
vi.mock('../../api/staffJoins.js', async orig => ({ ...(await orig<typeof import('../../api/staffJoins.js')>()), fetchStaffJoins: async () => [] }));
const { default: TeachersPage } = await import('../../pages/TeachersPage.js');

const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ToastProvider>
      <MemoryRouter initialEntries={['/teachers']}><TeachersPage /></MemoryRouter>
    </ToastProvider>
  </QueryClientProvider>,
);
const openMenu = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Actions for Aisyah Rahman' }));
  return screen.findByRole('menu', { name: 'Actions for Aisyah Rahman' });
};
/** The menu as its groups: item labels, with "|" where a line separates them. */
const groups = (menu: HTMLElement) => [...menu.querySelectorAll('[role="menuitem"], [role="separator"]')]
  .map(el => (el.getAttribute('role') === 'separator' ? '|' : el.textContent!.trim()));

let opened: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  access.isAdmin = true; access.views = [];
  opened = vi.spyOn(window, 'open').mockImplementation(() => null);
});
afterEach(() => { opened.mockRestore(); });

describe('Staff list ⋯ — View Staff App, for admins', () => {
  it('gives an admin “View Staff App” in its own group after the record’s sections, before Create Onboarding Tasks', async () => {
    show();
    const menu = await openMenu();
    const items = groups(menu);
    const view = items.indexOf('View Staff App');
    expect(view).toBeGreaterThan(0);
    expect(items[view - 1]).toBe('|');
    expect(items[view - 2]).toBe('Appraisals'); // the last of the record's sections
    expect(items[view + 1]).toBe('|');
    expect(items[view + 2]).toBe('Create Onboarding Tasks');
    // Its phone icon.
    expect(within(menu).getByRole('menuitem', { name: /View Staff App/ }).querySelector('svg[data-icon="mobile-screen"]')).not.toBeNull();
  });

  it('opens that person’s staff app Home in a phone-sized window of its own', async () => {
    show();
    const menu = await openMenu();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /View Staff App/ }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith('/teachers/t-ai/home', 'kc-staff-app-t-ai', 'popup,width=420,height=860');
  });

  it('gives nobody else the item — not even whole-school HR who sees pay', async () => {
    access.isAdmin = false;
    access.views = ['HR_SEE_ALL_STAFF', 'HR_SEE_PAY'];
    show();
    const menu = await openMenu();
    expect(groups(menu)).toContain('Create Onboarding Tasks'); // the menu is there, with HR's own items
    expect(within(menu).queryByRole('menuitem', { name: /View Staff App/ })).toBeNull();
    expect(opened).not.toHaveBeenCalled();
  });
});
