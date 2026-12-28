import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { DatedTask, MyOnboardingPageData, OnboardingGroup } from '../../api/staffOnboarding.js';

// The joiner's own onboarding (FB-109; ADR 0043; staff-onboarding.md BR-ONB-24 to 26, 38; UI-CONVENTIONS §5 "My
// onboarding"): My training's Trainee segment shows an "Onboarding" card while they're onboarding (N of M done, a bar, a
// link) that opens their checklist on its own page, /teachers/:id/my-training/onboarding (user, 2026-12-28: "it should be
// a card just like picking"); Home has no onboarding card any more. The checklist (MyOnboardingPanel): their own tasks by
// period, never HR's, never "Mark all done" or "Complete onboarding"; nothing once complete or left; the all-done band; a
// tick kept in the shared cached copy, so My training's card and a reopened page show it at once. Only the server's
// answers, the message pop-up and the screen width are faked.

const server = vi.hoisted(() => ({
  page: null as unknown,
  ticks: [] as { teacherId: string; body: unknown }[],
  tickFails: [] as unknown[],
  /** Reads of the page that fail, in turn. */
  pageFails: [] as unknown[],
  fetches: 0,
}));
vi.mock('../../api/staffOnboarding.js', async orig => ({
  ...(await orig<typeof import('../../api/staffOnboarding.js')>()),
  fetchMyOnboardingPage: async () => {
    server.fetches++;
    const fail = server.pageFails.shift();
    if (fail) throw fail;
    return structuredClone(server.page);
  },
  tickOwnTask: async (teacherId: string, body: unknown) => {
    server.ticks.push({ teacherId, body });
    const fail = server.tickFails.shift();
    if (fail) throw fail;
    return {};
  },
}));
const toasts = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { toasts.push(a); } }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
vi.mock('../../api/sop-observations.js', async orig => ({
  ...(await orig<typeof import('../../api/sop-observations.js')>()),
  fetchMyTraining: async () => ({ asTrainee: [], asTrainer: [] }),
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-tina', name: 'Tina', color: '#7c3aed' }],
}));
const { default: MyOnboardingPanel } = await import('../../pages/staffOnboarding/MyOnboardingPanel.js');
const { default: TeacherMyTrainingPage } = await import('../../pages/TeacherMyTrainingPage.js');
const { default: TeacherMyOnboardingPage } = await import('../../pages/staffOnboarding/TeacherMyOnboardingPage.js');
const { teacherTopBar } = await import('../../components/common/TeacherTopBar.js');
/** The top bar's “real history back” (as teacherNavigation.test.ts has it). */
const GO_BACK = '__history_back__';

