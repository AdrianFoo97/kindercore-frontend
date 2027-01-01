import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// Staff app → My training → External training: the list page and a course's page (FB-163 slice 4; external-training.md
// BR-TRN-15, 18, 19, 24 to 27; AC-TRN-15; ADR 0095 §8; the designer's spec §4, §5 and §10, words from §10.8).
// The list (/teachers/:id/my-training/external[?semester=]): a period picker, then groups by how often a course is needed
// ("This semester", "This year", "Once only"; for an earlier semester "Jul – Dec 2026", "2026", "Once only"), mandatory
// rows first, then a last group "No longer on your list". Each row: the course, "Mandatory" / "Optional" (history: how
// often), its status word, a "Why: …" note, and "Sent for ⟨period⟩, waiting" when a proof waits for another period. Dates
// carry the year only when it isn't the shown semester's. The course page (…/external/:courseId): the status card and its
// lines, Send proof when there is something to send, the proofs sent with Withdraw proof on a waiting one — off in someone
// else's app and after the last working day. Withdrawing the last thing a history course had answers 404: back to the
// list, in its place, with "Proof withdrawn". The screens do no semester maths: they read status, waitingFor, periodEnd,
// countsForShown and today from the server. The pages run for real; only the server's answers and the toast are faked.

type Status = 'TO_DO' | 'WAITING' | 'NOT_APPROVED' | 'DONE' | 'NOT_DONE';
type Frequency = 'SEMESTER' | 'YEAR' | 'ONCE';
interface Course {
  id: string; name: string; mandatory: boolean; frequency: Frequency; removed: boolean; status: Status;
  done: { source: 'TICK' | 'PROOF'; on: string } | null; reason: string | null; waitingFor: string | null;
}
interface Proof {
  id: string; semester: string; attendedOn: string; sentAt: string; status: 'WAITING' | 'APPROVED' | 'REJECTED'; note: string | null;
  reason: string | null; countsForShown: boolean; files: { id: string; kind: string; name: string }[];
}
interface SendFor { semester: string; from: string; to: string; state: 'OPEN' | 'DONE' | 'WAITING'; countsForShown: boolean }
interface CoursePage {
  firstName: string; semester: string; semesters: string[]; today: string; canSend: boolean; course: Course; periodEnd: string | null;
  proofs: Proof[]; sendFor: SendFor[] | null;
}

const SEMESTERS = ['2027-S1', '2026-S2', '2026-S1', '2025-S2', '2025-S1', '2024-S2'];
const ZERO = { total: 0, done: 0, waiting: 0, toDo: 0 };
const server = vi.hoisted(() => ({
  /** The list read by semester ('current' = no semester asked). */
  lists: {} as Record<string, unknown>,
  listFails: [] as unknown[],
  listReads: [] as unknown[][],
  /** The course read, in turn: each read takes the next answer (an Error is thrown); the last one stays. */
  courses: [] as unknown[],
  courseReads: [] as unknown[][],
  withdrawals: [] as unknown[][],
  withdrawFails: [] as unknown[],
  toasts: [] as unknown[][],
  /** While set, a list or course read waits for it (to see the page loading). */
  hold: null as Promise<void> | null,
}));
vi.mock('../../api/externalTraining.js', async orig => ({
  ...(await orig<typeof import('../../api/externalTraining.js')>()),
  fetchExternalTraining: async (teacherId: string, semester?: string | null) => {
    server.listReads.push([teacherId, semester ?? null]);
    if (server.hold) await server.hold;
    const fail = server.listFails.shift();
    if (fail) throw fail;
    return structuredClone(server.lists[semester ?? 'current']);
  },
  fetchExternalCourse: async (teacherId: string, courseId: string, semester?: string | null) => {
    server.courseReads.push([teacherId, courseId, semester ?? null]);
    if (server.hold) await server.hold;
    const answer = server.courses.length > 1 ? server.courses.shift() : server.courses[0];
    if (answer instanceof Error) throw answer;
    return structuredClone(answer);
  },
  withdrawTrainingProof: async (...args: unknown[]) => {
    server.withdrawals.push(args);
    const fail = server.withdrawFails.shift();
    if (fail) throw fail;
    return {};
  },
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { server.toasts.push(a); } }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-tina', name: 'Tina', color: '#7c3aed' }, { id: 't-aisyah', name: 'Aisyah', color: '#2563eb' }],
}));
const { default: TeacherExternalTrainingPage } = await import('../../pages/externalTraining/TeacherExternalTrainingPage.js');
const { default: TeacherExternalCoursePage } = await import('../../pages/externalTraining/TeacherExternalCoursePage.js');

