import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff app → My training → the External training card (FB-163 slice 4; external-training.md BR-TRN-24, 25; AC-TRN-4;
// ADR 0095 §8; the designer's spec §3 and §10.6, words from §10.8). On Trainee, after the Onboarding card: a card with
// "⟨done⟩ of ⟨total⟩ done" for the mandatory courses, a bar and a line ("1 to do, 1 waiting", "2 to do", "1 waiting",
// "All attended"), or for optional courses only the line "2 optional courses" (", 1 waiting"); no card when the person has
// no live course. Its words come from the default read's `summary` alone (the screen does no counting). A failed read
// says "Couldn’t check your external training." with Retry, one line with onboarding's when both failed. The page runs
// for real; only the server's answers, the toast and the screen width are faked.

type Counts = { total: number; done: number; waiting: number; toDo: number };
const server = vi.hoisted(() => ({
  summary: { mandatory: { total: 0, done: 0, waiting: 0, toDo: 0 }, optional: { total: 0, done: 0, waiting: 0, toDo: 0 } } as { mandatory: Counts; optional: Counts },
  /** Reads of the training list that fail, in turn. */
  fails: [] as unknown[],
  /** A read waits for this when set (to see "Trying again…"). */
  hold: null as Promise<void> | null,
  onboardingFails: false,
  reads: [] as unknown[][],
}));
vi.mock('../../api/externalTraining.js', async orig => ({
  ...(await orig<typeof import('../../api/externalTraining.js')>()),
  fetchExternalTraining: async (...args: unknown[]) => {
    server.reads.push(args);
    if (server.hold) await server.hold;
    const fail = server.fails.shift();
    if (fail) throw fail;
    return { firstName: 'Tina', semester: '2027-S1', semesters: ['2027-S1', '2026-S2'], courses: [], summary: structuredClone(server.summary) };
  },
}));
vi.mock('../../api/staffOnboarding.js', async orig => ({
  ...(await orig<typeof import('../../api/staffOnboarding.js')>()),
  fetchMyOnboardingPage: async () => {
    if (server.onboardingFails) throw new Error('offline');
    return { name: 'Tina', status: 'complete', today: '2027-01-12', dayOne: '2026-01-04', started: true, stepsKey: 'k', groups: [] };
  },
}));
vi.mock('../../api/sop-observations.js', async orig => ({
  ...(await orig<typeof import('../../api/sop-observations.js')>()),
  fetchMyTraining: async () => ({ asTrainee: [], asTrainer: [] }),
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-tina', name: 'Tina', color: '#7c3aed' }],
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
const { default: TeacherMyTrainingPage } = await import('../../pages/TeacherMyTrainingPage.js');

const counts = (total: number, done: number, waiting: number, toDo: number): Counts => ({ total, done, waiting, toDo });
const NONE = counts(0, 0, 0, 0);
const openMyTraining = (at = '/teachers/t-tina/my-training') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/teachers/:id/my-training" element={<TeacherMyTrainingPage />} />
        <Route path="/teachers/:id/my-training/external" element={<p>The External training page</p>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const card = () => screen.queryByRole('link', { name: /^External training/ });
/** The SOP list has answered (its empty state), so the page has settled. */
const settled = async () => { await screen.findByRole('heading', { level: 1, name: 'My training' }); await waitFor(() => expect(server.reads.length).toBeGreaterThan(0)); };

beforeEach(() => {
  server.summary = { mandatory: NONE, optional: NONE };
  server.fails = [];
  server.hold = null;
  server.onboardingFails = false;
  server.reads = [];
  localStorage.setItem('user', JSON.stringify({ id: 'u-tina', email: 'x@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-tina' }));
});
afterEach(() => { cleanup(); localStorage.clear(); window.name = ''; });

describe('My training → the External training card — the counts (AC-TRN-4)', () => {
  it('reads “1 of 3 done” and “1 to do, 1 waiting” for three mandatory courses with one done and one waiting, and opens the External training page', async () => {
    server.summary = { mandatory: counts(3, 1, 1, 1), optional: counts(2, 0, 0, 2) };
    openMyTraining();
    const link = await screen.findByRole('link', { name: 'External training, 1 of 3 done' });
    expect(link).toHaveTextContent('External training');
    expect(link).toHaveTextContent('1 of 3 done');
    expect(link).toHaveTextContent('1 to do, 1 waiting');
    // The default read: this semester, for the person whose app it is.
    expect(server.reads[0][0]).toBe('t-tina');
    expect(server.reads[0][1] ?? null).toBeNull();
    await act(async () => { fireEvent.click(link); });
    expect(await screen.findByText('The External training page')).toBeInTheDocument();
  });

  it('says only what is left — “2 to do” with nothing waiting, “1 waiting” with nothing to do, never “0 to do”', async () => {
    server.summary = { mandatory: counts(3, 1, 0, 2), optional: NONE };
    const first = openMyTraining();
    expect(await screen.findByRole('link', { name: 'External training, 1 of 3 done' })).toHaveTextContent('2 to do');
    expect(card()).not.toHaveTextContent('waiting');
    first.unmount();
    server.summary = { mandatory: counts(3, 2, 1, 0), optional: NONE };
    openMyTraining();
    const link = await screen.findByRole('link', { name: 'External training, 2 of 3 done' });
    expect(link).toHaveTextContent('1 waiting');
    expect(link).not.toHaveTextContent('to do');
  });

  it('reads “Done” and “All attended” once every mandatory course is done, even with optional ones not done', async () => {
    server.summary = { mandatory: counts(3, 3, 0, 0), optional: counts(2, 0, 0, 2) };
    openMyTraining();
    const link = await screen.findByRole('link', { name: 'External training, all 3 done' });
    expect(link).toHaveTextContent('Done');
    expect(link).toHaveTextContent('All attended');
    expect(link).not.toHaveTextContent('of 3 done');
  });

  it('with only optional courses shows no count — “2 optional courses”, “1 optional course”, and “2 optional courses, 1 waiting”', async () => {
    server.summary = { mandatory: NONE, optional: counts(2, 0, 0, 2) };
    let page = openMyTraining();
    let link = await screen.findByRole('link', { name: 'External training, 2 optional courses' });
    expect(link).toHaveTextContent('2 optional courses');
    expect(link).not.toHaveTextContent(/of \d+ done|Done|to do/);
    page.unmount();
    server.summary = { mandatory: NONE, optional: counts(1, 0, 0, 1) };
    page = openMyTraining();
    link = await screen.findByRole('link', { name: 'External training, 1 optional course' });
    expect(link).toHaveTextContent('1 optional course');
    page.unmount();
    server.summary = { mandatory: NONE, optional: counts(2, 0, 1, 1) };
    openMyTraining();
    link = await screen.findByRole('link', { name: /^External training, 2 optional courses/ });
    expect(link).toHaveTextContent('2 optional courses, 1 waiting');
  });

  it('shows no card when the person has no course on their list — both totals are 0 (BR-TRN-25)', async () => {
    openMyTraining();
    await settled();
    // Let the read's answer render before looking.
    await act(async () => { await Promise.resolve(); });
    expect(card()).toBeNull();
    expect(screen.queryByText(/Couldn’t check your external training/)).toBeNull();
  });

  it('shows the card only on Trainee, not on Trainer', async () => {
    server.summary = { mandatory: counts(3, 1, 1, 1), optional: NONE };
    openMyTraining();
    expect(await screen.findByRole('link', { name: 'External training, 1 of 3 done' })).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('tab', { name: /^Trainer/ })); });
    await waitFor(() => expect(card()).toBeNull());
  });
});

describe('My training → the External training card — when it can’t be read', () => {
  it('says “Couldn’t check your external training.” with Retry — “Trying again…” while it reads — and shows the card once it answers', async () => {
    server.summary = { mandatory: counts(3, 1, 1, 1), optional: NONE };
    server.fails = [new Error('offline')];
    openMyTraining();
    const line = await screen.findByText(/Couldn’t check your external training\./);
    expect(card()).toBeNull();
    let release!: () => void;
    server.hold = new Promise<void>(r => { release = r; });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })); });
    expect(await screen.findByRole('button', { name: 'Trying again…' })).toBeInTheDocument();
    server.hold = null;
    await act(async () => { release(); });
    expect(await screen.findByRole('link', { name: 'External training, 1 of 3 done' })).toBeInTheDocument();
    expect(line).not.toBeInTheDocument();
  });

  it('says it once — “Couldn’t check your onboarding and external training.” — when onboarding failed too', async () => {
    server.onboardingFails = true;
    server.fails = [new Error('offline')];
    openMyTraining();
    expect(await screen.findByText(/Couldn’t check your onboarding and external training\./)).toBeInTheDocument();
    expect(screen.queryByText(/Couldn’t check your onboarding\./)).toBeNull();
    expect(screen.queryByText(/Couldn’t check your external training\./)).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
  });
});

