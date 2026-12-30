import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MyTimetable, MyTimetableBlock } from '../../api/staffTimetable.js';

// Staff app → Timetable on a phone opens at now (user, 2026-12-01: "focus on the current time", "it should be at the
// center"): the Schedule (an hour grid, the default since 2026-12-28) scrolls so today's now line sits a third of the way
// down the screen, a frame after opening; the Planner (a list) brings the row holding now to the middle. It does so only
// when the page opens or the Timetable tab is tapped again — never when the view (Mine / By class), the day or the person
// changes ("changing the filter shouldn't"). The now line is decorative; screen readers hear "Now" on the block or row
// holding it. The page and the tab bar run for real; the timetable and unread requests are faked, and jsdom's missing
// scrollIntoView is recorded.

const api = vi.hoisted(() => ({ fetchStaffTimetable: vi.fn<(id: string) => Promise<MyTimetable>>() }));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: (id: string) => api.fetchStaffTimetable(id),
  fetchMyShadowing: async () => ({ people: [], shadowedBy: [] }),
  fetchTimetableTeam: async () => [],
  fetchTimetableClasses: async () => [{ id: 'c-n1', name: 'N1', branchName: 'Bukit Indah' }],
  // N1 has Maths on Wednesday 9–10 — a grid with now inside it.
  fetchClassTimetable: async () => ({
    className: 'N1', branchName: 'Bukit Indah', openMinute: 480, closeMinute: 1080, workHours: { startMinute: 480, endMinute: 1080, days: [] },
    blocks: [{ dayOfWeek: 2, startMinute: 540, durationMinutes: 60, subject: 'Maths', color: '#3b82f6', teachers: ['Tina'] }],
  }),
}));
vi.mock('../../api/staffNotices.js', async orig => ({ ...(await orig<typeof import('../../api/staffNotices.js')>()), fetchUnread: async () => ({ unread: 0, waiting: 0 }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: false, hasModule: () => false, hasView: () => false, loading: false }),
}));
// No personal tasks here (they have their own file) — faked, never a real request.
vi.mock('../../api/personalTasks.js', async orig => ({
  ...(await orig<typeof import('../../api/personalTasks.js')>()),
  fetchPersonalTasks: async () => ({ managersCanSee: false, tasks: [] }),
}));
const { default: TeacherTimetablePage } = await import('../../pages/timetable/TeacherTimetablePage.js');
const { default: TeacherMobileNav } = await import('../../components/common/TeacherMobileNav.js');
// A whole page per test: under the load of a full run its first render can pass vitest's 5 s (as shadowingPage).
vi.setConfig({ testTimeout: 30_000 });

const scrolls: { el: Element; opts: ScrollIntoViewOptions }[] = [];
Element.prototype.scrollIntoView = function (this: Element, opts?: boolean | ScrollIntoViewOptions) { scrolls.push({ el: this, opts: opts as ScrollIntoViewOptions }); };

const block = (over: Partial<MyTimetableBlock>): MyTimetableBlock => ({
  dayOfWeek: 2, startMinute: 540, durationMinutes: 60, kind: 'lesson', title: 'Science', color: '#22c55e', icon: null, classId: 'c-n1', className: 'N1', branchName: 'Bukit Indah', ...over,
});
// The grid runs from 8 AM (the branch opens at 8), 64 px an hour.
const timetable = (blocks: MyTimetableBlock[]): MyTimetable => ({
  teacherName: 'Tina', blocks, workHours: { startMinute: 480, endMinute: 1020, days: [] },
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: 480, closeMinute: 1080 }],
});
let where = '';
function Address() { const l = useLocation(); where = l.pathname + l.search; return null; }
// The phone opens on the Schedule; the Planner's own opening at now is the last block.
const show = (address = '/teachers/t-tina/timetable') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[address]}>
      <Routes><Route path="/teachers/:id/timetable" element={<><TeacherTimetablePage /><TeacherMobileNav /><Address /></>} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
/** Scrolls to the middle (the now line) so far. */
const centred = () => scrolls.filter(s => s.opts?.block === 'center');
/** The Schedule's now line (aria-hidden), and the block it marks for screen readers. */
const nowLine = () => document.querySelector('[data-now-line]');
const nowBlock = () => document.querySelector('li[aria-current="time"]');
/** Lets a few animation frames pass. */
const frames = () => act(async () => { await new Promise(r => setTimeout(r, 60)); });

