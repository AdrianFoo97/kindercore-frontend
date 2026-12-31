import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';
import type { MyTimetable, MyTimetableBlock, WorkHours } from '../../api/staffTimetable.js';
import type { PersonalTask, PersonalTaskFields, PersonalTasks } from '../../api/personalTasks.js';
import { ApiError } from '../../api/client.js';
import { ToastProvider } from '../../components/common/Toast.js';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';

// Staff app → Timetable → personal tasks, weekday version (personal-tasks.md; UI-CONVENTIONS §5 "Your own blocks on the
// grid"): Add only on your own Mine (a pill on desktop, the round button on a phone, and on an empty working day); the
// sheet says who can see your tasks, keeps what was typed, says why Save is off, names clashes and saves anyway; your
// tasks sit beside school blocks in their own look; a manager reads a team member's tasks read-only; a 403 on the tasks
// means none, any other failure says so with Retry. The page, sheet and grid run for real; the timetable and the
// personal-task requests are faked by a small in-memory "server" (`store`). Days are 0 = Monday … 4 = Friday.

const api = vi.hoisted(() => ({
  fetchStaffTimetable: vi.fn<(id: string) => Promise<MyTimetable>>(),
  fetchTimetableTeam: vi.fn<(id: string) => Promise<{ id: string; name: string }[]>>(),
  fetchPersonalTasks: vi.fn<(id: string) => Promise<PersonalTasks>>(),
  addPersonalTask: vi.fn<(id: string, f: PersonalTaskFields) => Promise<void>>(),
  changePersonalTask: vi.fn<(id: string, taskId: string, f: PersonalTaskFields) => Promise<void>>(),
  deletePersonalTask: vi.fn<(id: string, taskId: string) => Promise<void>>(),
  mobile: false,
}));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: (id: string) => api.fetchStaffTimetable(id),
  fetchMyShadowing: async () => ({ people: [], shadowedBy: [] }),
  fetchTimetableTeam: (id: string) => api.fetchTimetableTeam(id),
  fetchTimetableClasses: async () => [{ id: 'c-n1', name: 'N1', branchName: 'Bukit Indah' }],
  fetchClassTimetable: async () => ({
    className: 'N1', branchName: 'Bukit Indah', openMinute: 480, closeMinute: 1080, workHours: { startMinute: 480, endMinute: 1080, days: [] },
    blocks: [{ dayOfWeek: 2, startMinute: 570, durationMinutes: 60, subject: 'Science', color: '#3b82f6', teachers: ['Tina'] }],
  }),
}));
vi.mock('../../api/personalTasks.js', async orig => ({
  ...(await orig<typeof import('../../api/personalTasks.js')>()),
  fetchPersonalTasks: (id: string) => api.fetchPersonalTasks(id),
  addPersonalTask: (id: string, f: PersonalTaskFields) => api.addPersonalTask(id, f),
  changePersonalTask: (id: string, taskId: string, f: PersonalTaskFields) => api.changePersonalTask(id, taskId, f),
  deletePersonalTask: (id: string, taskId: string) => api.deletePersonalTask(id, taskId),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: api.mobile, isTablet: false, width: api.mobile ? 390 : 1280 }) }));
const { default: TeacherTimetablePage } = await import('../../pages/timetable/TeacherTimetablePage.js');
// Heavy first pages: 5 s ran out with the other related files running (2026-12-27); each passes in ~1–3 s alone.
vi.setConfig({ testTimeout: 15_000 });
// jsdom has no scrollIntoView (every browser does); today's grid opens at now with it (checked in staffTimetableFocus).
Element.prototype.scrollIntoView = function () { /* nothing to scroll in jsdom */ };

const at = (h: number, m = 0) => h * 60 + m;
const NINE_TO_FIVE: WorkHours = { startMinute: at(8), endMinute: at(17), days: [] };
const MON_TO_THU: WorkHours = { ...NINE_TO_FIVE, days: [0, 1, 2, 3] };
const block = (over: Partial<MyTimetableBlock>): MyTimetableBlock => ({
  dayOfWeek: 2, startMinute: at(9, 30), durationMinutes: 60, kind: 'lesson', title: 'Science', color: '#22c55e', icon: null, classId: 'c-n1', className: 'N1', branchName: 'Bukit Indah', ...over,
});
const SCIENCE = block({});
const LUNCH = block({ startMinute: at(12, 30), durationMinutes: 30, kind: 'task', title: 'Lunch Break', classId: null, className: null, icon: 'utensils' });
const timetable = (blocks: MyTimetableBlock[], workHours = NINE_TO_FIVE, published = true): MyTimetable => ({
  teacherName: 'Tina', blocks, workHours,
  branches: published ? [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: at(8), closeMinute: at(18) }] : [],
});
const task = (over: Partial<PersonalTask> = {}): PersonalTask => ({ id: 'pt-1', title: 'Mark workbooks', dayOfWeek: 2, startMinute: at(14), durationMinutes: 60, ...over });

