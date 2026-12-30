import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MyShadowing, MyTimetable } from '../../api/staffTimetable.js';

// Staff app → Timetable, when the list of who they shadow can't be read (useShadowing, TeacherTimetablePage; ADR 0079).
// A failed read shows their own day (Mine) with "Couldn't load who you shadow." and Retry, and drops `?view=shadow&who=…`
// from the address — else a later background read would count as loading and pull Mine onto the colleague's lessons
// unasked; Retry brings the Shadowing choices back, Mine staying. A 403 (they may not read it) says nothing: Mine, no
// Shadowing group, no message. Only the requests are faked; the page runs for real.

const fake = vi.hoisted(() => ({ shadowing: null as unknown, mine: null as unknown }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../api/staffTimetable.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: async () => fake.mine,
  fetchMyShadowing: async () => { if (fake.shadowing instanceof Error) throw fake.shadowing; return fake.shadowing; },
  fetchTimetableTeam: async () => [],
  fetchTimetableClasses: async () => [],
}));
vi.mock('../../api/personalTasks.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/personalTasks.js')>()),
  fetchPersonalTasks: async () => ({ managersCanSee: false, tasks: [] }),
}));
const { default: TeacherTimetablePage } = await import('../../pages/timetable/TeacherTimetablePage.js');
const { ApiError } = await import('../../api/client.js');
vi.setConfig({ testTimeout: 30_000 });
Element.prototype.scrollIntoView = function () { /* jsdom has no layout */ };

/** Tina's own Monday: gate duty at 11. */
const TINA: MyTimetable = {
  teacherName: 'Tina', workHours: { startMinute: 480, endMinute: 1020, days: [] },
  blocks: [{ dayOfWeek: 0, startMinute: 660, durationMinutes: 30, kind: 'task', title: 'Gate duty', color: '#22c55e', icon: null, classId: null, className: null, branchName: 'Bukit Indah' }],
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: 450, closeMinute: 1080 }],
};
/** Tina shadows Alicia, who teaches Science to K5 on Monday at 10. */
const SHADOWS: MyShadowing = {
  people: [{ teacherId: 't-ali', name: 'Alicia', color: '#0ea5e9', photo: null, lessons: [
    { dayOfWeek: 0, startMinute: 600, durationMinutes: 60, title: 'Science', color: '#ef4444', classId: 'c-k5', className: 'K5', branchName: 'Bukit Indah' },
  ] }],
  shadowedBy: [],
};

let search = '';
function Address() { search = useLocation().search; return null; }
const show = (address: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/teachers/:id/timetable" element={<><TeacherTimetablePage /><Address /></>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const whose = () => screen.getByRole('combobox', { name: 'Whose timetable' }) as HTMLSelectElement;
const params = () => Object.fromEntries(new URLSearchParams(search));

beforeEach(() => {
  fake.mine = TINA; fake.shadowing = SHADOWS;
  localStorage.setItem('user', JSON.stringify({ id: 'u-tina', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-tina' }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Shadowing — when who they shadow can’t be read', () => {
  it('shows their own day with “Couldn’t load who you shadow.” and Retry when the read fails, dropping the colleague from the address — a later read never pulls Mine onto their lessons', async () => {
    fake.shadowing = new ApiError('Server error', 500);
    show('/teachers/t-tina/timetable?day=0&view=shadow&who=t-ali');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/^Couldn’t load who you shadow\./);
    expect(await screen.findByText('Gate duty')).toBeTruthy(); // their own day, meanwhile
    expect(screen.queryByText('Science')).toBeNull();
    expect(whose().value).toBe('mine');
    expect(whose().querySelector('optgroup')).toBeNull();
    await waitFor(() => expect(params()).toEqual({ day: '0' }));

    fake.shadowing = SHADOWS;
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect([...whose().options].map(o => o.value)).toContain('shadow:t-ali'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(whose().value).toBe('mine'); // still their own day
    expect(screen.getByText('Gate duty')).toBeTruthy();
    expect(screen.queryByText('Science')).toBeNull();
  });

  it('keeps “Couldn’t load who you shadow.” while Retry runs, saying “Trying again…” on a button that can’t be pressed — until the read comes', async () => {
    fake.shadowing = new ApiError('Server error', 500);
    show('/teachers/t-tina/timetable?day=0');
    const alert = await screen.findByRole('alert');
    let answer: (v: MyShadowing) => void = () => {};
    fake.shadowing = new Promise<MyShadowing>(res => { answer = res; });
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    const busy = await within(alert).findByRole('button', { name: 'Trying again…' });
    expect(screen.getByRole('alert').textContent).toMatch(/^Couldn’t load who you shadow\./); // the line stays
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    answer(SHADOWS);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect([...whose().options].map(o => o.value)).toContain('shadow:t-ali');
  });

  it('shows their own day with no message and no Shadowing group when the server says they may not read it (403)', async () => {
    fake.shadowing = new ApiError('Forbidden', 403);
    show('/teachers/t-tina/timetable?day=0&view=shadow&who=t-ali');
    expect(await screen.findByText('Gate duty')).toBeTruthy();
    await waitFor(() => expect(whose().value).toBe('mine'));
    expect(whose().querySelector('optgroup')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(params()).toEqual({ day: '0' })); // dropped from the address, as any failed read
    expect(screen.queryByText('Science')).toBeNull();
  });
});
