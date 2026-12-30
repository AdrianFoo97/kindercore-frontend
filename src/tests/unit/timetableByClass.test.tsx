import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MyTimetable, MyTimetableBlock, TimetableClass } from '../../api/staffTimetable.js';

// Staff app → Timetable → By class: which class it opens on (operations-planner.md BR-PLAN-77, AC-PLAN-96 to 99) — the one
// the person is teaching now, else the one they teach next. Decided once, when the view opens: nothing may swap the class
// under someone reading it. Only the timetable requests are faked; the page, its picker and its grid run for real.

const api = vi.hoisted(() => ({
  mine: vi.fn<(id: string) => Promise<unknown>>(),
  classes: vi.fn<() => Promise<unknown>>(),
}));
vi.mock('../../api/staffTimetable.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: api.mine,
  fetchMyShadowing: async () => ({ people: [], shadowedBy: [] }),
  fetchTimetableClasses: api.classes,
  fetchTimetableTeam: async () => [],
  // Each class has one lesson a day, named after it, so the grid shows whose it is.
  fetchClassTimetable: async (classId: string) => ({
    className: classId, branchName: 'Bukit Indah', openMinute: 480, closeMinute: 1080, workHours: { startMinute: null, endMinute: null, days: [] },
    blocks: [0, 1, 2, 3, 4].map(dayOfWeek => ({ dayOfWeek, startMinute: 540, durationMinutes: 60, subject: `Lesson of ${classId}`, color: '#22c55e', teachers: ['Tina'] })),
  }),
}));
vi.mock('../../api/personalTasks.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/personalTasks.js')>()),
  fetchPersonalTasks: async () => ({ managersCanSee: false, tasks: [] }),
}));
const { default: TeacherTimetablePage } = await import('../../pages/timetable/TeacherTimetablePage.js');
// The first page drawn in a file takes ~3 s alone; with the other timetable files running, 5 s ran out (2026-12-27).
vi.setConfig({ testTimeout: 15_000 });
Element.prototype.scrollIntoView = function () { /* nothing to scroll in jsdom */ };

const CLASSES: TimetableClass[] = [
  { id: 'c-tulip', name: 'Tulip', branchName: 'Bukit Indah' }, { id: 'c-rose', name: 'Rose', branchName: 'Bukit Indah' }, { id: 'c-daisy', name: 'Daisy', branchName: 'Bukit Indah' },
];
const at = (h: number, m = 0) => h * 60 + m;
const lesson = (dayOfWeek: number, startMinute: number, durationMinutes: number, classId: string): MyTimetableBlock => ({
  dayOfWeek, startMinute, durationMinutes, kind: 'lesson', title: 'Math', color: '#ef4444', icon: null, classId, className: classId, branchName: 'Bukit Indah',
});
const duty = (dayOfWeek: number, startMinute: number, durationMinutes: number): MyTimetableBlock => ({
  ...lesson(dayOfWeek, startMinute, durationMinutes, ''), kind: 'task', title: 'Lunch duty', classId: null, className: null,
});
const timetable = (...blocks: MyTimetableBlock[]): MyTimetable => ({
  teacherName: 'Tina', blocks, workHours: { startMinute: null, endMinute: null, days: [] },
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: 480, closeMinute: 1080 }],
});
/** Tuesday: Tulip 9–10, Rose 10:30–11. Wednesday: Daisy at 8:30. */
const TINAS = timetable(lesson(1, at(9), 60, 'c-tulip'), lesson(1, at(10, 30), 30, 'c-rose'), lesson(2, at(8, 30), 30, 'c-daisy'));

/** 1 December 2026 is a Tuesday. */
const clockAt = (time: string) => vi.setSystemTime(new Date(`2026-12-01T${time}:00`));
let client: QueryClient;
let address = '';
function Address() { const { pathname, search } = useLocation(); address = pathname + search; return null; }
const open = (path = '/teachers/t-tina/timetable?view=class') => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/teachers/:id/timetable" element={<><TeacherTimetablePage /><Address /></>} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
const picker = () => screen.getByLabelText('Class') as HTMLSelectElement;
/** What the picker says. */
const says = () => picker().selectedOptions[0]?.textContent;
/** By class shows this class: the picker says so, and the grid has its lesson. */
async function shows(name: string, id = `c-${name.toLowerCase()}`) {
  await waitFor(() => expect(says()).toBe(name));
  expect(await screen.findByText(`Lesson of ${id}`)).toBeTruthy();
}
async function asksToChoose() {
  await waitFor(() => expect(says()).toBe('Choose a class'));
  expect(screen.getByText('Pick a class.')).toBeTruthy();
  expect(screen.queryByText(/^Lesson of/)).toBeNull();
}
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
const goTo = (view: 'mine' | 'class') => fireEvent.change(screen.getByLabelText('Whose timetable'), { target: { value: view } });
const pick = (id: string) => fireEvent.change(picker(), { target: { value: id } });
const dayShown = () => screen.getAllByRole('tab').find(t => t.getAttribute('aria-selected') === 'true')!.getAttribute('aria-label');

