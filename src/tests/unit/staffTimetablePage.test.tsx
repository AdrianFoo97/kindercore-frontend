import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MyTimetable, MyTimetableBlock } from '../../api/staffTimetable.js';

// Staff app → Timetable → Mine: the day grid (task-categories.md BR-TCAT-18, AC-TCAT-17; item-colours.md AC-COLOUR-13).
// A task block is striped with its icon and a lesson of the same colour is plain, so colour is never the only
// difference; "Task" is said to screen readers, not written on the block. The timetable request is faked (no server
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
const { default: TeacherTimetablePage } = await import('../../pages/timetable/TeacherTimetablePage.js');

const block = (over: Partial<MyTimetableBlock>): MyTimetableBlock => ({
  dayOfWeek: 0, startMinute: 540, durationMinutes: 60, kind: 'lesson', title: 'Malay', color: '#22c55e', icon: null, className: 'N1', branchName: 'Bukit Indah', ...over,
});
const timetable = (blocks: MyTimetableBlock[]): MyTimetable => ({
  teacherName: 'Tina', blocks, workHours: { startMinute: 480, endMinute: 1020, days: [] },
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: 480, closeMinute: 1080 }],
});
const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-tina/timetable']}>
      <Routes><Route path="/teachers/:id/timetable" element={<TeacherTimetablePage />} /></Routes>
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
      block({ startMinute: 720, durationMinutes: 30, kind: 'task', title: 'Lunch Break', className: null, icon: 'utensils' }),
      block({ startMinute: 780, durationMinutes: 60, kind: 'task', title: 'Gate duty', className: null, icon: null, color: '#f97316' }),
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
