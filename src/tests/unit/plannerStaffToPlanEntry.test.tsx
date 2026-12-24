import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import APP from '../../App.tsx?raw';
import type { Teacher } from '../../types/index.js';

// Where the Planner's Staff to plan opens from (operations-planner.md BR-PLAN-64, 68, 76; AC-PLAN-84; ADR 0041): Details →
// Staff to plan…, and "Choose who’s planned" on an empty Teachers tab — no longer from Details → Teachers (AC-PLAN-163) —
// and the old Settings address, which now redirects to the editor with ?open=staff-to-plan — opened once,
// then dropped from the address. The tray has no button of its own any more (user, 2026-12-22). The planner's data, auto-save and the server are faked; the page, header, tray and the
// pop-ups run for real.

// jsdom has no ResizeObserver and no canvas (the week measures itself and its name column).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;

const A = 'branch-a';
const amy = {
  id: 'amy', name: 'Amy', color: '#7c3aed', isActive: true, branchIds: [A], workStartMinute: 480, workEndMinute: 1020, workDays: [0, 1, 2, 3, 4],
  lunchBreakMinutes: null, allowedSubjectIds: [], allowedClassroomIds: [],
} as unknown as Teacher;

const fake = vi.hoisted(() => ({ fetchStaffToPlan: vi.fn(), noStaff: false }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchStaffToPlan: () => fake.fetchStaffToPlan(),
}));
vi.mock('../../api/taskCategories.js', () => ({
  TASK_CATEGORIES_KEY: ['planner-task-categories'], fetchTaskCategories: async () => [], invalidateTaskData: async () => [],
}));
vi.mock('../../pages/branches/useBranch.js', () => ({
  useBranch: () => ({ branches: [{ id: A, name: 'Bukit Indah' }], branchId: A, branchName: 'Bukit Indah', branch: null, pick: () => {}, labelOf: () => 'Bukit Indah', loaded: true }),
}));
vi.mock('../../pages/settings/useSettingsAccess.js', () => ({ useCanOpenSettingsPath: () => ({ allowed: false }) }));
// The built-in Supervisor: Operation with "Plan the timetable", no HR.
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: (m: string) => m === 'OPERATION', hasView: (v: string) => v === 'OPERATION_TIMETABLE_PLAN', loading: false }),
}));
vi.mock('../../pages/planner/useAutoSave.js', () => ({
  useAutoSave: () => ({ state: 'idle', dirty: false, saveNow: async () => true, rebaseline: () => {}, startFrom: () => '' }),
}));
vi.mock('../../pages/planner/usePlannerData.js', () => ({
  PLANNER_WEEK: '2000-01-03',
  usePlannerData: () => ({
    loading: false, loadError: false, blocksFetching: false, savedFetching: false, savedLoaded: true,
    blocks: [], everyBlock: [], teachers: fake.noStaff ? [] : [amy], allTeachers: fake.noStaff ? [] : [amy], placeholders: [], classrooms: [], subjects: [], tasks: [],
    savedTimetables: [], rawTeachers: fake.noStaff ? [] : [amy], allSubjects: [], allClassrooms: [], lunchDefault: 60,
    create: () => {}, update: () => {}, together: async () => {}, remove: () => {}, bulk: async () => {}, clearAll: async () => true,
    canUndo: false, canRedo: false, undo: () => {}, redo: () => {}, autoPlan: async () => null, autoPlanning: false,
    save: async () => null, publish: async () => true, saving: false, load: async () => ({ leftOut: [], notPlanned: null }), currentBlocks: () => [], deleteSaved: () => {},
    notPlanned: { byBlock: new Map(), summary: null }, lastDays: {}, isPlanned: () => true, staffLoading: false, staffError: false, retryStaff: () => {},
  }),
}));
const { default: PlannerPage } = await import('../../pages/planner/PlannerPage.js');

function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}
const page = (at = '/tools/operations-planner/edit') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[at]}><PlannerPage /><Address /></MemoryRouter>
  </QueryClientProvider>,
);
const popUp = () => screen.queryByRole('dialog', { name: 'Staff to plan' });
const address = () => screen.getByTestId('address').textContent;

beforeEach(() => {
  fake.noStaff = false;
  fake.fetchStaffToPlan.mockReset().mockResolvedValue({ people: [{ id: 'amy', name: 'Amy', positionName: null, branches: ['Bukit Indah'], branchIds: [A], planned: true, lastDay: null }] });
});

describe('Planner — opening Staff to plan (AC-PLAN-84)', () => {
  it('opens from Details → Staff to plan…, and Close closes it', async () => {
    page();
    expect(popUp()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Staff to plan…' }));
    expect(popUp()).toBeTruthy();
    expect(await screen.findByText('1 of 1 planned')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(popUp()).toBeNull();
  });

  it('has no Staff to plan button beside the Teachers tab — the tray’s button is gone', () => {
    page();
    expect(screen.queryByRole('button', { name: 'Staff to plan' })).toBeNull();
    expect(popUp()).toBeNull();
  });

  it('has no “Choose who’s planned” in Details → Teachers any more (AC-PLAN-163)', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Teachers…' }));
    const details = screen.getByRole('dialog', { name: 'Teacher details' });
    expect(within(details).queryByRole('button', { name: 'Choose who’s planned' })).toBeNull();
  });

  it('opens from “Choose who’s planned” on a Teachers tab with no staff to plan (AC-PLAN-84, 163)', async () => {
    fake.noStaff = true;
    page();
    expect(screen.getByText(/No staff to plan here\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose who’s planned' }));
    expect(popUp()).toBeTruthy();
    expect(await screen.findByText('1 of 1 planned')).toBeTruthy();
  });

  it('opens by itself from ?open=staff-to-plan — once: the address drops it, so closing it stays closed', async () => {
    page('/tools/operations-planner/edit?open=staff-to-plan');
    expect(popUp()).toBeTruthy();
    await waitFor(() => expect(address()).toBe('/tools/operations-planner/edit'));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(popUp()).toBeNull();
  });

  it('doesn’t open by itself for any other ?open=', () => {
    page('/tools/operations-planner/edit?open=tasks');
    expect(popUp()).toBeNull();
  });
});

describe('Staff to plan — the old Settings address (AC-PLAN-84; BR-PLAN-68)', () => {
  /** The <Route …> element for a path, as written in App.tsx. */
  const routeFor = (path: string) => {
    const at = APP.indexOf(`path="${path}"`);
    return at < 0 ? null : APP.slice(at, APP.indexOf('/>', at) + 2);
  };

  it('redirects /settings/staff-to-plan to the Planner editor with Staff to plan open, replacing the old address — and the old page is gone', () => {
    expect(routeFor('/settings/staff-to-plan')).toBe('path="/settings/staff-to-plan" element={<Navigate to="/tools/operations-planner/edit?open=staff-to-plan" replace />');
    expect(APP).not.toContain('StaffToPlanPage');
  });
});
