import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Teacher } from '../../types/index.js';

// The staff record's Edit page (pages/settings/EditTeacherPage.tsx → StaffEditForm) — the Shadowing field's save order
// (ADR 0079; operations-planner.md BR-PLAN-131, 132): Save sends the record first, then shadowing — its own request — only
// when it changed. Shadowing refused after the record saved: the page stays, saying what was kept, and the next Save sends
// shadowing only. Shadowing alone changed: only shadowing is sent. The page renders for real; the server is faked.

const server = vi.hoisted(() => ({
  teachers: [] as unknown[],
  updates: [] as { id: string; data: Record<string, unknown> }[],
  creates: [] as Record<string, unknown>[],
  calls: [] as string[],
  shadowing: [] as { teacherId: string; shadowed: { teacherId: string; addedByName: string | null; addedAt: string }[] }[],
  shadowRefusal: null as string | null,
  shadowSaves: [] as { id: string; ids: string[] }[],
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => server.teachers,
  fetchClassrooms: async () => [],
  fetchSubjects: async () => [],
  updateTeacher: async (id: string, data: Record<string, unknown>) => { server.calls.push('record'); server.updates.push({ id, data }); return { id }; },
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
vi.mock('../../api/staffTimetable.js', async orig => {
  const { ApiError } = await import('../../api/client.js');
  return {
    ...(await orig<typeof import('../../api/staffTimetable.js')>()),
    fetchStaffShadowing: async () => server.shadowing,
    saveStaffShadowing: async (id: string, ids: string[]) => {
      server.calls.push('shadowing');
      if (server.shadowRefusal) throw new ApiError(server.shadowRefusal, 400);
      server.shadowSaves.push({ id, ids });
    },
  };
});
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
vi.setConfig({ testTimeout: 30_000 });

const AISYAH = staff('t-ai', 'Aisyah Rahman');
const BEN = staff('t-ben', 'Ben Lim');
const box = () => screen.getByRole('combobox', { name: /Shadowing/ }) as HTMLInputElement;
/** Picks a colleague in the Shadowing field. */
async function pickShadow(name: string) {
  await waitFor(() => expect(box().disabled).toBe(false));
  fireEvent.focus(box());
  const rows = within(screen.getByRole('listbox')).getAllByRole('option');
  fireEvent.mouseDown(rows.find(o => o.textContent?.startsWith(name))!);
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

beforeEach(() => {
  server.teachers = [BOSS, AISYAH, BEN];
  server.updates = []; server.calls = []; server.shadowSaves = []; server.shadowRefusal = null; server.shadowing = [];
  localStorage.setItem('user', JSON.stringify({ id: 'u-hr', email: 'hr@example.test', name: 'Hana HR', role: 'USER', teacherId: 't-hr' }));
});
afterEach(() => { cleanup(); localStorage.removeItem('user'); });

describe('A staff record — saving Shadowing (ADR 0079)', () => {
  it('sends the record first, then shadowing, when both changed — and goes back to the staff list', async () => {
    open('/teachers/t-ai');
    await screen.findByDisplayValue('Aisyah Rahman');
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012-345 6789' } });
    await pickShadow('Ben Lim');
    save();
    await waitFor(() => expect(server.calls).toEqual(['record', 'shadowing']));
    expect(server.shadowSaves).toEqual([{ id: 't-ai', ids: ['t-ben'] }]);
    expect(await screen.findByText('Staff list')).toBeTruthy();
  });

  it('sends only shadowing when nothing else changed', async () => {
    open('/teachers/t-ai');
    await screen.findByDisplayValue('Aisyah Rahman');
    await pickShadow('Ben Lim');
    save();
    await waitFor(() => expect(server.calls).toEqual(['shadowing']));
    expect(server.updates).toEqual([]);
    expect(await screen.findByText('Staff list')).toBeTruthy();
  });

  it('sends no shadowing when it didn’t change', async () => {
    open('/teachers/t-ai');
    await screen.findByDisplayValue('Aisyah Rahman');
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012-345 6789' } });
    save();
    await waitFor(() => expect(server.calls).toEqual(['record']));
    expect(await screen.findByText('Staff list')).toBeTruthy();
  });

  it('stays on the page saying the details were kept when shadowing is refused after the record saved — and the next Save sends shadowing only', async () => {
    server.shadowRefusal = 'Aisyah already shadows 3 people. Remove one first.';
    open('/teachers/t-ai');
    await screen.findByDisplayValue('Aisyah Rahman');
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012-345 6789' } });
    await pickShadow('Ben Lim');
    save();
    expect(await screen.findByText('Aisyah Rahman’s details were saved. Shadowing wasn’t: Aisyah already shadows 3 people. Remove one first.')).toBeTruthy();
    expect(server.calls).toEqual(['record', 'shadowing']);
    expect(screen.queryByText('Staff list')).toBeNull();

    // Fixed elsewhere; Save again sends shadowing alone — the record already went through.
    server.shadowRefusal = null;
    await waitFor(() => expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false), { timeout: 10_000 });
    save();
    await waitFor(() => expect(server.calls).toEqual(['record', 'shadowing', 'shadowing']));
    expect(server.updates).toHaveLength(1);
    expect(await screen.findByText('Staff list')).toBeTruthy();
  });
});