const task = (name: string, index: number, over: Partial<DatedTask> = {}): DatedTask => ({ task: name, done: false, list: 'own', index, overdue: false, ...over });
const page = (groups: OnboardingGroup[], over: Partial<MyOnboardingPageData> = {}): MyOnboardingPageData => ({
  name: 'Tina', status: 'onboarding', today: '2027-01-12', dayOne: '2027-01-04', started: true, stepsKey: 'key-1', groups, ...over,
});
const GROUPS: OnboardingGroup[] = [
  { key: 'week1', state: 'overdue', start: '2027-01-04', due: '2027-01-10', tasks: [task('Read the handbook', 0, { overdue: true }), task('Collect keys', 1, { done: true })] },
  { key: 'week2', state: 'open', start: '2027-01-11', due: '2027-01-17', tasks: [task('Meet your buddy', 2)] },
  { key: 'month1', state: 'later', start: '2027-01-18', due: '2027-02-03', tasks: [task('Shadow a class', 3)] },
  { key: 'any', state: 'any', start: null, due: null, tasks: [task('Read the How-To Guides', 4)] },
];
const signedInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const openPage = (qc = client()) => render(
  <QueryClientProvider client={qc}>
    <MemoryRouter><MyOnboardingPanel teacherId="t-tina" /></MemoryRouter>
  </QueryClientProvider>,
);
/** The staff app's My training and its Onboarding page, as App.tsx routes them, opened at `at`. */
const openApp = (at = '/teachers/t-tina/my-training', qc = client()) => render(
  <QueryClientProvider client={qc}>
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/teachers/:id/my-training" element={<TeacherMyTrainingPage />} />
        <Route path="/teachers/:id/my-training/onboarding" element={<><Link to="/teachers/t-tina/my-training">Back</Link><TeacherMyOnboardingPage /></>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const onboardingCard = () => screen.queryByRole('link', { name: /^Onboarding,/ });
const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;

beforeEach(() => {
  server.page = page(GROUPS);
  server.ticks = [];
  server.tickFails = [];
  server.pageFails = [];
  server.fetches = 0;
  toasts.length = 0;
  signedInAs('t-tina');
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => localStorage.removeItem('user'));

describe('My training → Onboarding — the joiner’s own tasks', () => {
  it('shows their own tasks by period with how many are done — no “Mark all done” or “Complete onboarding”', async () => {
    openPage();
    expect(await screen.findByText('1 of 5 done')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Week 1/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Mark all done|Complete onboarding/ })).toBeNull();
    expect(screen.queryByText(/HR tasks/)).toBeNull();
  });

  it('before the start date says when they start beside the count (AC-ONB-38)', async () => {
    server.page = page(GROUPS.map(g => ({ ...g, state: g.key === 'any' ? 'any' : 'later', tasks: g.tasks.map(t => ({ ...t, done: false, overdue: false })) })), { started: false, today: '2026-12-20' });
    openPage();
    expect(await screen.findByText('You start on 4 January 2027 · 0 of 5 done')).toBeTruthy();
  });

  it('sends one tick with the list’s key, and the last one shows “All done. HR will complete your onboarding.”', async () => {
    server.page = page([{ key: 'week2', state: 'open', start: '2027-01-11', due: '2027-01-17', tasks: [task('Meet your buddy', 2), task('Collect keys', 1, { done: true })] }]);
    openPage();
    await screen.findByText('Meet your buddy');
    await act(async () => { fireEvent.click(box('Meet your buddy')); });
    expect(server.ticks).toEqual([{ teacherId: 't-tina', body: { index: 2, done: true, stepsKey: 'key-1' } }]);
    expect(screen.getByRole('status').textContent).toBe('All done. HR will complete your onboarding.');
  });

  it('when the steps changed, loads the latest list and says “These steps have changed. Check your last tick.”', async () => {
    server.tickFails = [new ApiError('The steps have changed.', 409, 'STEPS_CHANGED')];
    openPage();
    await screen.findByText('1 of 5 done');
    await act(async () => { fireEvent.click(box('Meet your buddy')); });
    expect(await screen.findByText('These steps have changed. Check your last tick.')).toBeTruthy();
    await waitFor(() => expect(server.fetches).toBe(2));
    expect(box('Meet your buddy').checked).toBe(false);
  });

  it('shows nothing once onboarding is complete, or they’ve left — My training shows no Onboarding card then', async () => {
    for (const status of ['completed', 'left'] as const) {
      server.page = page(GROUPS, { status });
      const view = openPage();
      await waitFor(() => expect(server.fetches).toBeGreaterThan(0));
      await act(async () => {});
      expect(view.container.textContent, status).toBe('');
      view.unmount();
    }
  });

  it('keeps a tick after leaving the page and coming back — the cached copy has it, shown at once, before any reload (MyOnboardingPanel)', async () => {
    const qc = client();
    const first = openPage(qc);
    await screen.findByText('1 of 5 done');
    await act(async () => { fireEvent.click(box('Meet your buddy')); });
    expect(screen.getByText('2 of 5 done')).toBeTruthy();
    first.unmount(); // back to My training
    openPage(qc);
    // At once, from the cached copy — before any reload could answer (this fake server never stores the tick).
    expect(screen.getByText('2 of 5 done')).toBeTruthy();
    expect(box('Meet your buddy').checked).toBe(true);
  });
});

describe('My training → Trainee — the Onboarding card, and its page', () => {
  it('shows a new joiner an Onboarding card on Trainee, above their SOP training, with how many are done, and only Trainee and Trainer to switch between', async () => {
    openApp();
    const card = await screen.findByRole('link', { name: 'Onboarding, 1 of 5 done' });
    expect(card.getAttribute('href')).toBe('/teachers/t-tina/my-training/onboarding');
    expect(card.textContent).toContain('1 of 5 done');
    expect(card.textContent).toContain('4 tasks to do');
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Trainee', 'Trainer']);
    expect(screen.getByRole('tab', { name: 'Trainee' }).getAttribute('aria-selected')).toBe('true');
    // Above the SOP training's own (empty) list.
    const empty = await screen.findByText('No training yet');
    expect(card.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says “1 task to do” with one left, and “Done” with “All tasks ticked” once every task is ticked', async () => {
    server.page = page([{ key: 'week2', state: 'open', start: '2027-01-11', due: '2027-01-17', tasks: [task('Meet your buddy', 2), task('Collect keys', 1, { done: true })] }]);
    const one = openApp();
    expect((await screen.findByRole('link', { name: 'Onboarding, 1 of 2 done' })).textContent).toContain('1 task to do');
    one.unmount();
    server.page = page([{ key: 'week2', state: 'open', start: '2027-01-11', due: '2027-01-17', tasks: [task('Meet your buddy', 2, { done: true })] }]);
    openApp();
    const card = await screen.findByRole('link', { name: 'Onboarding, 1 of 1 done' });
    expect(card.textContent).toContain('Done');
    expect(card.textContent).toContain('All tasks ticked');
  });

  it('shows no Onboarding card on Trainer', async () => {
    openApp('/teachers/t-tina/my-training?tab=trainer');
    await screen.findByText('No one to train yet');
    await waitFor(() => expect(server.fetches).toBeGreaterThan(0));
    await act(async () => {});
    expect(onboardingCard()).toBeNull();
  });

  it('shows no Onboarding card once onboarding is complete, when they’ve left, or with no tasks of their own', async () => {
    for (const p of [page(GROUPS, { status: 'completed' }), page(GROUPS, { status: 'left' }), page([]), page(GROUPS.map(g => ({ ...g, tasks: [] })))]) {
      server.page = p;
      const v = openApp();
      await screen.findByText('No training yet');
      await waitFor(() => expect(server.fetches).toBeGreaterThan(0));
      await act(async () => {});
      expect(onboardingCard(), p.status).toBeNull();
      v.unmount();
      server.fetches = 0;
    }
  });

  it('opens Trainee, with the card, from an old ?tab=onboarding link', async () => {
    openApp('/teachers/t-tina/my-training?tab=onboarding');
    expect(await screen.findByRole('link', { name: 'Onboarding, 1 of 5 done' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Trainee' }).getAttribute('aria-selected')).toBe('true');
  });

  it('says “Couldn’t check your onboarding.” when it can’t be read — the SOP training still shows — and Retry brings the card', async () => {
    server.pageFails = [new ApiError('Something went wrong', 500)];
    openApp();
    expect(await screen.findByText('Couldn’t check your onboarding.')).toBeTruthy();
    expect(await screen.findByText('No training yet')).toBeTruthy();
    expect(onboardingCard()).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })); });
    expect(await screen.findByRole('link', { name: 'Onboarding, 1 of 5 done' })).toBeTruthy();
    expect(screen.queryByText('Couldn’t check your onboarding.')).toBeNull();
  });

  it('opens their checklist on its own page, headed “Onboarding”, from the card', async () => {
    openApp();
    const card = await screen.findByRole('link', { name: 'Onboarding, 1 of 5 done' });
    await act(async () => { fireEvent.click(card); });
    expect(await screen.findByRole('heading', { name: 'Onboarding', level: 1 })).toBeTruthy();
    expect(await screen.findByText('1 of 5 done')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Week 1/ })).toBeTruthy();
  });

  it('shows a tick made on the page on My training’s card at once on going back', async () => {
    openApp('/teachers/t-tina/my-training/onboarding');
    await screen.findByText('1 of 5 done');
    await act(async () => { fireEvent.click(box('Meet your buddy')); });
    // The server keeps it too, so My training's own fresh read on opening agrees with the cached copy.
    const kept = structuredClone(server.page) as MyOnboardingPageData; // a copy: GROUPS is shared by every test
    kept.groups[1].tasks[0].done = true;
    server.page = kept;
    await act(async () => { fireEvent.click(screen.getByRole('link', { name: 'Back' })); });
    expect(screen.getByRole('link', { name: 'Onboarding, 2 of 5 done' })).toBeTruthy();
  });

  it('titles the page “Onboarding” in the top bar, with Back going where they came from', () => {
    expect(teacherTopBar('/teachers/t-tina/my-training/onboarding')).toEqual({ title: 'Onboarding', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t-tina/my-training')?.title).toBe('My Training');
  });
});