/** The fake server: each person's tasks, and whether someone above them can see them. */
let store: Record<string, PersonalTask[]> = {};
let managersCanSee = true;
let nextId = 0;

const show = (address = '/teachers/t-tina/timetable?day=2') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ToastProvider>
      <DeleteDialogProvider>
        <MemoryRouter initialEntries={[address]}>
          <Routes><Route path="/teachers/:id/timetable" element={<TeacherTimetablePage />} /></Routes>
        </MemoryRouter>
      </DeleteDialogProvider>
    </ToastProvider>
  </QueryClientProvider>,
);

const srOnly = (el: Element) => (el as HTMLElement).style.position === 'absolute' && (el as HTMLElement).style.width === '1px';
/** What screen readers hear on a block, beyond what's shown. */
const heard = (li: Element) => [...li.querySelectorAll('span')].filter(srOnly).map(s => s.textContent).join('');
/** What's on screen: the text without the parts only screen readers hear. */
const visibleText = (el: Element) => { const c = el.cloneNode(true) as HTMLElement; c.querySelectorAll('span').forEach(x => { if (srOnly(x)) x.remove(); }); return c.textContent ?? ''; };
/** The grid block showing this title (by what's on screen — another block's "clashes with …" doesn't count). Throws until it's there. */
const blockNamed = (title: string) => {
  const li = screen.queryAllByRole('listitem').find(x => visibleText(x).includes(title));
  if (!li) throw new Error(`No block “${title}” on the grid`);
  return li;
};
const sheet = (name = 'New task') => screen.getByRole('dialog', { name });
const saveButton = (s: HTMLElement, label = 'Add task') => within(s).getByRole('button', { name: label }) as HTMLButtonElement;
/** Fill the sheet's fields as a person would (the end is set last, so it never follows the start). */
function fill(s: HTMLElement, f: { title?: string; day?: string; start?: string; end?: string }) {
  if (f.title !== undefined) fireEvent.change(within(s).getByLabelText('Title'), { target: { value: f.title } });
  if (f.day) fireEvent.click(within(s).getByRole('radio', { name: f.day }));
  if (f.start) fireEvent.change(within(s).getByLabelText('Starts'), { target: { value: f.start } });
  if (f.end) fireEvent.change(within(s).getByLabelText('Ends'), { target: { value: f.end } });
}
const openAdd = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Add task' }));
  return screen.findByRole('dialog', { name: 'New task' });
};

/** A press that starts and ends on the dimmed background around a pop-up. */
const tapOutside = (dialog: HTMLElement) => {
  const backdrop = dialog.parentElement as HTMLElement;
  fireEvent.pointerDown(backdrop);
  fireEvent.click(backdrop);
};
/**
 * Half-written tasks are kept in memory until a reload (ADR 0091): forget them between tests, as a reload would. By a
 * variable path so this file still runs before the store exists.
 */
async function forgetDrafts() {
  const where = '../../utils/formDrafts.js';
  const store = await import(/* @vite-ignore */ where).catch(() => null) as null | {
    draftKey: (k: { userId: string; staffId: string; form: string; recordId: string }) => string; dropDraft: (key: string) => void;
    forgetAllDrafts?: () => void;
  };
  if (!store) return;
  if (store.forgetAllDrafts) { store.forgetAllDrafts(); return; }
  const records = ['pt-1', 'new'];
  for (let day = 0; day < 5; day++) for (let minute = 0; minute < 24 * 60; minute += 15) records.push(`new:${day}:${minute}`);
  for (const recordId of records) store.dropDraft(store.draftKey({ userId: 'u-tina', staffId: 't-tina', form: 'personal-task', recordId }));
}

beforeEach(async () => {
  await forgetDrafts();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T07:00:00')); // a Wednesday, before the grid's hours
  localStorage.setItem('user', JSON.stringify({ id: 'u-tina', teacherId: 't-tina', name: 'Tina', email: 't@x', role: 'USER' }));
  api.mobile = false;
  store = { 't-tina': [], 't-ben': [] };
  managersCanSee = true;
  nextId = 0;
  api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE, LUNCH]));
  api.fetchTimetableTeam.mockResolvedValue([]);
  api.fetchPersonalTasks.mockImplementation(async id => ({ managersCanSee, tasks: [...(store[id] ?? [])] }));
  api.addPersonalTask.mockImplementation(async (id, f) => { store[id].push({ id: `new-${++nextId}`, ...f }); });
  api.changePersonalTask.mockImplementation(async (id, taskId, f) => { store[id] = store[id].map(t => (t.id === taskId ? { id: taskId, ...f } : t)); });
  api.deletePersonalTask.mockImplementation(async (id, taskId) => { store[id] = store[id].filter(t => t.id !== taskId); });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.removeItem('user');
  localStorage.removeItem('kc-timetable-mode'); // the phone's Schedule / Planner choice
  for (const f of [api.fetchStaffTimetable, api.fetchTimetableTeam, api.fetchPersonalTasks, api.addPersonalTask, api.changePersonalTask, api.deletePersonalTask]) f.mockReset();
});

