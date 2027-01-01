import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// Staff app → a course → Send proof (FB-163 slice 4; external-training.md BR-TRN-13 to 15, 28; ADR 0095 §8; the
// designer's spec §6 and §10.4, words from §10.8): /teachers/:id/my-training/external/:courseId/proof. Photos or documents,
// the date attended and a note. The date is limited to the days the server takes, from the course read: `max` today (the
// server's, not the device's), `min` the oldest open period's first day (`sendFor`), and for a once-only course `max`
// only. A date outside them stays as typed and says why, in the first of: in the future, before `min`, its period already
// done, a proof for it already waiting (+ " Pick a date in ⟨the one open period⟩."), or "Counts for ⟨period⟩." when it
// counts for another period than the one shown. Send stays off until there is a file and a good date, saying what's
// missing. After the last working day, or with nothing to send, a state card replaces the form. The page runs for real;
// only the server's answers and the toast are faked.

type Frequency = 'SEMESTER' | 'YEAR' | 'ONCE';
interface SendFor { semester: string; from: string; to: string; state: 'OPEN' | 'DONE' | 'WAITING'; countsForShown: boolean }

const server = vi.hoisted(() => ({
  course: null as unknown,
  courseReads: [] as unknown[][],
  sends: [] as unknown[][],
  sendFails: [] as unknown[],
  toasts: [] as unknown[][],
}));
vi.mock('../../api/externalTraining.js', async orig => ({
  ...(await orig<typeof import('../../api/externalTraining.js')>()),
  fetchExternalCourse: async (...args: unknown[]) => { server.courseReads.push(args); return structuredClone(server.course); },
  sendTrainingProof: async (...args: unknown[]) => {
    server.sends.push(args);
    const fail = server.sendFails.shift();
    if (fail) throw fail;
    return { id: 'p-new' };
  },
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { server.toasts.push(a); } }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-tina', name: 'Tina', color: '#7c3aed' }],
}));
const { default: TeacherSendProofPage } = await import('../../pages/externalTraining/TeacherSendProofPage.js');
const { forgetAllDrafts } = await import('../../utils/formDrafts.js');

const S1: SendFor = { semester: '2026-S1', from: '2026-01-01', to: '2026-06-30', state: 'OPEN', countsForShown: false };
const S2: SendFor = { semester: '2026-S2', from: '2026-07-01', to: '2026-08-10', state: 'OPEN', countsForShown: true };
/** First aid (once a semester) on Jul – Dec 2026, today 10 Aug: last semester and this one open to send for. */
const coursePage = (over: Record<string, unknown> = {}, courseOver: Record<string, unknown> = {}, frequency: Frequency = 'SEMESTER') => ({
  firstName: 'Tina', semester: '2026-S2', semesters: ['2026-S2', '2026-S1'], today: '2026-08-10', canSend: true,
  course: { id: 'c-first-aid', name: 'First aid & CPR', mandatory: true, frequency, removed: false, status: 'TO_DO', done: null, reason: null, waitingFor: null, ...courseOver },
  periodEnd: '2026-12-31', proofs: [], sendFor: [S1, S2], ...over,
});

const COURSE = '/teachers/t-tina/my-training/external/c-first-aid';
function Here() { const l = useLocation(); return <output data-testid="here">{l.pathname + l.search}</output>; }
const open = (at = `${COURSE}/proof`, qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => render(
  <QueryClientProvider client={qc}>
    <MemoryRouter initialEntries={[COURSE, at]} initialIndex={1}>
      <Here />
      <Routes>
        <Route path="/teachers/:id/my-training/external/:courseId" element={<p>The course page</p>} />
        <Route path="/teachers/:id/my-training/external/:courseId/proof" element={<TeacherSendProofPage />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const here = () => screen.getByTestId('here').textContent!;
const ready = () => screen.findByLabelText(/Date attended/);
const dateBox = () => screen.getByLabelText(/Date attended/) as HTMLInputElement;
const typeDate = (day: string) => act(async () => { fireEvent.change(dateBox(), { target: { value: day } }); });
const sendButton = () => screen.getByRole('button', { name: /^(Send proof|Sending…)$/ });
const isOff = (el: HTMLElement) => el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
const pdf = (name = 'certificate.pdf') => new File(['%PDF-1.4'], name, { type: 'application/pdf' });
/** Picks files through the form's own file input, as the phone's chooser would. */
const addFiles = (...files: File[]) => act(async () => { fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files } }); });
/** Every File anywhere in what was sent. */
const filesIn = (value: unknown): File[] => value instanceof File ? [value]
  : Array.isArray(value) ? value.flatMap(filesIn)
  : value && typeof value === 'object' ? Object.values(value).flatMap(filesIn) : [];