beforeEach(() => {
  // The clock and its repeating ticks are played; everything else runs in real time.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  clockAt('09:15');
  localStorage.setItem('user', JSON.stringify({ id: 'u-tina', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-tina' }));
  api.mine.mockReset(); api.mine.mockImplementation(async () => TINAS);
  api.classes.mockReset(); api.classes.mockImplementation(async () => CLASSES);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Staff Timetable → By class — the class it opens on (BR-PLAN-77)', () => {
  it('opens on the class being taught now, between lessons on the next one, and after the last lesson on the next school day’s first — with today still the day shown (AC-PLAN-96)', async () => {
    for (const [time, name] of [['09:15', 'Tulip'], ['10:10', 'Rose'], ['15:00', 'Daisy']]) {
      clockAt(time);
      const page = open();
      await shows(name);
      expect(dayShown(), time).toBe('Tuesday, today');
      page.unmount();
    }
  });

  it('passes over a duty they are on now and a class with no published timetable (AC-PLAN-97)', async () => {
    clockAt('12:10');
    api.mine.mockImplementation(async () => timetable(duty(1, at(12), 30), lesson(1, at(13), 30, 'c-unpublished'), lesson(1, at(14), 30, 'c-rose')));
    open();
    await shows('Rose');
  });

  it('opens the right one of two classes with the same name in two branches', async () => {
    api.classes.mockImplementation(async () => [{ id: 'n1-bukit', name: 'N1', branchName: 'Bukit Indah' }, { id: 'n1-skudai', name: 'N1', branchName: 'Skudai' }]);
    api.mine.mockImplementation(async () => timetable(lesson(1, at(9), 60, 'n1-skudai')));
    open();
    await shows('N1 · Skudai', 'n1-skudai');
  });

  it('asks someone who teaches no class to choose one (AC-PLAN-99)', async () => {
    api.mine.mockImplementation(async () => timetable(duty(1, at(9), 60)));
    open();
    await asksToChoose();
    pick('c-daisy');
    await shows('Daisy');
  });

  it('opens on the colleague’s class on a colleague’s page, never the viewer’s own (AC-PLAN-99)', async () => {
    api.mine.mockImplementation(async id => (id === 't-cara' ? timetable(lesson(1, at(9), 60, 'c-daisy')) : TINAS));
    open('/teachers/t-cara/timetable?view=class');
    await shows('Daisy');
    expect([...new Set(api.mine.mock.calls.map(c => c[0]))]).toEqual(['t-cara']);
  });
});

describe('Staff Timetable → By class — the class stays while they read (BR-PLAN-77)', () => {
  it('stays on the class it opened on when the lesson ends while they read, and as they look at another day (AC-PLAN-98)', async () => {
    clockAt('09:55');
    open();
    await shows('Tulip');
    act(() => { vi.advanceTimersByTime(6 * 60_000); }); // 10:01: Tulip is over, Rose is next
    await settle();
    expect(new Date().getHours()).toBe(10);
    await shows('Tulip');
    fireEvent.click(screen.getByRole('tab', { name: 'Thursday' })); // draws the whole page again
    await settle();
    await shows('Tulip');
  });

  it('stays on it when their timetable is published again with other classes', async () => {
    open();
    await shows('Tulip');
    api.mine.mockImplementation(async () => timetable(lesson(1, at(9), 60, 'c-daisy')));
    const asked = api.mine.mock.calls.length;
    await act(async () => { await client.invalidateQueries(); });
    await settle();
    expect(api.mine.mock.calls.length).toBeGreaterThan(asked);
    await shows('Tulip');
  });

  it('works it out again when they leave By class and come back', async () => {
    open();
    await shows('Tulip');
    goTo('mine');
    clockAt('10:10');
    await waitFor(() => expect(screen.queryByLabelText('Class')).toBeNull());
    goTo('class');
    await shows('Rose');
  });

  it('keeps a class they picked after a change of day, a trip to Mine and a reload (AC-PLAN-98)', async () => {
    const page = open();
    await shows('Tulip');
    pick('c-daisy');
    await shows('Daisy');
    fireEvent.click(screen.getByRole('tab', { name: 'Thursday' }));
    await shows('Daisy');
    goTo('mine');
    goTo('class');
    await shows('Daisy');
    expect(dayShown()).toBe('Thursday');
    page.unmount();
    open(address); // a reload opens the same address again
    await shows('Daisy');
    expect(dayShown()).toBe('Thursday');
  });
});

describe('Staff Timetable → By class — when something can’t be loaded', () => {
  it('asks them to choose when their own timetable fails to load, and stays so when a later refresh works — the picker never gives way to a spinner', async () => {
    api.mine.mockImplementation(async () => { throw new Error('offline'); });
    open();
    await asksToChoose();
    let answer: (t: MyTimetable) => void = () => {}, answerClasses: () => void = () => {};
    api.mine.mockImplementation(() => new Promise(done => { answer = done; }));
    api.classes.mockImplementation(() => new Promise(done => { answerClasses = () => done(CLASSES); }));
    act(() => { void client.invalidateQueries(); });
    await settle();
    expect(says(), 'while it loads again').toBe('Choose a class');
    await act(async () => { answer(TINAS); answerClasses(); });
    await settle();
    await asksToChoose();
    pick('c-rose');
    await shows('Rose');
  });

  it('says so when the list of classes fails to load, with a Retry that brings the picker', async () => {
    api.classes.mockImplementationOnce(async () => { throw new Error('offline'); });
    open();
    fireEvent.click(await screen.findByRole('button', { name: /Retry|Try again/ }));
    await waitFor(() => expect([...picker().options].map(o => o.textContent)).toEqual(['Choose a class', 'Tulip', 'Rose', 'Daisy']));
  });
});
