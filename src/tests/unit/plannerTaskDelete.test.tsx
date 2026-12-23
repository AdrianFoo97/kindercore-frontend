import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';
import { ApiError } from '../../api/client.js';
import type { PlannedPlace } from '../../api/planner.js';
import type { PlannerTask, ScheduleBlock } from '../../types/index.js';

// Planner → Details → Tasks… → Delete task (operations-planner.md UC-PLAN-7, BR-PLAN-34 / 35, AC-PLAN-29 to 31): the
// editor asks the server where the task is planned ("Checking…"), then closes, and the delete dialog opens refused —
// saying where, with "Show in this week" when it's in this branch's working week — or as a normal confirmation. The
// server calls, the planner's data and auto-save are faked (no server in frontend tests); the page, the header, the task
// editor and the delete dialog run for real.

// jsdom has no ResizeObserver and no canvas (the week measures itself and its name column).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;

const A = 'branch-a';
const task = (id: string, name: string): PlannerTask => ({
  id, name, categoryId: 'break', color: '#22c55e', defaultDuration: 30, timesPerWeek: null, timesPerDay: null, daysOfWeek: null, requiredForAll: false,
  usesWorkTime: true, autoPlanned: false, icon: null, timeWindows: null, maxAtOnce: null, createdAt: '',
} as PlannerTask);
const LUNCH = task('lunch', 'Lunch duty');
const GATE = task('gate', 'Gate duty');
const lunchBlock = { id: 'b1', weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 720, durationMinutes: 30, teacherId: null, subjectId: null, taskId: 'lunch', classroomId: null, assignedTeacherIds: null, notes: null, branchId: A, teacher: null, subject: null, task: { id: 'lunch', name: 'Lunch duty', color: '#22c55e' }, classroom: null } as unknown as ScheduleBlock;

const fake = vi.hoisted(() => ({
  showToast: vi.fn(),
  fetchTaskPlannedWhere: vi.fn(),
  deleteTask: vi.fn(async (_id: string) => undefined),
  invalidateTaskData: vi.fn(async () => []),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: fake.showToast }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTaskPlannedWhere: (id: string) => fake.fetchTaskPlannedWhere(id),
  deleteTask: (id: string) => fake.deleteTask(id),
}));
vi.mock('../../api/taskCategories.js', () => ({
  TASK_CATEGORIES_KEY: ['planner-task-categories'],
  fetchTaskCategories: async () => [{ id: 'break', name: 'Break', color: '#22c55e', newTasksUseWorkTime: false, sortOrder: 0, taskCount: 2 }],
  invalidateTaskData: fake.invalidateTaskData,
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
const data = vi.hoisted(() => ({ blocks: [] as unknown[], tasks: [] as unknown[] }));
vi.mock('../../pages/planner/usePlannerData.js', () => ({
  PLANNER_WEEK: '2000-01-03',
  usePlannerData: () => ({
    loading: false, loadError: false, blocksFetching: false, savedFetching: false, savedLoaded: true,
    blocks: data.blocks, everyBlock: data.blocks, teachers: [], allTeachers: [], placeholders: [], classrooms: [], subjects: [], tasks: data.tasks,
    savedTimetables: [], rawTeachers: [], allSubjects: [], allClassrooms: [], lunchDefault: 0,
    create: () => {}, update: () => {}, together: async () => {}, remove: () => {}, bulk: async () => {}, clearAll: async () => true,
    canUndo: false, canRedo: false, undo: () => {}, redo: () => {}, autoPlan: async () => null, autoPlanning: false,
    save: async () => null, publish: async () => true, saving: false, load: async () => ({ leftOut: [], notPlanned: null }), currentBlocks: () => [], deleteSaved: () => {},
    // Who is planned (ADR 0039): everyone here, nobody marked.
    notPlanned: { byBlock: new Map(), summary: null }, lastDays: {}, isPlanned: () => true, staffLoading: false, staffError: false, retryStaff: () => {},
  }),
}));
const { default: PlannerPage } = await import('../../pages/planner/PlannerPage.js');

const place = (over: Partial<PlannedPlace>): PlannedPlace => ({
  branchId: A, branchName: 'Bukit Indah', kind: 'working', timetableId: null, timetableName: null, publishAt: null, savedAt: null, count: 1, ...over,
});
const page = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/planner/edit']}>
      <DeleteDialogProvider><PlannerPage /></DeleteDialogProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);
/** Details → Tasks… (opens on the first task, Lunch duty) → Delete task. */
const pressDelete = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Details' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Tasks…' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));
};
const editorOpen = () => screen.queryByRole('dialog', { name: 'Edit task' }) !== null;

