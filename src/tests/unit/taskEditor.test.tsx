import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EditTaskModal from '../../pages/planner/EditTaskModal.js';
import FormModal from '../../components/common/FormModal.js';
import PlannerHeader from '../../pages/planner/PlannerHeader.js';
import ResourceBar from '../../pages/planner/ResourceBar.js';
import Segmented, { DaysPicker } from '../../pages/planner/Segmented.js';
import TitlePicker from '../../pages/planner/TitlePicker.js';
import { taskForm } from '../../pages/planner/taskRules.js';
import type { PlannerTask, ScheduleBlock, TaskCategory, Teacher } from '../../types/index.js';

// Planner → setting up tasks (operations-planner.md BR-PLAN-45/46, UC-PLAN-11; task-categories.md): Details →
// Tasks… edits, Details → New task… adds; the editor's tabs Basics · When · Planning, its category dropdown (a task's
// colour is its category's), what a save sends, and the tray that only lists tasks to drag.

const cat = (id: string, name: string, color: string, newTasksUseWorkTime = true): TaskCategory => ({ id, name, color, newTasksUseWorkTime, sortOrder: 0, taskCount: 0 });
const CATEGORIES = [cat('teaching', 'Teaching', '#ef4444'), cat('duty', 'Duty', '#f97316'), cat('break', 'Break', '#22c55e', false), cat('other', 'Other', '#6b7280')];
const lunch = { id: 'lunch', name: 'Lunch', categoryId: 'break', color: '#22c55e', defaultDuration: 60, timesPerWeek: null, timesPerDay: 1, daysOfWeek: null, requiredForAll: true, usesWorkTime: false, autoPlanned: true, icon: null, timeWindows: null, maxAtOnce: null, createdAt: '' } as PlannerTask;
const gate = { ...lunch, id: 'gate', name: 'Gate duty', categoryId: 'duty', color: '#f97316', usesWorkTime: true, timesPerDay: null, requiredForAll: false } as PlannerTask;

type Props = React.ComponentProps<typeof EditTaskModal>;
function editor(over: Partial<Props> = {}) {
  const props: Props = {
    task: taskForm(null, CATEGORIES[0]), categories: CATEGORIES, canManageCategories: false,
    onClose: vi.fn(), onSave: vi.fn(async () => {}), ...over,
  };
  const view = render(<EditTaskModal {...props} />);
  return { props, view };
}
const editExisting = (t: PlannerTask, over: Partial<Props> = {}) =>
  editor({ task: { id: t.id, ...taskForm(t) }, picker: { tasks: [gate, lunch], onPick: vi.fn() }, onDelete: vi.fn(), ...over });
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(`^${name}`) });
const category = () => screen.getByRole('combobox', { name: 'Category' }) as HTMLSelectElement;
const workTime = () => screen.getByRole('switch', { name: /Counts as working time/ }) as HTMLInputElement;
const sent = (p: Props) => (p.onSave as ReturnType<typeof vi.fn>).mock.calls[0][0];

afterEach(() => { vi.useRealTimers(); });

