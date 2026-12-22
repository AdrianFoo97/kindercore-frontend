import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { DatedTask, OnboardingGroup, StaffOnboardingPageData } from '../../api/staffOnboarding.js';

// HR → Staff onboarding → one person (FB-109; ADR 0043; staff-onboarding.md BR-ONB-27 to 34; UI-CONVENTIONS §5 "Staff
// onboarding" → "HR's page for one person"): a tick saves that one task with its list's key and the counts follow without
// the page reloading or re-sorting (HR's list is refreshed by its exact key); Complete onboarding waits, with the reason,
// until both lists are done; Mark all and Update steps ask first; the completed / left states. Only the server's answers
// and the message pop-up are faked.

const server = vi.hoisted(() => ({
  page: null as unknown,
  fetches: 0,
  calls: [] as unknown[][],
  fail: null as unknown,
  fetchFail: null as unknown,
}));
vi.mock('../../api/staffOnboarding.js', async orig => {
  const real = await orig<typeof import('../../api/staffOnboarding.js')>();
  const call = (name: string) => async (...args: unknown[]) => {
    server.calls.push([name, ...args]);
    const f = server.fail; server.fail = null;
    if (f) throw f;
    return { ok: true };
  };
  return {
    ...real,
    fetchStaffOnboardingPage: async () => { server.fetches++; if (server.fetchFail) throw server.fetchFail; return structuredClone(server.page); },
    tickHrTask: call('tickHr'), tickOwnTask: call('tickOwn'), markAllOnboardingDone: call('markAll'),
    updateOnboardingSteps: call('update'), completeStaffOnboarding: call('complete'),
  };
});
const toasts = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { toasts.push(a); } }) }));
const { default: StaffOnboardingPersonPage } = await import('../../pages/staffOnboarding/StaffOnboardingPersonPage.js');

const task = (name: string, list: 'hr' | 'own', index: number, over: Partial<DatedTask> = {}): DatedTask =>
  ({ task: name, done: false, list, index, overdue: false, ...over });
const GROUPS: OnboardingGroup[] = [
  { key: 'week1', state: 'open', start: '2027-01-04', due: '2027-01-10', tasks: [task('Set up payroll', 'hr', 0), task('Read the handbook', 'own', 0)] },
  { key: 'month1', state: 'later', start: '2027-01-18', due: '2027-02-03', tasks: [task('Probation check-in', 'hr', 1)] },
];
const pageData = (over: Partial<StaffOnboardingPageData> = {}): StaffOnboardingPageData => ({
  teacher: { id: 't-tina', name: 'Tina Tan', positionName: 'Teacher', phone: '0123456789' },
  status: 'onboarding', today: '2027-01-06', dayOne: '2027-01-04', started: true,
  summary: {
    period: { kind: 'in', key: 'week1' }, nextDue: '2027-01-10',
    overdue: { hr: 0, own: 0 }, done: { hr: 0, own: 0 }, total: { hr: 2, own: 1 },
  },
  groups: GROUPS, stepsKey: { hr: 'hr-key', own: 'own-key' }, update: { hr: null, own: null }, ...over,
});