beforeEach(() => {
  scrolls.length = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T09:15:00')); // Wednesday, 9:15 AM
  api.fetchStaffTimetable.mockResolvedValue(timetable([block({}), block({ dayOfWeek: 4, title: 'Art' })]));
  localStorage.setItem('user', JSON.stringify({ id: 'u-tina', teacherId: 't-tina' }));
  localStorage.removeItem('kc-timetable-mode');
});
afterEach(() => { vi.useRealTimers(); api.fetchStaffTimetable.mockReset(); localStorage.removeItem('user'); localStorage.removeItem('kc-timetable-mode'); });

describe('Staff Timetable — opens at now', () => {
  it('marks now on today’s Schedule with a line, and the block holding it as “Now” for screen readers', async () => {
    show();
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(nowLine()!.getAttribute('aria-hidden')).toBe('true');
    expect(nowBlock()!.textContent).toContain('Now, Science');
  });

  it('opening the page brings the now line a third of the way down the screen, at once', async () => {
    show();
    await screen.findByText('Science');
    await waitFor(() => expect(centred()).toHaveLength(1));
    const [{ el, opts }] = centred();
    expect(opts).toEqual({ block: 'center', behavior: 'auto' });
    // What's centred runs from the now line (9:15 is 1¼ hours below 8 AM, 64 px an hour) down a third of the screen.
    expect((el as HTMLElement).style.top).toBe('80px');
    expect((el as HTMLElement).style.height).toContain('33vh');
  });

  it('doesn’t scroll on another day, or when now is outside the timetable’s hours', async () => {
    const friday = show('/teachers/t-tina/timetable?day=4');
    await screen.findByText('Art');
    await frames();
    expect(centred()).toHaveLength(0);
    expect(screen.queryByText(/^Now,/)).toBeNull();
    friday.unmount();

    vi.setSystemTime(new Date('2026-12-02T19:30:00')); // after the branch closes at 6 PM
    show();
    await screen.findByText('Science');
    await frames();
    expect(centred()).toHaveLength(0);
  });

  it('changing the day or the view never scrolls again — tapping the Timetable tab again does, each time', async () => {
    show();
    await screen.findByText('Science');
    await waitFor(() => expect(centred()).toHaveLength(1));

    fireEvent.click(screen.getByRole('tab', { name: 'Friday' }));
    await screen.findByText('Art');
    fireEvent.click(screen.getByRole('tab', { name: 'Wednesday, today' }));
    await screen.findByText('Science');
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose timetable' }), { target: { value: 'class' } });
    await frames();
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose timetable' }), { target: { value: 'mine' } });
    await screen.findByText('Science');
    await frames();
    expect(centred()).toHaveLength(1);

    // The tab bar's Timetable tab is the one lit; tapping it again goes back to now.
    const tab = screen.getByRole('button', { name: 'Timetable' });
    expect(tab.getAttribute('aria-current')).toBe('page');
    fireEvent.click(tab);
    await waitFor(() => expect(centred()).toHaveLength(2));
    expect(centred()[1].opts.behavior).toBe('smooth'); // the page remembers it has scrolled before, across views

    vi.setSystemTime(new Date('2026-12-02T09:16:00'));
    fireEvent.click(screen.getByRole('button', { name: 'Timetable' }));
    await waitFor(() => expect(centred()).toHaveLength(3));
  });

  it('after a tab tap with nothing of mine today, switching to By class and picking a class never centres', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([block({ dayOfWeek: 4, title: 'Art' })])); // nothing on Wednesday
    show();
    expect(await screen.findByText('Nothing planned on Wednesday.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Timetable' })); // the tab, tapped
    await screen.findByText('Nothing planned on Wednesday.');
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose timetable' }), { target: { value: 'class' } });
    fireEvent.change(await screen.findByRole('combobox', { name: 'Class' }), { target: { value: 'c-n1' } });
    expect(await screen.findByText('Maths')).toBeTruthy();
    expect(nowLine()).not.toBeNull(); // now is on this grid…
    await frames();
    expect(centred()).toHaveLength(0); // …but it isn't what the tap opened, so nothing moves
  });

  it('a class picked after opening never centres; tapping the tab again opens Mine at now', async () => {
    show();
    await screen.findByText('Science');
    await waitFor(() => expect(centred()).toHaveLength(1));
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose timetable' }), { target: { value: 'class' } });
    fireEvent.change(await screen.findByRole('combobox', { name: 'Class' }), { target: { value: 'c-n1' } });
    await screen.findByText('Maths');
    await frames();
    expect(centred()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Timetable' }));
    expect(await screen.findByText('Science')).toBeTruthy(); // the tab opens Mine, today
    await waitFor(() => expect(centred()).toHaveLength(2));
    expect(centred()[1].opts.block).toBe('center');
  });

  it('opened before the timetable’s hours, it doesn’t scroll by itself when the clock moves into them — a tab tap still does', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([block({})])); // the grid starts at 8 AM
    vi.setSystemTime(new Date('2026-12-02T07:59:59.900'));
    show();
    await screen.findByText('Science');
    expect(screen.queryByText(/^Now,/)).toBeNull();
    vi.setSystemTime(new Date('2026-12-02T08:00:30')); // the page’s clock ticks at the next minute
    await waitFor(() => expect(nowLine()).not.toBeNull()); // the line appears at 8:00
    await frames();
    expect(centred()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Timetable' }));
    await waitFor(() => expect(centred()).toHaveLength(1));
  });

  it('goes back to now smoothly when the tab is tapped again — only the first opening jumps', async () => {
    show();
    await screen.findByText('Science');
    await waitFor(() => expect(centred()).toHaveLength(1));
    expect(centred()[0].opts.behavior).toBe('auto');
    fireEvent.click(screen.getByRole('button', { name: 'Timetable' }));
    await waitFor(() => expect(centred()).toHaveLength(2));
    expect(centred()[1].opts).toEqual({ block: 'center', behavior: 'smooth' });
  });
});