describe('Planner — New task', () => {
  it('opens titled “New task” on Basics (tabs Basics · When · Planning) with no task picker and no colour of its own', () => {
    editor();
    expect(screen.getByRole('dialog', { name: 'New task' })).toBeTruthy();
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Basics', 'When', 'Planning']);
    expect(tab('Basics').getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('combobox', { name: 'Task' })).toBeNull();
    expect(document.querySelector('input[type="color"]')).toBeNull();
    expect(screen.queryByText(/colour/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete task' })).toBeNull();
  });

  it('keeps Add task off until it’s named — said calmly (not as a mistake) when you look at another tab, with no red mark on Basics', () => {
    editor();
    expect(button('Add task').disabled).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull(); // nothing shouted on a fresh form
    fireEvent.click(tab('When'));
    expect(screen.getByText('Name the task on Basics to add it.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(tab('Basics').textContent).toBe('Basics'); // no “needs attention” mark
  });

  it('adds “Staff meeting” from Basics alone — any number of times, in the first category, sending only the task’s own fields', async () => {
    const { props } = editor();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Staff meeting' } });
    expect(button('Add task').disabled).toBe(false);
    await act(async () => { fireEvent.click(button('Add task')); });
    const body = sent(props);
    expect(body).toMatchObject({ name: 'Staff meeting', categoryId: 'teaching', timesPerDay: null, timesPerWeek: null, daysOfWeek: null, usesWorkTime: true });
    for (const key of ['id', 'color', 'category', 'counted', 'days', 'daysAWeek']) expect(body).not.toHaveProperty(key);
  });

  it('offers the categories as a dropdown in the school’s order, by name, with the chosen one’s colour beside it', () => {
    editor();
    expect([...category().options].map(o => [o.value, o.textContent])).toEqual([['teaching', 'Teaching'], ['duty', 'Duty'], ['break', 'Break'], ['other', 'Other']]);
    fireEvent.change(category(), { target: { value: 'break' } });
    const dot = category().previousElementSibling as HTMLElement;
    expect(dot.style.background).toBe('rgb(34, 197, 94)'); // Break's green
  });

  it('“Counts as working time” follows the category picked (Break off, Duty on) until it’s set by hand — then stays as set', () => {
    editor();
    expect(workTime().checked).toBe(true);
    fireEvent.change(category(), { target: { value: 'break' } });
    expect(workTime().checked).toBe(false);
    fireEvent.change(category(), { target: { value: 'duty' } });
    expect(workTime().checked).toBe(true);
    fireEvent.click(workTime()); // set by hand: off
    fireEvent.change(category(), { target: { value: 'teaching' } });
    expect(workTime().checked).toBe(false);
  });

  it('opened before the categories have arrived, takes the first one (and its working-time setting) when they do', () => {
    const { props, view } = editor({ task: taskForm(), categories: [] });
    expect(button('Add task').disabled).toBe(true);
    view.rerender(<EditTaskModal {...props} categories={[CATEGORIES[2], CATEGORIES[0]]} />);
    expect(category().value).toBe('break');
    expect(workTime().checked).toBe(false);
  });

  it('shows “Manage categories” (opening Settings in a new tab) only to someone who may change them', () => {
    const { view } = editor();
    expect(screen.queryByRole('link', { name: /Manage categories/ })).toBeNull();
    view.unmount();
    editor({ canManageCategories: true });
    const link = screen.getByRole('link', { name: /Manage categories/ });
    expect([link.getAttribute('href'), link.getAttribute('target')]).toEqual(['/settings/task-categories', '_blank']);
  });

  it('Escape with the icon list open closes only the icon list — the pop-up stays', () => {
    const { props } = editor();
    fireEvent.click(button('Choose an icon'));
    expect(screen.getByRole('radiogroup', { name: 'Icon' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Default (pin)' }), { key: 'Escape' });
    expect(screen.queryByRole('radiogroup', { name: 'Icon' })).toBeNull();
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Planner — the lunch break task (FB-126; ADR 0053; BR-PLAN-104)', () => {
  const marked = { ...lunch, isLunch: true } as PlannerTask;
  const lunchSwitch = () => screen.getByRole('switch', { name: /This is the lunch break/ }) as HTMLInputElement;

  it('marking a task as the lunch break says its length and how often are set per teacher, fixes working time off, and names the task that stops being it', async () => {
    const { props } = editor({ task: { id: gate.id, ...taskForm(gate) }, picker: { tasks: [gate, marked], onPick: vi.fn() }, onDelete: vi.fn() });
    expect(lunchSwitch().checked).toBe(false);
    expect(screen.getByRole('combobox', { name: 'Length' })).toBeTruthy();
    fireEvent.click(lunchSwitch());
    expect(screen.queryByRole('combobox', { name: 'Length' })).toBeNull();
    expect(screen.getByText('Set per teacher')).toBeTruthy();
    expect([workTime().checked, workTime().getAttribute('aria-disabled')]).toEqual([false, 'true']);
    expect(screen.getByText('A lunch break never counts as working time.')).toBeTruthy();
    // The notice has its own line while Delete task holds the footer's leading spot.
    expect(screen.getByRole('status').textContent).toBe('“Lunch” stops being the lunch break.');
    expect(button('Delete task')).toBeTruthy();
    fireEvent.click(tab('When'));
    expect(screen.getByText('Lunch parts are placed inside these times.')).toBeTruthy();
    fireEvent.click(tab('Planning'));
    expect(screen.getByText('Set per teacher — each of their lunch parts, on each working day.')).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'How often' })).toBeNull();
    expect(screen.getByRole('switch', { name: /Include in Auto-plan/ })).toBeTruthy();
    await act(async () => { fireEvent.click(button('Save')); });
    expect(sent(props)).toMatchObject({ isLunch: true, usesWorkTime: false });
  });

  it('turning the lunch break off says no task will be the lunch break — lunch kept free, not placed', () => {
    editor({ task: { id: marked.id, ...taskForm(marked) }, picker: { tasks: [gate, marked], onPick: vi.fn() } });
    expect(lunchSwitch().checked).toBe(true);
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(lunchSwitch());
    expect(screen.getByRole('status').textContent).toBe('No task will be the lunch break: lunch is kept free but not placed.');
  });

  it('saves the lunch break with a length or counts that would refuse another task — they’re each teacher’s, not the task’s', async () => {
    // A 60-min task in a 30-min window: refused for a normal task, fine for the lunch break.
    const narrow = { ...marked, timeWindows: [{ start: 720, end: 750 }] } as PlannerTask;
    const { props } = editor({ task: { id: narrow.id, ...taskForm(narrow) }, picker: { tasks: [gate, narrow], onPick: vi.fn() } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Lunch break' } });
    expect(button('Save').disabled).toBe(false);
    await act(async () => { fireEvent.click(button('Save')); });
    expect(sent(props)).toMatchObject({ name: 'Lunch break', isLunch: true, usesWorkTime: false });
  });
});

describe('Planner — Tasks… (editing a task)', () => {
  it('opens on Basics with the task picker as the title and Delete task; Save is on, and with nothing changed it sends nothing, says “Saved” and stays open (AC-PLAN-159)', () => {
    const { props } = editExisting(gate);
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy();
    expect(tab('Basics').getAttribute('aria-selected')).toBe('true');
    const picker = screen.getByRole('combobox', { name: 'Task' }) as HTMLSelectElement;
    expect([picker.value, [...picker.options].map(o => o.textContent)]).toEqual(['gate', ['Gate duty', 'Lunch']]);
    expect(button('Delete task')).toBeTruthy();
    expect(button('Save').disabled).toBe(false);
    expect(button('Save').title).toBe('');
    fireEvent.click(button('Save'));
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy();
  });

  it('once something changes, the picker and Delete task wait — “Unsaved changes · Discard” — and Discard puts the saved values back', () => {
    editExisting(gate);
    fireEvent.change(screen.getByRole('combobox', { name: 'Length' }), { target: { value: '30' } }); // was 1 hour
    expect(button('Save').disabled).toBe(false);
    expect((screen.getByRole('combobox', { name: 'Task' }) as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getByText(/Unsaved changes ·/)).toBeTruthy();
    // Delete would close the pop-up and lose the change, so it's off until saved or discarded.
    expect(button('Delete task').disabled).toBe(true);
    fireEvent.click(button('Discard'));
    expect((screen.getByRole('combobox', { name: 'Length' }) as HTMLSelectElement).value).toBe('60');
    expect((screen.getByRole('combobox', { name: 'Task' }) as HTMLSelectElement).disabled).toBe(false);
    expect(button('Delete task').disabled).toBe(false);
  });

  it('while Delete checks where the task is planned, the button says “Checking…” and can’t be pressed again, and the task picker waits', () => {
    const { props, view } = editExisting(gate, { deleteBusy: true });
    const del = button('Checking…');
    expect(del.disabled).toBe(true);
    fireEvent.click(del);
    expect(props.onDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Delete task' })).toBeNull();
    expect((screen.getByRole('combobox', { name: 'Task' }) as HTMLSelectElement).disabled).toBe(true);
    // Done checking: Delete task is back, and the picker works again.
    view.rerender(<EditTaskModal {...props} deleteBusy={false} />);
    expect(button('Delete task').disabled).toBe(false);
    expect((screen.getByRole('combobox', { name: 'Task' }) as HTMLSelectElement).disabled).toBe(false);
  });

  it('moving an existing task to another category changes its category only — its own “counts as working time” stays', async () => {
    const { props } = editExisting(gate);
    fireEvent.change(category(), { target: { value: 'break' } });
    expect(workTime().checked).toBe(true);
    await act(async () => { fireEvent.click(button('Save')); });
    expect(sent(props)).toMatchObject({ categoryId: 'break', usesWorkTime: true });
    expect(sent(props)).not.toHaveProperty('id');
  });

  it('marks the tab that holds a problem and says it in words from another tab — Save waits', () => {
    editExisting(gate);
    fireEvent.click(tab('When'));
    for (const d of within(screen.getByRole('group', { name: 'Days' })).getAllByRole('button')) if (d.getAttribute('aria-pressed') === 'true') fireEvent.click(d);
    expect(screen.getByRole('alert').textContent).toBe('Pick at least one day.'); // beside the field, on its own tab
    fireEvent.click(tab('Basics'));
    expect(tab('When').textContent).toContain('(needs attention)');
    expect(screen.getByRole('alert').textContent).toContain('Pick at least one day.');
    expect(button('Save').disabled).toBe(true);
  });

  it('with “Any number” hides who it’s for and Auto-plan — kept as they were — and brings them back unchanged', async () => {
    const { props } = editExisting(lunch); // 1 a day, for each teacher, in Auto-plan
    fireEvent.click(tab('Planning'));
    const pane = screen.getByRole('tabpanel', { name: 'Planning' });
    expect((within(pane).getByRole('combobox', { name: 'For whom' }) as HTMLSelectElement).value).toBe('each');
    expect(within(pane).getByRole('switch', { name: /Include in Auto-plan/ })).toBeTruthy();
    fireEvent.click(within(pane).getByRole('radio', { name: 'Any number' }));
    expect(within(pane).queryByRole('combobox', { name: 'For whom' })).toBeNull();
    expect(within(pane).queryByRole('switch', { name: /Include in Auto-plan/ })).toBeNull();
    fireEvent.click(within(pane).getByRole('radio', { name: 'A set number' }));
    expect((within(pane).getByRole('combobox', { name: 'For whom' }) as HTMLSelectElement).value).toBe('each');
    expect((within(pane).getByRole('switch', { name: /Include in Auto-plan/ }) as HTMLInputElement).checked).toBe(true);
    // Saved with Any number: no count is sent, the hidden settings are kept as they were
    fireEvent.click(within(pane).getByRole('radio', { name: 'Any number' }));
    await act(async () => { fireEvent.click(button('Save')); });
    expect(sent(props)).toMatchObject({ timesPerDay: null, timesPerWeek: null, requiredForAll: true, autoPlanned: true });
  });
});

describe('Pop-up frame — tabs', () => {
  const tabs = (value: string, onChange = vi.fn()) => render(
    <FormModal title="Edit task" onClose={() => {}} primary={{ label: 'Save', onClick: () => {} }}
      tabs={{ value, onChange, items: [{ key: 'a', label: 'Basics', content: <p>Pane A</p> }, { key: 'b', label: 'When', content: <p>Pane B</p>, problem: true }, { key: 'c', label: 'Planning', content: <p>Pane C</p> }] }} />,
  );

  it('keeps every pane in place (only the chosen one visible), so switching tabs never changes the pop-up’s size', () => {
    tabs('b');
    const panels = screen.getAllByRole('tabpanel', { hidden: true });
    expect(panels.map(p => [p.textContent, p.style.visibility])).toEqual([['Pane A', 'hidden'], ['Pane B', 'visible'], ['Pane C', 'hidden']]);
    expect(screen.getByRole('tab', { name: /When/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('moves between tabs with the arrow keys (round the ends), Home and End', () => {
    const onChange = vi.fn();
    tabs('a', onChange);
    const first = screen.getByRole('tab', { name: 'Basics' });
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    fireEvent.keyDown(first, { key: 'End' });
    fireEvent.keyDown(first, { key: 'Home' });
    expect(onChange.mock.calls.map(c => c[0])).toEqual(['b', 'c', 'c', 'a']);
  });

  it('says a “why Save is off” line as an alert, or calmly as information', () => {
    const { rerender } = render(<FormModal title="T" onClose={() => {}} problemText="Pick at least one day."><p /></FormModal>);
    expect(screen.getByRole('alert').textContent).toBe('Pick at least one day.');
    rerender(<FormModal title="T" onClose={() => {}} problemText="Name the task on Basics to add it." problemTone="info"><p /></FormModal>);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Name the task on Basics to add it.')).toBeTruthy();
  });
});

describe('Planner — Details menu: Tasks… and New task…', () => {
  function header(taskCount: number) {
    const onTasks = vi.fn(), onNewTask = vi.fn(), noop = () => {};
    render(<MemoryRouter><PlannerHeader
      branches={[]} branchId={null} onBranch={noop} timetableName="Term 1" timetableStatus="draft" draftLimit={null} saveState="idle" onRetrySave={noop}
      branchUnpublished={false} incomplete={0} onNextIncomplete={noop} view="classroom" onView={noop} filters={[]} shown={[]} onFilter={noop}
      showUnassigned={false} onShowUnassigned={noop} unassignedLabel="x" canUndo={false} canRedo={false} onUndo={noop} onRedo={noop} autoPlanning={false} onAutoPlan={noop}
      onNew={noop} onClear={noop} onSave={noop} onSaveAs={noop} saving={false} onRename={noop} onRenameTo={noop} onSelectAll={noop} onDetails={noop} onStaffToPlan={noop}
      onTasks={onTasks} onNewTask={onNewTask} taskCount={taskCount} detailCounts={{ class: 1, subject: 1, teacher: 1 }}
      onPublish={noop} canPublish={false} isPublished={false} saved={[]} onLoad={noop} onDeleteSaved={noop} hasBlocks onExport={noop} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    return { onTasks, onNewTask };
  }

  it('Tasks… opens the task editor and New task… a new task — two separate items', () => {
    const { onTasks, onNewTask } = header(2);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Tasks…' }));
    expect(onTasks).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'New task…' }));
    expect(onNewTask).toHaveBeenCalledTimes(1);
    expect(onTasks).toHaveBeenCalledTimes(1);
  });

  it('with no tasks, Tasks… is off with “No tasks yet — add one with New task…”', () => {
    const { onTasks } = header(0);
    const item = screen.getByRole('menuitem', { name: 'Tasks…' });
    expect([item.getAttribute('aria-disabled'), item.title]).toEqual(['true', 'No tasks yet — add one with New task…']);
    fireEvent.click(item);
    expect(onTasks).not.toHaveBeenCalled();
  });
});

describe('Planner — the tray’s Tasks tab', () => {
  const amy = { id: 'amy', name: 'Amy', color: '#7c3aed', isActive: true, workStartMinute: 480, workEndMinute: 540, lunchBreakMinutes: 0, workDays: [0] } as unknown as Teacher; // 1h a week
  const block = (id: string, over: Partial<ScheduleBlock>) => ({ id, dayOfWeek: 0, startMinute: 480, durationMinutes: 60, teacherId: 'amy', subjectId: null, taskId: null, classroomId: null, ...over }) as unknown as ScheduleBlock;
  const bar = (tasks: PlannerTask[], blocks: ScheduleBlock[] = [], onNewTask = vi.fn()) => {
    render(<ResourceBar teachers={[amy]} subjects={[]} classrooms={[]} tasks={tasks} everyBlock={blocks} branchBlocks={blocks}
      onDragStart={() => {}} onDragEnd={() => {}} onNewTask={onNewTask} onEditPlaceholder={() => {}} onNewPlaceholder={() => {}} onOpenSettings={() => {}} onOpenStaffToPlan={() => {}} />);
    return onNewTask;
  };

  it('only lists tasks to drag, in their category’s colour — no pencil, no “New task”, no link to edit tasks', () => {
    bar([gate, lunch]);
    fireEvent.click(screen.getByRole('tab', { name: /Tasks/ }));
    expect(screen.getByText('Gate duty').closest('[draggable]')!.getAttribute('draggable')).toBe('true');
    expect(screen.queryByRole('button', { name: /Edit|New task|Add a task/ })).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('with no tasks says “No tasks yet.” and “Add a task” opens New task', () => {
    const onNewTask = bar([]);
    fireEvent.click(screen.getByRole('tab', { name: /Tasks/ }));
    expect(screen.getByText('No tasks yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }));
    expect(onNewTask).toHaveBeenCalledTimes(1);
  });

  it('marks a task planned in full with a ✓ that says what it means — and it can’t be dragged on again', () => {
    const once = { ...gate, timesPerWeek: 1, requiredForAll: false } as PlannerTask;
    bar([once], [block('g1', { taskId: 'gate', teacherId: null })]);
    fireEvent.click(screen.getByRole('tab', { name: /Tasks/ }));
    const chip = screen.getByText('Gate duty').closest('[draggable]')!;
    expect(within(chip as HTMLElement).getByRole('img', { name: 'All planned this week' })).toBeTruthy();
    expect(chip.getAttribute('draggable')).toBe('false');
    expect(chip.textContent).not.toMatch(/Done|left/);
  });

  it('marks a teacher over their working time with ⚠ (a problem, not “done”), blocks dragging, and says why first when rested on', () => {
    vi.useFakeTimers();
    bar([], [block('l1', { durationMinutes: 120, subjectId: 'math' })]); // 2h planned, 1h of working time
    const chip = screen.getByText('Amy').closest('[draggable]')!;
    const mark = within(chip as HTMLElement).getByRole('img', { name: 'Over their working time this week' });
    expect(mark.querySelector('svg')!.getAttribute('data-icon')).toBe('triangle-exclamation');
    expect(chip.getAttribute('draggable')).toBe('false');
    fireEvent.mouseEnter(chip);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('tooltip').firstElementChild!.textContent).toBe('Over their working time this week');
  });

  it('a teacher with exactly no time left gets the ✓ “No working time left this week”', () => {
    bar([], [block('l1', { durationMinutes: 60, subjectId: 'math' })]);
    const chip = screen.getByText('Amy').closest('[draggable]')!;
    expect(within(chip as HTMLElement).getByRole('img', { name: 'No working time left this week' }).querySelector('svg')!.getAttribute('data-icon')).toBe('check');
  });
});

describe('Planner pop-ups — the choice controls', () => {
  it('a one-of choice is a radio group (as wide as its choices with “fit”); days are toggle pills, several on at once', () => {
    const onPick = vi.fn(), onDays = vi.fn();
    render(<>
      <Segmented fit label="How often" options={[{ key: 'any', text: 'Any number' }, { key: 'set', text: 'A set number' }]} isOn={k => k === 'any'} onPick={onPick} />
      <DaysPicker label="Days" days={[0, 2]} onChange={onDays} />
    </>);
    const group = screen.getByRole('radiogroup', { name: 'How often' });
    expect(group.style.width).toBe('fit-content');
    expect(within(group).getAllByRole('radio').map(r => r.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    fireEvent.click(screen.getByRole('radio', { name: 'A set number' }));
    expect(onPick).toHaveBeenCalledWith('set');
    const days = within(screen.getByRole('group', { name: 'Days' })).getAllByRole('button');
    expect(days.map(d => [d.textContent, d.getAttribute('aria-pressed')])).toEqual([['Mon', 'true'], ['Tue', 'false'], ['Wed', 'true'], ['Thu', 'false'], ['Fri', 'false']]);
    fireEvent.click(days[1]);
    expect(onDays).toHaveBeenLastCalledWith([0, 1, 2]);
    fireEvent.click(days[0]);
    expect(onDays).toHaveBeenLastCalledWith([2]);
  });

  it('the title picker shows the item’s name and switches on a pick; while there are changes it’s locked and says so, with Discard', () => {
    const onPick = vi.fn();
    const onDiscard = vi.fn();
    const { rerender } = render(<TitlePicker noun="task" value="gate" options={[{ id: 'gate', name: 'Gate duty' }, { id: 'lunch', name: 'Lunch' }]} onPick={onPick} locked={false} />);
    const select = screen.getByRole('combobox', { name: 'Task' }) as HTMLSelectElement;
    expect(select.parentElement!.textContent).toContain('Gate duty');
    fireEvent.change(select, { target: { value: 'lunch' } });
    expect(onPick).toHaveBeenCalledWith('lunch');
    expect(screen.queryByText(/Unsaved changes/)).toBeNull();
    rerender(<TitlePicker noun="task" value="gate" options={[{ id: 'gate', name: 'Gate duty' }, { id: 'lunch', name: 'Lunch' }]} onPick={onPick} locked onDiscard={onDiscard} />);
    expect(select.disabled).toBe(true);
    expect(screen.getByText(/Unsaved changes ·/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    // While saving, Discard waits.
    rerender(<TitlePicker noun="task" value="gate" options={[{ id: 'gate', name: 'Gate duty' }, { id: 'lunch', name: 'Lunch' }]} onPick={onPick} locked onDiscard={onDiscard} saving />);
    expect((screen.getByRole('button', { name: 'Discard' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('‹ › step to the previous and next item in the picker’s order, off at each end and while locked', () => {
    const onPick = vi.fn();
    const options = [{ id: 'gate', name: 'Gate duty' }, { id: 'lunch', name: 'Lunch' }, { id: 'snack', name: 'Snack duty' }];
    const { rerender } = render(<TitlePicker noun="task" value="gate" options={options} onPick={onPick} locked={false} />);
    const prev = () => screen.getByRole('button', { name: 'Previous task' }) as HTMLButtonElement;
    const next = () => screen.getByRole('button', { name: 'Next task' }) as HTMLButtonElement;
    expect([prev().disabled, next().disabled]).toEqual([true, false]);
    fireEvent.click(next());
    expect(onPick).toHaveBeenLastCalledWith('lunch');
    rerender(<TitlePicker noun="task" value="snack" options={options} onPick={onPick} locked={false} />);
    expect([prev().disabled, next().disabled]).toEqual([false, true]);
    fireEvent.click(prev());
    expect(onPick).toHaveBeenLastCalledWith('lunch');
    rerender(<TitlePicker noun="task" value="lunch" options={options} onPick={onPick} locked />);
    expect([prev().disabled, next().disabled]).toEqual([true, true]);
  });
});
