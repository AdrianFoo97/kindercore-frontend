import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Teacher } from '../../types/index.js';

// The staff record's Training section opens only for whoever records training (external-training.md BR-TRN-11, 29;
// ADR 0095 §5): admins and "Record staff training" holders. Pay access alone doesn't open it: `?tab=training` falls back
// to Edit and the training is never asked for. The page renders for real; only the server's answers, the reader's access
// and the screen size are faked (as editTeacherTierAllowance.test.tsx).

vi.setConfig({ testTimeout: 15_000 });

const access = vi.hoisted(() => ({ views: new Set<string>() }));
const reads = vi.hoisted(() => ({ training: [] as string[] }));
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
  fetchAllowanceTypes: async () => [], fetchTeacherAllowances: async () => [], upsertTeacherAllowances: async () => [],
}));
vi.mock('../../api/payIncentives.js', async orig => ({
  ...(await orig<typeof import('../../api/payIncentives.js')>()),
  fetchPersonIncentives: async () => ({
    semester: '2026-S2', semesters: ['2026-S2'], allowanceSen: 0, minOptional: 0, courses: [], completedCourseIds: [],
    tiers: [], tierId: null, qualificationAllowanceSen: null,
  }),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../api/staffTimetable.js', async orig => ({ ...(await orig<typeof import('../../api/staffTimetable.js')>()), fetchStaffShadowing: async () => [], saveStaffShadowing: async () => undefined }));
vi.mock('../../api/externalTraining.js', async orig => ({
  ...(await orig<typeof import('../../api/externalTraining.js')>()),
  fetchTrainingRecord: async (id: string) => {
    reads.training.push(id);
    return { semester: '2026-S2', semesters: ['2026-S2'], courses: [{ id: 'c-aid', name: 'First aid', mandatory: true, frequency: 'SEMESTER' }], doneCourseIds: [] };
  },
}));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({
    isAdmin: false, hasAnyModule: true, loading: false, hasModule: (m: string) => m === 'HR', hasView: (v: string) => access.views.has(v),
  }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: EditTeacherPage } = await import('../../pages/settings/EditTeacherPage.js');
const { DeleteDialogProvider } = await import('../../components/common/DeleteDialog.js');

function open(path = '/teachers/t-ai?tab=training') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DeleteDialogProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes><Route path="/teachers/:id" element={<EditTeacherPage />} /></Routes>
        </MemoryRouter>
      </DeleteDialogProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  reads.training = [];
  localStorage.setItem('user', JSON.stringify({ id: 'u-hr', email: 'hr@example.test', name: 'Hana HR', role: 'USER', teacherId: 't-hr' }));
});
afterEach(() => localStorage.removeItem('user'));

describe('The staff record’s Training section — who it opens for', () => {
  it('opens the Training section for a recorder without pay, and reads their training', async () => {
    access.views = new Set(['HR_SEE_ALL_STAFF', 'HR_TRAINING_RECORD']);
    open();
    expect(await screen.findByRole('heading', { name: 'Courses' }, { timeout: 5000 })).toBeInTheDocument();
    expect(reads.training).toEqual(['t-ai']);
  });

  it('never opens it for HR with pay but without “Record staff training” — the address falls back to Edit and their training is never read', async () => {
    access.views = new Set(['HR_SEE_ALL_STAFF', 'HR_SEE_PAY']);
    open();
    await waitFor(() => expect(screen.getAllByText(/Aisyah Rahman/).length).toBeGreaterThan(0), { timeout: 5000 });
    await new Promise(r => setTimeout(r, 300));
    expect(screen.queryByRole('heading', { name: 'Courses' })).toBeNull();
    expect(reads.training).toEqual([]);
  });
});
