import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Teacher } from '../../types/index.js';

// The staff record's Edit page (pages/settings/EditTeacherPage.tsx; Personal and Operations in one since 1.268.0) no longer holds a teacher's teaching set-up — what they may teach
// and how their lunch is split are set in the Planner, by those who plan (FB-123; ADR 0051; operations-planner.md BR-PLAN-90
// to 92, AC-PLAN-114, 117). The lunch length is HR's, beside working hours (FB-126; ADR 0053; BR-PLAN-100, AC-PLAN-125). The page renders for real; only the server's answers, the reader's access and the screen size are faked.

const server = vi.hoisted(() => ({
  teachers: [] as unknown[],
  updates: [] as { id: string; data: Record<string, unknown> }[],
  creates: [] as Record<string, unknown>[],
  listsAsked: [] as string[],
  // The reader's access: HR (whole-school) by default; a planner, the Principal or an admin per test.
  modules: new Set<string>(['HR']), views: new Set<string>(['HR_SEE_ALL_STAFF']), isAdmin: false,
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => server.teachers,
  fetchClassrooms: async () => { server.listsAsked.push('classrooms'); return []; },
  fetchSubjects: async () => { server.listsAsked.push('subjects'); return []; },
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
    isAdmin: server.isAdmin, hasAnyModule: true, loading: false,
    hasModule: (m: string) => server.isAdmin || server.modules.has(m), hasView: (v: string) => server.isAdmin || server.views.has(v),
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
// Aisyah may teach Math and Art in N1 only, with a 45-minute lunch: none of it may show or be sent from here.
const AISYAH = staff('t-ai', 'Aisyah Rahman', { allowedSubjectIds: ['math-a', 'art-a'], allowedClassroomIds: ['n1'], lunchBreakMinutes: 45, branchIds: ['a'] });
const SET_UP = ['allowedSubjectIds', 'allowedClassroomIds', 'lunchParts'];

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
const asPlanner = () => { server.modules = new Set(['HR', 'OPERATION']); server.views = new Set(['HR_SEE_ALL_STAFF', 'OPERATION_TIMETABLE_PLAN']); };

beforeEach(() => {
  server.teachers = [BOSS, AISYAH];
  server.updates = [];
  server.creates = [];
  server.listsAsked = [];
  server.modules = new Set(['HR']);
  server.views = new Set(['HR_SEE_ALL_STAFF']);
  server.isAdmin = false;
  localStorage.setItem('user', JSON.stringify({ id: 'u-hr', email: 'hr@example.test', name: 'Hana HR', role: 'USER', teacherId: 't-hr' }));
});
afterEach(() => localStorage.removeItem('user'));

describe('The staff record — no teaching set-up (AC-PLAN-114, 117)', () => {
  it('shows HR no Subjects or Classes section — working hours and the lunch length are there — and never asks for the subject or class list', async () => {
    open('/teachers/t-ai?tab=operations');
    await screen.findByRole('heading', { name: 'Schedule' });
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Subjects' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Classes' })).toBeNull();
    await waitFor(() => expect((screen.getByLabelText('Lunch break') as HTMLInputElement).value).toBe('45'));
    expect(screen.queryByText(/set in the Planner/)).toBeNull(); // no Planner pointer: HR doesn't plan
    expect(screen.queryByText(/Math|Art\b|N1/)).toBeNull();
    await new Promise(r => setTimeout(r, 50));
    expect(server.listsAsked).toEqual([]);
  });

  it('shows a planner, the Principal or an admin no Subjects or Classes either — only “set in the Planner”, with a link to it', async () => {
    for (const who of ['planner', 'admin'] as const) {
      if (who === 'planner') asPlanner(); else server.isAdmin = true;
      open('/teachers/t-ai?tab=operations');
      await screen.findByRole('heading', { name: 'Schedule' });
      expect(screen.queryByRole('heading', { name: 'Subjects' }), who).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Classes' }), who).toBeNull();
      expect(screen.getByText(/Subjects, classes and how lunch is split are set in the Planner\./), who).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Open the Planner/ }).getAttribute('href'), who).toBe('/tools/operations-planner');
      document.body.replaceChildren();
    }
    await new Promise(r => setTimeout(r, 50));
    expect(server.listsAsked).toEqual([]);
  });

  it('never sends allowed subjects, allowed classes or the lunch split with a save, whoever saves — the lunch length goes with working hours', async () => {
    // Adding someone new sends the same fields (one save for both); the server ignores the set-up there anyway.
    for (const who of ['hr', 'planner'] as const) {
      if (who === 'planner') asPlanner();
      server.updates = [];
      open('/teachers/t-ai');
      await screen.findByDisplayValue('Aisyah Rahman');
      // Something changed, so Save sends the record.
      fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012-345 6789' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(server.updates, who).toHaveLength(1));
      expect(SET_UP.filter(k => k in server.updates[0].data), who).toEqual([]);
      expect(server.updates[0].data, who).toMatchObject({ workStartMinute: 480, workEndMinute: 1020, lunchBreakMinutes: 45 });
      document.body.replaceChildren();
    }
  });
});