const course = (over: Partial<Course> = {}): Course => ({
  id: 'c-first-aid', name: 'First aid & CPR', mandatory: true, frequency: 'SEMESTER', removed: false, status: 'TO_DO', done: null, reason: null, waitingFor: null, ...over,
});
const list = (courses: Course[], over: Record<string, unknown> = {}) => ({
  firstName: 'Tina', semester: '2027-S1', semesters: SEMESTERS, courses, summary: { mandatory: ZERO, optional: ZERO }, ...over,
});
const proof = (over: Partial<Proof> = {}): Proof => ({
  id: 'p-1', semester: '2027-S1', attendedOn: '2027-02-28', sentAt: '2027-03-03T02:00:00Z', status: 'WAITING', note: 'Run by the Red Crescent',
  reason: null, countsForShown: true, files: [{ id: 'f-1', kind: 'pdf', name: 'certificate.pdf' }], ...over,
});
/** A course page on Jan – Jun 2027, today 10 Mar: To do, with last semester and this one open to send for. */
const page = (over: Partial<CoursePage> = {}, courseOver: Partial<Course> = {}): CoursePage => ({
  firstName: 'Tina', semester: '2027-S1', semesters: SEMESTERS, today: '2027-03-10', canSend: true, course: course(courseOver), periodEnd: '2027-06-30', proofs: [],
  sendFor: [
    { semester: '2026-S2', from: '2026-07-01', to: '2026-12-31', state: 'OPEN', countsForShown: false },
    { semester: '2027-S1', from: '2027-01-01', to: '2027-03-10', state: 'OPEN', countsForShown: true },
  ],
  ...over,
});

const LIST = '/teachers/t-tina/my-training/external';
const COURSE = `${LIST}/c-first-aid`;
/** Where the app is, for checking where a press went. */
function Here() { const l = useLocation(); return <output data-testid="here">{l.pathname + l.search}</output>; }
/** The top bar's Back: the real history back (`replace` decides where it goes). */
function Back() { const go = useNavigate(); return <button type="button" onClick={() => go(-1)}>History back</button>; }
const open = (entries: string[], qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => render(
  <QueryClientProvider client={qc}>
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Here /><Back />
      <Routes>
        <Route path="/teachers/:id/my-training" element={<p>My training</p>} />
        <Route path="/teachers/:id/my-training/external" element={<TeacherExternalTrainingPage />} />
        <Route path="/teachers/:id/my-training/external/:courseId" element={<TeacherExternalCoursePage />} />
        <Route path="/teachers/:id/my-training/external/:courseId/proof" element={<p>The Send proof page</p>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const here = () => screen.getByTestId('here').textContent;
/** The row (its whole list item) that opens a course. */
const row = (courseId: string) => {
  const link = screen.getAllByRole('link').find(a => (a.getAttribute('href') ?? '').split('?')[0].endsWith(`/my-training/external/${courseId}`));
  if (!link) throw new Error(`No row for ${courseId}`);
  return link.closest('li') ?? link;
};
const rowOrder = () => screen.getAllByRole('link').map(a => (a.getAttribute('href') ?? '').split('?')[0]).filter(h => h.startsWith(`${LIST}/`)).map(h => h.slice(LIST.length + 1));
const groups = () => screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent);
/** Off: pressing it does nothing, and it says so to a screen reader. */
const isOff = (el: HTMLElement) => el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
const sendProof = () => screen.getByText('Send proof').closest('a, button') as HTMLElement;
const withdrawButton = () => screen.getByRole('button', { name: 'Withdraw proof' });
const signInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));

