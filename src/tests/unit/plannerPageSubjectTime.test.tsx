import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';
import type { Classroom, PlannerSubject, PlannerTask, ScheduleBlock } from '../../types/index.js';

// The Planner page with lessons outside their subject's allowed time (operations-planner.md BR-PLAN-121; AC-PLAN-152,
// 153; ADR 0058): each is counted in the red "… break a rule" chip, and Publish is off with how many and which subject;
// widening the window clears both. And a task open in Tasks… that was deleted elsewhere closes the pop-up and says
// "That task was deleted." (AC-PLAN-159). The planner's data and auto-save are faked; the page and its header run for real.

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;

const A = 'branch-a';
const N1 = { id: 'n1', name: 'N1', branchId: A, startMinute: 480, endMinute: 720, daysOfWeek: null, isActive: true } as unknown as Classroom;
const music = (over: Partial<PlannerSubject> = {}) =>
  ({ id: 'music', name: 'Music', color: '#ef4444', branchId: A, defaultDuration: 60, classLessons: { n1: 2 }, allowedStartMinute: 480, allowedEndMinute: 600, ...over }) as unknown as PlannerSubject;
const lesson = (id: string, startMinute: number, over: Partial<ScheduleBlock> = {}) => ({
  id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute, durationMinutes: 60, teacherId: null, subjectId: 'music', taskId: null, classroomId: 'n1',
  assignedTeacherIds: null, notes: null, branchId: A, teacher: null, subject: { id: 'music', name: 'Music', color: '#ef4444' }, task: null,
  classroom: { id: 'n1', name: 'N1' }, ...over,
}) as unknown as ScheduleBlock;
const task = (id: string, name: string) => ({
  id, name, categoryId: 'break', color: '#22c55e', defaultDuration: 30, timesPerWeek: null, timesPerDay: null, daysOfWeek: null, requiredForAll: false,
  usesWorkTime: true, autoPlanned: false, icon: null, timeWindows: null, maxAtOnce: null, createdAt: '',
}) as PlannerTask;

const fake = vi.hoisted(() => ({ showToast: vi.fn() }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: fake.showToast }) }));
vi.mock('../../api/taskCategories.js', () => ({
  TASK_CATEGORIES_KEY: ['planner-task-categories'],
  fetchTaskCategories: async () => [{ id: 'break', name: 'Break', color: '#22c55e', newTasksUseWorkTime: false, sortOrder: 0, taskCount: 1 }],
  invalidateTaskData: async () => [],
}));
vi.mock('../../pages/branches/useBranch.js', () => ({
  useBranch: () => ({ branches: [{ id: A, name: 'Bukit Indah' }], branchId: A, branchName: 'Bukit Indah', branch: null, pick: () => {}, labelOf: () => 'Bukit Indah', loaded: true }),
}));
vi.mock('../../pages/settings/useSettingsAccess.js', () => ({ useCanOpenSettingsPath: () => ({ allowed: false }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: (m: string) => m === 'TOOLS', hasView: () => false, loading: false }),
}));
vi.mock('../../pages/planner/useAutoSave.js', () => ({
  useAutoSave: () => ({ state: 'idle', dirty: false, saveNow: async () => true, rebaseline: () => {}, startFrom: () => '' }),
}));
const data = vi.hoisted(() => ({ blocks: [] as unknown[], subjects: [] as unknown[], tasks: [] as unknown[], classrooms: [] as unknown[] }));
vi.mock('../../pages/planner/usePlannerData.js', () => ({
  PLANNER_WEEK: '2000-01-03',
  usePlannerData: () => ({
    loading: false, loadError: false, blocksFetching: false, savedFetching: false, savedLoaded: true, tasksLoaded: true,
    blocks: data.blocks, everyBlock: data.blocks, teachers: [], allTeachers: [], placeholders: [], classrooms: data.classrooms, subjects: data.subjects, tasks: data.tasks,
    savedTimetables: [], rawTeachers: [], allSubjects: data.subjects, allClassrooms: data.classrooms, lunchDefault: 0,
    create: () => {}, update: () => {}, together: async () => {}, remove: () => {}, bulk: async () => {}, clearAll: async () => true,
    canUndo: false, canRedo: false, undo: () => {}, redo: () => {}, autoPlan: async () => null, autoPlanning: false,
    save: async () => null, publish: async () => true, saving: false, load: async () => ({ leftOut: [], notPlanned: null }), currentBlocks: () => [], deleteSaved: () => {},
    notPlanned: { byBlock: new Map(), summary: null }, lastDays: {}, isPlanned: () => true, staffLoading: false, staffError: false, retryStaff: () => {},
  }),
}));
const { default: PlannerPage } = await import('../../pages/planner/PlannerPage.js');

const tree = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/planner/edit']}>
      <DeleteDialogProvider><PlannerPage /></DeleteDialogProvider>
    </MemoryRouter>
  </QueryClientProvider>
);
const publish = () => screen.getByRole('button', { name: /^Publish$/ });

beforeEach(() => {
  fake.showToast.mockReset();
  data.classrooms = [N1];
  data.subjects = [music()];
  data.tasks = [task('gate', 'Gate duty')];
  // One Music lesson inside 8 AM–10 AM, and one at 10 AM — outside.
  data.blocks = [lesson('in', 480), lesson('out', 600, { dayOfWeek: 1 })];
});

describe('Planner page — lessons outside their subject’s allowed time (BR-PLAN-121; AC-PLAN-152, 153)', () => {
  it('counts the lesson outside in the “breaks a rule” chip and turns Publish off, saying how many and which subject', () => {
    render(tree());
    expect(screen.getByRole('button', { name: /1 breaks a rule/ })).toBeTruthy();
    expect(publish().getAttribute('aria-disabled')).toBe('true');
    expect(publish().getAttribute('title')).toBe('1 Music lesson is outside its allowed time — move it to publish');
  });

  it('clears the chip and turns Publish back on once the window is widened — a locked lesson outside stays counted until then', () => {
    data.blocks = [lesson('in', 480), lesson('out', 600, { dayOfWeek: 1, isLocked: true } as Partial<ScheduleBlock>)];
    const r = render(tree());
    expect(screen.getByRole('button', { name: /1 breaks a rule/ })).toBeTruthy();
    data.subjects = [music({ allowedEndMinute: 720 })];
    r.rerender(tree());
    expect(screen.queryByRole('button', { name: /breaks? a rule/ })).toBeNull();
    expect(publish().getAttribute('aria-disabled')).toBe('false');
  });
});

describe('Planner page — a task deleted while Tasks… is open (AC-PLAN-159)', () => {
  it('closes Tasks… and says “That task was deleted.”', async () => {
    const r = render(tree());
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Tasks…' }));
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy();
    // Deleted in another tab: the tasks list no longer holds it.
    data.tasks = [];
    await act(async () => { r.rerender(tree()); });
    expect(screen.queryByRole('dialog', { name: 'Edit task' })).toBeNull();
    expect(fake.showToast).toHaveBeenCalledWith('That task was deleted.');
  });
});
