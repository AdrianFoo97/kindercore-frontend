import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Teacher } from '../../types/index.js';

// The staff record's Edit page (pages/settings/EditTeacherPage.tsx) — the "Show on the Leaderboard" switch under Employment
// (FB-102; ADR 0042; points-rewards.md BR-PTS-125, 126; AC-PTS-143, 144) and adding new staff at /teachers/new. The server
// sends why the reader may not change the tick (their own record, or not whole-school HR), or nothing; the page words it
// and sends the tick only when nothing stops them. New staff start ticked on. The page renders for real; only the server's
// answers, the reader's access and the screen size are faked.

const server = vi.hoisted(() => ({
  teachers: [] as unknown[],
  updates: [] as { id: string; data: Record<string, unknown> }[],
  creates: [] as Record<string, unknown>[],
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => server.teachers,
  fetchClassrooms: async () => [],
  fetchSubjects: async () => [],
  updateTeacher: async (id: string, data: Record<string, unknown>) => { server.updates.push({ id, data }); return { id }; },
  createTeacher: async (data: Record<string, unknown>) => { server.creates.push(data); return { id: 't-new' }; },
}));
vi.mock('../../api/salary.js', async orig => ({
  ...(await orig<typeof import('../../api/salary.js')>()),
  fetchPositions: async () => [], fetchLevelIncentives: async () => [], fetchDepartments: async () => [],
}));
vi.mock('../../api/career.js', async orig => ({ ...(await orig<typeof import('../../api/career.js')>()), fetchCareerRecords: async () => [] }));
vi.mock('../../api/allowance.js', async orig => ({
  ...(await orig<typeof import('../../api/allowance.js')>()),
  fetchAllowanceTypes: async () => [], fetchTeacherAllowances: async () => [], upsertTeacherAllowances: async () => ({}),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
// Who they shadow (operations-planner.md §14) answers too, with no one, so nothing reaches a real server.
vi.mock('../../api/staffTimetable.js', async orig => ({ ...(await orig<typeof import('../../api/staffTimetable.js')>()), fetchStaffShadowing: async () => [], saveStaffShadowing: async () => undefined }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({
    isAdmin: false, hasAnyModule: true, loading: false,
    hasModule: (m: string) => m === 'HR', hasView: (v: string) => v === 'HR_SEE_ALL_STAFF',
  }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: EditTeacherPage } = await import('../../pages/settings/EditTeacherPage.js');
const { DeleteDialogProvider } = await import('../../components/common/DeleteDialog.js');

const staff = (id: string, name: string, over: Partial<Teacher> = {}): Teacher => ({
  id, name, color: '#5a67d8', isActive: true, reportsToTeacherId: 't-boss', allowedSubjectIds: [], allowedClassroomIds: [], branchIds: [],
  workStartMinute: 480, workEndMinute: 1020, workDays: [0, 1, 2, 3, 4], lunchBreakMinutes: null, positionId: null, level: 0,
  isFixedSalary: false, fixedSalaryAmount: null, salaryType: null, hourlyRate: null, excludeFromProfitShare: false, excludeFromStaffCost: false,
  overrideProfitShareWeight: false, customProfitShareWeight: null, hasEpf: true, hasSocso: true, hasEis: true, phone: null, dob: null,
  employmentType: 'full-time', resignedAt: null, confirmedAt: null, createdAt: '2025-01-06T00:00:00Z', updatedAt: '2025-01-06T00:00:00Z',
  onLeaderboard: true, onLeaderboardRefusal: null, ...over,
});
const BOSS = staff('t-boss', 'Puan Rosnah', { reportsToTeacherId: null });

/** Opens the page at `path` with the real routes' shapes: /teachers/new is its own route, with no :id. */
function open(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DeleteDialogProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/teachers/new" element={<EditTeacherPage />} />
            <Route path="/teachers/:id" element={<EditTeacherPage />} />
            <Route path="/teachers" element={<p>Staff list</p>} />
          </Routes>
        </MemoryRouter>
      </DeleteDialogProvider>
    </QueryClientProvider>,
  );
}
const tick = () => screen.getByRole('switch', { name: 'Show on the Leaderboard' }) as HTMLInputElement;
const hint = () => document.getElementById(tick().getAttribute('aria-describedby')!)!.textContent;

beforeEach(() => {
  server.teachers = [BOSS];
  server.updates = [];
  server.creates = [];
  localStorage.setItem('user', JSON.stringify({ id: 'u-hr', email: 'hr@example.test', name: 'Hana HR', role: 'USER', teacherId: 't-hr' }));
});
afterEach(() => localStorage.removeItem('user'));

describe('Adding a new staff member at /teachers/new', () => {
  it('opens the empty “Add staff member” form once the staff list has loaded — not “Staff member not found.”, and no crash', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    open('/teachers/new');
    expect(await screen.findByRole('button', { name: 'Add staff member' })).toBeInTheDocument();
    // The staff list is in (the boss is offered as a manager): the page has drawn again with it, still the new form.
    await waitFor(() => expect(server.teachers).toHaveLength(1));
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByText('Staff member not found.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add staff member' })).toBeInTheDocument();
    expect(errors.mock.calls.flat().join(' ')).not.toMatch(/Rendered (fewer|more) hooks/);
    errors.mockRestore();
  });

  it('starts a new staff member ticked on the Leaderboard, changeable, with “Points and rewards work either way.” (AC-PTS-143)', async () => {
    open('/teachers/new');
    await screen.findByRole('button', { name: 'Add staff member' });
    // A row under Employment, not a card of its own.
    expect(screen.getByRole('region', { name: 'Employment' })).toContainElement(tick());
    expect(tick().checked).toBe(true);
    expect(tick()).not.toHaveAttribute('aria-disabled');
    expect(hint()).toBe('Ranked with colleagues by happiness points earned. Happiness points and rewards work either way.');
  });
});

describe('A staff record — the Leaderboard tick (BR-PTS-125; AC-PTS-144)', () => {
  it('lets whole-school HR untick someone else and sends “off” with the save', async () => {
    server.teachers = [BOSS, staff('t-ai', 'Aisyah Rahman')];
    open('/teachers/t-ai');
    await screen.findByDisplayValue('Aisyah Rahman');
    expect(tick().checked).toBe(true);
    expect(tick()).not.toHaveAttribute('aria-disabled');
    fireEvent.click(tick());
    expect(tick().checked).toBe(false);
    // Something else changed, so Save sends the record — without the tick.
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012-345 6789' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.updates).toHaveLength(1));
    expect(server.updates[0].id).toBe('t-ai');
    expect(server.updates[0].data.onLeaderboard).toBe(false);
  });

  it('shows the tick as it is, read-only, on your own record — “Someone else in whole-school HR changes this for you.” — and leaves it out of the save', async () => {
    server.teachers = [BOSS, staff('t-hr', 'Hana HR', { onLeaderboard: false, onLeaderboardRefusal: 'own' })];
    open('/teachers/t-hr');
    await screen.findByDisplayValue('Hana HR');
    expect(tick()).toHaveAttribute('aria-disabled', 'true');
    expect(tick().checked).toBe(false);
    expect(hint()).toBe('Ranked with colleagues by happiness points earned. Someone else in whole-school HR changes this for you.');
    fireEvent.click(tick());
    expect(tick().checked).toBe(false);
    // Something else changed, so Save sends the record — without the tick.
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012-345 6789' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.updates).toHaveLength(1));
    expect(server.updates[0].data).not.toHaveProperty('onLeaderboard');
  });

  it('shows someone who isn’t whole-school HR the tick read-only — “Only whole-school HR changes this.” — also when an older server sends no reason', async () => {
    for (const refusal of ['notWholeSchool', undefined] as const) {
      server.teachers = [BOSS, staff('t-ai', 'Aisyah Rahman', { onLeaderboardRefusal: refusal })];
      server.updates = [];
      const { unmount } = (() => { open('/teachers/t-ai'); return { unmount: () => document.body.replaceChildren() }; })();
      await screen.findByDisplayValue('Aisyah Rahman');
      expect(tick(), String(refusal)).toHaveAttribute('aria-disabled', 'true');
      expect(tick().checked).toBe(true);
      expect(hint()).toBe('Ranked with colleagues by happiness points earned. Only whole-school HR changes this.');
      fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012-345 6789' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(server.updates).toHaveLength(1));
      expect(server.updates[0].data, String(refusal)).not.toHaveProperty('onLeaderboard');
      unmount();
    }
  });

  it('says “Staff member not found.” for an id that isn’t on the loaded staff list, with Back to staff', async () => {
    open('/teachers/t-nobody');
    expect(await screen.findByText('Staff member not found.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to staff' })).toBeInTheDocument();
  });
});