describe('Personal tasks — where Add is (BR-PTASK-4, 21)', () => {
  it('shows “Add task” on your own Mine — not in By class, My team, or on someone else’s timetable', async () => {
    api.fetchTimetableTeam.mockResolvedValue([{ id: 't-ben', name: 'Ben' }]);
    const own = show();
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add task' })).toHaveLength(1);
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose timetable' }), { target: { value: 'class' } });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull());
    // A team member is an option of the one dropdown, under “My team” (no second “Team member” box).
    const whose = screen.getByRole('combobox', { name: 'Whose timetable' }) as HTMLSelectElement;
    await waitFor(() => expect(whose.querySelector('option[value="team:t-ben"]')).not.toBeNull());
    fireEvent.change(whose, { target: { value: 'team:t-ben' } });
    await waitFor(() => expect(whose.value).toBe('team:t-ben'));
    expect(screen.queryByRole('combobox', { name: 'Team member' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull();
    own.unmount();
    // Ben's timetable, opened by Tina (signed in): never hers to add to.
    show('/teachers/t-ben/timetable?day=2');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull();
  });

  it('on a phone, Add is in the Planner — beside the weekday, and on an empty day even one they don’t work — and never in the Schedule', async () => {
    api.mobile = true;
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], MON_TO_THU));
    // The Schedule only shows what's on (user, 2026-12-28); the Planner is where a task is added (BR-PTASK-21).
    const friday = show('/teachers/t-tina/timetable?day=4');
    expect(await screen.findByText('You don’t work on Fridays.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add task/ })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Planner' }));
    const add = await screen.findByRole('button', { name: 'Add task' });
    expect(add.style.position).not.toBe('fixed'); // no floating “+” any more
    friday.unmount();

    show('/teachers/t-tina/timetable?day=2'); // Wednesday, the Planner remembered
    const card = await screen.findByRole('region', { name: 'Wednesday' });
    expect(within(card).getByRole('button', { name: 'Add task' })).toBeTruthy();
  });

  it('keeps plain Monday–Friday day tabs — no dates, no week to step through (AC-PTASK-29)', async () => {
    show();
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    expect(screen.queryByRole('button', { name: /week/i })).toBeNull();
  });
});

