import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MyTimetable, MyTimetableBlock } from '../../api/staffTimetable.js';

// Staff app → Timetable → Mine: the day grid (task-categories.md BR-TCAT-18, AC-TCAT-17; item-colours.md AC-COLOUR-13).
// A task block is striped with its icon and a lesson of the same colour is plain, so colour is never the only
// difference; "Task" is said to screen readers, not written on the block. Time outside working hours is a plain grey
// band with no words, said to screen readers (operations-planner.md AC-PLAN-18), and the day is in the address (`?day=`)
// so tapping the Timetable tab opens today. The timetable request is faked (no server
// in frontend tests); the page and its grid run for real.

const api = vi.hoisted(() => ({
  fetchStaffTimetable: vi.fn<(id: string) => Promise<MyTimetable>>(),
}));
vi.mock('../../api/staffTimetable.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: (id: string) => api.fetchStaffTimetable(id),
  fetchTimetableTeam: async () => [],
  fetchTimetableClasses: async () => [],
}));
// Personal tasks are faked too (none here; they have their own file, personalTasksPage.test.tsx) — never a real request.
vi.mock('../../api/personalTasks.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/personalTasks.js')>()),
  fetchPersonalTasks: async () => ({ managersCanSee: false, tasks: [] }),
}));
const { default: TeacherTimetablePage } = await import('../../pages/timetable/TeacherTimetablePage.js');
// The first page drawn in a file takes ~3 s alone; with the other timetable files running, 5 s ran out (2026-12-27).
vi.setConfig({ testTimeout: 15_000 });
// jsdom has no scrollIntoView (every browser does); today's grid opens at now with it (checked in staffTimetableFocus).
Element.prototype.scrollIntoView = function () { /* nothing to scroll in jsdom */ };

const block = (over: Partial<MyTimetableBlock>): MyTimetableBlock => ({
  dayOfWeek: 0, startMinute: 540, durationMinutes: 60, kind: 'lesson', title: 'Malay', color: '#22c55e', icon: null, classId: 'c-n1', className: 'N1', branchName: 'Bukit Indah', ...over,
});
const timetable = (blocks: MyTimetableBlock[]): MyTimetable => ({
  teacherName: 'Tina', blocks, workHours: { startMinute: 480, endMinute: 1020, days: [] },
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: 480, closeMinute: 1080 }],
});
/** Where the page is, and how it got there (PUSH adds a history entry; REPLACE swaps the current one). */
let at = { search: '', how: '' };
function Address() {
  const { search } = useLocation();
  at = { search, how: useNavigationType() };
  return null;
}
const show = (address = '/teachers/t-tina/timetable') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[address]}>
      <Routes><Route path="/teachers/:id/timetable" element={<><TeacherTimetablePage /><Address /></>} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const srOnly = (el: Element) => (el as HTMLElement).style.position === 'absolute' && (el as HTMLElement).style.width === '1px' && (el as HTMLElement).style.overflow === 'hidden';
/** What's on screen: the text without the parts only screen readers hear. */
const visibleText = (el: Element) => { const c = el.cloneNode(true) as HTMLElement; c.querySelectorAll('span').forEach(s => { if (srOnly(s)) s.remove(); }); return c.textContent ?? ''; };
const blockNamed = (title: string) => screen.getAllByRole('listitem').find(li => li.textContent?.includes(title))!;

afterEach(() => { vi.useRealTimers(); api.fetchStaffTimetable.mockReset(); });

describe('Staff Timetable — a task never looks like a lesson', () => {
  it('stripes a green lunch break with its icon and leaves a green Malay lesson plain on the day grid (AC-TCAT-17)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T08:00:00')); // a Monday
    api.fetchStaffTimetable.mockResolvedValue(timetable([
      block({}),
      block({ startMinute: 720, durationMinutes: 30, kind: 'task', title: 'Lunch Break', classId: null, className: null, icon: 'utensils' }),
      block({ startMinute: 780, durationMinutes: 60, kind: 'task', title: 'Gate duty', classId: null, className: null, icon: null, color: '#f97316' }),
    ]));
    show();
    expect(await screen.findByText('Malay')).toBeTruthy();

    const malay = blockNamed('Malay');
    const lunch = blockNamed('Lunch Break');
    const gate = blockNamed('Gate duty');
    expect(malay.style.background).not.toContain('repeating-linear-gradient');
    expect(malay.style.background).not.toBe('');
    for (const task of [lunch, gate]) {
      expect(task.style.background).toContain('repeating-linear-gradient');
      const said = [...task.querySelectorAll('span')].filter(s => s.textContent === 'Task, ');
      expect(said).toHaveLength(1);
      expect(srOnly(said[0])).toBe(true);
      expect(said[0].previousElementSibling?.tagName.toLowerCase()).toBe('svg'); // its icon, just before — decoration; the words say it
      expect(visibleText(task)).not.toContain('Task'); // not written on the block
    }
    expect(malay.querySelector('svg')).toBeNull();
    expect(malay.textContent).not.toContain('Task');
    expect(visibleText(malay)).toContain('N1');
  });
});