beforeEach(() => {
  server.course = coursePage();
  server.courseReads = [];
  server.sends = [];
  server.sendFails = [];
  server.toasts = [];
  // A kept draft (files and all) lives in memory too: each test starts with an empty form.
  forgetAllDrafts();
  localStorage.clear();
  localStorage.setItem('user', JSON.stringify({ id: 'u-tina', email: 'x@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-tina' }));
  Element.prototype.scrollIntoView = () => {};
  URL.createObjectURL = () => 'blob:picked';
  URL.revokeObjectURL = () => {};
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Send proof — the form', () => {
  it('asks for “Photos or documents”, “Date attended” and a “Note”, under the title “Send proof” and the course’s name', async () => {
    open();
    await ready();
    expect(screen.getByRole('heading', { level: 1, name: 'Send proof' })).toBeInTheDocument();
    expect(screen.getByText('First aid & CPR')).toBeInTheDocument();
    expect(screen.getByText('Photos or documents')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g. Who ran the course')).toBeInTheDocument();
    expect(server.courseReads[0].slice(0, 2)).toEqual(['t-tina', 'c-first-aid']);
  });

  it('limits the date to the days the server takes — from the oldest open period’s first day up to the server’s today; a once-only course up to today only', async () => {
    let view = open();
    await ready();
    expect(dateBox().type).toBe('date');
    expect(dateBox().max).toBe('2026-08-10');
    expect(dateBox().min).toBe('2026-01-01');
    view.unmount();
    server.course = coursePage({ sendFor: null, periodEnd: null }, {}, 'ONCE');
    view = open();
    await ready();
    expect(dateBox().max).toBe('2026-08-10');
    expect(dateBox().min).toBe('');
  });

  it('keeps Send off saying what is missing — “Add a photo or document.”, then “Add the date you attended.” — and sends a good proof: “Proof sent”, and the course page in its place', async () => {
    open();
    await ready();
    expect(screen.getByText('Add a photo or document.')).toBeInTheDocument();
    expect(isOff(sendButton())).toBe(true);
    await addFiles(pdf());
    expect(await screen.findByText('Add the date you attended.')).toBeInTheDocument();
    expect(isOff(sendButton())).toBe(true);
    await typeDate('2026-08-01');
    await waitFor(() => expect(isOff(sendButton())).toBe(false));
    await act(async () => { fireEvent.click(sendButton()); });
    await waitFor(() => expect(server.sends).toHaveLength(1));
    const [teacherId, ...rest] = server.sends[0];
    expect(teacherId).toBe('t-tina');
    expect(JSON.stringify(rest)).toContain('"c-first-aid"');
    expect(JSON.stringify(rest)).toContain('"2026-08-01"');
    expect(filesIn(rest).map(f => f.name)).toEqual(['certificate.pdf']);
    await waitFor(() => expect(server.toasts.map(t => t[0])).toContain('Proof sent'));
    expect(here().split('?')[0]).toBe(COURSE);
  });

  it('shows the server’s refusal in red above Send and keeps everything as it was', async () => {
    server.sendFails = [new ApiError('A proof of this course is already waiting for approval.', 409)];
    open();
    await ready();
    await addFiles(pdf());
    await typeDate('2026-08-01');
    await waitFor(() => expect(isOff(sendButton())).toBe(false));
    await act(async () => { fireEvent.click(sendButton()); });
    expect(await screen.findByText('A proof of this course is already waiting for approval.')).toBeInTheDocument();
    expect(dateBox().value).toBe('2026-08-01');
    expect(here()).toBe(`${COURSE}/proof`);
  });
});

describe('Send proof — the note', () => {
  it('says “Use 500 characters or fewer. This has 501.” under a note that is too long, tied to the field, and keeps Send off', async () => {
    open();
    await ready();
    await addFiles(pdf());
    await typeDate('2026-08-01');
    await waitFor(() => expect(isOff(sendButton())).toBe(false));
    const note = screen.getByPlaceholderText('e.g. Who ran the course');
    await act(async () => { fireEvent.change(note, { target: { value: 'x'.repeat(501) } }); });
    const line = await screen.findByText('Use 500 characters or fewer. This has 501.');
    expect((note.getAttribute('aria-describedby') ?? '').split(' '), 'the note points at its line').toContain(line.closest('[id]')?.id ?? '(the line has no id)');
    expect(note).toHaveValue('x'.repeat(501));
    expect(isOff(sendButton())).toBe(true);
  });
});

describe('Send proof — the date attended (BR-TRN-15)', () => {
  it('refuses a day after today — “The date can’t be in the future.” — and one before the first day that may be sent — “Pick a date on or after 1 Jan 2026.” — keeping the date as typed', async () => {
    open();
    await ready();
    await addFiles(pdf());
    await typeDate('2026-08-11');
    expect((await screen.findAllByText('The date can’t be in the future.')).length).toBeGreaterThan(0);
    expect(dateBox().value).toBe('2026-08-11');
    expect(dateBox()).toHaveAttribute('aria-invalid', 'true');
    expect(isOff(sendButton())).toBe(true);
    await typeDate('2025-12-31');
    expect((await screen.findAllByText('Pick a date on or after 1 Jan 2026.')).length).toBeGreaterThan(0);
    expect(dateBox().value).toBe('2025-12-31');
    expect(isOff(sendButton())).toBe(true);
  });

  it('refuses a day in a period already done or with a proof waiting, pointing to the one period left — “Jan – Jun 2026 is already done. Pick a date in Jul – Dec 2026.”', async () => {
    server.course = coursePage({ sendFor: [{ ...S1, state: 'DONE' }, S2] });
    let view = open();
    await ready();
    await addFiles(pdf());
    await typeDate('2026-03-01');
    expect((await screen.findAllByText('Jan – Jun 2026 is already done. Pick a date in Jul – Dec 2026.')).length).toBeGreaterThan(0);
    expect(isOff(sendButton())).toBe(true);
    view.unmount();
    server.course = coursePage({ sendFor: [{ ...S1, state: 'WAITING' }, S2] });
    view = open();
    await ready();
    await typeDate('2026-03-01');
    expect((await screen.findAllByText('A proof for Jan – Jun 2026 is already waiting. Pick a date in Jul – Dec 2026.')).length).toBeGreaterThan(0);
    view.unmount();
    // Yearly: the period is the year.
    server.course = coursePage({
      semester: '2027-S1', today: '2027-03-10', periodEnd: '2027-12-31',
      sendFor: [{ ...S1, state: 'DONE' }, { ...S2, to: '2026-12-31', state: 'DONE' }, { semester: '2027-S1', from: '2027-01-01', to: '2027-03-10', state: 'OPEN', countsForShown: true }],
    }, {}, 'YEAR');
    open();
    await ready();
    await typeDate('2026-10-01');
    expect((await screen.findAllByText('2026 is already done. Pick a date in 2027.')).length).toBeGreaterThan(0);
  });

  it('says which period a good date counts for when it isn’t the one shown — “Counts for Jan – Jun 2026.” — and nothing for one in the period shown', async () => {
    open();
    await ready();
    await addFiles(pdf());
    await typeDate('2026-03-01');
    expect(await screen.findByText('Counts for Jan – Jun 2026.')).toBeInTheDocument();
    expect(dateBox()).not.toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(isOff(sendButton())).toBe(false));
    await typeDate('2026-08-01');
    await waitFor(() => expect(screen.queryByText(/^Counts for/)).toBeNull());
  });
});