describe('Personal tasks — adding one (AC-PTASK-1, 2, 25)', () => {
  it('adds “Prepare art materials” on Wednesday 2–3 PM: it shows on Wednesday in its own look, “Your task”, and on no other day — no date asked', async () => {
    show();
    const s = await openAdd();
    expect(s.querySelector('input[type="date"]')).toBeNull();
    expect(within(s).getByRole('radio', { name: 'Wed' }).getAttribute('aria-checked')).toBe('true'); // the day shown
    fill(s, { title: 'Prepare art materials', start: '14:00', end: '15:00' });
    fireEvent.click(saveButton(s));
    await waitFor(() => expect(api.addPersonalTask).toHaveBeenCalledWith('t-tina', { title: 'Prepare art materials', dayOfWeek: 2, startMinute: at(14), durationMinutes: 60 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const mine = await waitFor(() => blockNamed('Prepare art materials'));
    expect(heard(mine)).toContain('Your task, ');
    expect(mine.style.background).not.toContain('repeating-linear-gradient'); // never a school task's stripes
    expect(mine.style.borderLeft).toContain('4px solid');
    expect(blockNamed('Science').style.background).not.toBe(mine.style.background); // never a lesson's wash
    fireEvent.click(screen.getByRole('tab', { name: 'Thursday' }));
    await waitFor(() => expect(screen.queryByText('Prepare art materials')).toBeNull());
  });

  it('keeps a half-written new task when tapped outside or Escape is pressed — one per day, so Thursday’s opens empty — and Cancel asks “Discard what you typed?” only when something was typed (AC-DRAFT-5; ADR 0091)', async () => {
    show();
    const title = (s: HTMLElement) => (within(s).getByLabelText('Title') as HTMLInputElement).value;
    let s = await openAdd();
    fill(s, { title: 'Prepare art materials' });
    tapOutside(s);
    await waitFor(() => expect(screen.queryByRole('dialog'), 'a tap outside closes it').toBeNull());
    expect(screen.queryByRole('alertdialog'), 'tapping outside never asks').toBeNull();
    s = await openAdd();
    expect(title(s), 'tapped outside: kept').toBe('Prepare art materials');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.addPersonalTask).not.toHaveBeenCalled();
    // Another day: its own, empty — and Cancel with nothing typed closes at once. Thursday has no lessons, so its empty
    // day offers Add too: use the title row's, the same one pressed on Wednesday.
    fireEvent.click(screen.getByRole('tab', { name: 'Thursday' }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add task' }))[0]);
    s = await screen.findByRole('dialog', { name: 'New task' });
    expect(title(s), 'Thursday: its own, empty').toBe('');
    fireEvent.click(within(s).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alertdialog'), 'nothing typed: no question').toBeNull();
    // Back on Wednesday: still kept. Cancel asks; Keep editing keeps it; Discard throws it away.
    fireEvent.click(screen.getByRole('tab', { name: 'Wednesday, today' })); // the fake date is a Wednesday
    s = await openAdd();
    expect(title(s), 'Wednesday: still kept').toBe('Prepare art materials');
    fireEvent.click(within(s).getByRole('button', { name: 'Cancel' }));
    let ask = await screen.findByRole('alertdialog', { name: 'Discard what you typed?' });
    expect(ask.textContent).toContain('This can’t be undone.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(title(sheet()), 'Keep editing: as it was').toBe('Prepare art materials');
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Cancel' }));
    ask = await screen.findByRole('alertdialog', { name: 'Discard what you typed?' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    s = await openAdd();
    expect(title(s), 'discarded: empty').toBe('');
    expect(api.addPersonalTask).not.toHaveBeenCalled();
  });

  it('says who can see the tasks every time — “Your managers can see your tasks.” or “Only you can see your tasks.” — and no longer adds a note about children’s details (AC-PTASK-25; user, 2026-12-30)', async () => {
    const first = show();
    let s = await openAdd();
    expect(within(s).getByText('Your managers can see your tasks.')).toBeTruthy();
    expect(within(s).queryByText(/child’s full name/)).toBeNull();
    first.unmount();
    managersCanSee = false;
    store['t-tina'] = [task()];
    show();
    fireEvent.click(await screen.findByRole('button', { name: /Mark workbooks/ }));
    s = await screen.findByRole('dialog', { name: 'Edit task' });
    expect(within(s).getByText('Only you can see your tasks.')).toBeTruthy();
    expect(within(s).queryByText(/child’s full name/)).toBeNull();
  });

  it('keeps Save off with the reason under the field — a cleared or 81-character title, an end at or before the start — and keeps what was typed', async () => {
    show();
    const s = await openAdd();
    expect(saveButton(s).disabled).toBe(true); // nothing typed yet
    fill(s, { title: 'x' });
    expect(saveButton(s).disabled).toBe(false);
    fill(s, { title: '' });
    expect(within(s).getByText('Add a title.')).toBeTruthy();
    expect(saveButton(s).disabled).toBe(true);
    fill(s, { title: 'x'.repeat(81) });
    expect(within(s).getByText('Keep it to 80 characters — it’s 81.')).toBeTruthy();
    expect(saveButton(s).disabled).toBe(true);
    expect((within(s).getByLabelText('Title') as HTMLInputElement).value).toHaveLength(81); // never cut
    fill(s, { title: 'Mark workbooks', start: '14:00', end: '13:30' });
    expect(within(s).getByText('Ends before it starts.')).toBeTruthy();
    expect((within(s).getByLabelText('Ends') as HTMLInputElement).value).toBe('13:30');
    fill(s, { end: '14:00' });
    expect(within(s).getByText('Ends when it starts.')).toBeTruthy();
    expect(saveButton(s).disabled).toBe(true);
    fireEvent.click(saveButton(s));
    expect(api.addPersonalTask).not.toHaveBeenCalled();
  });

  it('keeps Save off for a 10-minute task with “Make it at least 15 minutes.”, and turns it on at 15 minutes (user, 2026-12-30)', async () => {
    show();
    const s = await openAdd();
    fill(s, { title: 'Mark workbooks', start: '14:00', end: '14:10' });
    expect(within(s).getByText('Make it at least 15 minutes.')).toBeTruthy();
    expect(saveButton(s).disabled).toBe(true);
    expect((within(s).getByLabelText('Ends') as HTMLInputElement).value).toBe('14:10'); // kept as typed
    fill(s, { end: '14:15' });
    expect(within(s).queryByText('Make it at least 15 minutes.')).toBeNull();
    expect(saveButton(s).disabled).toBe(false);
  });

  it('shows the server’s reason when it refuses, keeping the sheet and what was typed', async () => {
    api.addPersonalTask.mockRejectedValue(new ApiError('Outside your working hours (8 AM–5 PM).', 400));
    show();
    const s = await openAdd();
    fill(s, { title: 'Prepare art materials', start: '14:00', end: '15:00' });
    fireEvent.click(saveButton(s));
    expect(await within(s).findByText('Outside your working hours (8 AM–5 PM).')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'New task' })).toBe(s);
    expect((within(s).getByLabelText('Title') as HTMLInputElement).value).toBe('Prepare art materials');
  });
});

describe('Personal tasks — inside working hours, on a working day (AC-PTASK-7, 14, 32)', () => {
  it('with 8 AM–5 PM Monday to Thursday, 4:30–5:30 PM has Save off naming 5 PM, 7:30–8:30 AM naming 8 AM, Friday can’t be picked; 4–5 PM on Thursday saves', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], MON_TO_THU));
    show('/teachers/t-tina/timetable?day=3');
    const s = await openAdd();
    expect(within(s).getByText('Your hours: 8 AM–5 PM.')).toBeTruthy(); // said before they type
    fill(s, { title: 'Call parents', start: '16:30', end: '17:30' });
    expect(within(s).getByText('Ends after your hours (5 PM).')).toBeTruthy();
    expect(saveButton(s).disabled).toBe(true);
    fill(s, { start: '07:30', end: '08:30' });
    expect(within(s).getByText('Starts before your hours (8 AM).')).toBeTruthy();
    expect(saveButton(s).disabled).toBe(true);
    const friday = within(s).getByRole('radio', { name: 'Fri' });
    expect(friday.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(friday);
    expect(friday.getAttribute('aria-checked')).toBe('false');
    expect(within(s).getByText('You don’t work on Fridays.')).toBeTruthy();
    fill(s, { start: '16:00', end: '17:00' });
    expect(saveButton(s).disabled).toBe(false);
    fireEvent.click(saveButton(s));
    await waitFor(() => expect(api.addPersonalTask).toHaveBeenCalledWith('t-tina', { title: 'Call parents', dayOfWeek: 3, startMinute: at(16), durationMinutes: 60 }));
  });

  it('pressing Add on Friday, a day they don’t work, opens with no day chosen, Friday shown but not pickable, “Choose a day.”, and Save off until Thursday is picked (AC-PTASK-32)', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], MON_TO_THU));
    show('/teachers/t-tina/timetable?day=4');
    const s = await openAdd();
    const radios = within(s).getAllByRole('radio');
    expect(radios.map(r => r.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    expect(radios.filter(r => r.getAttribute('aria-checked') === 'true')).toEqual([]);
    expect(within(s).getByRole('radio', { name: 'Fri' }).getAttribute('aria-disabled')).toBe('true');
    expect(within(s).getAllByText('Choose a day.').length).toBeGreaterThan(0);
    fill(s, { title: 'Plan the week' });
    expect(saveButton(s).disabled).toBe(true);
    fill(s, { day: 'Thu' });
    expect(saveButton(s).disabled).toBe(false);
  });

  it('pressing Add on Friday, a day they don’t work, says they don’t work on Fridays while it asks them to choose a day (AC-PTASK-32, BR-PTASK-11 c)', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], MON_TO_THU));
    show('/teachers/t-tina/timetable?day=4');
    const s = await openAdd();
    expect(within(s).getAllByText('Choose a day.').length).toBeGreaterThan(0);
    expect(within(s).getByText('You don’t work on Fridays.')).toBeTruthy();
  });

  it('with 20 tasks on Tuesday, the reason naming Tuesday and “You don’t work on Fridays.” show together (AC-PTASK-14, 32)', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], MON_TO_THU));
    store['t-tina'] = Array.from({ length: 20 }, (_, i) => task({ id: `tue-${i}`, title: `Tue ${i}`, dayOfWeek: 1, startMinute: at(8) + i * 5, durationMinutes: 5 }));
    show('/teachers/t-tina/timetable?day=1');
    expect(await screen.findByText('Tue 0')).toBeTruthy();
    const s = await openAdd();
    fill(s, { title: 'One more', start: '15:00', end: '16:00' });
    expect(within(s).getByText('Tuesday already has 20 tasks, the most for a day.')).toBeTruthy();
    expect(within(s).getByText('You don’t work on Fridays.')).toBeTruthy();
  });

  it('a saved Wednesday task, after HR took Wednesday away, says “You don’t work on Wednesdays any more.” in place of the days-off note — never both (BR-PTASK-27)', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], { ...NINE_TO_FIVE, days: [0, 1, 3] }));
    store['t-tina'] = [task()];
    show('/teachers/t-tina/timetable?day=2');
    fireEvent.click(await screen.findByRole('button', { name: /Mark workbooks/ }));
    const s = await screen.findByRole('dialog', { name: 'Edit task' });
    expect(within(s).getByText('You don’t work on Wednesdays any more.')).toBeTruthy();
    expect(within(s).queryByText('You don’t work on Wednesdays or Fridays.')).toBeNull();
    expect(saveButton(s, 'Save').disabled).toBe(true);
    // Moving it to Thursday, a day they work: the red reason goes and the days-off note comes back.
    fill(s, { day: 'Thu' });
    expect(within(s).queryByText('You don’t work on Wednesdays any more.')).toBeNull();
    expect(within(s).getByText('You don’t work on Wednesdays or Fridays.')).toBeTruthy();
    expect(saveButton(s, 'Save').disabled).toBe(false);
  });

  it('with 20 tasks on Tuesday, a 21st there has Save off naming Tuesday; moving it to Wednesday turns Save on (AC-PTASK-14)', async () => {
    store['t-tina'] = Array.from({ length: 20 }, (_, i) => task({ id: `tue-${i}`, title: `Tue ${i}`, dayOfWeek: 1, startMinute: at(8) + i * 5, durationMinutes: 5 }));
    show('/teachers/t-tina/timetable?day=1');
    expect(await screen.findByText('Tue 0')).toBeTruthy();
    const s = await openAdd();
    fill(s, { title: 'One more', start: '15:00', end: '16:00' });
    expect(within(s).getByText('Tuesday already has 20 tasks, the most for a day.')).toBeTruthy();
    expect(saveButton(s).disabled).toBe(true);
    fill(s, { day: 'Wed' });
    expect(saveButton(s).disabled).toBe(false);
  });
});