describe('The staff record — the lunch break’s length is HR’s (FB-126; AC-PLAN-125, 131)', () => {
  const lunchBox = () => screen.getByLabelText('Lunch break') as HTMLInputElement;
  const own = () => screen.getByRole('checkbox', { name: 'Use a different lunch break for this person' }) as HTMLInputElement;
  /** The page draws before the staff list arrives: wait until the record is filled in. */
  const loadedRecord = async () => { await screen.findByRole('heading', { name: 'Schedule' }); await act(async () => { await new Promise(r => setTimeout(r, 50)); }); };
  const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;

  it('shows the school’s default for someone without their own, and saves a different length as typed', async () => {
    server.teachers = [BOSS, AISYAH, staff('t-bea', 'Bea Lim')];
    open('/teachers/t-bea?tab=operations');
    await loadedRecord();
    expect([own().checked, lunchBox().value, lunchBox().disabled]).toEqual([false, '60', true]);
    expect(screen.getByText('minutes (the school’s default)')).toBeInTheDocument();
    fireEvent.click(own());
    expect([lunchBox().value, lunchBox().disabled]).toEqual(['60', false]);
    fireEvent.change(lunchBox(), { target: { value: '50' } });
    fireEvent.click(save());
    await waitFor(() => expect(server.updates).toHaveLength(1));
    expect(server.updates[0]).toMatchObject({ id: 't-bea', data: { lunchBreakMinutes: 50 } });
  });

  it('saves “back to the school’s default” as none', async () => {
    open('/teachers/t-ai?tab=operations');
    await loadedRecord();
    expect(own().checked).toBe(true);
    fireEvent.click(own());
    fireEvent.click(save());
    await waitFor(() => expect(server.updates).toHaveLength(1));
    expect(server.updates[0].data.lunchBreakMinutes).toBeNull();
  });

  it('keeps a wrong length as typed, says why, and keeps Save off with the reason', async () => {
    open('/teachers/t-ai?tab=operations');
    await loadedRecord();
    for (const [typed, why] of [['9x', 'Use a whole number of minutes.'], ['241', 'At most 240 minutes.'], ['', 'Enter the lunch break in minutes.']]) {
      fireEvent.change(lunchBox(), { target: { value: typed } });
      expect(lunchBox().value, typed).toBe(typed);
      expect(screen.getByRole('alert').textContent, typed).toBe(why);
      // Save waits, with the reason beside it.
      expect(save().disabled, typed).toBe(true);
      expect(screen.getByRole('status').textContent, typed).toBe(`Lunch break: ${why}`);
    }
    fireEvent.change(lunchBox(), { target: { value: '30' } });
    expect(save().disabled).toBe(false);
  });

  it('is off for someone who may not change this person’s record, and Save sends nothing', async () => {
    server.teachers = [BOSS, { ...AISYAH, canEditRecord: false }];
    open('/teachers/t-ai?tab=operations');
    await loadedRecord();
    expect([lunchBox().disabled, own().disabled]).toEqual([true, true]);
    fireEvent.click(save());
    await new Promise(r => setTimeout(r, 50));
    expect(server.updates).toEqual([]);
  });
});
