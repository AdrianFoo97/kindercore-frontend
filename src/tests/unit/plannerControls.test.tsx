import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import DayFilter from '../../pages/planner/DayFilter.js';
import { MemoryRouter } from 'react-router-dom';
import { HeaderMenu, MenuItem } from '../../pages/planner/HeaderMenu.js';
import PlannerHeader from '../../pages/planner/PlannerHeader.js';
import BranchPicker from '../../pages/branches/BranchPicker.js';
import type { BranchOption } from '../../pages/branches/useBranch.js';
import FormModal from '../../components/common/FormModal.js';
import EditTaskModal from '../../pages/planner/EditTaskModal.js';
import TimetableTitle from '../../pages/planner/TimetableTitle.js';
import { taskForm } from '../../pages/planner/taskRules.js';
import ResourceBar from '../../pages/planner/ResourceBar.js';
import WeekTimeline from '../../pages/planner/WeekTimeline.js';
import type { ScheduleBlock, Teacher } from '../../types/index.js';

// Operations Planner → the controls on screen: the day filter, menu items,
// the pop-up frame (FormModal) with its Delete and custom header, the task
// editor's Delete, the timetable's name, and the header's menus, branch picker and views.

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

describe('Planner — a click in a header menu stays in the menu', () => {
  // The Planner page's own click clears the block selection, so a menu click that reached it undid Edit → Select all shown at once.
  it('opening a menu, picking an item and clicking away never reach the page behind — so the item’s effect isn’t undone', () => {
    const pageClick = vi.fn(), selectAll = vi.fn();
    render(<div onClick={pageClick}>
      <HeaderMenu label="Edit">{close => <MenuItem label="Select all shown" onClick={() => { close(); selectAll(); }} />}</HeaderMenu>
    </div>);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Select all shown' }));
    expect(selectAll).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull(); // the item closed the menu
    // Open it again and click away (the see-through layer behind the menu): it closes, still without reaching the page
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const layer = screen.getByRole('menu', { name: 'Edit' }).previousElementSibling as HTMLElement;
    fireEvent.click(layer);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(pageClick).not.toHaveBeenCalled();
  });

  it('in the real header, Edit → Select all shown selects every block and the page doesn’t clear the selection straight after', () => {
    const clearSelection = vi.fn(), selectAll = vi.fn();
    plannerHeader({ onSelectAll: selectAll }, clearSelection);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^Select all shown/ }));
    expect(selectAll).toHaveBeenCalledTimes(1);
    expect(clearSelection).not.toHaveBeenCalled();
  });
});