describe('Personal tasks — clashes are shown, never blocked (AC-PTASK-3 to 6)', () => {
  it('names “Science · N1” for Wednesday 10–10:45 AM, saves anyway, and puts the two side by side — the task says it clashes', async () => {
    show();
    const s = await openAdd();
    fill(s, { title: 'Read with Aiden', start: '10:00', end: '10:45' });
    expect(within(s).getByRole('status').textContent).toContain('Clashes with Science · N1, 9:30 AM–10:30 AM');
    expect(saveButton(s).disabled).toBe(false);
    fireEvent.click(saveButton(s));
    const mine = await waitFor(() => blockNamed('Read with Aiden'));
    const science = blockNamed('Science');
    expect([science.style.width, mine.style.width]).toEqual(['calc(50% - 4px)', 'calc(50% - 4px)']);
    expect(heard(mine)).toContain('Clashes with Science · N1');
    expect(heard(science)).not.toContain('Clashes'); // the school's block never changes
  });

  it('names nothing for 10:30–11 AM, right after Science, and the task is full width (AC-PTASK-4)', async () => {
    show();
    const s = await openAdd();
    fill(s, { title: 'Tidy the room', start: '10:30', end: '11:00' });
    expect(within(s).getByRole('status').textContent).toBe('');
    fireEvent.click(saveButton(s));
    const mine = await waitFor(() => blockNamed('Tidy the room'));
    expect(mine.style.width).toBe('calc(100% - 4px)');
    expect(heard(mine)).not.toContain('Clashes');
  });

  it('names the striped Lunch Break for 12:45–1:15 PM (AC-PTASK-5)', async () => {
    show();
    const s = await openAdd();
    fill(s, { title: 'Call parents', start: '12:45', end: '13:15' });
    expect(within(s).getByRole('status').textContent).toContain('Clashes with Lunch Break, 12:30 PM–1 PM');
  });

  it('two of their own tasks at 2–3 PM and 2:30–3:30 PM on Thursday each name the other and sit side by side (AC-PTASK-6)', async () => {
    store['t-tina'] = [task({ id: 'a', title: 'Mark workbooks', dayOfWeek: 3 }), task({ id: 'b', title: 'Plan art', dayOfWeek: 3, startMinute: at(14, 30) })];
    show('/teachers/t-tina/timetable?day=3');
    const a = await waitFor(() => blockNamed('Mark workbooks'));
    const b = blockNamed('Plan art');
    expect(heard(a)).toContain('Clashes with Plan art');
    expect(heard(b)).toContain('Clashes with Mark workbooks');
    expect([a.style.width, b.style.width]).toEqual(['calc(50% - 4px)', 'calc(50% - 4px)']);
  });
});

