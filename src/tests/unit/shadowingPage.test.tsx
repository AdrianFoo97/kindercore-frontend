import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { staffShadowingKey, type MyShadowing, type MyTimetable, type MyTimetableBlock, type ShadowLesson } from '../../api/staffTimetable.js';

// Staff app → Timetable → the "Mine ▾" dropdown's Shadowing group (operations-planner.md §14, ADR 0079; AC-PLAN-170, 171,
// 174, 176, 178, 180 to 183; UI-CONVENTIONS §5 "Shadowing"). Tina shadows Alicia and Ben: they are a Shadowing group under
// Mine, By class (and My team); picking one puts `?view=shadow&who=<id>` in the address and shows that person's lessons
// alone, read-only — no Add, no Schedule | Planner switch — with "With you" on a lesson they teach together. Back comes
// back to the choice; the Timetable tab itself (its bare address) opens on Mine; a `who` that isn't someone they shadow
// goes back to Mine in place. Only the requests are faked; the page runs for real.

const fake = vi.hoisted(() => ({ isMobile: false, shadowing: { people: [], shadowedBy: [] } as unknown, mine: null as unknown, team: [] as { id: string; name: string }[] }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.isMobile, isTablet: false, width: fake.isMobile ? 390 : 1280 }) }));
vi.mock('../../api/staffTimetable.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: async () => fake.mine,
  // An Error here is a failed read.
  fetchMyShadowing: async () => { if (fake.shadowing instanceof Error) throw fake.shadowing; return fake.shadowing; },
  fetchTimetableTeam: async () => fake.team,
  fetchTimetableClasses: async () => [],
}));
vi.mock('../../api/personalTasks.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/personalTasks.js')>()),
  fetchPersonalTasks: async () => ({ managersCanSee: false, tasks: [] }),
}));
const { default: TeacherTimetablePage } = await import('../../pages/timetable/TeacherTimetablePage.js');
// A whole page per test, several steps each: the first can pass 5 s with other files running (staffTimetablePage, 2026-12-27).
vi.setConfig({ testTimeout: 30_000 });
Element.prototype.scrollIntoView = function () { /* jsdom has no layout */ };

const MALAY_MON: MyTimetableBlock = {
  dayOfWeek: 0, startMinute: 510, durationMinutes: 60, kind: 'lesson', title: 'Malay', color: '#22c55e', icon: null,
  classId: 'c-n1', className: 'N1', branchName: 'Bukit Indah',
};
/** Tina's own Monday: Malay with N1 at 8:30, and her gate duty at 11. */
const TINA: MyTimetable = {
  teacherName: 'Tina', workHours: { startMinute: 480, endMinute: 1020, days: [] },
  blocks: [MALAY_MON, { ...MALAY_MON, startMinute: 660, durationMinutes: 30, kind: 'task', title: 'Gate duty', classId: null, className: null }],
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: 450, closeMinute: 1080 }],
};
const lesson = (over: Partial<ShadowLesson>): ShadowLesson => ({
  dayOfWeek: 0, startMinute: 600, durationMinutes: 60, title: 'Science', color: '#ef4444', classId: 'c-k5', className: 'K5', branchName: 'Bukit Indah', ...over,
});
/** Alicia teaches Malay to N1 with Tina on Monday 8:30–9:30, and Science to K5 at 10; nothing on Wednesday. Ben: no published lessons. */
const SHADOWS: MyShadowing = {
  people: [
    { teacherId: 't-ali', name: 'Alicia', color: '#0ea5e9', photo: null, lessons: [lesson({ startMinute: 510, title: 'Malay', classId: 'c-n1', className: 'N1', color: '#22c55e' }), lesson({})] },
    { teacherId: 't-ben', name: 'Ben', color: '#f59e0b', photo: null, lessons: [] },
  ],
  shadowedBy: [],
};