// Only the person reads their own external training (ADR 0095 §8: the server refuses anyone else). A manager opening
// someone's My training outside View Staff App would only be refused, so the card isn't asked for there at all.
describe('My training → the External training card — on someone else’s My training', () => {
  const signInAs = (teacherId: string | null, role = 'USER') =>
    localStorage.setItem('user', JSON.stringify({ id: 'u-x', email: 'x@kindertech.test', name: 'X', role, teacherId }));

  it('shows no External training card, and never reads it, when a manager opens someone else’s My training outside View Staff App', async () => {
    signInAs('t-boss');
    server.summary = { mandatory: counts(3, 1, 1, 1), optional: NONE };
    openMyTraining();
    await screen.findByRole('heading', { level: 1, name: 'My training' });
    expect(await screen.findByText('No training yet')).toBeInTheDocument();
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    expect(server.reads).toEqual([]);
    expect(card()).toBeNull();
    expect(screen.queryByText(/Couldn’t check your (onboarding and )?external training/)).toBeNull();
  });

  it('shows the card in View Staff App, read for the person whose app it is', async () => {
    signInAs(null, 'ADMIN');
    window.name = 'kc-staff-app-t-tina';
    server.summary = { mandatory: counts(3, 1, 1, 1), optional: NONE };
    openMyTraining();
    expect(await screen.findByRole('link', { name: 'External training, 1 of 3 done' })).toBeInTheDocument();
    expect(server.reads[0][0]).toBe('t-tina');
  });
});