describe('Personal tasks — changing and deleting your own (AC-PTASK-12, 13)', () => {
  it('opens your task filled in, saves the changed title, weekday and times — and tapping a school block opens nothing', async () => {
    store['t-tina'] = [task()];
    show();
    fireEvent.click(await screen.findByRole('button', { name: /Mark workbooks/ }));
    const s = await screen.findByRole('dialog', { name: 'Edit task' });
    expect((within(s).getByLabelText('Title') as HTMLInputElement).value).toBe('Mark workbooks');
    expect([(within(s).getByLabelText('Starts') as HTMLInputElement).value, (within(s).getByLabelText('Ends') as HTMLInputElement).value]).toEqual(['14:00', '15:00']);
    fill(s, { title: 'Mark homework', day: 'Thu', start: '15:00', end: '15:30' });
    fireEvent.click(saveButton(s, 'Save'));
    await waitFor(() => expect(api.changePersonalTask).toHaveBeenCalledWith('t-tina', 'pt-1', { title: 'Mark homework', dayOfWeek: 3, startMinute: at(15), durationMinutes: 30 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // School blocks aren't buttons: tapping one opens nothing.
    expect(within(blockNamed('Science')).queryByRole('button')).toBeNull();
    fireEvent.click(blockNamed('Science'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Delete asks first, naming the task, its weekday and time — Cancel leaves it, confirming deletes it', async () => {
    store['t-tina'] = [task()];
    show();
    const open = async () => {
      fireEvent.click(await screen.findByRole('button', { name: /Mark workbooks/ }));
      fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit task' })).getByRole('button', { name: 'Delete task' }));
      return screen.findByRole('dialog', { name: /Delete “Mark workbooks”\?/ });
    };
    let confirm = await open();
    expect(confirm.textContent).toContain('Every Wednesday, 2 PM–3 PM');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.deletePersonalTask).not.toHaveBeenCalled();
    expect(screen.getByText('Mark workbooks')).toBeTruthy();
    confirm = await open();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.deletePersonalTask).toHaveBeenCalledWith('t-tina', 'pt-1'));
    await waitFor(() => expect(screen.queryByText('Mark workbooks')).toBeNull());
  });

  it('keeps a half-written change when tapped outside, and Cancel asks “Discard your changes?” naming the task — discarding leaves it as it was; with nothing changed Cancel just closes (AC-DRAFT-5; ADR 0091)', async () => {
    store['t-tina'] = [task()];
    show();
    const open = async () => {
      fireEvent.click(await screen.findByRole('button', { name: /Mark workbooks/ }));
      return screen.findByRole('dialog', { name: 'Edit task' });
    };
    const title = (s: HTMLElement) => (within(s).getByLabelText('Title') as HTMLInputElement).value;
    let s = await open();
    fireEvent.click(within(s).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    s = await open();
    fill(s, { title: 'Mark homework' });
    tapOutside(s);
    await waitFor(() => expect(screen.queryByRole('dialog'), 'a tap outside closes it').toBeNull());
    s = await open();
    expect(title(s), 'tapped outside: the change is kept').toBe('Mark homework');
    fireEvent.click(within(s).getByRole('button', { name: 'Cancel' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Discard your changes?' });
    expect(ask.textContent).toContain('“Mark workbooks” stays as it was.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.changePersonalTask).not.toHaveBeenCalled();
    s = await open();
    expect(title(s), 'discarded: as it was').toBe('Mark workbooks');
  });

  it('marks a task HR’s change left outside their hours, says why when opened with Save off, and still lets it be deleted (AC-PTASK-31)', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], { ...NINE_TO_FIVE, endMinute: at(15) }));
    store['t-tina'] = [task({ startMinute: at(16) })];
    show();
    const marked = await waitFor(() => blockNamed('Mark workbooks'));
    expect(heard(marked)).toContain('Outside your working hours');
    fireEvent.click(within(marked).getByRole('button'));
    const s = await screen.findByRole('dialog', { name: 'Edit task' });
    expect(within(s).getByText('Ends after your hours (3 PM).')).toBeTruthy();
    expect(saveButton(s, 'Save').disabled).toBe(true);
    expect((within(s).getByRole('button', { name: 'Delete task' }) as HTMLButtonElement).disabled).toBe(false);
    fill(s, { start: '14:00', end: '15:00' });
    expect(saveButton(s, 'Save').disabled).toBe(false);
  });
});

describe('Personal tasks — days with nothing at school (BR-PTASK-20, AC-PTASK-17)', () => {
  it('with no published timetable, says so and still offers “Add task”; a task then shows on a 7 AM–7 PM grid', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([], NINE_TO_FIVE, false));
    const empty = show();
    expect(await screen.findByText('No timetable published yet.')).toBeTruthy();
    expect(screen.getByText('Your lessons show here once it’s published. You can still add your own tasks.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add task' })).toHaveLength(2); // the title row's and the empty day's
    empty.unmount();
    store['t-tina'] = [task()];
    show();
    expect(await screen.findByText('Mark workbooks')).toBeTruthy();
    const hours = [...document.querySelectorAll('span')].map(s => s.textContent).filter(t => /^\d+ (AM|PM)$/.test(t ?? ''));
    expect([hours[0], hours[hours.length - 1]]).toEqual(['7 AM', '7 PM']);
  });

  it('on a working day with nothing at all, says “Nothing planned on Monday.” with “Add task”; on a day they don’t work, says so with no empty-day Add', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], MON_TO_THU));
    const monday = show('/teachers/t-tina/timetable?day=0');
    expect(await screen.findByText('Nothing planned on Monday.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add task' })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add task' })[1]);
    expect(within(await screen.findByRole('dialog', { name: 'New task' })).getByRole('radio', { name: 'Mon' }).getAttribute('aria-checked')).toBe('true');
    monday.unmount();
    show('/teachers/t-tina/timetable?day=4');
    expect(await screen.findByText('You don’t work on Fridays.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add task' })).toHaveLength(1); // only the title row's
  });
});