describe('Send proof — when there is nothing to send', () => {
  it('after their last working day shows “You can’t send proofs after your last working day.” instead of the form', async () => {
    server.course = coursePage({ canSend: false });
    open();
    expect(await screen.findByText('You can’t send proofs after your last working day.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Date attended/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send proof' })).toBeNull();
  });

  it('says “There’s nothing to send for this course now.” for a course done, waiting, no longer on their list or with no period open — “Open the course” goes to it in this page’s place', async () => {
    for (const [what, page] of [
      ['done', coursePage({}, { status: 'DONE', done: { source: 'TICK', on: '2026-08-01' } })],
      ['waiting', coursePage({}, { status: 'WAITING' })],
      ['no longer on their list', coursePage({ sendFor: [] }, { removed: true })],
      ['no period open', coursePage({ sendFor: [{ ...S1, state: 'DONE' }, { ...S2, state: 'WAITING' }] })],
    ] as const) {
      server.course = page;
      const view = open();
      expect(await screen.findByText('There’s nothing to send for this course now.'), what).toBeInTheDocument();
      expect(screen.queryByLabelText(/Date attended/), what).toBeNull();
      view.unmount();
    }
    server.course = coursePage({}, { status: 'WAITING' });
    open();
    const openCourse = await screen.findByRole('button', { name: 'Open the course' });
    await act(async () => { fireEvent.click(openCourse); });
    expect(here().split('?')[0]).toBe(COURSE);
  });
});

describe('Send proof — what a send refreshes (ARCHITECTURE §8)', () => {
  it('refreshes the person’s staff record read and their own training pages after a proof is sent', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(['training-records', 't-tina', 'current'], { held: true });
    qc.setQueryData(['external-training', 't-tina', 'current'], { held: true });
    const stale = (key: unknown[]) => qc.getQueryState(key)?.isInvalidated ?? false;
    open(undefined, qc);
    await ready();
    await addFiles(pdf());
    await typeDate('2026-08-01');
    await waitFor(() => expect(isOff(sendButton())).toBe(false));
    await act(async () => { fireEvent.click(sendButton()); });
    await waitFor(() => expect(server.sends).toHaveLength(1));
    await waitFor(() => expect(stale(['external-training', 't-tina', 'current'])).toBe(true));
    await waitFor(() => expect(stale(['training-records', 't-tina', 'current'])).toBe(true));
  });
});
