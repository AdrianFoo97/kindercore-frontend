import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';
import type { PlannerSubject, PlannerTask, TaskCategory } from '../../types/index.js';

// Settings → Operations → Task categories (task-categories.md; item-colours.md): the list, the New / Edit category
// pop-up (name, a colour set by the system with Change colour, "New tasks count as working time"), reordering, and
// deleting — moving the tasks that use a category. The server calls are faked (no server in frontend tests); the page,
// the pop-up and the delete dialog run for real.

const cat = (id: string, name: string, color: string, sortOrder: number, taskCount = 0, newTasksUseWorkTime = true): TaskCategory =>
  ({ id, name, color, newTasksUseWorkTime, sortOrder, taskCount });
const FIVE = [
  cat('teaching', 'Teaching', '#ef4444', 0), cat('admin', 'Admin', '#3b82f6', 1), cat('duty', 'Duty', '#f97316', 2, 2),
  cat('break', 'Break', '#22c55e', 3, 1, false), cat('other', 'Other', '#6b7280', 4),
];
const fake = vi.hoisted(() => ({
  categories: [] as TaskCategory[],
  subjects: [] as PlannerSubject[],
  tasks: [] as PlannerTask[],
  // Whoever may plan the timetable keeps the list (ADR 0034): the Operation module and "Plan the timetable".
  modules: ['OPERATION'] as string[],
  views: ['OPERATION_TIMETABLE_PLAN'] as string[],
}));
const api = vi.hoisted(() => ({
  TASK_CATEGORIES_KEY: ['planner-task-categories'] as const,
  fetchTaskCategories: vi.fn(async () => fake.categories),
  createTaskCategory: vi.fn(async (_d: unknown) => ({ id: 'new' })),
  updateTaskCategory: vi.fn(async (_id: string, _d: unknown) => ({ ok: true })),
  // Like the server: the new order is kept, so the list read back after saving shows it.
  reorderTaskCategories: vi.fn(async (ids: string[]) => { fake.categories = ids.map(id => fake.categories.find(c => c.id === id)!); return { ok: true }; }),
  deleteTaskCategory: vi.fn(async (_id: string, _moveTo?: string) => ({ moved: 0 })),
  invalidateTaskData: vi.fn(async () => []),
}));
vi.mock('../../api/taskCategories.js', () => api);
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchSubjects: async () => fake.subjects, fetchTasks: async () => fake.tasks,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: fake.modules.length > 0, hasModule: (m: string) => fake.modules.includes(m), hasView: (v: string) => fake.views.includes(v), loading: false }),
}));
const { default: TaskCategoriesPage } = await import('../../pages/settings/TaskCategoriesPage.js');
const { default: TaskCategoryModal } = await import('../../pages/settings/TaskCategoryModal.js');

const subject = (name: string, color: string) => ({ id: `s-${name}`, name, color }) as PlannerSubject;
const task = (name: string, categoryId: string) => ({ id: `t-${name}`, name, categoryId, color: '#000000' }) as PlannerTask;

function page() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/settings/task-categories']}>
        <DeleteDialogProvider><TaskCategoriesPage /></DeleteDialogProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** The pop-up on its own, as the page opens it. */
function modal(over: Partial<React.ComponentProps<typeof TaskCategoryModal>> = {}) {
  const props: React.ComponentProps<typeof TaskCategoryModal> = {
    category: null, categories: FIVE, colorGroup: FIVE.map(c => ({ id: c.id, name: c.name, color: c.color })), usedBy: [], busy: false,
    onSave: vi.fn(), onClose: () => {}, ...over,
  };
  render(<TaskCategoryModal {...props} />);
  return props;
}
const addButton = () => screen.getByRole('button', { name: 'Add category' }) as HTMLButtonElement;
const saveButton = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;

beforeEach(() => {
  fake.categories = FIVE.map(c => ({ ...c }));
  fake.subjects = [];
  fake.tasks = [task('Gate duty', 'duty'), task('Nap watch', 'duty'), task('Lunch', 'break')];
  fake.modules = ['OPERATION'];
  fake.views = ['OPERATION_TIMETABLE_PLAN'];
  for (const f of Object.values(api)) if (typeof f === 'function') f.mockClear();
});