beforeEach(() => {
  server.lists = {};
  server.listFails = [];
  server.listReads = [];
  server.courses = [];
  server.courseReads = [];
  server.withdrawals = [];
  server.withdrawFails = [];
  server.toasts = [];
  server.hold = null;
  signInAs('t-tina');
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => { cleanup(); localStorage.clear(); window.name = ''; });

describe('External training — the list page', () => {
  it('groups the courses by how often they are needed, mandatory first, then “No longer on your list” — each with its status words', async () => {
    server.lists.current = list([
      course({ id: 'c-hygiene', name: 'Hygiene refresher', mandatory: false, status: 'WAITING' }),
      course({ id: 'c-first-aid' }),
      course({ id: 'c-phonics', name: 'Phonics', mandatory: false, frequency: 'YEAR', status: 'NOT_APPROVED', reason: 'Blurry photo' }),
      course({ id: 'c-cpr', name: 'CPR for children', frequency: 'YEAR', status: 'DONE', done: { source: 'TICK', on: '2027-02-12' } }),
      course({ id: 'c-safeguard', name: 'Child protection', frequency: 'ONCE', status: 'DONE', done: { source: 'PROOF', on: '2025-02-04' } }),
      course({ id: 'c-old', name: 'Old workshop', removed: true, status: 'WAITING' }),
    ]);
    open([LIST]);
    expect(await screen.findByRole('heading', { level: 1, name: 'External training' })).toBeInTheDocument();
    await screen.findByText('Old workshop');
    expect(server.listReads[0]).toEqual(['t-tina', null]);
    expect(groups()).toEqual(['This semester', 'This year', 'Once only', 'No longer on your list']);
    expect(rowOrder()).toEqual(['c-first-aid', 'c-hygiene', 'c-cpr', 'c-phonics', 'c-safeguard', 'c-old']);
    expect(row('c-first-aid')).toHaveTextContent('First aid & CPR');
    expect(row('c-first-aid')).toHaveTextContent('Mandatory');
    expect(row('c-first-aid')).toHaveTextContent('To do');
    expect(row('c-hygiene')).toHaveTextContent('Optional');
    expect(row('c-hygiene')).toHaveTextContent('Waiting for approval');
    // A date in the shown semester's year has no year; another year's has it.
    expect(row('c-cpr')).toHaveTextContent('Done 12 Feb');
    expect(row('c-cpr')).not.toHaveTextContent('2027');
    expect(row('c-safeguard')).toHaveTextContent('Done 4 Feb 2025');
    expect(row('c-phonics')).toHaveTextContent('Not approved');
    expect(row('c-phonics')).toHaveTextContent('Why: Blurry photo');
    // History: how often instead of Mandatory / Optional, since it isn't owed now.
    expect(row('c-old')).toHaveTextContent('Once a semester');
    expect(row('c-old')).toHaveTextContent('Waiting for approval');
    expect(row('c-old')).not.toHaveTextContent(/Mandatory|Optional/);
  });

  it('opens an earlier semester from the picker — groups “Jul – Dec 2026”, “2026”, “Once only”, a course not done then “Not done” — and keeps it in the address', async () => {
    server.lists.current = list([course()]);
    server.lists['2026-S2'] = list([
      course({ status: 'NOT_DONE' }),
      course({ id: 'c-phonics', name: 'Phonics', mandatory: false, frequency: 'YEAR', status: 'DONE', done: { source: 'TICK', on: '2026-10-09' } }),
      course({ id: 'c-safeguard', name: 'Child protection', frequency: 'ONCE', status: 'DONE', done: { source: 'PROOF', on: '2025-02-04' } }),
    ], { semester: '2026-S2' });
    open([LIST]);
    const picker = await screen.findByRole('combobox');
    expect(within(picker).getAllByRole('option').map(o => o.textContent)).toEqual(['Jan – Jun 2027', 'Jul – Dec 2026', 'Jan – Jun 2026', 'Jul – Dec 2025', 'Jan – Jun 2025', 'Jul – Dec 2024']);
    await act(async () => { fireEvent.change(picker, { target: { value: '2026-S2' } }); });
    await waitFor(() => expect(groups()).toEqual(['Jul – Dec 2026', '2026', 'Once only']));
    expect(server.listReads[server.listReads.length - 1]).toEqual(['t-tina', '2026-S2']);
    expect(here()).toBe(`${LIST}?semester=2026-S2`);
    expect(row('c-first-aid')).toHaveTextContent('Not done');
    expect(row('c-phonics')).toHaveTextContent('Done 9 Oct');
    expect(row('c-phonics')).not.toHaveTextContent('2026');
    expect(row('c-safeguard')).toHaveTextContent('Done 4 Feb 2025');
  });

  it('says on a row which other period a waiting proof is for — “Sent for Jul – Dec 2026, waiting”, yearly “Sent for 2026, waiting” — whatever its status', async () => {
    server.lists.current = list([
      course({ waitingFor: '2026-S2' }),
      course({ id: 'c-phonics', name: 'Phonics', mandatory: false, frequency: 'YEAR', status: 'NOT_APPROVED', reason: 'Wrong course', waitingFor: '2026-S1' }),
    ]);
    open([LIST]);
    await screen.findByText('Phonics');
    expect(row('c-first-aid')).toHaveTextContent('To do');
    expect(row('c-first-aid')).toHaveTextContent('Sent for Jul – Dec 2026, waiting');
    expect(row('c-phonics')).toHaveTextContent('Not approved');
    expect(row('c-phonics')).toHaveTextContent('Sent for 2026, waiting');
  });

  it('says “No outside training for your position.” with no course, “Nothing recorded for Jul – Dec 2026.” for an empty earlier semester, and only the history group when that is all there is', async () => {
    server.lists.current = list([]);
    let view = open([LIST]);
    expect(await screen.findByText('No outside training for your position.')).toBeInTheDocument();
    view.unmount();
    server.lists['2026-S2'] = list([], { semester: '2026-S2' });
    view = open([`${LIST}?semester=2026-S2`]);
    expect(await screen.findByText('Nothing recorded for Jul – Dec 2026.')).toBeInTheDocument();
    expect(server.listReads[server.listReads.length - 1]).toEqual(['t-tina', '2026-S2']);
    view.unmount();
    server.lists.current = list([course({ id: 'c-old', name: 'Old workshop', removed: true, status: 'DONE', done: { source: 'TICK', on: '2027-02-03' } })]);
    open([LIST]);
    await waitFor(() => expect(groups()).toEqual(['No longer on your list']));
    expect(screen.queryByText('No outside training for your position.')).toBeNull();
    expect(row('c-old')).toHaveTextContent('Done 3 Feb');
  });

  it('shows the title “External training” in every state — while the list loads and when it can’t be read', async () => {
    server.lists.current = list([course()]);
    let release!: () => void;
    server.hold = new Promise<void>(r => { release = r; });
    let view = open([LIST]);
    expect(await screen.findByRole('heading', { level: 1, name: 'External training' })).toBeInTheDocument();
    expect(screen.queryByText('First aid & CPR')).toBeNull();
    server.hold = null;
    await act(async () => { release(); });
    view.unmount();
    server.listFails = [new Error('offline')];
    view = open([LIST]);
    await screen.findByText('Couldn’t load your external training.');
    expect(screen.getByRole('heading', { level: 1, name: 'External training' })).toBeInTheDocument();
  });

  it('says “Couldn’t load your external training.” with Retry when the read fails, and shows the list once it answers', async () => {
    server.lists.current = list([course()]);
    server.listFails = [new Error('offline')];
    open([LIST]);
    expect(await screen.findByText('Couldn’t load your external training.')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })); });
    expect(await screen.findByText('First aid & CPR')).toBeInTheDocument();
  });

  it('on someone else’s app says “Viewing Aisyah’s training. Only Aisyah can send proof.” — the rows still open', async () => {
    signInAs('t-me');
    server.lists.current = list([course()], { firstName: 'Aisyah' });
    open(['/teachers/t-aisyah/my-training/external']);
    expect(await screen.findByText('Viewing Aisyah’s training. Only Aisyah can send proof.')).toBeInTheDocument();
    expect(server.listReads[0]).toEqual(['t-aisyah', null]);
    expect(screen.getAllByRole('link').some(a => a.getAttribute('href')?.startsWith('/teachers/t-aisyah/my-training/external/c-first-aid'))).toBe(true);
  });
});