// AC-PLAN-18 (BR-PLAN-28, user 2026-12-01): a branch open 7:30 AM–6 PM, a teacher working 8 AM–5 PM Monday to Thursday.
const ac18 = (blocks: MyTimetableBlock[]): MyTimetable => ({
  teacherName: 'Tina', blocks, workHours: { startMinute: 480, endMinute: 1020, days: [0, 1, 2, 3] },
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: 450, closeMinute: 1080 }],
});
/** The grey bands outside working hours, found by what they say to screen readers. */
const offBands = () => screen.queryAllByText(/^Not working, /).map(said => ({ said, band: said.parentElement! }));

describe('Staff Timetable — time outside working hours (AC-PLAN-18)', () => {
  it('shows the time before and after work as plain grey bands with no words — a screen reader hears “Not working” and when', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T08:00:00')); // a Monday
    api.fetchStaffTimetable.mockResolvedValue(ac18([block({})]));
    const { container } = show('/teachers/t-tina/timetable?day=0');
    expect(await screen.findByText('Malay')).toBeTruthy();

    const bands = offBands();
    expect(bands.map(b => b.said.textContent)).toEqual(['Not working, 7 AM–8 AM', 'Not working, 5 PM–6 PM']);
    for (const { said, band } of bands) {
      expect(srOnly(said)).toBe(true);
      expect(visibleText(band)).toBe('');
      expect(band.style.background).toMatch(/#f1f5f9|rgb\(241, 245, 249\)/);
    }
    expect(visibleText(container)).not.toContain('Not working');
    expect(screen.queryByRole('note')).toBeNull(); // a working day: nothing said above the grid
  });

  it('on Friday, a day they don’t work, says “You don’t work on Fridays.” above the grid and greys the whole day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T08:00:00'));
    api.fetchStaffTimetable.mockResolvedValue(ac18([block({}), block({ dayOfWeek: 4, startMinute: 600, title: 'Sports day' })]));
    const { container } = show('/teachers/t-tina/timetable?day=4');
    expect(await screen.findByText('Sports day')).toBeTruthy();

    const note = screen.getByRole('note');
    expect(note.textContent).toBe('You don’t work on Fridays.');
    const grid = note.nextElementSibling!;
    expect(grid.contains(screen.getByText('Sports day'))).toBe(true); // the notice sits above the grid, not instead of it
    expect(offBands().map(b => b.said.textContent)).toEqual(['Not working, 7 AM–6 PM']);
    expect(visibleText(container)).not.toContain('Not working');
  });
});

describe('Staff Timetable — the day is in the address', () => {
  it('opens on today when the Timetable tab is tapped (no day in the address)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T08:00:00')); // a Wednesday
    api.fetchStaffTimetable.mockResolvedValue(timetable([block({ dayOfWeek: 2, title: 'Science' })]));
    show('/teachers/t-tina/timetable');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Wednesday, today' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByRole('tab').filter(t => t.getAttribute('aria-selected') === 'true')).toHaveLength(1);
  });

  it('opens on the day in the address, and an unreadable day opens today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T08:00:00')); // a Wednesday
    api.fetchStaffTimetable.mockResolvedValue(timetable([block({ dayOfWeek: 2, title: 'Science' }), block({ dayOfWeek: 4, title: 'Art' })]));
    const first = show('/teachers/t-tina/timetable?view=mine&day=4');
    expect(await screen.findByText('Art')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Friday' }).getAttribute('aria-selected')).toBe('true');
    first.unmount();

    show('/teachers/t-tina/timetable?day=9');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Wednesday, today' }).getAttribute('aria-selected')).toBe('true');
  });

  it('picking a day writes it into the address in place — no extra step for Back', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T08:00:00')); // a Wednesday
    api.fetchStaffTimetable.mockResolvedValue(timetable([block({ dayOfWeek: 2, title: 'Science' }), block({ dayOfWeek: 4, title: 'Art' })]));
    show('/teachers/t-tina/timetable?view=mine');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(at.how).toBe('POP'); // just opened

    fireEvent.click(screen.getByRole('tab', { name: 'Friday' }));
    expect(await screen.findByText('Art')).toBeTruthy();
    expect(new URLSearchParams(at.search).get('day')).toBe('4');
    expect(new URLSearchParams(at.search).get('view')).toBe('mine'); // the rest of the address is kept
    expect(at.how).toBe('REPLACE');
    expect(screen.getByRole('tab', { name: 'Friday' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('Staff Timetable — the now line', () => {
  it('draws the now line and its dot over a block running now, never behind it (user-reported)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T09:30:00')); // a Monday, half-way through the 9–10 Malay lesson
    api.fetchStaffTimetable.mockResolvedValue(timetable([block({})]));
    show();
    expect(await screen.findByText('Malay')).toBeTruthy();
    const blocks = blockNamed('Malay').parentElement as HTMLElement; // the list holding the blocks
    const grid = blocks.parentElement as HTMLElement;
    const accent = 'rgb(124, 58, 237)';
    const line = [...grid.children].find(c => (c as HTMLElement).style.height === '2px' && (c as HTMLElement).style.background === accent) as HTMLElement;
    const dot = screen.getByText(/^Now, /).parentElement as HTMLElement;
    expect(line).toBeTruthy();
    // Siblings in the same box: the higher z-index is drawn on top, whatever comes first.
    for (const mark of [line, dot]) expect(Number(mark.style.zIndex)).toBeGreaterThan(Number(blocks.style.zIndex));
  });
});