beforeEach(() => {
  data.blocks = [];
  data.tasks = [LUNCH, GATE];
  for (const f of Object.values(fake)) f.mockReset();
  fake.deleteTask.mockResolvedValue(undefined);
  fake.invalidateTaskData.mockResolvedValue([]);
});

describe('Planner — deleting a task that is planned somewhere', () => {
  it('says “Checking…” while it asks the server, then closes the editor and refuses — listing each place and count, grouped by branch, with the hint (AC-PLAN-29)', async () => {
    let answer: (v: unknown) => void = () => {};
    fake.fetchTaskPlannedWhere.mockReturnValue(new Promise(res => { answer = res; }));
    page();
    pressDelete();
    expect(fake.fetchTaskPlannedWhere).toHaveBeenCalledWith('lunch');
    expect((screen.getByRole('button', { name: 'Checking…' }) as HTMLButtonElement).disabled).toBe(true);
    expect(editorOpen()).toBe(true);

    await act(async () => answer({ taskName: 'Lunch duty', usedInPast: false, places: [
      place({ branchId: 'branch-b', branchName: 'Skudai', kind: 'draft', timetableName: 'Term 2', count: 1 }),
      place({ kind: 'working', count: 2 }),
      place({ kind: 'published', timetableName: 'Term 1', count: 3 }),
    ] }));
    expect(editorOpen()).toBe(false);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading').textContent).toBe('Can’t delete “Lunch duty”');
    expect(within(dialog).getByText('It’s planned on these timetables:')).toBeTruthy();
    expect(dialog.textContent).toContain('Bukit IndahPublished “Term 1”3 timesWorking copy2 timesSkudaiDraft “Term 2”1 time');
    expect(within(dialog).getByText('Take its blocks off each of these first. Published and scheduled ones change only when you publish or schedule them again.')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fake.deleteTask).not.toHaveBeenCalled();
  });

  it('when it’s in this branch’s working week, “Show in this week” switches to By task, showing just this task on every day', async () => {
    data.blocks = [lunchBlock];
    fake.fetchTaskPlannedWhere.mockResolvedValue({ taskName: 'Lunch duty', usedInPast: false, places: [place({ count: 1 })] });
    page();
    expect(screen.getByRole('radio', { name: 'By class' }).getAttribute('aria-checked')).toBe('true');
    // The planner had narrowed the week to Wednesday.
    fireEvent.click(screen.getByRole('button', { name: 'All days' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Wednesday' }));
    fireEvent.keyDown(document.body, { key: 'Escape' }); // a key press comes from an element on the page
    expect(screen.queryByRole('button', { name: 'All days' })).toBeNull();
    pressDelete();
    fireEvent.click(await screen.findByRole('button', { name: 'Show in this week' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('radio', { name: 'By task' }).getAttribute('aria-checked')).toBe('true');
    // The filter: this task only (not All, not Gate duty) — and its block is on screen.
    expect(screen.getByRole('button', { name: 'Lunch duty', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gate duty', pressed: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All', pressed: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All days' })).toBeTruthy(); // every day again
    await waitFor(() => expect(document.querySelector('[data-block-id="b1"]')).not.toBeNull());
    expect(fake.deleteTask).not.toHaveBeenCalled();
  });

  it('offers no “Show in this week” when it’s planned only in timetables or in another branch’s working week', async () => {
    fake.fetchTaskPlannedWhere.mockResolvedValue({ taskName: 'Lunch duty', usedInPast: false, places: [
      place({ kind: 'draft', timetableName: 'Term 2' }), place({ branchId: 'branch-b', branchName: 'Skudai', kind: 'working' }),
    ] });
    page();
    pressDelete();
    expect(await screen.findByText('It’s planned on these timetables:')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show in this week' })).toBeNull();
    expect(screen.getByText('Take its blocks off each of these first.')).toBeTruthy(); // no published / scheduled one → no second sentence
  });
});

describe('Planner — deleting a task planned nowhere', () => {
  it('asks to confirm — “Past timetables keep its name.” when a past one used it — then deletes it for good, refreshes the tasks and opens Tasks… on the next task, saying “Task deleted” (AC-PLAN-31, 39, 159)', async () => {
    fake.fetchTaskPlannedWhere.mockResolvedValue({ taskName: 'Lunch duty', usedInPast: true, places: [] });
    page();
    pressDelete();
    await screen.findByRole('heading', { name: 'Delete “Lunch duty”?' });
    expect(editorOpen()).toBe(false);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('It’s deleted for good. Past timetables keep its name.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    // The pop-up opens again on the next task by name, Gate duty, with "Task deleted" in its Saved slot — no toast.
    const editor = await screen.findByRole('dialog', { name: 'Edit task' });
    expect(fake.deleteTask).toHaveBeenCalledWith('lunch');
    expect(fake.invalidateTaskData).toHaveBeenCalled();
    expect(within(editor).getByText('Task deleted')).toBeTruthy();
    expect((within(editor).getByRole('combobox', { name: 'Task' }) as HTMLSelectElement).value).toBe('gate');
    expect(fake.showToast).not.toHaveBeenCalledWith('Task deleted');
  });

  it('deleting the last task closes Tasks… and says “Task deleted” (AC-PLAN-159)', async () => {
    data.tasks = [LUNCH];
    fake.fetchTaskPlannedWhere.mockResolvedValue({ taskName: 'Lunch duty', usedInPast: false, places: [] });
    page();
    pressDelete();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(fake.showToast).toHaveBeenCalledWith('Task deleted'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(editorOpen()).toBe(false);
  });

  it('just says “It’s deleted for good.” when no past timetable used it — Cancel deletes nothing and goes back to the task', async () => {
    fake.fetchTaskPlannedWhere.mockResolvedValue({ taskName: 'Lunch duty', usedInPast: false, places: [] });
    page();
    pressDelete();
    expect(await screen.findByText('It’s deleted for good.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit task' });
    expect((within(editor).getByRole('combobox', { name: 'Task' }) as HTMLSelectElement).value).toBe('lunch');
    expect(fake.deleteTask).not.toHaveBeenCalled();
  });

  it('if someone planned it meanwhile, the server’s refusal turns the dialog into the refused one, saying where — nothing deleted', async () => {
    fake.fetchTaskPlannedWhere.mockResolvedValue({ taskName: 'Lunch duty', usedInPast: false, places: [] });
    fake.deleteTask.mockRejectedValue(new ApiError('“Lunch duty” is planned in 1 place — take it out of it first.', 409, undefined, { places: [place({ kind: 'draft', timetableName: 'Term 3', count: 4 })] }));
    page();
    pressDelete();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('heading', { name: 'Can’t delete “Lunch duty”' })).toBeTruthy();
    expect(screen.getByRole('dialog').textContent).toContain('Draft “Term 3”4 times');
    expect(fake.showToast).not.toHaveBeenCalledWith('Couldn’t delete that task.', 'error');
  });

  it('any other failure to delete says so and keeps the confirmation open', async () => {
    fake.fetchTaskPlannedWhere.mockResolvedValue({ taskName: 'Lunch duty', usedInPast: false, places: [] });
    fake.deleteTask.mockRejectedValue(new ApiError('Server error', 500));
    page();
    pressDelete();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(fake.showToast).toHaveBeenCalledWith('Couldn’t delete that task.', 'error'));
    expect(screen.getByRole('heading', { name: 'Delete “Lunch duty”?' })).toBeTruthy();
  });
});

describe('Planner — when the check itself fails', () => {
  it('a task already deleted elsewhere: closes the editor, refreshes the tasks and says “That task was already deleted.” — no dialog', async () => {
    fake.fetchTaskPlannedWhere.mockRejectedValue(new ApiError('That task isn’t there any more.', 404));
    page();
    pressDelete();
    await waitFor(() => expect(fake.showToast).toHaveBeenCalledWith('That task was already deleted.'));
    expect(editorOpen()).toBe(false);
    expect(fake.invalidateTaskData).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('any other failure says “Couldn’t check the timetables.” and leaves the editor open with Delete task ready again', async () => {
    fake.fetchTaskPlannedWhere.mockRejectedValue(new Error('Network down'));
    page();
    pressDelete();
    await waitFor(() => expect(fake.showToast).toHaveBeenCalledWith('Couldn’t check the timetables.', 'error'));
    expect(editorOpen()).toBe(true);
    expect((screen.getByRole('button', { name: 'Delete task' }) as HTMLButtonElement).disabled).toBe(false);
    expect(fake.deleteTask).not.toHaveBeenCalled();
  });
});