describe('Personal tasks — when they can’t be loaded', () => {
  it('treats a refusal (403 — may see the timetable, not the tasks) as no tasks, never an error', async () => {
    api.fetchPersonalTasks.mockRejectedValue(new ApiError('Not in your team', 403));
    show('/teachers/t-ben/timetable?day=2');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says “Couldn’t load your tasks.” above the day, with Retry — and an empty day says only that it has no lessons', async () => {
    api.fetchPersonalTasks.mockRejectedValueOnce(new ApiError('Server error', 500));
    store['t-tina'] = [task({ dayOfWeek: 0, title: 'Plan the week' })];
    show('/teachers/t-tina/timetable?day=0');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Couldn’t load your tasks.');
    expect(screen.getByText('No lessons on Monday.')).toBeTruthy(); // never “Nothing planned” when the tasks are unknown
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Plan the week')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('opening Add when the tasks failed to load says so in the sheet, with Retry — never a dead form', async () => {
    api.fetchPersonalTasks.mockRejectedValueOnce(new ApiError('Server error', 500));
    show();
    expect(await screen.findByRole('alert')).toBeTruthy();
    api.fetchPersonalTasks.mockRejectedValueOnce(new ApiError('Server error', 500)); // still failing when the sheet asks
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    const s = await screen.findByRole('dialog', { name: 'New task' });
    expect(await within(s).findByText('Couldn’t load your timetable and tasks.')).toBeTruthy();
    expect(within(s).queryByLabelText('Title')).toBeNull();
    fireEvent.click(within(s).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByLabelText('Title')).toBeTruthy(); // the form, in a sheet of its own
    expect(screen.queryByText('Couldn’t load your timetable and tasks.')).toBeNull();
  });
});

