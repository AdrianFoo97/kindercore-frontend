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
    expect(card.textContent).toContain('Then Lunch Break · Task, 10:30 AM'); // a task says so where a lesson names its class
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
});