describe('My onboarding — in an admin’s View Staff App window (ADR 0067)', () => {
  beforeEach(() => { localStorage.setItem('user', JSON.stringify({ id: 'u-ada', email: 'ada@kindertech.test', name: 'Ada', role: 'ADMIN', teacherId: null })); window.name = 'kc-staff-app-t-tina'; });
  afterEach(() => { window.name = ''; });

  it('shows the joiner’s list as they see it on My training, with nothing that can be ticked — a tap sends nothing', async () => {
    openPage();
    expect(await screen.findByText('1 of 5 done')).toBeTruthy();
    expect(screen.getByText('Meet your buddy')).toBeTruthy();
    const boxes = screen.queryAllByRole('checkbox') as HTMLInputElement[];
    for (const b of boxes) expect(b.disabled, b.getAttribute('aria-label') ?? '').toBe(true);
    for (const b of boxes) await act(async () => { fireEvent.click(b); });
    expect(server.ticks).toEqual([]);
  });

  it('shows the joiner’s Onboarding card on their My training, opening their list with each box switched off', async () => {
    openApp();
    const card = await screen.findByRole('link', { name: 'Onboarding, 1 of 5 done' });
    await act(async () => { fireEvent.click(card); });
    await screen.findByText('Meet your buddy');
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    // Switched off, as a browser shows it: a disabled box can’t be tapped (and the server refuses a tick from the window anyway).
    expect(boxes.length).toBeGreaterThan(0);
    expect(boxes.every(b => b.disabled)).toBe(true);
  });
});