describe('Personal tasks — a manager reads a team member’s, read-only (AC-PTASK-8)', () => {
  it('shows Ben’s task in My team as “Their task”, opening read-only with only Close — no Add, change or delete', async () => {
    api.fetchTimetableTeam.mockResolvedValue([{ id: 't-ben', name: 'Ben' }]);
    store['t-ben'] = [task({ title: 'Doctor 4 PM', startMinute: at(16) })];
    show('/teachers/t-tina/timetable?view=team&who=t-ben&day=2');
    const theirs = await waitFor(() => blockNamed('Doctor 4 PM'));
    expect(api.fetchPersonalTasks).toHaveBeenCalledWith('t-ben');
    expect(heard(theirs)).toContain('Their task, ');
    expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull();
    fireEvent.click(within(theirs).getByRole('button'));
    const s = await screen.findByRole('dialog', { name: 'Doctor 4 PM' });
    expect(within(s).getByText('Every Wednesday · 4 PM–5 PM')).toBeTruthy();
    expect(within(s).getAllByRole('button').map(b => b.textContent)).toEqual(['Close']);
    expect(within(s).queryByRole('textbox')).toBeNull();
  });

  it('shows no personal task in By class', async () => {
    store['t-tina'] = [task({ title: 'Private plan', startMinute: at(10) })];
    show('/teachers/t-tina/timetable?view=class&class=c-n1&day=2');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.queryByText('Private plan')).toBeNull();
  });
});

describe('Personal tasks — only the timetable page uses them (AC-PTASK-19)', () => {
  it('is read only by the timetable page and its sheet — never Home’s Next up or any other screen', () => {
    const SRC = path.resolve('src');
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === 'tests' ? [] : files(p);
      return /\.tsx?$/.test(e.name) ? [p] : [];
    });
    // Who imports them (the Test Catalog only names the test files).
    const users = files(SRC).filter(f => /from '[^']*(api\/personalTasks|personalTaskForm|PersonalTaskSheet)(\.js)?'/.test(readFileSync(f, 'utf8')))
      .map(f => path.relative(SRC, f).split(path.sep).join('/')).sort();
    expect(users).toEqual(['pages/timetable/PersonalTaskSheet.tsx', 'pages/timetable/TeacherTimetablePage.tsx']);
  });
});
