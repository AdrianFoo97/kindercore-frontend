import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Teacher } from '../../types/index.js';

// The staff record's Salary section when a qualification tier sets the Qualification Allowance (1.268.0; user, 2026-12-24:
// "Tier sets the allowance"). With a tier, the row is read-only with "Auto · Tier" and the Save
// Allowances send leaves it out (the server keeps it, and refuses a different amount); with no tier it's an allowance
// like any other. The page renders for real; only the server's answers, the reader's access and the screen size are faked.

vi.setConfig({ testTimeout: 15_000 });

const server = vi.hoisted(() => ({
  tierId: null as string | null,
  saved: [] as { teacherId: string; list: { allowanceTypeId: string; amount: number }[] }[],
  allowances: [] as { id: string; teacherId: string; allowanceTypeId: string; amount: number }[],
}));
const FIRST_ALLOWANCES = [
  { id: "ta-1", teacherId: "t-ai", allowanceTypeId: "at-meal", amount: 50 },
  { id: "ta-2", teacherId: "t-ai", allowanceTypeId: "at-qual", amount: 300 },
];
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
  fetchClassrooms: async () => [], fetchSubjects: async () => [],
}));
vi.mock('../../api/salary.js', async orig => ({
  ...(await orig<typeof import('../../api/salary.js')>()),
  fetchPositions: async () => [], fetchLevelIncentives: async () => [], fetchDepartments: async () => [],
}));
vi.mock('../../api/career.js', async orig => ({ ...(await orig<typeof import('../../api/career.js')>()), fetchCareerRecords: async () => [] }));
vi.mock('../../api/allowance.js', async orig => ({
  ...(await orig<typeof import('../../api/allowance.js')>()),
  fetchAllowanceTypes: async () => [
    { id: 'at-meal', name: 'Meal Allowance', isDefault: false, sortOrder: 1, icon: 'utensils', isGuaranteed: true, parentId: null },
    { id: 'at-qual', name: 'Qualification Allowance', isDefault: false, sortOrder: 2, icon: 'graduation-cap', isGuaranteed: true, parentId: null },
    { id: 'at-trans', name: 'Transport Allowance', isDefault: false, sortOrder: 3, icon: 'car', isGuaranteed: true, parentId: null },
  ],
  fetchTeacherAllowances: async () => server.allowances.map(a => ({ ...a })),
  upsertTeacherAllowances: async (teacherId: string, list: { allowanceTypeId: string; amount: number }[]) => { server.saved.push({ teacherId, list }); return []; },
}));
vi.mock('../../api/payIncentives.js', async orig => ({
  ...(await orig<typeof import('../../api/payIncentives.js')>()),
  fetchPersonIncentives: async () => ({
    semester: '2026-S2', semesters: ['2026-S2'], allowanceSen: 0, minOptional: 0, courses: [], completedCourseIds: [],
    tiers: [{ id: 'tier-deg', name: 'Degree', condition: '', amountSen: 30000 }], tierId: server.tierId,
    qualificationAllowanceSen: 30000,
  }),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
// Who they shadow (operations-planner.md §14) answers too, with no one, so nothing reaches a real server.
vi.mock('../../api/staffTimetable.js', async orig => ({ ...(await orig<typeof import('../../api/staffTimetable.js')>()), fetchStaffShadowing: async () => [], saveStaffShadowing: async () => undefined }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({
    isAdmin: false, hasAnyModule: true, loading: false,
    hasModule: (m: string) => m === 'HR', hasView: (v: string) => v === 'HR_SEE_ALL_STAFF' || v === 'HR_SEE_PAY',
  }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: EditTeacherPage } = await import('../../pages/settings/EditTeacherPage.js');
const { DeleteDialogProvider } = await import('../../components/common/DeleteDialog.js');

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DeleteDialogProvider>
        <MemoryRouter initialEntries={['/teachers/t-ai?tab=salary']}>
          <Routes><Route path="/teachers/:id" element={<EditTeacherPage />} /></Routes>
        </MemoryRouter>
      </DeleteDialogProvider>
    </QueryClientProvider>,
  );
  return client;
}
/** The Allowances card's row for a type: its words and its amount box. */
async function rowOf(name: string) {
  const card = (await screen.findByRole('heading', { name: 'Allowances' }, { timeout: 5000 })).parentElement as HTMLElement;
  const label = await within(card).findByText((_, el) => el?.tagName === 'SPAN' && !!el.textContent?.startsWith(name) && el.parentElement?.querySelector('input') !== null);
  const row = label.parentElement as HTMLElement;
  return { label, input: row.querySelector('input') as HTMLInputElement };
}

beforeEach(() => {
  server.tierId = null;
  server.saved = [];
  server.allowances = FIRST_ALLOWANCES.map(a => ({ ...a }));
  localStorage.setItem('user', JSON.stringify({ id: 'u-hr', email: 'hr@example.test', name: 'Hana HR', role: 'USER', teacherId: 't-hr' }));
});
afterEach(() => localStorage.removeItem('user'));

describe('The staff record’s Salary section — a Qualification Allowance set by a tier', () => {
  it('shows the Qualification Allowance read-only with “Auto · Tier” when they have a tier, and leaves it out of Save Allowances', async () => {
    server.tierId = 'tier-deg';
    open();
    const qual = await rowOf('Qualification Allowance');
    await waitFor(() => expect(qual.label).toHaveTextContent('Auto · Tier'));
    expect(qual.input).toBeDisabled();
    expect(qual.input.value).toBe('300');
    const meal = await rowOf('Meal Allowance');
    expect(meal.input).not.toBeDisabled();
    fireEvent.change(meal.input, { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Allowances' }));
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0].teacherId).toBe('t-ai');
    expect(server.saved[0].list.find(a => a.allowanceTypeId === 'at-meal')).toEqual({ allowanceTypeId: 'at-meal', amount: 60 });
    expect(server.saved[0].list.some(a => a.allowanceTypeId === 'at-qual')).toBe(false);
  });

  it('keeps the Qualification Allowance an ordinary, changeable allowance for someone with no tier, and sends it', async () => {
    open();
    const qual = await rowOf('Qualification Allowance');
    await waitFor(() => expect(qual.input.value).toBe('300'));
    expect(qual.input).not.toBeDisabled();
    expect(qual.label).not.toHaveTextContent('Auto · Tier');
    fireEvent.change(qual.input, { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Allowances' }));
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0].list.find(a => a.allowanceTypeId === 'at-qual')).toEqual({ allowanceTypeId: 'at-qual', amount: 250 });
  });

  it('keeps an allowance typed and not saved yet when their allowances load again, while the untouched ones — and the one their tier sets — take the fresh amounts', async () => {
    server.tierId = 'tier-deg';
    const client = open();
    const meal = await rowOf('Meal Allowance');
    await waitFor(() => expect(meal.input.value).toBe('50'));
    fireEvent.change(meal.input, { target: { value: '60' } });
    // Meanwhile someone else changed the record: a Transport Allowance, and a new tier amount.
    server.allowances = [
      { id: 'ta-1', teacherId: 't-ai', allowanceTypeId: 'at-meal', amount: 50 },
      { id: 'ta-2', teacherId: 't-ai', allowanceTypeId: 'at-qual', amount: 100 },
      { id: 'ta-3', teacherId: 't-ai', allowanceTypeId: 'at-trans', amount: 25 },
    ];
    await client.invalidateQueries({ queryKey: ['teacher-allowances', 't-ai'] });
    const qual = await rowOf('Qualification Allowance');
    const trans = await rowOf('Transport Allowance');
    await waitFor(() => expect(qual.input.value).toBe('100'));
    expect(trans.input.value).toBe('25');
    expect((await rowOf('Meal Allowance')).input.value).toBe('60');
    fireEvent.click(screen.getByRole('button', { name: 'Save Allowances' }));
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0].list).toEqual([{ allowanceTypeId: 'at-meal', amount: 60 }, { allowanceTypeId: 'at-trans', amount: 25 }]);
  });
});