describe('External training — a course’s page: its status', () => {
  it('for a course to do says “Mandatory, once a semester” and “By 30 Jun”, and offers Send proof, which opens the Send proof page', async () => {
    server.courses = [page()];
    open([LIST, COURSE]);
    expect(await screen.findByRole('heading', { level: 1, name: 'First aid & CPR' })).toBeInTheDocument();
    expect(server.courseReads[0]).toEqual(['t-tina', 'c-first-aid', null]);
    expect(screen.getByText('Mandatory, once a semester')).toBeInTheDocument();
    expect(screen.getByText('To do')).toBeInTheDocument();
    expect(screen.getByText('By 30 Jun')).toBeInTheDocument();
    // A tick with no proofs, or nothing sent yet: no proofs section.
    expect(screen.queryByRole('heading', { name: 'Proofs sent' })).toBeNull();
    expect(isOff(sendProof())).toBe(false);
    await act(async () => { fireEvent.click(sendProof()); });
    expect(here()).toBe(`${COURSE}/proof`);
  });

  it('for a course waiting says when it was sent — “Sent 3 Mar” — offers no Send proof, and lists the proof with Withdraw proof', async () => {
    server.courses = [page({ proofs: [proof()] }, { status: 'WAITING', frequency: 'YEAR' })];
    open([LIST, COURSE]);
    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument();
    expect(screen.getByText('Mandatory, once a year')).toBeInTheDocument();
    expect(screen.getAllByText('Sent 3 Mar').length).toBeGreaterThan(0);
    expect(screen.queryByText('Send proof')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Proofs sent' })).toBeInTheDocument();
    expect(screen.getByText('Waiting')).toBeInTheDocument();
    expect(screen.getByText('Attended 28 Feb')).toBeInTheDocument();
    expect(screen.getByText('Run by the Red Crescent')).toBeInTheDocument();
    expect(isOff(withdrawButton())).toBe(false);
  });

  it('for a course done says “Attended 12 Feb” and “From your proof” for a proof, or “Recorded by the school on 3 Feb” for a tick — never who', async () => {
    server.courses = [page({ proofs: [proof({ attendedOn: '2027-02-12', status: 'APPROVED' })] }, { status: 'DONE', done: { source: 'PROOF', on: '2027-02-12' } })];
    let view = open([LIST, COURSE]);
    expect(await screen.findByText('From your proof')).toBeInTheDocument();
    expect(screen.getAllByText('Attended 12 Feb').length).toBeGreaterThan(0);
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.queryByText('Send proof')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Withdraw proof' })).toBeNull();
    view.unmount();
    server.courses = [page({}, { status: 'DONE', done: { source: 'TICK', on: '2027-02-03' } })];
    view = open([LIST, COURSE]);
    expect(await screen.findByText('Recorded by the school on 3 Feb')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Proofs sent' })).toBeNull();
  });

  it('for a proof not approved says “Not approved” with “Why: Blurry photo” and the period’s last day, and offers Send proof again', async () => {
    server.courses = [page({ proofs: [proof({ status: 'REJECTED', reason: 'Blurry photo' })] }, { status: 'NOT_APPROVED', reason: 'Blurry photo' })];
    open([LIST, COURSE]);
    expect(await screen.findAllByText('Not approved')).not.toHaveLength(0);
    expect(screen.getAllByText('Why: Blurry photo').length).toBeGreaterThan(0);
    expect(screen.getByText('By 30 Jun')).toBeInTheDocument();
    expect(isOff(sendProof())).toBe(false);
    expect(screen.queryByRole('button', { name: 'Withdraw proof' })).toBeNull();
  });

  it('for a period that has ended says “Not done” and “Jul – Dec 2026 has ended.” — yearly “2026 has ended.” — with nothing to send', async () => {
    server.courses = [page({ semester: '2026-S2', periodEnd: '2026-12-31', sendFor: [] }, { status: 'NOT_DONE' })];
    let view = open([LIST, `${COURSE}?semester=2026-S2`]);
    expect(await screen.findByText('Not done')).toBeInTheDocument();
    expect(server.courseReads[0]).toEqual(['t-tina', 'c-first-aid', '2026-S2']);
    expect(screen.getByText('Jul – Dec 2026 has ended.')).toBeInTheDocument();
    expect(screen.queryByText('Send proof')).toBeNull();
    view.unmount();
    server.courses = [page({ semester: '2026-S2', periodEnd: '2026-12-31', sendFor: [] }, { status: 'NOT_DONE', frequency: 'YEAR' })];
    view = open([LIST, `${COURSE}?semester=2026-S2`]);
    expect(await screen.findByText('2026 has ended.')).toBeInTheDocument();
  });

  it('for a course no longer on their list says how often alone — “Once a year” — its real status, then “No longer on your list”, and offers nothing to send', async () => {
    server.courses = [page({ sendFor: [], periodEnd: '2027-12-31' }, { removed: true, frequency: 'YEAR', status: 'DONE', done: { source: 'TICK', on: '2027-02-03' } })];
    open([LIST, COURSE]);
    expect(await screen.findByText('No longer on your list')).toBeInTheDocument();
    expect(screen.getByText('Once a year')).toBeInTheDocument();
    expect(screen.queryByText(/Mandatory|Optional/)).toBeNull();
    expect(screen.getByText('Recorded by the school on 3 Feb')).toBeInTheDocument();
    expect(screen.queryByText('Send proof')).toBeNull();
  });

  it('says which other period a proof counts for — “Counts for Jan – Jun 2027”, yearly “Counts for 2026”, once only “Counts from Jan – Jun 2027” — and on the status card “Sent for Jan – Jun 2027, waiting”', async () => {
    const elsewhere = proof({ id: 'p-2', semester: '2027-S1', countsForShown: false });
    server.courses = [page({ semester: '2026-S2', periodEnd: '2026-12-31', sendFor: [], proofs: [elsewhere] }, { status: 'NOT_DONE', waitingFor: '2027-S1' })];
    let view = open([LIST, `${COURSE}?semester=2026-S2`]);
    expect(await screen.findByText('Counts for Jan – Jun 2027')).toBeInTheDocument();
    expect(screen.getByText('Sent for Jan – Jun 2027, waiting')).toBeInTheDocument();
    view.unmount();
    server.courses = [page({ semester: '2027-S1', proofs: [proof({ semester: '2026-S2', attendedOn: '2026-12-20', countsForShown: false })] }, { frequency: 'YEAR', waitingFor: '2026-S2' })];
    view = open([LIST, COURSE]);
    expect(await screen.findByText('Counts for 2026')).toBeInTheDocument();
    view.unmount();
    server.courses = [page({ semester: '2026-S2', periodEnd: null, sendFor: null, proofs: [proof({ semester: '2027-S1', countsForShown: false })] }, { frequency: 'ONCE', status: 'NOT_DONE', waitingFor: '2027-S1' })];
    open([LIST, `${COURSE}?semester=2026-S2`]);
    expect(await screen.findByText('Counts from Jan – Jun 2027')).toBeInTheDocument();
  });

  it('says “This course isn’t on your list.” when the server has no such course for them, and “Couldn’t load this course.” with Retry when the read fails', async () => {
    server.courses = [new ApiError('This course isn’t on your list.', 404)];
    let view = open([LIST, COURSE]);
    expect(await screen.findByText('This course isn’t on your list.')).toBeInTheDocument();
    view.unmount();
    server.courses = [new Error('offline'), page()];
    view = open([LIST, COURSE]);
    expect(await screen.findByText('Couldn’t load this course.')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })); });
    expect(await screen.findByRole('heading', { level: 1, name: 'First aid & CPR' })).toBeInTheDocument();
  });
});