describe('Planner — the branch picker', () => {
  const branches = [
    { id: 'a', name: 'Skudai' }, { id: 'b', name: 'Taman Universiti Jaya' },
  ] as BranchOption[];

  it('shows the chosen branch’s name — not the longest one — and picking another hands over its id', () => {
    const onChange = vi.fn();
    const { container } = render(<BranchPicker branches={branches} value="a" onChange={onChange} />);
    const label = container.querySelector('label')!;
    const select = screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement;
    // What's shown is the name text beside the (invisible) select — not the select's own options
    expect(label.textContent!.replace(select.textContent!, '')).toBe('Skudai');
    expect(select.value).toBe('a');
    expect([...select.options].map(o => o.textContent)).toEqual(['Skudai', 'Taman Universiti Jaya']);
    fireEvent.change(select, { target: { value: 'b' } });
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('with no branch chosen yet shows the first one’s name', () => {
    const { container } = render(<BranchPicker branches={branches} value={null} onChange={() => {}} />);
    const shown = [...container.querySelectorAll('label > span')].map(s => s.textContent);
    expect(shown).toEqual(['Skudai']);
  });

  it('shows nothing when there is only one branch (nothing to choose)', () => {
    const { container } = render(<BranchPicker branches={[branches[0]]} value="a" onChange={() => {}} />);
    expect(container.innerHTML).toBe('');
    expect(screen.queryByRole('combobox', { name: 'Branch' })).toBeNull();
  });

  it('is a framed pill normally and a quiet one (no border until hover) in a title row — the select never draws a box of its own', () => {
    const { container, unmount } = render(<BranchPicker branches={branches} value="a" onChange={() => {}} />);
    expect(container.querySelector('label')!.className).toBe('frame');
    expect(screen.getByRole('combobox', { name: 'Branch' }).className).toBe('in-frame');
    unmount();
    const quiet = render(<BranchPicker branches={branches} value="a" onChange={() => {}} quiet />);
    expect(quiet.container.querySelector('label')!.className).toBe('frame frame-quiet');
  });
});

describe('Planner — the header’s title row and views', () => {
  it('names the views “By class”, “By teacher” and “By task” (words only) as one-of choices, marks the one showing, and switches on a tap', () => {
    const onView = vi.fn();
    plannerHeader({ view: 'teacher', onView });
    const group = screen.getByRole('radiogroup', { name: 'View' });
    const views = within(group).getAllByRole('radio');
    expect(views.map(t => t.textContent)).toEqual(['By class', 'By teacher', 'By task']);
    expect(views.map(t => t.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
    expect(views.every(t => t.querySelector('svg') === null)).toBe(true);
    expect(screen.queryByRole('tab')).toBeNull(); // not tabs: the week stays the same page, only its rows change
    fireEvent.click(screen.getByRole('radio', { name: 'By task' }));
    expect(onView).toHaveBeenCalledWith('task');
  });

  it('puts the branch (quiet) after the status and before the save state, so “Saving…” never pushes the branch along', () => {
    plannerHeader({ saveState: 'saving', branches: [{ id: 'a', name: 'Skudai' }, { id: 'b', name: 'Kulai' }] as BranchOption[], branchId: 'b' });
    const branch = screen.getByRole('combobox', { name: 'Branch' }).closest('label')!;
    expect(branch.className).toBe('frame frame-quiet');
    expect([...branch.querySelectorAll(':scope > span')].map(s => s.textContent)).toEqual(['Kulai']);
    const draft = screen.getByText('Draft');
    const saving = screen.getByRole('status');
    expect(saving.textContent).toContain('Saving…');
    expect(draft.compareDocumentPosition(branch) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(branch.compareDocumentPosition(saving) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the timetable’s name as plain text until clicked (no box at rest)', () => {
    plannerHeader({ timetableName: 'Term 1' });
    const box = screen.getByRole('textbox', { name: 'Timetable name' }) as HTMLInputElement;
    expect(box.value).toBe('Term 1');
    expect(box.classList.contains('bare-input')).toBe(true);
  });
});

/** The Planner's header with harmless defaults, inside a page whose own click (clearing the selection) is `pageClick`. */
function plannerHeader(over: Partial<React.ComponentProps<typeof PlannerHeader>> = {}, pageClick: () => void = () => {}) {
  const noop = () => {};
  const props: React.ComponentProps<typeof PlannerHeader> = {
    branches: [], branchId: null, onBranch: noop, timetableName: 'Term 1', timetableStatus: 'draft', draftLimit: null,
    saveState: 'idle', onRetrySave: noop, branchUnpublished: false, incomplete: 0, onNextIncomplete: noop,
    view: 'classroom', onView: noop, filters: [], shown: [], onFilter: noop,
    showUnassigned: false, onShowUnassigned: noop, unassignedLabel: 'Show blocks without a teacher',
    canUndo: false, canRedo: false, onUndo: noop, onRedo: noop, autoPlanning: false, onAutoPlan: noop,
    onNew: noop, onClear: noop, onSave: noop, onSaveAs: noop, saving: false, onRename: noop, onRenameTo: noop,
    onSelectAll: noop, onDetails: noop, onStaffToPlan: noop, onTasks: noop, onNewTask: noop, taskCount: 1, detailCounts: { class: 1, subject: 1, teacher: 1 },
    onPublish: noop, canPublish: false, isPublished: false, saved: [], onLoad: noop, onDeleteSaved: noop, hasBlocks: true, onExport: noop,
    ...over,
  };
  return render(<MemoryRouter><div onClick={pageClick}><PlannerHeader {...props} /></div></MemoryRouter>);
}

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
  const DUTY = { id: 'duty', name: 'Duty', color: '#f97316', newTasksUseWorkTime: true, sortOrder: 0, taskCount: 0 };
  it('offers Delete only on a saved task, and hands it to the planner to confirm — nothing is deleted by the editor itself', () => {
    const onDelete = vi.fn(), onSave = vi.fn(async () => {});
    const { unmount } = render(<EditTaskModal task={{ id: 't1', ...taskForm(null, DUTY), name: 'Lunch' }} categories={[DUTY]} canManageCategories={false} onClose={() => {}} onSave={onSave} onDelete={onDelete} />);
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    unmount();
    render(<EditTaskModal task={taskForm(null, DUTY)} categories={[DUTY]} canManageCategories={false} onClose={() => {}} onSave={onSave} />);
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
    onDragStart={() => {}} onDragEnd={() => {}} onNewTask={() => {}} onEditPlaceholder={() => {}} onNewPlaceholder={() => {}} onOpenSettings={() => {}} onOpenStaffToPlan={() => {}} />);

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

describe('Planner — a teacher without working hours (FB-124; BR-PLAN-96 to 99)', () => {
  // Ben's record the reader may change; Cal is on the list by name only (canEditRecord false); Stand-in is a placeholder.
  const ben = { id: 'ben', name: 'Ben', color: '#0ea5e9', isActive: true, workStartMinute: null, workEndMinute: null, workDays: null, canEditRecord: true } as unknown as Teacher;
  const cal = { id: 'cal', name: 'Cal', color: '#22c55e', isActive: true, workStartMinute: null, workEndMinute: null, workDays: null, canEditRecord: false } as unknown as Teacher;
  const stand = { id: 'ph1', name: 'Stand-in', color: '#94a3b8', isActive: true, isPlaceholder: true, workStartMinute: null, workEndMinute: null } as unknown as Teacher;
  const editPlaceholder = vi.fn();
  const bar = (onOpenStaffRecord?: (id: string) => void) => render(<ResourceBar teachers={[ben, cal, stand]} subjects={[]} classrooms={[]} tasks={[]} everyBlock={[]} branchBlocks={[]}
    onDragStart={() => {}} onDragEnd={() => {}} onNewTask={() => {}} onEditPlaceholder={editPlaceholder} onNewPlaceholder={() => {}} onOpenSettings={() => {}}
    onOpenStaffToPlan={() => {}} onOpenStaffRecord={onOpenStaffRecord} />);
  const chipOf = (name: string) => screen.getByText(name).closest('[draggable]')!;

  it('“Set working hours” opens the staff record only on someone whose record the reader may change — a placeholder’s opens its own details', () => {
    editPlaceholder.mockClear();
    const open = vi.fn();
    bar(open);
    const benButton = screen.getByRole('button', { name: 'Set Ben\'s working hours' });
    expect(benButton.title).toBe('No working hours yet — set them on their staff record');
    fireEvent.click(benButton);
    expect(open).toHaveBeenCalledWith('ben');
    expect(open).toHaveBeenCalledTimes(1);
    // Cal's record is HR's to change: plain words, no way in.
    expect(screen.queryByRole('button', { name: 'Set Cal\'s working hours' })).toBeNull();
    expect(chipOf('Cal').textContent).toContain('No working hours — ask HR');
    // The placeholder's hours are the Planner's own, in its pop-up.
    const standButton = screen.getByRole('button', { name: 'Set Stand-in\'s working hours' });
    expect(standButton.title).toBe('No working hours yet — set them in its details');
    fireEvent.click(standButton);
    expect(editPlaceholder).toHaveBeenCalledWith('ph1');
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('without a way to open staff records, every real teacher’s chip says “No working hours — ask HR” as plain text', () => {
    bar();
    expect(screen.queryByRole('button', { name: /Set (Ben|Cal)'s working hours/ })).toBeNull();
    expect(screen.getAllByText('No working hours — ask HR')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Set Stand-in\'s working hours' })).toBeTruthy();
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

describe('Planner — staff who aren’t planned, in the header and the side bar (BR-PLAN-62, 63, 71; ADR 0039)', () => {
  it('the red “break a rule” chip goes to the next such block and never reaches the page behind — nor does the “needs a subject or teacher” chip', () => {
    const pageClick = vi.fn(), next = vi.fn(), nextIncomplete = vi.fn();
    plannerHeader({ broken: 2, onNextBroken: next, incomplete: 1, onNextIncomplete: nextIncomplete }, pageClick);
    fireEvent.click(screen.getByRole('button', { name: /2 break a rule/ }));
    fireEvent.click(screen.getByRole('button', { name: /1 needs a subject or teacher/ }));
    expect([next.mock.calls.length, nextIncomplete.mock.calls.length, pageClick.mock.calls.length]).toEqual([1, 1, 0]);
  });

  it('says “1 breaks a rule” for one, and shows no chip when none', () => {
    const { unmount } = plannerHeader({ broken: 1 });
    expect(screen.getByRole('button', { name: /1 breaks a rule/ })).toBeTruthy();
    unmount();
    plannerHeader({ broken: 0 });
    expect(screen.queryByRole('button', { name: /a rule/ })).toBeNull();
  });

  it('while blocks are on them, Publish stays reachable but off, and says why — a tap publishes nothing', () => {
    const publish = vi.fn();
    const why = '3 blocks are on Lea, who has left — give them to another teacher to publish';
    plannerHeader({ canPublish: true, publishBlocked: why, broken: 3, onPublish: publish });
    const button = screen.getByRole('button', { name: 'Publish' });
    expect([button.getAttribute('aria-disabled'), button.title, (button as HTMLButtonElement).disabled]).toEqual(['true', why, false]);
    expect(document.getElementById(button.getAttribute('aria-describedby')!)!.textContent).toBe(why);
    fireEvent.click(button);
    expect(publish).not.toHaveBeenCalled();
  });

  it('with nothing blocking, Publish is on and publishes', () => {
    const publish = vi.fn();
    plannerHeader({ canPublish: true, publishBlocked: null, onPublish: publish });
    const button = screen.getByRole('button', { name: 'Publish' });
    expect([button.getAttribute('aria-disabled'), button.getAttribute('aria-describedby')]).toEqual(['false', null]);
    fireEvent.click(button);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('Details → Teachers… off with no staff to plan says why — “Couldn’t load who’s planned” when the list failed', () => {
    const { unmount } = plannerHeader({ detailCounts: { class: 1, subject: 1, teacher: 0 } });
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByRole('menuitem', { name: /Teachers…/ }).title).toBe('No staff to plan at this branch — choose them in Staff to plan…');
    unmount();
    plannerHeader({ detailCounts: { class: 1, subject: 1, teacher: 0 }, staffError: true });
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByRole('menuitem', { name: /Teachers…/ }).title).toBe('Couldn’t load who’s planned');
  });

  it('Details → Staff to plan… sits just before Teachers…, is on even with nobody planned, and opens Staff to plan (AC-PLAN-84)', () => {
    const staffToPlan = vi.fn();
    plannerHeader({ detailCounts: { class: 1, subject: 1, teacher: 0 }, onStaffToPlan: staffToPlan });
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    const labels = screen.getAllByRole('menuitem').map(m => m.textContent);
    expect(labels.slice(0, 4)).toEqual(['Classes…', 'Subjects…', 'Staff to plan…', 'Teachers…']);
    const item = screen.getByRole('menuitem', { name: 'Staff to plan…' });
    expect(item.getAttribute('aria-disabled')).not.toBe('true');
    fireEvent.click(item);
    expect(staffToPlan).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menuitem', { name: 'Staff to plan…' })).toBeNull(); // the menu closed
  });

  const amy = { id: 'amy', name: 'Amy', color: '#7c3aed', isActive: true, workStartMinute: 480, workEndMinute: 1020, workDays: [0] } as unknown as Teacher;
  const ben = { id: 'ben', name: 'Ben', color: '#0ea5e9', isActive: true, workStartMinute: 480, workEndMinute: 1020, workDays: [0] } as unknown as Teacher;
  const sideBar = (over: Partial<React.ComponentProps<typeof ResourceBar>> = {}) => render(<ResourceBar teachers={[]} subjects={[]} classrooms={[]} tasks={[]} everyBlock={[]} branchBlocks={[]}
    onDragStart={() => {}} onDragEnd={() => {}} onNewTask={() => {}} onEditPlaceholder={() => {}} onNewPlaceholder={() => {}} onOpenSettings={() => {}} onOpenStaffToPlan={() => {}} {...over} />);

  it('the side bar says when who’s planned couldn’t load, with Retry — no “no staff” line and no count on the Teachers tab', () => {
    const retry = vi.fn();
    sideBar({ staffError: true, onRetryStaff: retry });
    expect(screen.getByText(/Couldn’t load who’s planned\./)).toBeTruthy();
    expect(screen.queryByText(/No staff to plan here/)).toBeNull();
    expect(screen.getByRole('tab', { name: /Teachers/ }).textContent).toBe('Teachers');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('with nobody to plan, the side bar says so and “Choose who’s planned” opens Staff to plan in the Planner — and says nothing while it’s still loading', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const staffToPlan = vi.fn();
    const { unmount } = sideBar({ onOpenStaffToPlan: staffToPlan });
    expect(screen.getByRole('tab', { name: /Teachers/ }).textContent).toBe('Teachers 0');
    expect(screen.getByText(/No staff to plan here./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose who’s planned' }));
    expect(staffToPlan).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled(); // no new tab any more
    open.mockRestore();
    unmount();
    sideBar({ staffLoading: true });
    expect(screen.queryByText(/No staff to plan here/)).toBeNull();
    expect(screen.queryByText(/Couldn’t load/)).toBeNull();
  });

  it('the side bar has no “Staff to plan” button of its own on any tab — Details → Staff to plan… is the way in', () => {
    sideBar({ teachers: [amy, ben] });
    expect(screen.queryByRole('button', { name: /Staff to plan/ })).toBeNull();
    expect(screen.queryByTitle('Choose who the Planner plans')).toBeNull();
    expect(screen.getByRole('tab', { name: /Teachers/ }).title).toBe('Staff who have left or aren’t planned aren’t listed');
    fireEvent.click(screen.getByRole('tab', { name: /Subjects/ }));
    expect(screen.queryByRole('button', { name: /Staff to plan/ })).toBeNull();
  });

  it('on a phone the tabs sit on the first line and the chips get their own line, with no Staff to plan button', () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 });
    try {
      sideBar({ teachers: [amy] });
      expect(screen.queryByRole('button', { name: /Staff to plan/ })).toBeNull();
      const chips = screen.getByText('Amy').closest('[draggable]')!.parentElement!;
      expect([chips.style.flexBasis, chips.style.order]).toEqual(['100%', '3']);
      expect(chips.parentElement!.style.flexWrap).toBe('wrap');
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
    }
  });

  it('a planned teacher leaving soon gets a quiet “Last day” note on their chip — “today” on the day (Malaysian date)', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-16T17:00:00Z')); // 1 AM, 17 Dec in Malaysia — still the 16th in UTC
    sideBar({ teachers: [amy, ben], lastDays: { amy: '2026-12-31', ben: '2026-12-17' } });
    expect(screen.getByText('Amy').closest('[draggable]')!.textContent).toContain('Last day 31 Dec');
    expect(screen.getByText('Ben').closest('[draggable]')!.textContent).toContain('Last day today');
  });
});