describe('Staff Timetable — the Planner opens at now too, and the tab keeps Schedule or Planner', () => {
  const LIST = '/teachers/t-tina/timetable';
  /** The Planner's row a scroll was aimed at. */
  const rowOf = (el: Element) => el.closest('li') as HTMLElement;
  beforeEach(() => { localStorage.setItem('kc-timetable-mode', 'planner'); });
  const picked = () => screen.getByRole('tablist', { name: 'Schedule or planner' }).querySelector('[aria-selected="true"]')!.textContent;

  it('opening the Planner brings the row holding now — Science, 9 to 10 — to the middle of the screen, at once', async () => {
    show(LIST);
    await screen.findByText('Science');
    expect(screen.queryByText(/^Now,/)).toBeNull(); // the Planner's list, not the Schedule's grid
    await waitFor(() => expect(centred()).toHaveLength(1));
    const [{ el, opts }] = centred();
    expect(opts).toEqual({ block: 'center', behavior: 'auto' });
    expect(rowOf(el).textContent).toContain('Science');
    expect(rowOf(el).getAttribute('aria-current')).toBe('time');
  });

  it('in the Planner, doesn’t scroll on another day or after the day ends', async () => {
    const friday = show(`${LIST}?day=4`);
    await screen.findByText('Art');
    await frames();
    expect(centred()).toHaveLength(0);
    friday.unmount();

    vi.setSystemTime(new Date('2026-12-02T19:30:00')); // after work ends at 5 PM
    show(LIST);
    await screen.findByText('Science');
    await frames();
    expect(centred()).toHaveLength(0);
  });

  it('in the Planner, changing the day or the view never scrolls again — tapping the Timetable tab does, smoothly, and stays in the Planner', async () => {
    show(LIST);
    await screen.findByText('Science');
    await waitFor(() => expect(centred()).toHaveLength(1));

    fireEvent.click(screen.getByRole('tab', { name: 'Friday' }));
    await screen.findByText('Art');
    fireEvent.click(screen.getByRole('tab', { name: 'Wednesday, today' }));
    await screen.findByText('Science');
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose timetable' }), { target: { value: 'class' } });
    fireEvent.change(await screen.findByRole('combobox', { name: 'Class' }), { target: { value: 'c-n1' } });
    await screen.findByText('Maths');
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose timetable' }), { target: { value: 'mine' } });
    await screen.findByText('Science');
    await frames();
    expect(centred()).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Timetable' }));
    await waitFor(() => expect(centred()).toHaveLength(2));
    expect(centred()[1].opts).toEqual({ block: 'center', behavior: 'smooth' });
    expect(rowOf(centred()[1].el).textContent).toContain('Science');
    expect(where).toBe(LIST);
    expect(picked()).toBe('Planner');
  });

  it('tapping the Timetable tab on the Schedule stays on the Schedule (the day and view reset) and brings now into view on the grid', async () => {
    localStorage.setItem('kc-timetable-mode', 'schedule');
    show(`${LIST}?day=4`);
    await screen.findByText('Art');
    await frames();
    expect(centred()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Timetable' }));
    await waitFor(() => expect(where).toBe(LIST));
    await waitFor(() => expect(nowLine()).not.toBeNull());
    await waitFor(() => expect(centred()).toHaveLength(1));
    expect((centred()[0].el as HTMLElement).style.top).toBe('80px');
    expect(picked()).toBe('Schedule');
  });
});