describe('External training — a course’s page: its title', () => {
  it('shows the title “Course” while the course loads, when it can’t be read and when it isn’t on their list — and the course’s name once it loads', async () => {
    server.courses = [page()];
    let release!: () => void;
    server.hold = new Promise<void>(r => { release = r; });
    let view = open([LIST, COURSE]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Course' })).toBeInTheDocument();
    server.hold = null;
    await act(async () => { release(); });
    expect(await screen.findByRole('heading', { level: 1, name: 'First aid & CPR' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Course' })).toBeNull();
    view.unmount();
    server.courses = [new Error('offline')];
    view = open([LIST, COURSE]);
    await screen.findByText('Couldn’t load this course.');
    expect(screen.getByRole('heading', { level: 1, name: 'Course' })).toBeInTheDocument();
    view.unmount();
    server.courses = [new ApiError('This course isn’t on your list.', 404)];
    open([LIST, COURSE]);
    await screen.findByText('This course isn’t on your list.');
    expect(screen.getByRole('heading', { level: 1, name: 'Course' })).toBeInTheDocument();
  });
});

describe('External training — a course’s page: who may send and withdraw', () => {
  it('gives the off Withdraw proof on someone else’s app the title “Only Tina can withdraw proof.”', async () => {
    signInAs('t-me');
    server.courses = [page({ proofs: [proof({ semester: '2026-S2', attendedOn: '2026-12-20', countsForShown: false })] }, { waitingFor: '2026-S2' })];
    open([LIST, COURSE]);
    const button = await screen.findByRole('button', { name: 'Withdraw proof' });
    expect(button).toHaveAttribute('title', 'Only Tina can withdraw proof.');
  });

  it('on someone else’s app keeps Send proof and Withdraw proof off, pointing to “Viewing Tina’s training. Only Tina can send proof.”', async () => {
    signInAs('t-me');
    server.courses = [page({ proofs: [proof({ semester: '2026-S2', attendedOn: '2026-12-20', countsForShown: false })] }, { waitingFor: '2026-S2' })];
    open([LIST, COURSE]);
    const band = await screen.findByText('Viewing Tina’s training. Only Tina can send proof.');
    expect(isOff(sendProof())).toBe(true);
    expect(isOff(withdrawButton())).toBe(true);
    expect(withdrawButton()).toHaveAccessibleDescription(band.textContent!);
    await act(async () => { fireEvent.click(sendProof()); fireEvent.click(withdrawButton()); });
    expect(here()).toBe(COURSE);
    expect(screen.queryByText('Withdraw this proof?')).toBeNull();
  });

  it('after their last working day keeps Send proof and Withdraw proof off, saying “You can’t send or withdraw proofs after your last working day.”', async () => {
    server.courses = [page({ canSend: false, proofs: [proof({ semester: '2026-S2', attendedOn: '2026-12-20', countsForShown: false })] }, { waitingFor: '2026-S2' })];
    open([LIST, COURSE]);
    expect(await screen.findByText('You can’t send or withdraw proofs after your last working day.')).toBeInTheDocument();
    expect(isOff(sendProof())).toBe(true);
    expect(isOff(withdrawButton())).toBe(true);
    await act(async () => { fireEvent.click(withdrawButton()); });
    expect(screen.queryByText('Withdraw this proof?')).toBeNull();
    expect(server.withdrawals).toEqual([]);
  });
});

describe('External training — withdrawing a proof (BR-TRN-19; AC-TRN-15)', () => {
  it('asks “Withdraw this proof?” — “Keep proof” changes nothing; “Withdraw” takes it back, says “Proof withdrawn” and shows the course to do again', async () => {
    server.courses = [page({ proofs: [proof()] }, { status: 'WAITING' }), page()];
    open([LIST, COURSE]);
    const withdraw = await screen.findByRole('button', { name: 'Withdraw proof' });
    await act(async () => { fireEvent.click(withdraw); });
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Withdraw this proof?');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Keep proof' })); });
    expect(server.withdrawals).toEqual([]);
    await act(async () => { fireEvent.click(withdrawButton()); });
    await act(async () => { fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Withdraw' })); });
    await waitFor(() => expect(server.withdrawals).toEqual([['t-tina', 'p-1']]));
    await waitFor(() => expect(server.toasts.map(t => t[0])).toContain('Proof withdrawn'));
    expect(await screen.findByText('To do')).toBeInTheDocument();
    expect(isOff(sendProof())).toBe(false);
    expect(here()).toBe(COURSE);
  });

  it('goes back to the list in the course page’s place, saying “Proof withdrawn”, when the withdrawn proof was all a course no longer on their list had (404)', async () => {
    server.lists.current = list([course()]);
    server.courses = [
      page({ sendFor: [], proofs: [proof()] }, { removed: true, status: 'WAITING' }),
      new ApiError('This course isn’t on your list.', 404),
    ];
    open([`${LIST}/c-other`, COURSE]);
    const withdraw = await screen.findByRole('button', { name: 'Withdraw proof' });
    await act(async () => { fireEvent.click(withdraw); });
    await act(async () => { fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Withdraw' })); });
    await waitFor(() => expect(here()).toBe(LIST));
    expect(server.toasts.map(t => t[0])).toContain('Proof withdrawn');
    expect(screen.queryByText('This course isn’t on your list.')).toBeNull();
    // Replaced, not pushed: Back goes to where they were before the course page, not to it.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'History back' })); });
    expect(here()).toBe(`${LIST}/c-other`);
  });

  it('keeps the dialog open when withdrawing fails, saying why in it — the server’s words if refused, else “Couldn’t withdraw the proof. Try again.” — no toast, and the line clears when the dialog is cancelled or opened again', async () => {
    server.courses = [page({ proofs: [proof()] }, { status: 'WAITING' })];
    server.withdrawFails = [new Error('offline'), new ApiError('You can’t send or withdraw proofs after your last working day.', 403)];
    open([LIST, COURSE]);
    const withdraw = await screen.findByRole('button', { name: 'Withdraw proof' });
    await act(async () => { fireEvent.click(withdraw); });
    const go = within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Withdraw' });
    await act(async () => { fireEvent.click(go); });
    await waitFor(() => expect(server.withdrawals).toHaveLength(1));
    const dialog = await screen.findByRole('alertdialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Couldn’t withdraw the proof. Try again.');
    expect(server.toasts).toEqual([]);
    // Again: refused, the server's words.
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' })); });
    await waitFor(() => expect(server.withdrawals).toHaveLength(2));
    await waitFor(() => expect(within(screen.getByRole('alertdialog')).getByRole('alert')).toHaveTextContent('You can’t send or withdraw proofs after your last working day.'));
    expect(server.toasts).toEqual([]);
    // Cancelled, then opened again: no old line.
    await act(async () => { fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keep proof' })); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await act(async () => { fireEvent.click(withdrawButton()); });
    expect(within(await screen.findByRole('alertdialog')).queryByRole('alert')).toBeNull();
  });

  it('says “Already decided” and reads the course again when the proof was decided meanwhile (409)', async () => {
    server.courses = [page({ proofs: [proof()] }, { status: 'WAITING' }), page({ proofs: [proof({ status: 'APPROVED' })] }, { status: 'DONE', done: { source: 'PROOF', on: '2027-02-28' } })];
    server.withdrawFails = [new ApiError('This proof was already approved.', 409)];
    open([LIST, COURSE]);
    const withdraw = await screen.findByRole('button', { name: 'Withdraw proof' });
    await act(async () => { fireEvent.click(withdraw); });
    await act(async () => { fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Withdraw' })); });
    await waitFor(() => expect(server.toasts.map(t => t[0])).toContain('Already decided'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByText('From your proof')).toBeInTheDocument();
    expect(server.courseReads.length).toBe(2);
  });
});

/** The person's staff record read and their own training list, as other screens hold them, to see what a change refreshes. */
const heldElsewhere = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(['training-records', 't-tina', 'current'], { held: true });
  qc.setQueryData(['external-training', 't-tina', 'current'], { held: true });
  return { qc, stale: (key: unknown[]) => qc.getQueryState(key)?.isInvalidated ?? false };
};

describe('External training — what a withdrawal refreshes (ARCHITECTURE §8)', () => {
  it('refreshes the person’s staff record read and their own training pages after a withdrawal', async () => {
    server.courses = [page({ proofs: [proof()] }, { status: 'WAITING' }), page()];
    const { qc, stale } = heldElsewhere();
    open([LIST, COURSE], qc);
    const withdraw = await screen.findByRole('button', { name: 'Withdraw proof' });
    await act(async () => { fireEvent.click(withdraw); });
    const go = within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Withdraw' });
    await act(async () => { fireEvent.click(go); });
    await waitFor(() => expect(server.withdrawals).toHaveLength(1));
    await waitFor(() => expect(stale(['external-training', 't-tina', 'current'])).toBe(true));
    await waitFor(() => expect(stale(['training-records', 't-tina', 'current'])).toBe(true));
  });
});

describe('External training — a proof’s files on the course page', () => {
  it('shows no size for a proof’s file — the staff read sends none — never a made-up “1 KB”', async () => {
    server.courses = [page({ proofs: [proof()] }, { status: 'WAITING' })];
    open([LIST, COURSE]);
    const tile = await screen.findByRole('button', { name: 'Open the document “certificate.pdf”' });
    await act(async () => { fireEvent.click(tile); });
    expect(await screen.findByRole('button', { name: 'Open document' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/(\d|NaN)\s?(KB|MB)/);
  });
});