/** Where the page is, and how it got there (REPLACE swaps the entry; PUSH adds one). */
let at = { path: '', search: '', how: '' };
function Address() {
  const { pathname, search } = useLocation();
  at = { path: pathname, search, how: useNavigationType() };
  return null;
}
/** Elsewhere in the app, and the ways back: Back (history) and the Timetable tab (its bare address, as TeacherMobileNav). */
function Moves() {
  const navigate = useNavigate();
  return <nav>
    <button type="button" onClick={() => navigate('/teachers/t-tina/notices')}>Open Notices</button>
    <button type="button" onClick={() => navigate(-1)}>Back</button>
    <button type="button" onClick={() => navigate('/teachers/t-tina/timetable', { state: { focusNow: Date.now() } })}>Timetable tab</button>
  </nav>;
}
const show = (address = '/teachers/t-tina/timetable?day=0', client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => render(
  <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/teachers/:id/timetable" element={<><TeacherTimetablePage /><Address /><Moves /></>} />
        <Route path="/teachers/:id/notices" element={<><p>Notices page</p><Address /><Moves /></>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const whose = () => screen.getByRole('combobox', { name: 'Whose timetable' }) as HTMLSelectElement;
const params = () => Object.fromEntries(new URLSearchParams(at.search));
const pickShadow = async (id: string) => {
  await waitFor(() => expect([...whose().options].map(o => o.value)).toContain(`shadow:${id}`));
  fireEvent.change(whose(), { target: { value: `shadow:${id}` } });
};

beforeEach(() => {
  fake.isMobile = false; fake.shadowing = SHADOWS; fake.mine = TINA; fake.team = [];
  localStorage.setItem('user', JSON.stringify({ id: 'u-tina', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-tina' }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); });

describe('Shadowing — the dropdown (AC-PLAN-174)', () => {
  it('lists Mine and By class, then a “Shadowing” group with the colleagues they shadow, A to Z', async () => {
    show();
    await waitFor(() => expect(whose().querySelector('optgroup')).not.toBeNull());
    const group = whose().querySelector('optgroup')!;
    expect(group.getAttribute('label')).toBe('Shadowing');
    expect([...group.querySelectorAll('option')].map(o => [o.value, o.textContent])).toEqual([['shadow:t-ali', 'Alicia'], ['shadow:t-ben', 'Ben']]);
    expect([...whose().children].filter(c => c.tagName === 'OPTION').map(o => o.textContent)).toEqual(['Mine', 'By class']);
    expect(whose().value).toBe('mine'); // the tab opens on Mine
  });

  it('has no Shadowing group for someone who shadows nobody', async () => {
    fake.shadowing = { people: [], shadowedBy: [] };
    show();
    expect(await screen.findByText('Malay')).toBeTruthy();
    await waitFor(() => expect(whose().querySelector('optgroup')).toBeNull());
    expect([...whose().options].map(o => o.textContent)).toEqual(['Mine', 'By class']);
  });
});

describe('Shadowing — a colleague’s lessons, on their own (AC-PLAN-170, 171, 176, 183)', () => {
  it('shows only their own day on Mine — none of the shadowed colleague’s lessons', async () => {
    show();
    expect(await screen.findByText('Gate duty')).toBeTruthy();
    expect(screen.getAllByText('Malay')).toHaveLength(1); // Tina's own
    expect(screen.queryByText('Science')).toBeNull();
    expect(screen.queryByText(/You shadow/)).toBeNull();
  });

  it('puts ?view=shadow&who=<id> in the address in place, and shows only that colleague’s lessons under “You shadow Alicia · lessons only”', async () => {
    show();
    await pickShadow('t-ali');
    await waitFor(() => expect(params()).toMatchObject({ view: 'shadow', who: 't-ali', day: '0' }));
    expect(at.how).toBe('REPLACE');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.getByText('You shadow Alicia · lessons only')).toBeTruthy();
    expect(screen.queryByText('Gate duty')).toBeNull(); // Tina's own blocks aren't here
    expect(whose().value).toBe('shadow:t-ali');
  });

  it('says “With you” on the lesson they teach together, and on no other — and Mine never says it (AC-PLAN-183)', async () => {
    show();
    expect(await screen.findByText('Gate duty')).toBeTruthy();
    expect(screen.queryByText(/With you/)).toBeNull();
    await pickShadow('t-ali');
    expect(await screen.findByText('Science')).toBeTruthy();
    const items = screen.getAllByRole('listitem');
    const malay = items.find(li => li.textContent?.includes('Malay'))!;
    const science = items.find(li => li.textContent?.includes('Science'))!;
    expect(malay.textContent).toMatch(/With you/);
    expect(science.textContent).not.toMatch(/With you/);
  });

  it('has no Add task and no Schedule | Planner switch on a phone with a colleague chosen — both are on their own Mine', async () => {
    fake.isMobile = true;
    show();
    expect(await screen.findByText('Gate duty')).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Schedule or planner' })).toBeTruthy();
    await pickShadow('t-ali');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.queryByRole('tablist', { name: 'Schedule or planner' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add task/ })).toBeNull();
  });

  it('says the colleague has no lessons that day, and nothing more — or no published lessons yet (AC-PLAN-171)', async () => {
    show('/teachers/t-tina/timetable?day=2&view=shadow&who=t-ali');
    expect(await screen.findByText('Alicia has no lessons on Wednesday.')).toBeTruthy();
    cleanup();
    show('/teachers/t-tina/timetable?day=0&view=shadow&who=t-ben');
    expect(await screen.findByText('Ben has no published lessons yet.')).toBeTruthy();
  });

  it('opens on a colleague from the address the notification links to — ?view=shadow&who=<id> (BR-PLAN-141, AC-PLAN-178)', async () => {
    show('/teachers/t-tina/timetable?view=shadow&who=t-ali&day=0');
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(whose().value).toBe('shadow:t-ali');
  });
});

describe('Shadowing — leaving and coming back (AC-PLAN-178, 182)', () => {
  it('goes back to Mine in place, with no message, when the address names someone they don’t shadow (a link removed, or never there)', async () => {
    show('/teachers/t-tina/timetable?day=0&view=shadow&who=t-gone');
    await waitFor(() => expect(params()).toEqual({ day: '0' }));
    expect(at.how).toBe('REPLACE');
    expect(await screen.findByText('Gate duty')).toBeTruthy();
    expect(whose().value).toBe('mine');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('comes back to the colleague chosen after Back from another page, and opens on Mine from the Timetable tab', async () => {
    // The tab opens today: make today a Monday, so Mine shows Tina's Monday.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T08:00:00'));
    show();
    await pickShadow('t-ali');
    expect(await screen.findByText('Science')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Notices' }));
    expect(await screen.findByText('Notices page')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(params()).toMatchObject({ view: 'shadow', who: 't-ali' });
    expect(whose().value).toBe('shadow:t-ali');
    fireEvent.click(screen.getByRole('button', { name: 'Timetable tab' }));
    expect(await screen.findByText('Gate duty')).toBeTruthy();
    expect(whose().value).toBe('mine');
    expect(params()).toEqual({});
    expect(screen.queryByText('Science')).toBeNull();
  });

  it('switches back to Mine from the dropdown, dropping the colleague from the address', async () => {
    show();
    await pickShadow('t-ali');
    expect(await screen.findByText('Science')).toBeTruthy();
    fireEvent.change(whose(), { target: { value: 'mine' } });
    await waitFor(() => expect(params()).toEqual({ day: '0' }));
    expect(await screen.findByText('Gate duty')).toBeTruthy();
    expect(within(document.body).queryByText('You shadow Alicia · lessons only')).toBeNull();
  });
});

describe('Shadowing — the review’s cases (2026-12-30)', () => {
  it('opens a colleague added since the list was cached — the bell’s link waits for the fresh list, never going to Mine first', async () => {
    // Tina's cached list is from before HR added Ben; the server now has him.
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(staffShadowingKey('t-tina'), { people: [SHADOWS.people[0]], shadowedBy: [] } satisfies MyShadowing);
    show('/teachers/t-tina/timetable?view=shadow&who=t-ben&day=0', client);
    expect(await screen.findByText('Ben has no published lessons yet.')).toBeTruthy();
    expect(params()).toMatchObject({ view: 'shadow', who: 't-ben' });
    expect(at.how).toBe('POP'); // the address was never replaced (with Mine)
    expect(whose().value).toBe('shadow:t-ben');
  });

  it('drops the shadowed colleague from the address when a team member is picked after the shadowing read failed — the address names the team member instead', async () => {
    fake.shadowing = new Error('Server error');
    fake.team = [{ id: 't-zed', name: 'Zed' }];
    show('/teachers/t-tina/timetable?view=shadow&who=t-ali&day=0');
    expect(await screen.findByText(/Couldn’t load who you shadow/)).toBeTruthy();
    expect(whose().value).toBe('mine'); // the failed read shows Mine
    await waitFor(() => expect([...whose().options].map(o => o.value)).toContain('team:t-zed'));
    fireEvent.change(whose(), { target: { value: 'team:t-zed' } });
    await waitFor(() => expect(params()).toEqual({ view: 'team', who: 't-zed', day: '0' }));
  });

  // My team's people are options of the one “Whose timetable” dropdown, under a “My team” group (staff-desktop AUDIT
  // §5 Q1/Q2) — no second “Team member” box. The address keeps view=team&who=<id>.
  it('lists the team under “My team” in the one Whose timetable dropdown — no Team member box — and opens the first member when the address names none, or one no longer in the team', async () => {
    fake.team = [{ id: 't-zed', name: 'Zed' }, { id: 't-amy', name: 'Amy' }];
    const first = show('/teachers/t-tina/timetable?view=team&day=0');
    await waitFor(() => expect(whose().value).toBe('team:t-zed'));
    const team = [...whose().querySelectorAll('optgroup')].find(g => g.label === 'My team');
    expect([...team!.querySelectorAll('option')].map(o => [o.value, o.textContent])).toEqual([['team:t-zed', 'Zed'], ['team:t-amy', 'Amy']]);
    expect(screen.queryByRole('combobox', { name: 'Team member' })).toBeNull();
    fireEvent.change(whose(), { target: { value: 'team:t-amy' } });
    await waitFor(() => expect(params()).toMatchObject({ view: 'team', who: 't-amy' }));
    first.unmount();
    show('/teachers/t-tina/timetable?view=team&who=t-gone&day=0');
    await waitFor(() => expect(whose().value).toBe('team:t-zed'));
  });

  it('keeps the dropdown usable while who they shadow is still loading, so Mine can always be picked — offline the read just waits', async () => {
    fake.shadowing = new Promise(() => { /* never answers, as offline */ });
    show('/teachers/t-tina/timetable?view=shadow&who=t-ali&day=0');
    await waitFor(() => expect(whose().value).toBe('shadow:t-ali')); // "Shadowing", waiting
    expect(whose().disabled).toBe(false);
    expect(whose().getAttribute('aria-busy')).toBe('true');
    fireEvent.change(whose(), { target: { value: 'mine' } });
    await waitFor(() => expect(params()).toEqual({ day: '0' }));
    expect(await screen.findByText('Gate duty')).toBeTruthy();
    expect(whose().value).toBe('mine');
  });

  it('shows “With you” in words on a 30-minute lesson they teach together, too short for a time line (BR-PLAN-148)', async () => {
    fake.isMobile = true;
    const art = { dayOfWeek: 1, startMinute: 540, durationMinutes: 30, title: 'Art', classId: 'c-n1', className: 'N1', color: '#a855f7', branchName: 'Bukit Indah' };
    fake.mine = { ...TINA, blocks: [...TINA.blocks, { ...art, kind: 'lesson', icon: null }] } satisfies MyTimetable;
    fake.shadowing = { people: [{ ...SHADOWS.people[0], lessons: [art] }], shadowedBy: [] } satisfies MyShadowing;
    show('/teachers/t-tina/timetable?view=shadow&who=t-ali&day=1');
    const mark = await screen.findByText('With you');
    expect(mark.closest('li')?.textContent).toMatch(/Art/);
    // On the name line, seen — not the hidden time text screen readers get.
    expect(mark.style.position).not.toBe('absolute');
    expect(mark.style.flexShrink).toBe('0'); // never cut
  });
});
