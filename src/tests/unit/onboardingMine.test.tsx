import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { DatedTask, MyOnboardingPageData, OnboardingGroup } from '../../api/staffOnboarding.js';

// The joiner's own onboarding (FB-109; ADR 0043; staff-onboarding.md BR-ONB-24 to 26, 35, 38; UI-CONVENTIONS §5 "My
// onboarding", "Home card"): My training → Onboarding (MyOnboardingPanel: their own tasks by period, never HR's, never "Mark
// all done" or "Complete onboarding"; nothing once complete or left — My training drops the segment; the all-done band;
// a tick kept in the shared cached copy, so switching segment and back keeps it) and the Home card (what's due now and
// unticked, "N more later", gone on the last tick). Only the server's answers and the message pop-up are faked.

const server = vi.hoisted(() => ({
  page: null as unknown,
  ticks: [] as { teacherId: string; body: unknown }[],
  tickFails: [] as unknown[],
  fetches: 0,
}));
vi.mock('../../api/staffOnboarding.js', async orig => ({
  ...(await orig<typeof import('../../api/staffOnboarding.js')>()),
  fetchMyOnboardingPage: async () => { server.fetches++; return structuredClone(server.page); },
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
const { default: MyOnboardingPanel } = await import('../../pages/staffOnboarding/MyOnboardingPanel.js');
const { MyOnboardingCard } = await import('../../pages/teacherHome/MyOnboardingCard.js');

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
const openCard = () => render(
  <QueryClientProvider client={client()}>
    <MemoryRouter><MyOnboardingCard teacherId="t-tina" sectionLabelStyle={{}} /></MemoryRouter>
  </QueryClientProvider>,
);
const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;

beforeEach(() => {
  server.page = page(GROUPS);
  server.ticks = [];
  server.tickFails = [];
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

  it('shows nothing once onboarding is complete, or they’ve left — My training has no Onboarding segment then', async () => {
    for (const status of ['completed', 'left'] as const) {
      server.page = page(GROUPS, { status });
      const view = openPage();
      await waitFor(() => expect(server.fetches).toBeGreaterThan(0));
      await act(async () => {});
      expect(view.container.textContent, status).toBe('');
      view.unmount();
    }
  });

  it('keeps a tick after switching to another segment and back — the cached copy has it, shown at once, before any reload (MyOnboardingPanel)', async () => {
    const qc = client();
    const first = openPage(qc);
    await screen.findByText('1 of 5 done');
    await act(async () => { fireEvent.click(box('Meet your buddy')); });
    expect(screen.getByText('2 of 5 done')).toBeTruthy();
    first.unmount(); // another segment of My training
    openPage(qc);
    // At once, from the cached copy — before any reload could answer (this fake server never stores the tick).
    expect(screen.getByText('2 of 5 done')).toBeTruthy();
    expect(box('Meet your buddy').checked).toBe(true);
  });
});

describe('My onboarding — the Home card (BR-ONB-35)', () => {
  it('lists what’s due now and unticked — overdue first, Any time last with no date — and how many more come later', async () => {
    openCard();
    await screen.findByText('Read the handbook');
    const rows = screen.getAllByRole('checkbox').map(b => b.closest('label')!.textContent);
    expect(rows).toEqual(['Read the handbookWas due 10 Jan', 'Meet your buddyDue 17 Jan', 'Read the How-To Guides']);
    expect(screen.getByRole('checkbox', { name: 'Read the handbook, overdue, was due 10 January' })).toBeTruthy();
    expect(screen.getByText('1 more later')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See all' }).getAttribute('href')).toBe('/teachers/t-tina/my-training?tab=onboarding');
  });

  it('before the start date says nothing is due yet, and when they start', async () => {
    server.page = page(GROUPS.map(g => ({ ...g, state: 'later' as const, tasks: g.tasks.map(t => ({ ...t, overdue: false })) })), { started: false, today: '2026-12-20' });
    openCard();
    expect(await screen.findByText('Nothing due yet. You start on 4 January 2027.')).toBeTruthy();
  });

  it('keeps a ticked row in place, and goes on the last tick of all with “All tasks done”', async () => {
    server.page = page([{ key: 'week2', state: 'open', start: '2027-01-11', due: '2027-01-17', tasks: [task('Meet your buddy', 2), task('Order a uniform', 3)] }]);
    openCard();
    await screen.findByText('Meet your buddy');
    await act(async () => { fireEvent.click(box('Meet your buddy')); });
    expect(box('Meet your buddy').checked).toBe(true);
    expect(screen.getByText('My onboarding')).toBeTruthy();
    await act(async () => { fireEvent.click(box('Order a uniform')); });
    expect(screen.queryByText('My onboarding')).toBeNull();
    expect(toasts).toEqual([['All tasks done']]);
  });

  it('puts a failed tick back with “Couldn’t save that tick.” — Try again sends what was meant', async () => {
    server.tickFails = [new ApiError('Something went wrong', 500)];
    openCard();
    await screen.findByText('Meet your buddy');
    await act(async () => { fireEvent.click(box('Meet your buddy')); });
    expect(box('Meet your buddy').checked).toBe(false);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
    expect(server.ticks.map(t => (t.body as { done: boolean }).done)).toEqual([true, true]);
    expect(box('Meet your buddy').checked).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows no card once onboarding is complete, when they’ve left, with no tasks, or with everything ticked', async () => {
    for (const p of [page(GROUPS, { status: 'completed' }), page(GROUPS, { status: 'left' }), page([]),
      page(GROUPS.map(g => ({ ...g, tasks: g.tasks.map(t => ({ ...t, done: true })) })))]) {
      server.page = p;
      const v = openCard();
      await waitFor(() => expect(server.fetches).toBeGreaterThan(0));
      await act(async () => { await new Promise(r => setTimeout(r, 20)); });
      expect(screen.queryByText('My onboarding')).toBeNull();
      v.unmount();
      server.fetches = 0;
    }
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

  it('shows their Home card with each due task switched off — nothing can be ticked from the window', async () => {
    openCard();
    await screen.findByText('Read the handbook');
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    // Switched off, as a browser shows it: a disabled box can’t be tapped (and the server refuses a tick from the window anyway).
    expect(boxes.map(b => b.disabled)).toEqual([true, true, true]);
    expect(boxes.map(b => b.checked)).toEqual([false, false, false]);
  });
});
