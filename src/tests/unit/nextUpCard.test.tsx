import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MyTimetable, MyTimetableBlock } from '../../api/staffTimetable.js';

// Staff app → Home → the "Next up" card, from the published timetable.
// The timetable request is faked (no server in frontend tests); the card's own logic runs for real.

const fetchStaffTimetable = vi.fn<(id: string) => Promise<MyTimetable>>();
vi.mock('../../api/staffTimetable.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: (id: string) => fetchStaffTimetable(id),
}));
const { NextUpCard } = await import('../../pages/teacherHome/NextUpCard.js');

const lesson = (over: Partial<MyTimetableBlock>): MyTimetableBlock => ({
  dayOfWeek: 0, startMinute: 540, durationMinutes: 60, kind: 'lesson', title: 'Math', color: '#ef4444', icon: null, className: 'N1', branchName: 'Bukit Indah', ...over,
});
const timetable = (blocks: MyTimetableBlock[]): MyTimetable => ({
  teacherName: 'Tina', blocks, workHours: { startMinute: null, endMinute: null, days: [] },
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: null, closeMinute: null }],
});
let client: QueryClient;
const show = () => render(
  <QueryClientProvider client={client = new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><NextUpCard teacherId="t-tina" sectionLabelStyle={{}} /></MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => { vi.useRealTimers(); fetchStaffTimetable.mockReset(); });

/** What's on screen: the text without the parts only screen readers hear. */
const visibleText = (el: HTMLElement) => { const c = el.cloneNode(true) as HTMLElement; c.querySelectorAll('span').forEach(s => { if (srOnly(s as HTMLElement)) s.remove(); }); return c.textContent ?? ''; };
const srOnly = (el: HTMLElement) => el.style.position === 'absolute' && el.style.width === '1px' && el.style.overflow === 'hidden';

describe('Staff Home — Next up', () => {
  it('during a lesson shows it, until when, and what follows — tapping opens the timetable', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T09:15:00')); // a Monday
    fetchStaffTimetable.mockResolvedValue(timetable([
      lesson({}),
      lesson({ startMinute: 630, kind: 'task', title: 'Lunch Break', className: null, icon: null }),
    ]));
    show();
    expect(await screen.findByText('Now · until 10 AM')).toBeTruthy();
    expect(screen.getByText('Next up')).toBeTruthy();
    const card = screen.getByRole('link');
    expect(card.getAttribute('href')).toBe('/teachers/t-tina/timetable');
    expect(card.textContent).toContain('Math · N1');
    // A task is said to be one to screen readers (“Task, ”) — not written on the card; it has its icon instead (BR-TCAT-18).
    expect(card.textContent).toContain('Then Task, Lunch Break, 10:30 AM');
    expect(visibleText(card)).toContain('Then Lunch Break, 10:30 AM');
    expect(fetchStaffTimetable).toHaveBeenCalledWith('t-tina');
  });

  it('shows no card at a branch with no published timetable', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T09:15:00'));
    fetchStaffTimetable.mockResolvedValue({ ...timetable([]), branches: [] });
    const { container } = show();
    // Wait until the timetable has really arrived — not just "still loading"
    await waitFor(() => expect(client.getQueryState(['staff-timetable', 't-tina'])?.status).toBe('success'));
    expect(container.textContent).toBe('');
    expect(screen.queryByText('Next up')).toBeNull();
  });

  it('a task under way has a dashed edge bar and its icon, and says “Task” only to screen readers — a lesson of the same colour has a solid bar (AC-TCAT-17)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T10:10:00')); // a Monday, during lunch
    const blocks = [
      lesson({ startMinute: 600, kind: 'task', title: 'Lunch Break', className: null, icon: 'utensils', color: '#22c55e' }),
      lesson({ startMinute: 660, title: 'Malay', color: '#22c55e' }),
    ];
    fetchStaffTimetable.mockResolvedValue(timetable(blocks));
    const { unmount } = show();
    const card = await screen.findByRole('link');
    const bar = card.firstElementChild as HTMLElement;
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(bar.style.background).toContain('repeating-linear-gradient');
    const said = [...card.querySelectorAll('span')].filter(s => s.textContent === 'Task, ');
    expect(said).toHaveLength(1); // the task — not the lesson after it
    expect(srOnly(said[0])).toBe(true);
    expect(said[0].previousElementSibling?.tagName.toLowerCase()).toBe('svg'); // the task's icon, just before — decoration; the words say it
    expect(visibleText(card)).not.toContain('Task');
    expect(visibleText(card)).toContain('Lunch Break');
    expect(visibleText(card)).toContain('Then Malay · N1, 11 AM');
    unmount();

    // During the Malay lesson the bar is the plain colour.
    vi.setSystemTime(new Date('2026-11-30T11:10:00'));
    show();
    const lessonBar = (await screen.findByRole('link')).firstElementChild as HTMLElement;
    expect(lessonBar.style.background).not.toContain('repeating-linear-gradient');
    expect(lessonBar.style.background).not.toBe('');
  });
});