describe('Settings → Task categories — the New category pop-up', () => {
  it('starts with a colour no subject or category has — Change colour, no grid, no colour code — and Add stays off until it’s named', () => {
    const group = [...FIVE.map(c => ({ id: c.id, name: c.name, color: c.color })), { id: 's-1', name: 'Malay', color: '#14b8a6' }];
    const p = modal({ colorGroup: group });
    expect(screen.getByRole('button', { name: 'Change colour' })).toBeTruthy();
    expect(screen.getAllByRole('textbox')).toHaveLength(1); // the name only — no colour code
    expect(document.querySelector('input[type="color"]')).toBeNull();
    expect(screen.queryAllByRole('radio')).toHaveLength(0); // no grid of colours
    expect(addButton().disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Training' } });
    expect(addButton().disabled).toBe(false);
    fireEvent.click(addButton());
    const saved = (p.onSave as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(saved).toMatchObject({ name: 'Training', newTasksUseWorkTime: true });
    expect(group.map(g => g.color)).not.toContain(saved.color);
  });

  it('Change colour gives another colour nobody in the group has — never the one shown', () => {
    const p = modal();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Training' } });
    const colours: string[] = [];
    // Every random pick it could make, in turn (so a wrong pick can't hide behind luck)
    const random = vi.spyOn(Math, 'random');
    for (let i = 0; i < 14; i++) {
      fireEvent.click(addButton());
      colours.push((p.onSave as ReturnType<typeof vi.fn>).mock.lastCall![0].color);
      random.mockReturnValue(i / 14);
      fireEvent.click(screen.getByRole('button', { name: 'Change colour' }));
    }
    random.mockRestore();
    for (let i = 1; i < colours.length; i++) expect(colours[i]).not.toBe(colours[i - 1]);
    for (const c of colours) expect(FIVE.map(f => f.color)).not.toContain(c);
  });

  it('refuses “ break ” as a duplicate: Add off, and the reason shown under the name', () => {
    modal();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: ' break ' } });
    expect(addButton().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toBe('There’s already a category called Break.');
    expect(addButton().title).toBe('There’s already a category called Break.');
  });

  it('turns “New tasks count as working time” on for a new category; it can be switched off', () => {
    const p = modal();
    const sw = screen.getByRole('switch', { name: /New tasks count as working time/ }) as HTMLInputElement;
    expect(sw.checked).toBe(true);
    fireEvent.click(sw);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Meals' } });
    fireEvent.click(addButton());
    expect((p.onSave as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatchObject({ name: 'Meals', newTasksUseWorkTime: false });
  });
});

describe('Settings → Task categories — the Edit category pop-up', () => {
  const BREAK = FIVE[3];

  it('keeps Save on while the form is valid — with nothing changed it just closes, saving nothing — and lists the tasks that use it (user’s rule, 2026-12-03)', () => {
    const onClose = vi.fn();
    const p = modal({ category: BREAK, usedBy: ['Lunch', 'Tea break'], onClose });
    expect(screen.getByRole('dialog', { name: 'Edit category' })).toBeTruthy();
    expect(screen.getByText('Lunch, Tea break')).toBeTruthy();
    expect(saveButton().disabled).toBe(false);
    expect(saveButton().title).not.toBe('Nothing changed yet');
    expect(screen.queryByText('Nothing changed yet')).toBeNull();
    fireEvent.click(saveButton());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(p.onSave).not.toHaveBeenCalled();
    // A change is saved.
    fireEvent.click(screen.getByRole('switch', { name: /New tasks count as working time/ }));
    fireEvent.click(saveButton());
    expect(p.onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Break', newTasksUseWorkTime: true }));
  });

  it('says quietly when a subject has the same colour, and still lets it be saved', () => {
    const group = [...FIVE.map(c => ({ id: c.id, name: c.name, color: c.color })), { id: 's-malay', name: 'Malay', color: '#22c55e' }];
    const p = modal({ category: BREAK, colorGroup: group });
    expect(screen.getByText('Malay has this colour too.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Breaks' } });
    fireEvent.click(saveButton());
    expect((p.onSave as ReturnType<typeof vi.fn>).mock.calls[0][0]).toEqual({ name: 'Breaks', color: '#22c55e', newTasksUseWorkTime: false });
  });

  it('Change colour on Break gives a colour no subject or category has — the shared-colour note goes', () => {
    const group = [...FIVE.map(c => ({ id: c.id, name: c.name, color: c.color })), { id: 's-malay', name: 'Malay', color: '#22c55e' }];
    const random = vi.spyOn(Math, 'random');
    // Whatever the random pick, starting from Break's green each time
    for (let i = 0; i < 14; i++) {
      const p = modal({ category: BREAK, colorGroup: group });
      random.mockReturnValue(i / 14);
      fireEvent.click(screen.getByRole('button', { name: 'Change colour' }));
      expect(screen.queryByText(/has this colour too/)).toBeNull();
      fireEvent.click(saveButton());
      const { color } = (p.onSave as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(group.map(g => g.color), `pick ${i}`).not.toContain(color);
      cleanup();
    }
    random.mockRestore();
  });

  it('“No tasks yet.” when none use it, and Delete category hands over to the page to confirm', () => {
    const onDelete = vi.fn();
    modal({ category: FIVE[4], onDelete });
    expect(screen.getByText('No tasks yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

describe('Settings → Task categories — the page', () => {
  it('lists the categories in order with how many tasks use each, says only the exception about working time, and where tasks are set up', async () => {
    page();
    const rows = await screen.findAllByRole('listitem');
    expect(rows.map(r => r.textContent)).toEqual(['TeachingNo tasks', 'AdminNo tasks', 'Duty2 tasks', 'BreakNew tasks don’t count as working time1 task', 'OtherNo tasks']);
    expect(screen.getByText(/Tasks themselves are set up in the Planner: Details → Tasks\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the Planner' }).getAttribute('href')).toBe('/tools/operations-planner');
  });

  it('deletes a category no task uses after a confirmation — Cancel leaves it', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Other' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    expect(screen.getByText('Delete “Other”?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.deleteTaskCategory).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Other' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.deleteTaskCategory).toHaveBeenCalledWith('other', undefined));
  });

  it('deleting Duty names its tasks and asks where to move them; confirming moves them to the category picked', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Duty' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    expect(screen.getByText('Gate duty and Nap watch use it.')).toBeTruthy();
    const moveTo = screen.getByRole('combobox', { name: /Move them to/ }) as HTMLSelectElement;
    expect([...moveTo.options].map(o => o.textContent)).toEqual(['Teaching', 'Admin', 'Break', 'Other']); // any other category, not Duty
    fireEvent.change(moveTo, { target: { value: 'other' } });
    expect(screen.getByText('They’ll show in Other’s colour. Nothing else about them changes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Move and delete' }));
    await waitFor(() => expect(api.deleteTaskCategory).toHaveBeenCalledWith('duty', 'other'));
  });

  it('a refusal because the page was out of date refreshes the lists and closes the dialog; any other failure keeps it open to try again', async () => {
    const dialogShown = () => document.querySelector('[aria-labelledby="delete-dialog-title"]');
    api.deleteTaskCategory.mockRejectedValueOnce(new ApiError('1 task uses it (Tea) — pick a category to move it to.', 409));
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Other' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(dialogShown()).toBeNull());
    expect(api.invalidateTaskData).toHaveBeenCalled();

    api.invalidateTaskData.mockClear();
    api.deleteTaskCategory.mockRejectedValueOnce(new ApiError('Server error', 500));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Other' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.invalidateTaskData).toHaveBeenCalled());
    expect(dialogShown()).not.toBeNull();
  });

  it('refuses to delete the only category, with the reason — nothing is sent', async () => {
    fake.categories = [cat('only', 'Only one', '#ef4444', 0)];
    fake.tasks = [];
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Only one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    expect(screen.getByText('Can’t delete “Only one”')).toBeTruthy();
    expect(screen.getByText('It’s the only category, and every task needs one. Add another category first.')).toBeTruthy();
    // Just the reason — not a made-up "used by: 1 category" list.
    expect(screen.queryByText(/currently used by/)).toBeNull();
    expect(document.querySelector('[aria-labelledby="delete-dialog-title"] ul')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(api.deleteTaskCategory).not.toHaveBeenCalled();
  });

  it('moves a category with the arrow keys on its handle — saved at once and announced', async () => {
    page();
    fireEvent.keyDown(await screen.findByRole('button', { name: /^Move Break/ }), { key: 'ArrowUp' });
    await waitFor(() => expect(api.reorderTaskCategories).toHaveBeenCalledWith(['teaching', 'admin', 'break', 'duty', 'other']));
    expect(screen.getByText('Break moved to 3 of 5')).toBeTruthy();
    // The list shows the new order straight away
    expect(screen.getAllByRole('listitem').map(r => r.textContent?.slice(0, 5))).toEqual(['Teach', 'Admin', 'Break', 'Duty2', 'Other']);
    fireEvent.keyDown(screen.getByRole('button', { name: /^Move Teaching/ }), { key: 'ArrowUp' }); // already first
    await new Promise(r => setTimeout(r, 20));
    expect(api.reorderTaskCategories).toHaveBeenCalledTimes(1);
  });

  it('adds a category from the page — saved, then the pop-up closes', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Add category' }));
    const dialog = screen.getByRole('dialog', { name: 'New category' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), { target: { value: 'Training' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add category' }));
    await waitFor(() => expect(api.createTaskCategory).toHaveBeenCalledWith(expect.objectContaining({ name: 'Training', newTasksUseWorkTime: true })));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('when a save is refused because the list changed, refreshes the lists and keeps the pop-up — and closes it when the category itself is gone (404)', async () => {
    api.updateTaskCategory.mockRejectedValueOnce(new ApiError('There’s already a category called “Admin”.', 409));
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Other' }));
    let d = screen.getByRole('dialog', { name: 'Edit category' });
    fireEvent.change(within(d).getByRole('textbox', { name: 'Name' }), { target: { value: 'Admin 2' } });
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.invalidateTaskData).toHaveBeenCalled());
    expect(screen.getByRole('dialog', { name: 'Edit category' })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Edit category' })).getByRole('button', { name: /Cancel|Close/ }));

    api.invalidateTaskData.mockClear();
    api.updateTaskCategory.mockRejectedValueOnce(new ApiError('This category was deleted meanwhile.', 404));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Other' }));
    d = screen.getByRole('dialog', { name: 'Edit category' });
    fireEvent.change(within(d).getByRole('textbox', { name: 'Name' }), { target: { value: 'Misc' } });
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit category' })).toBeNull());
    expect(api.invalidateTaskData).toHaveBeenCalled();
  });

  it('shows the chosen category’s name in the “Move them to” field, which hugs it — the select is an invisible layer on top', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Duty' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    const moveTo = screen.getByRole('combobox', { name: 'Move them to' }) as HTMLSelectElement;
    const frame = moveTo.parentElement!;
    expect(frame.style.display).toBe('inline-flex');
    expect(moveTo.style.opacity).toBe('0');
    expect(moveTo.style.position).toBe('absolute');
    expect(frame.textContent).toContain(moveTo.selectedOptions[0].textContent!);
    fireEvent.change(moveTo, { target: { value: 'break' } });
    expect(frame.textContent).toContain('Break');
  });

  it('without “Plan the timetable” — HR, or the Tools module alone — shows the list read-only: no Add, no edit, no reordering (AC-PLAN-67)', async () => {
    for (const modules of [['HR'], ['TOOLS'], ['OPERATION']]) {
      fake.modules = modules;
      fake.views = [];
      const r = page();
      await screen.findAllByRole('listitem');
      expect(screen.queryByRole('button', { name: 'Add category' }), modules.join()).toBeNull();
      expect(screen.queryByRole('button', { name: /^Edit / }), modules.join()).toBeNull();
      expect(screen.queryByRole('button', { name: /^Move / }), modules.join()).toBeNull();
      r.unmount();
    }
  });
});