let qc: QueryClient;
const open = () => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/hr/onboarding', '/hr/onboarding/t-tina']} initialIndex={1}>
        <Routes>
          <Route path="/hr/onboarding/:teacherId" element={<StaffOnboardingPersonPage />} />
          <Route path="/hr/onboarding" element={<p>HR’s list</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
const completeBtn = () => screen.getByRole('button', { name: /^Complete onboarding|^Completing/ });
const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;

beforeEach(() => {
  server.page = pageData(); server.fetches = 0; server.calls = []; server.fail = null; server.fetchFail = null; toasts.length = 0;
});

describe('Staff onboarding — one person’s page', () => {
  it('shows their name, position and period, both lists under small headings, and Complete onboarding off with what’s left', async () => {
    open();
    expect(await screen.findByRole('heading', { name: 'Tina Tan' })).toBeTruthy();
    expect(screen.getByText(/^Teacher · Week 1 · Started/)).toBeTruthy();
    expect(screen.getAllByText('HR tasks').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Their own tasks').length).toBeGreaterThan(0);
    expect(completeBtn().getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('2 HR tasks and 1 of their own left.')).toBeTruthy();
    fireEvent.click(completeBtn());
    expect(server.calls).toEqual([]);
  });

  it('sends a tick with that list’s key, and the counts follow without reloading or re-sorting the page — HR’s list refreshes by its exact key', async () => {
    open();
    await screen.findByRole('heading', { name: 'Tina Tan' });
    const spy = vi.spyOn(qc, 'invalidateQueries');
    fireEvent.click(box('Read the handbook'));
    await waitFor(() => expect(server.calls).toEqual([['tickOwn', 't-tina', { index: 0, done: true, stepsKey: 'own-key' }]]));
    await waitFor(() => expect(screen.getByText('2 HR tasks left.')).toBeTruthy());
    fireEvent.click(box('Set up payroll'));
    await waitFor(() => expect(server.calls[1]).toEqual(['tickHr', 't-tina', { index: 0, done: true, stepsKey: 'hr-key' }]));
    await waitFor(() => expect(screen.getByText('1 HR task left.')).toBeTruthy());
    expect(server.fetches).toBe(1); // the page itself isn't asked for again
    expect(spy).toHaveBeenCalledWith({ queryKey: ['staff-onboarding'], exact: true });
    expect(spy.mock.calls.some(([f]) => (f as { queryKey?: unknown[] }).queryKey?.[0] === 'staff-onboarding' && !(f as { exact?: boolean }).exact)).toBe(false);
  });

  it('completes onboarding once both lists are done, and goes back to HR’s list', async () => {
    server.page = pageData({ summary: { ...pageData().summary, done: { hr: 2, own: 1 } } });
    open();
    await screen.findByRole('heading', { name: 'Tina Tan' });
    expect(completeBtn().getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(completeBtn());
    expect(await screen.findByText('HR’s list')).toBeTruthy();
    expect(server.calls).toEqual([['complete', 't-tina']]);
    expect(toasts).toContainEqual(['Onboarding complete']);
  });

  it('shows the server’s refusal to complete under the button, and on a 409 loads the latest page', async () => {
    server.page = pageData({ summary: { ...pageData().summary, done: { hr: 2, own: 1 } } });
    open();
    await screen.findByRole('heading', { name: 'Tina Tan' });
    server.fail = new ApiError('Tina’s steps changed. Check the list again.', 409, 'STEPS_CHANGED');
    fireEvent.click(completeBtn());
    expect((await screen.findByRole('alert')).textContent).toBe('Tina’s steps changed. Check the list again.');
    await waitFor(() => expect(server.fetches).toBe(2));
    expect(screen.getByRole('heading', { name: 'Tina Tan' })).toBeTruthy(); // still here
  });

  it('asks before marking all HR tasks done — how many, and how many aren’t due yet — then loads the page afresh', async () => {
    open();
    await screen.findByRole('heading', { name: 'Tina Tan' });
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Tina Tan' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark all HR tasks done…' }));
    expect(screen.getByText('Mark all HR tasks done?')).toBeTruthy();
    expect(screen.getByText('This ticks 2 of HR’s tasks for Tina. 1 isn’t due yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark all done' }));
    await waitFor(() => expect(server.calls).toEqual([['markAll', 't-tina', 'hr']]));
    await waitFor(() => expect(server.fetches).toBe(2));
    expect(toasts).toContainEqual(['Tasks ticked']);
  });

  it('offers “Update to latest steps” when Settings changed, saying what changes and what will be overdue at once', async () => {
    server.page = pageData({ update: { hr: { added: 2, removed: 1, overdue: 1 }, own: null } });
    open();
    expect(await screen.findByText('The steps in Settings have changed since Tina’s list was made.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update to latest steps' }));
    expect(screen.getByText('HR tasks: 2 added, 1 removed.')).toBeTruthy();
    expect(screen.getByText('Ticks stay on steps that still match.')).toBeTruthy();
    expect(screen.getByText('1 task will be overdue straight away.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update steps' }));
    await waitFor(() => expect(server.calls).toEqual([['update', 't-tina', ['hr']]]));
    expect(toasts).toContainEqual(['Steps updated']);
  });

  it('with no HR tasks yet offers to add them from Settings, and Complete waits for them', async () => {
    server.page = pageData({
      groups: [GROUPS[0]].map(g => ({ ...g, tasks: g.tasks.filter(t => t.list === 'own') })),
      summary: { ...pageData().summary, total: { hr: 0, own: 1 }, done: { hr: 0, own: 1 } },
      update: { hr: { added: 3, removed: 0, overdue: 0 }, own: null },
    });
    open();
    expect(await screen.findByText('No HR tasks yet.')).toBeTruthy();
    expect(screen.getByText('Set up the HR tasks first.')).toBeTruthy();
    expect(screen.queryByText(/have changed since/)).toBeNull(); // the empty HR list is offered on its own
    fireEvent.click(screen.getByRole('button', { name: 'Add steps from Settings' }));
    await waitFor(() => expect(server.calls).toEqual([['update', 't-tina', ['hr']]]));
  });

  it('says their onboarding is complete, or that they’re no longer onboarding, by first name — with the way back', async () => {
    server.page = pageData({ status: 'completed' });
    const first = open();
    expect(await screen.findByText('Tina’s onboarding is complete.')).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    first.unmount();
    server.page = pageData({ status: 'left' });
    open();
    expect(await screen.findByText('Tina is no longer onboarding.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Staff onboarding' }));
    expect(await screen.findByText('HR’s list')).toBeTruthy();
  });
});

describe('Staff onboarding — one person’s page, when it can’t load', () => {
  it('says someone not on the staff list isn’t there, asking once — with the way back to HR’s list', async () => {
    server.fetchFail = new ApiError('Not found', 404);
    open();
    expect(await screen.findByText('This person isn’t on the staff list.')).toBeTruthy();
    expect(server.fetches).toBe(1); // a 404 isn't asked again
    fireEvent.click(screen.getByRole('button', { name: 'Back to Staff onboarding' }));
    expect(await screen.findByText('HR’s list')).toBeTruthy();
  });
});
