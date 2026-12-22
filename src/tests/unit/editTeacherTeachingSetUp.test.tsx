import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Teacher } from '../../types/index.js';

// The staff record (pages/settings/EditTeacherPage.tsx) no longer holds a teacher's teaching set-up — what they may teach
// and their lunch break are set in the Planner, by those who plan (FB-123; ADR 0051; operations-planner.md BR-PLAN-90 to 92,
// AC-PLAN-114, 117). The page renders for real; only the server's answers, the reader's access and the screen size are faked.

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
const SET_UP = ['allowedSubjectIds', 'allowedClassroomIds', 'lunchBreakMinutes'];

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
  it('shows HR no Subjects or Classes section and no lunch break — working hours still there — and never asks for the subject or class list', async () => {
    open('/teachers/t-ai?tab=operations');
    await screen.findByRole('heading', { name: 'Schedule' });
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Subjects' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Classes' })).toBeNull();
    expect(screen.queryByText(/Lunch break/)).toBeNull(); // nor the Planner pointer: HR doesn't plan
    expect(screen.queryByText(/Math|Art\b|N1/)).toBeNull();
    await new Promise(r => setTimeout(r, 50));
    expect(server.listsAsked).toEqual([]);
  });

  it('shows a planner, the Principal or an admin no Subjects, Classes or lunch break either — only “set in the Planner”, with a link to it', async () => {
    for (const who of ['planner', 'admin'] as const) {
      if (who === 'planner') asPlanner(); else server.isAdmin = true;
      open('/teachers/t-ai?tab=operations');
      await screen.findByRole('heading', { name: 'Schedule' });
      expect(screen.queryByRole('heading', { name: 'Subjects' }), who).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Classes' }), who).toBeNull();
      expect(screen.queryByRole('textbox', { name: /lunch/i }), who).toBeNull();
      expect(screen.getByText(/Lunch break, subjects and classes are set in the Planner\./), who).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Open the Planner/ }).getAttribute('href'), who).toBe('/tools/operations-planner');
      document.body.replaceChildren();
    }
    await new Promise(r => setTimeout(r, 50));
    expect(server.listsAsked).toEqual([]);
  });

  it('never sends allowed subjects, allowed classes or a lunch break with a save, whoever saves — HR or someone who also plans', async () => {
    // Adding someone new sends the same fields (one save for both); the server ignores the set-up there anyway.
    for (const who of ['hr', 'planner'] as const) {
      if (who === 'planner') asPlanner();
      server.updates = [];
      open('/teachers/t-ai');
      await screen.findByDisplayValue('Aisyah Rahman');
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
      await waitFor(() => expect(server.updates, who).toHaveLength(1));
      expect(SET_UP.filter(k => k in server.updates[0].data), who).toEqual([]);
      expect(server.updates[0].data, who).toMatchObject({ workStartMinute: 480, workEndMinute: 1020 });
      document.body.replaceChildren();
    }
  });
});
