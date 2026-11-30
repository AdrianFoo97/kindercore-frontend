import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import DayFilter from '../../pages/planner/DayFilter.js';
import { MenuItem } from '../../pages/planner/HeaderMenu.js';
import FormModal from '../../components/common/FormModal.js';
import EditTaskModal from '../../pages/planner/EditTaskModal.js';
import TimetableTitle from '../../pages/planner/TimetableTitle.js';
import { taskForm } from '../../pages/planner/taskRules.js';
import ResourceBar from '../../pages/planner/ResourceBar.js';
import WeekTimeline from '../../pages/planner/WeekTimeline.js';
import type { ScheduleBlock, Teacher } from '../../types/index.js';

// Operations Planner → the controls on screen: the day filter, menu items,
// the pop-up frame (FormModal) with its Delete and custom header, the task
// editor's Delete, and the timetable's name.

const desktopWidth = window.innerWidth;
afterEach(() => { window.innerWidth = desktopWidth; vi.useRealTimers(); });

describe('Planner — the day filter and menus', () => {
  it('lists each day as a tick-box item, ticks the days picked, and stays open while you pick several', () => {
    const onDay = vi.fn();
    render(<DayFilter days={[0, 1]} onDay={onDay} />);
    fireEvent.click(screen.getByRole('button', { name: /Mon, Tue/ }));
    const items = screen.getAllByRole('menuitemcheckbox');
    expect(items.map(i => [i.textContent, i.getAttribute('aria-checked')])).toEqual([
      ['All days', 'false'], ['Monday', 'true'], ['Tuesday', 'true'], ['Wednesday', 'false'], ['Thursday', 'false'], ['Friday', 'false'],
    ]);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Wednesday' }));
    expect(onDay).toHaveBeenLastCalledWith(2);
    expect(screen.getByRole('menu', { name: 'Show days' })).toBeTruthy(); // still open
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'All days' }));
    expect(onDay).toHaveBeenLastCalledWith(null); // clears the filter
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('with no filter, “All days” is the one ticked', () => {
    render(<DayFilter days={[]} onDay={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /All days/ }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'All days' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Monday' }).getAttribute('aria-checked')).toBe('false');
  });

  it('announces a menu item with a tick as a tick-box, a one-of list as a radio choice, and a plain command as a menu item', () => {
    render(<div role="menu">
      <MenuItem label="Undo" onClick={() => {}} />
      <MenuItem label="Show lunch" checked={false} onClick={() => {}} />
      <MenuItem label="Term 1" checked radio onClick={() => {}} />
    </div>);
    expect(screen.getByRole('menuitem', { name: 'Undo' }).hasAttribute('aria-checked')).toBe(false);
    expect(screen.getByRole('menuitemcheckbox', { name: 'Show lunch' }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('menuitemradio', { name: 'Term 1' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('Pop-up frame — Delete and a custom header', () => {
  it('on a computer: a custom header replaces the title (the dialog keeps its name), and Delete runs its own action, not Cancel', () => {
    const onDelete = vi.fn(), onClose = vi.fn();
    render(<FormModal title="Edit task" onClose={onClose} header={<select aria-label="Which task"><option>Lunch</option></select>}
      primary={{ label: 'Save', onClick: () => {} }} destructive={{ label: 'Delete task', onClick: onDelete }}>
      <p>Fields</p>
    </FormModal>);
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Edit task' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Which task' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('without them, shows the title and no Delete', () => {
    render(<FormModal title="New task" onClose={() => {}} primary={{ label: 'Add task', onClick: () => {} }}><p>Fields</p></FormModal>);
    expect(screen.getByRole('heading', { name: 'New task' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull();
  });

  it('on a phone: the sheet keeps its title and puts Delete at the end', () => {
    window.innerWidth = 375;
    const onDelete = vi.fn();
    render(<FormModal title="Edit task" onClose={() => {}} header={<span>Picker</span>} destructive={{ label: 'Delete task', onClick: onDelete }}><p>Fields</p></FormModal>);
    expect(screen.getByRole('heading', { name: 'Edit task' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('on a computer with a Back step and a Delete: Delete alone sits at the far left, then Cancel, Back and the main action', () => {
    const onBack = vi.fn(), onDelete = vi.fn(), onClose = vi.fn();
    render(<FormModal title="Edit" onClose={onClose} primary={{ label: 'Save', onClick: () => {} }}
      secondary={{ label: 'Back', onClick: onBack }} destructive={{ label: 'Delete', onClick: onDelete }}><p>Fields</p></FormModal>);
    const footer = screen.getByRole('button', { name: 'Save' }).parentElement!;
    expect([...footer.querySelectorAll('button')].map(b => b.textContent)).toEqual(['Delete', 'Cancel', 'Back', 'Save']);
    expect(screen.getByRole('button', { name: 'Delete' }).style.marginRight).toBe('auto');
    expect(screen.getByRole('button', { name: 'Back' }).style.marginLeft).not.toBe('auto'); // only one thing pushes the rest right
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect([onBack.mock.calls.length, onDelete.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 0, 0]);
  });
});

describe('Planner — the task editor and the timetable’s name', () => {
  it('offers Delete only on a saved task, and hands it to the planner to confirm — nothing is deleted by the editor itself', () => {
    const onDelete = vi.fn(), onSave = vi.fn(async () => {});
    const { unmount } = render(<EditTaskModal task={{ id: 't1', ...taskForm(), name: 'Lunch' }} onClose={() => {}} onSave={onSave} onDelete={onDelete} />);
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    unmount();
    render(<EditTaskModal task={taskForm()} onClose={() => {}} onSave={onSave} />);
    expect(screen.getByRole('dialog', { name: 'New task' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete task' })).toBeNull();
  });

  it('names the timetable on Enter or clicking away — trimmed; Escape puts the old name back; a blank or unchanged name is never saved', () => {
    const onRename = vi.fn();
    const { rerender } = render(<TimetableTitle name={null} onRename={onRename} />);
    const box = screen.getByRole('textbox', { name: 'Timetable name' }) as HTMLInputElement;
    expect(box.placeholder).toBe('New timetable');
    // A new timetable: naming it is what saves it as a draft
    act(() => box.focus());
    fireEvent.change(box, { target: { value: '  Term 1  ' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onRename).toHaveBeenCalledWith('Term 1');
    rerender(<TimetableTitle name="Term 1" onRename={onRename} />);
    onRename.mockClear();
    // Escape: back to the old name, nothing saved
    act(() => box.focus());
    fireEvent.change(box, { target: { value: 'Oops' } });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box.value).toBe('Term 1');
    // Blank, or the same name: nothing saved
    act(() => box.focus());
    fireEvent.change(box, { target: { value: '   ' } });
    act(() => box.blur());
    expect(box.value).toBe('Term 1');
    act(() => box.focus());
    act(() => box.blur());
    expect(onRename).not.toHaveBeenCalled();
    // Clicking away saves a new name
    act(() => box.focus());
    fireEvent.change(box, { target: { value: 'Term 2' } });
    act(() => box.blur());
    expect(onRename).toHaveBeenCalledWith('Term 2');
  });
});

describe('Planner — a teacher’s time left', () => {
  const amy = { id: 'amy', name: 'Amy', color: '#7c3aed', isActive: true, workStartMinute: 480, workEndMinute: 1020, lunchBreakMinutes: 60, workDays: [0, 1] } as unknown as Teacher; // 8h a day, Mon + Tue
  const lesson = { id: 'b1', dayOfWeek: 0, startMinute: 540, durationMinutes: 120, teacherId: 'amy', subjectId: 'math', classroomId: 'n1', taskId: null } as unknown as ScheduleBlock; // 2h on Monday
  const bar = () => render(<ResourceBar teachers={[amy]} subjects={[]} classrooms={[]} tasks={[]} everyBlock={[lesson]} branchBlocks={[lesson]}
    onDragStart={() => {}} onDragEnd={() => {}} onEditTask={() => {}} onNewTask={() => {}} onEditPlaceholder={() => {}} onNewPlaceholder={() => {}} onOpenSettings={() => {}} />);

  it('shows each working day and a “Whole week” total after resting on the teacher for a second', () => {
    vi.useFakeTimers();
    bar();
    const chip = screen.getByText('Amy').closest('[draggable]')!;
    expect(chip.textContent).toContain('14h left');
    fireEvent.mouseEnter(chip);
    act(() => { vi.advanceTimersByTime(900); });
    expect(screen.queryByRole('tooltip')).toBeNull(); // passing over doesn’t pop it up
    act(() => { vi.advanceTimersByTime(100); });
    const rows = [...screen.getByRole('tooltip').children].map(c => c.textContent).filter(Boolean);
    expect(rows).toEqual(['Monday', '6h of 8h', 'Tuesday', '8h of 8h', 'Whole week', '14h of 16h']);
    fireEvent.mouseLeave(chip);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('never pops the breakdown up when the pointer leaves before the second is up', () => {
    vi.useFakeTimers();
    bar();
    const chip = screen.getByText('Amy').closest('[draggable]')!;
    fireEvent.mouseEnter(chip);
    act(() => { vi.advanceTimersByTime(500); });
    fireEvent.mouseLeave(chip);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});

describe('Planner — a teacher without working hours', () => {
  const ben = { id: 'ben', name: 'Ben', color: '#0ea5e9', isActive: true, workStartMinute: null, workEndMinute: null, workDays: null } as unknown as Teacher;
  const stand = { id: 'ph1', name: 'Stand-in', color: '#94a3b8', isActive: true, isPlaceholder: true, workStartMinute: null, workEndMinute: null } as unknown as Teacher;
  const bar = (onOpenStaffRecord?: (id: string) => void) => render(<ResourceBar teachers={[ben, stand]} subjects={[]} classrooms={[]} tasks={[]} everyBlock={[]} branchBlocks={[]}
    onDragStart={() => {}} onDragEnd={() => {}} onEditTask={() => {}} onNewTask={() => {}} onEditPlaceholder={() => {}} onNewPlaceholder={() => {}} onOpenSettings={() => {}}
    onOpenStaffRecord={onOpenStaffRecord} />);

  it('“Set working hours” opens that teacher’s staff record for someone who may open it — never on a placeholder', () => {
    const open = vi.fn();
    bar(open);
    expect(screen.getByRole('button', { name: 'Set Ben\'s working hours' }).title).toBe('No working hours yet — set them on their Edit teacher page');
    fireEvent.click(screen.getByRole('button', { name: 'Set Ben\'s working hours' }));
    expect(open).toHaveBeenCalledWith('ben');
    expect(open).toHaveBeenCalledTimes(1);
    // The placeholder (set up in its own pop-up) says so, but isn't a button
    expect(screen.queryByRole('button', { name: 'Set Stand-in\'s working hours' })).toBeNull();
    expect(screen.getAllByText('Set working hours')).toHaveLength(2);
  });

  it('without access to staff records, “Set working hours” is plain text that says to ask HR', () => {
    bar();
    expect(screen.queryByRole('button', { name: /working hours/ })).toBeNull();
    expect(screen.getAllByText('Set working hours').map(e => e.title)).toEqual(['No working hours yet — ask HR to set them', 'No working hours yet — ask HR to set them']);
  });
});

describe('Planner — an empty week', () => {
  // jsdom has no ResizeObserver and no canvas (the week measures itself and its name column).
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  const week =(empty?: { title: string; body?: string; action?: React.ReactNode }) => render(
    <WeekTimeline view="classroom" lanes={[]} blocks={[]} everyBlock={[]} branchId="a" teachers={[]} subjects={[]} tasks={[]} classrooms={[]}
      dragging={null} selectedIds={[]} onDrop={() => {}} onRefused={() => {}} onBlockDragStart={() => {}} onDragEnd={() => {}}
      onSelectBlock={() => {}} onSelectMany={() => {}} onBlockMenu={() => {}} empty={empty} />,
  );

  it('with no rows, says once what the planner chose to say — with its action — instead of an empty grid per day', () => {
    const clear = vi.fn();
    week({ title: 'Nothing matches these filters.', action: <button type="button" onClick={clear}>Clear filters</button> });
    const box = screen.getByRole('status');
    expect(box.textContent).toContain('Nothing matches these filters.');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(clear).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('status')).toHaveLength(1); // once, not once per day
  });

  it('shows the title and the explanation; without one it just says there’s nothing yet', () => {
    const { unmount } = week({ title: 'No classes at this branch yet.', body: 'Add them in Settings, then plan their week.' });
    expect(screen.getByRole('status').textContent).toBe('No classes at this branch yet.Add them in Settings, then plan their week.');
    unmount();
    week();
    expect(screen.getByRole('status').textContent).toBe('Nothing to show yet.');
  });
});
