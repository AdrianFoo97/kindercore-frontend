import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/common/Toast';
import { ApiError } from '../../api/client';
import type { RecordCourse, TrainingRecord } from '../../api/externalTraining';

// The staff record's Training section, slice 3 — photo proofs on the HR side (the designer's spec §2 Card 1, §9.3 to
// §9.5; external-training.md BR-TRN-16, 17). Every proof waiting for the person shows in a "Waiting for approval" card
// above Courses, whatever semester is picked; Approve decides it at once, Reject… asks for a reason the person will see.
// A course's status says Waiting for approval / Not approved from the saved record, and a tick or untick that will
// change a proof says so before Save. On one's own record nothing can be decided, and the band says why.
//
// The read and the calls this proposes (slice 3 seams; to agree with the builder):
//   TrainingRecord.firstName           the person's first name ("Reject Tina’s proof?")
//   TrainingRecord.waiting             every proof waiting for them, oldest first, whatever the semester
//   RecordCourse.proof                 the latest proof for the course and the semester on screen, or null
//   approveProof(teacherId, proofId) · rejectProof(teacherId, proofId, reason)
// Only the server calls, the reader's access and the screen size are faked.

vi.setConfig({ testTimeout: 15_000 });

type ProofFile = { id: string; kind: 'image' | 'pdf'; name: string };
interface WaitingProof {
  id: string; courseId: string; courseName: string; frequency: RecordCourse['frequency']; semester: string; attendedOn: string; sentAt: string;
  note: string | null; files: ProofFile[];
}
interface CourseProof {
  id: string; status: 'WAITING' | 'APPROVED' | 'REJECTED'; sentAt: string; attendedOn: string; reason: string | null;
  decidedByName: string | null; decidedAt: string | null; files: ProofFile[];
}
type Course = RecordCourse & { proof?: CourseProof | null };
type ProofRecord = Omit<TrainingRecord, 'courses'> & { firstName: string; waiting: WaitingProof[]; courses: Course[] };

const CERTIFICATE: ProofFile = { id: 'f-1', kind: 'pdf', name: 'certificate.pdf' };
const course = (id: string, name: string, over: Partial<Course> = {}): Course =>
  ({ id, name, mandatory: false, frequency: 'SEMESTER', countsToAllowance: true, removed: false, done: null, proof: null, ...over });
const COURSES: Course[] = [
  course('c-aid', 'First aid & CPR', { mandatory: true }),
  course('c-phonics', 'Phonics', { frequency: 'YEAR' }),
  course('c-monte', 'Montessori'),
];
/** Tina's proof of First aid: attended 26 Feb 2027, sent 3 Mar, with a note. */
const WAITING: WaitingProof = {
  id: 'p-aid', courseId: 'c-aid', courseName: 'First aid & CPR', frequency: 'SEMESTER', semester: '2027-S1', attendedOn: '2027-02-26',
  sentAt: '2027-03-03T02:00:00.000Z', note: 'Red Crescent, Ipoh', files: [CERTIFICATE],
};
/** Her proof of Phonics, sent later. */
const LATER: WaitingProof = { ...WAITING, id: 'p-phonics', courseId: 'c-phonics', courseName: 'Phonics', frequency: 'YEAR', sentAt: '2027-03-09T02:00:00.000Z', note: null };
const waitingOn = (p: WaitingProof): CourseProof =>
  ({ id: p.id, status: 'WAITING', sentAt: p.sentAt, attendedOn: p.attendedOn, reason: null, decidedByName: null, decidedAt: null, files: p.files });
const SEMESTERS = ['2027-S1', '2026-S2', '2026-S1', '2025-S2', '2025-S1', '2024-S2'];
const record = (over: Partial<ProofRecord> = {}): ProofRecord => ({
  semester: '2027-S1', semesters: SEMESTERS, firstName: 'Tina', doneCourseIds: [], allowanceSen: 20000, minOptional: 1,
  waiting: [WAITING, LATER],
  courses: [{ ...COURSES[0], proof: waitingOn(WAITING) }, { ...COURSES[1], proof: waitingOn(LATER) }, COURSES[2]],
  ...over,
});

const api = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), approve: vi.fn(), reject: vi.fn(), file: vi.fn() }));
const access = vi.hoisted(() => ({ views: new Set<string>() }));
vi.mock('../../api/externalTraining.js', async orig => ({
  ...(await orig<typeof import('../../api/externalTraining.js')>()),
  fetchTrainingRecord: (id: string, s: string | null = null) => api.read(id, s),
  saveTrainingRecord: (...args: unknown[]) => api.save(...args),
  approveProof: (...args: unknown[]) => api.approve(...args),
  rejectProof: (...args: unknown[]) => api.reject(...args),
  fetchProofFile: (...args: unknown[]) => api.file(...args),
}));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({
    isAdmin: false, hasAnyModule: true, loading: false, hasModule: (m: string) => m === 'HR', hasView: (v: string) => access.views.has(v),
  }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: StaffTrainingSection } = await import('../../pages/externalTraining/StaffTrainingSection');
const { forgetAllDrafts } = await import('../../utils/formDrafts');

function wrap(node: ReactNode, at = '/teachers/t-ann?tab=training') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider><MemoryRouter initialEntries={[at]}>{node}</MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  );
}
const signedInAs = (teacherId: string | null) =>
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
const findQueue = async () => (await screen.findByRole('heading', { name: /Waiting for approval/ }, { timeout: 5000 })).closest('section') as HTMLElement;
const findCourses = () => screen.findByRole('heading', { name: 'Courses' }, { timeout: 5000 });
const coursesCard = () => screen.getByRole('heading', { name: 'Courses' }).closest('section') as HTMLElement;
/** One waiting proof in the queue, by its course name. */
const itemOf = (queue: HTMLElement, courseName: string) => within(queue).getByText(courseName).closest('li') as HTMLElement;
const rowOf = (name: RegExp) => within(coursesCard()).getByRole('checkbox', { name }).closest('li') as HTMLElement;
const OWN_BAND = 'This is your own training. Someone else records it and decides your proofs.';

beforeEach(() => {
  forgetAllDrafts();
  api.read.mockReset().mockResolvedValue(record());
  api.save.mockReset().mockResolvedValue(record());
  api.approve.mockReset().mockResolvedValue({});
  api.reject.mockReset().mockResolvedValue({});
  access.views = new Set(['HR_TRAINING_RECORD', 'HR_SEE_PAY']);
  signedInAs('t-hana');
});
afterEach(() => localStorage.removeItem('user'));

describe('The staff record’s Training section — proofs waiting for approval', () => {
  it('lists every proof waiting, oldest first, in a “Waiting for approval” card above Courses — its period, date attended, when sent and note — whatever semester is picked', async () => {
    api.read.mockImplementation(async (_id: string, s: string | null) => record(s ? { semester: s, courses: COURSES } : {}));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    const items = within(queue).getAllByRole('listitem');
    expect(items.map(li => within(li).getByText(/First aid & CPR|Phonics/).textContent)).toEqual(['First aid & CPR', 'Phonics']);
    expect(itemOf(queue, 'First aid & CPR')).toHaveTextContent('For Jan – Jun 2027 · Attended 26 Feb 2027 · Sent 3 Mar');
    expect(itemOf(queue, 'Phonics')).toHaveTextContent('For 2027 · Attended 26 Feb 2027 · Sent 9 Mar');
    expect(itemOf(queue, 'First aid & CPR')).toHaveTextContent('Red Crescent, Ipoh');
    // The queue comes before the record.
    expect(queue.compareDocumentPosition(coursesCard()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(within(coursesCard()).getByRole('combobox', { name: 'Semester' }), { target: { value: '2026-S2' } });
    await waitFor(() => expect(api.read).toHaveBeenCalledWith('t-ann', '2026-S2'));
    expect(await findQueue()).toBeInTheDocument();
  });

  it('shows no queue card when nothing waits', async () => {
    api.read.mockResolvedValue(record({ waiting: [], courses: COURSES }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await screen.findByRole('heading', { name: 'Courses' }, { timeout: 5000 });
    expect(screen.queryByRole('heading', { name: /Waiting for approval/ })).toBeNull();
  });

  it('approves a proof with Approve at once — “Proof approved” — and the item leaves, the card with the last one', async () => {
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    api.read.mockResolvedValue(record({ waiting: [LATER], doneCourseIds: ['c-aid'] }));
    fireEvent.click(within(itemOf(queue, 'First aid & CPR')).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(api.approve).toHaveBeenCalledWith('t-ann', 'p-aid'));
    expect(await screen.findByText('Proof approved')).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByRole('heading', { name: /Waiting for approval/ }).closest('section') as HTMLElement).queryByText('First aid & CPR')).toBeNull());
    api.read.mockResolvedValue(record({ waiting: [], doneCourseIds: ['c-aid', 'c-phonics'] }));
    fireEvent.click(within(itemOf(await findQueue(), 'Phonics')).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Waiting for approval/ })).toBeNull());
  });

  it('rejects only with a reason Tina will see — Reject is off until there is one and past 500 characters, which it counts — then “Proof rejected”', async () => {
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    fireEvent.click(within(itemOf(queue, 'First aid & CPR')).getByRole('button', { name: 'Reject…' }));
    const ask = screen.getByRole('alertdialog', { name: 'Reject Tina’s proof?' });
    expect(ask).toHaveTextContent('First aid & CPR, attended 26 Feb 2027.');
    const reason = within(ask).getByRole('textbox', { name: 'Reason' });
    expect(document.activeElement).toBe(reason);
    const rejectButton = within(ask).getByRole('button', { name: 'Reject' });
    expect(rejectButton).toBeDisabled();
    expect(ask).toHaveTextContent('Add a reason. Tina sees it.');
    fireEvent.change(reason, { target: { value: 'x'.repeat(512) } });
    expect(ask).toHaveTextContent('Use 500 characters or fewer. This has 512.');
    expect(rejectButton).toBeDisabled();
    fireEvent.change(reason, { target: { value: 'The photo is too blurry.' } });
    expect(ask).toHaveTextContent('Tina sees it.');
    expect(ask).not.toHaveTextContent('Add a reason.');
    expect(rejectButton).toBeEnabled();
    fireEvent.click(rejectButton);
    await waitFor(() => expect(api.reject).toHaveBeenCalledWith('t-ann', 'p-aid', 'The photo is too blurry.'));
    expect(await screen.findByText('Proof rejected')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('on one’s own record shows the band’s full words, and Approve and Reject… are off, pointing to it — a press decides nothing', async () => {
    signedInAs('t-ann');
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    const band = screen.getByText(OWN_BAND);
    for (const name of ['Approve', 'Reject…']) {
      const button = within(itemOf(queue, 'First aid & CPR')).getByRole('button', { name });
      expect(button, name).toHaveAttribute('aria-disabled', 'true');
      expect(button, name).toHaveAttribute('aria-describedby', band.id);
      fireEvent.click(button);
    }
    expect(api.approve).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('The staff record’s Training section — a course’s proof in the Courses card', () => {
  it('shows a course with a proof waiting as “Waiting for approval”, sent when, its box unticked — and a rejected one as “Not approved”, by whom and when, with View proof', async () => {
    const rejected: CourseProof = { ...waitingOn(WAITING), id: 'p-old', status: 'REJECTED', reason: 'Blurry', decidedByName: 'Siti Aminah', decidedAt: '2027-02-02T02:00:00.000Z' };
    api.read.mockResolvedValue(record({ courses: [{ ...COURSES[0], proof: waitingOn(WAITING) }, COURSES[1], { ...COURSES[2], proof: rejected }] }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCourses();
    expect(rowOf(/First aid/)).toHaveTextContent('Waiting for approval');
    expect(rowOf(/First aid/)).toHaveTextContent('Sent 3 Mar');
    expect(within(coursesCard()).getByRole('checkbox', { name: /First aid/ })).not.toBeChecked();
    expect(rowOf(/Montessori/)).toHaveTextContent('Not approved');
    expect(rowOf(/Montessori/)).toHaveTextContent('Rejected by Siti, 2 Feb');
    expect(within(rowOf(/Montessori/)).getByRole('button', { name: 'View proof' })).toBeInTheDocument();
    expect(rowOf(/Phonics/)).toHaveTextContent('Not done');
  });

  it('says before Save what a tick or untick does to a proof — “Saving approves Tina’s proof.” and “Saving makes it To do again. The proof stays in its history.” — and nothing for a plain tick', async () => {
    const fromProof = { source: 'PROOF' as const, semester: '2027-S1', recordedAt: '2027-03-05T02:00:00.000Z', recordedByName: 'Lee Lim', attendedOn: '2027-02-12', tooOld: false };
    api.read.mockResolvedValue(record({
      waiting: [WAITING], doneCourseIds: ['c-phonics'],
      courses: [{ ...COURSES[0], proof: waitingOn(WAITING) }, { ...COURSES[1], done: fromProof }, COURSES[2]],
    }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCourses();
    fireEvent.click(within(coursesCard()).getByRole('checkbox', { name: /First aid/ }));
    expect(rowOf(/First aid/)).toHaveTextContent('Saving approves Tina’s proof.');
    fireEvent.click(within(coursesCard()).getByRole('checkbox', { name: /Phonics/ }));
    expect(rowOf(/Phonics/)).toHaveTextContent('Saving makes it To do again. The proof stays in its history.');
    fireEvent.click(within(coursesCard()).getByRole('checkbox', { name: /Montessori/ }));
    expect(rowOf(/Montessori/)).not.toHaveTextContent(/Saving/);
  });
});

// Slice 3 follow-ups (the designer's spec §2 Card 1, §9.4): an approval or rejection leaves the recorder's unsaved ticks
// in place, re-based on the new Done set so the next Save isn't refused; a decision someone else made first is said on
// that item, not in a toast; and the bell's link opens the record with its proof tinted and focused.

/** The HR tint (`HR.soft`, #eef2ff) on the item or anything in it. */
const tinted = (el: HTMLElement) => [el, ...Array.from(el.querySelectorAll<HTMLElement>('*'))]
  .some(n => /rgb\(238, 242, 255\)|#eef2ff/i.test(`${n.style.background} ${n.style.backgroundColor}`));
const checkbox = (name: RegExp) => within(coursesCard()).getByRole('checkbox', { name }) as HTMLInputElement;
/** First aid, Done from its approved proof (attended 26 Feb). */
const AID_DONE: Course = { ...COURSES[0], proof: { ...waitingOn(WAITING), status: 'APPROVED', decidedByName: 'Hana Ho', decidedAt: '2027-03-10T02:00:00.000Z' },
  done: { source: 'PROOF', semester: '2027-S1', recordedAt: '2027-03-10T02:00:00.000Z', recordedByName: 'Hana Ho', attendedOn: '2027-02-26', tooOld: false } };
const PHONICS_REJECTED: Course = { ...COURSES[1], proof: { ...waitingOn(LATER), status: 'REJECTED', reason: 'Wrong course', decidedByName: 'Hana Ho', decidedAt: '2027-03-10T02:00:00.000Z' } };

/** The record reads: `now` is what the server holds; while `gate` is set a read waits for it (to see a moment between). */
const reads = { now: record(), gate: null as Promise<void> | null };
const servedReads = () => api.read.mockImplementation(async () => { if (reads.gate) await reads.gate; return structuredClone(reads.now); });
const holdReads = () => { let release!: () => void; reads.gate = new Promise<void>(r => { release = r; }); return () => { reads.gate = null; release(); }; };

describe('The staff record’s Training section — deciding a proof with unsaved ticks', () => {
  it('keeps the unsaved ticks after a rejection and an approval — the approved course ticked too — and saves them on the new Done set, with no “changed since you left it” band', async () => {
    reads.now = record({ waiting: [WAITING, LATER] });
    reads.gate = null;
    servedReads();
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    fireEvent.click(checkbox(/Montessori/));
    expect(checkbox(/Montessori/)).toBeChecked();
    // Reject Phonics: the Done set doesn't change.
    reads.now = record({ waiting: [WAITING], courses: [{ ...COURSES[0], proof: waitingOn(WAITING) }, PHONICS_REJECTED, COURSES[2]] });
    fireEvent.click(within(itemOf(queue, 'Phonics')).getByRole('button', { name: 'Reject…' }));
    const ask = screen.getByRole('alertdialog', { name: 'Reject Tina’s proof?' });
    fireEvent.change(within(ask).getByRole('textbox', { name: 'Reason' }), { target: { value: 'Wrong course' } });
    fireEvent.click(within(ask).getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(within(findQueueNow()).queryByText('Phonics')).toBeNull());
    expect(checkbox(/Montessori/)).toBeChecked();
    // Approve First aid: the Done set gains it.
    reads.now = record({ waiting: [], doneCourseIds: ['c-aid'], courses: [AID_DONE, PHONICS_REJECTED, COURSES[2]] });
    fireEvent.click(within(itemOf(findQueueNow(), 'First aid & CPR')).getByRole('button', { name: 'Approve' }));
    // The card goes with the fresh read; the ticks move onto its Done set a moment later (after that render) — so wait
    // for both together: the screen in between, card gone and ticks not yet moved, must not count.
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Waiting for approval/ })).toBeNull();
      expect(checkbox(/Montessori/)).toBeChecked();
      expect(checkbox(/First aid/)).toBeChecked();
    });
    expect(screen.queryByText(/was changed since you left it/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    const [teacherId, semester, courseIds, baseCourseIds] = api.save.mock.calls[0] as [string, string, string[], string[]];
    expect([teacherId, semester]).toEqual(['t-ann', '2027-S1']);
    expect([...courseIds].sort()).toEqual(['c-aid', 'c-monte']);
    expect(baseCourseIds).toEqual(['c-aid']);
  });
});

/** The queue card as it is now (it may have re-rendered). */
const findQueueNow = () => screen.getByRole('heading', { name: /Waiting for approval/ }).closest('section') as HTMLElement;

describe('The staff record’s Training section — a proof someone else decided first', () => {
  it('says on the item, not in a toast, “Priya already approved this on 5 Mar.” in place of its buttons — and the item leaves when the section reloads', async () => {
    reads.now = record();
    reads.gate = null;
    servedReads();
    api.approve.mockRejectedValue(new ApiError('Priya already approved this on 5 Mar.', 409));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    const release = holdReads();
    reads.now = record({ waiting: [LATER], doneCourseIds: ['c-aid'], courses: [AID_DONE, { ...COURSES[1], proof: waitingOn(LATER) }, COURSES[2]] });
    fireEvent.click(within(itemOf(queue, 'First aid & CPR')).getByRole('button', { name: 'Approve' }));
    const item = itemOf(findQueueNow(), 'First aid & CPR');
    expect(await within(item).findByText('Priya already approved this on 5 Mar.')).toBeInTheDocument();
    expect(within(item).queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(within(item).queryByRole('button', { name: 'Reject…' })).toBeNull();
    // Once only: on the item, not again in a toast.
    expect(screen.getAllByText('Priya already approved this on 5 Mar.')).toHaveLength(1);
    release();
    await waitFor(() => expect(within(findQueueNow()).queryByText('First aid & CPR')).toBeNull());
    expect(within(findQueueNow()).getByText('Phonics')).toBeInTheDocument();
  });

  it('closes the reject dialog and says on the item “Priya already rejected this on 5 Mar.” when someone else decided it first', async () => {
    reads.now = record();
    reads.gate = null;
    servedReads();
    api.reject.mockRejectedValue(new ApiError('Priya already rejected this on 5 Mar.', 409));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    const release = holdReads();
    fireEvent.click(within(itemOf(queue, 'First aid & CPR')).getByRole('button', { name: 'Reject…' }));
    const ask = screen.getByRole('alertdialog', { name: 'Reject Tina’s proof?' });
    fireEvent.change(within(ask).getByRole('textbox', { name: 'Reason' }), { target: { value: 'Blurry' } });
    fireEvent.click(within(ask).getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(await within(itemOf(findQueueNow(), 'First aid & CPR')).findByText('Priya already rejected this on 5 Mar.')).toBeInTheDocument();
    expect(screen.getAllByText('Priya already rejected this on 5 Mar.')).toHaveLength(1);
    release();
  });
});

describe('The staff record’s Training section — opened from the bell', () => {
  it('opens ?tab=training&proof=⟨id⟩ with that proof tinted, scrolled to and its Approve focused — the tint clears on the next click', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    wrap(<StaffTrainingSection teacherId="t-ann" />, '/teachers/t-ann?tab=training&proof=p-phonics');
    const queue = await findQueue();
    const phonics = itemOf(queue, 'Phonics');
    await waitFor(() => expect(document.activeElement).toBe(within(phonics).getByRole('button', { name: 'Approve' })));
    expect(tinted(phonics)).toBe(true);
    expect(tinted(itemOf(queue, 'First aid & CPR'))).toBe(false);
    expect(scrolled).toHaveBeenCalled();
    fireEvent.click(document.body);
    await waitFor(() => expect(tinted(itemOf(findQueueNow(), 'Phonics'))).toBe(false));
  });

  it('says “That proof is no longer waiting.” when the bell’s proof was decided or withdrawn since', async () => {
    Element.prototype.scrollIntoView = () => {};
    wrap(<StaffTrainingSection teacherId="t-ann" />, '/teachers/t-ann?tab=training&proof=p-gone');
    expect(await screen.findByText('That proof is no longer waiting.', {}, { timeout: 5000 })).toBeInTheDocument();
    const queue = await findQueue();
    expect(tinted(itemOf(queue, 'First aid & CPR'))).toBe(false);
  });
});

describe('The staff record’s Training section — after one’s own approval, what else changed', () => {
  it('drops from the unsaved ticks a course the fresh record no longer has as Done — someone else unticked it meanwhile — so Save doesn’t tick it again unseen', async () => {
    const monteDone: Course = { ...COURSES[2], done: { source: 'TICK', semester: '2027-S1', recordedAt: '2027-03-01T02:00:00.000Z', recordedByName: 'Siti Aminah', attendedOn: null, tooOld: false } };
    reads.now = record({ waiting: [WAITING], doneCourseIds: ['c-monte'], courses: [{ ...COURSES[0], proof: waitingOn(WAITING) }, COURSES[1], monteDone] });
    reads.gate = null;
    servedReads();
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    expect(checkbox(/Montessori/)).toBeChecked();
    fireEvent.click(checkbox(/Phonics/));
    // Meanwhile someone else unticked Montessori; the approval's fresh read has First aid Done and Montessori not.
    reads.now = record({ waiting: [], doneCourseIds: ['c-aid'], courses: [AID_DONE, COURSES[1], COURSES[2]] });
    fireEvent.click(within(itemOf(queue, 'First aid & CPR')).getByRole('button', { name: 'Approve' }));
    // The card goes with the fresh read; the ticks move onto its Done set a moment later (after that render) — so wait
    // for both together: the screen in between, card gone and ticks not yet moved, must not count.
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Waiting for approval/ })).toBeNull();
      expect(checkbox(/Phonics/)).toBeChecked();
      expect(checkbox(/First aid/)).toBeChecked();
      expect(checkbox(/Montessori/)).not.toBeChecked();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    const [, , courseIds, baseCourseIds] = api.save.mock.calls[0] as [string, string, string[], string[]];
    expect([...courseIds].sort()).toEqual(['c-aid', 'c-phonics']);
    expect(baseCourseIds).toEqual(['c-aid']);
  });
});

describe('The staff record’s Training section — View proof on a course', () => {
  it('opens that proof’s files from “View proof” — titled with the course and its date attended — without ticking the course', async () => {
    const PHOTO: ProofFile = { id: 'f-photo', kind: 'image', name: 'photo.jpg' };
    const rejected: CourseProof = { ...waitingOn(WAITING), id: 'p-old', status: 'REJECTED', reason: 'Blurry', decidedByName: 'Siti Aminah', decidedAt: '2027-02-02T02:00:00.000Z', files: [PHOTO] };
    api.read.mockResolvedValue(record({ waiting: [], courses: [COURSES[0], COURSES[1], { ...COURSES[2], proof: rejected }] }));
    api.file.mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
    URL.createObjectURL = () => 'blob:proof';
    URL.revokeObjectURL = () => {};
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCourses();
    fireEvent.click(within(rowOf(/Montessori/)).getByRole('button', { name: 'View proof' }));
    const viewer = await screen.findByRole('dialog', { name: 'Montessori' });
    expect(viewer).toHaveTextContent('Attended 26 Feb 2027');
    await waitFor(() => expect(api.file).toHaveBeenCalledWith('t-ann', 'p-old', 'f-photo'));
    expect(checkbox(/Montessori/)).not.toBeChecked();
  });
});

describe('The staff record’s Training section — which period a waiting proof is for', () => {
  it('names each waiting proof’s period — “For Jul – Dec 2026 · Attended 20 Dec 2026 · Sent 31 Dec 2026”, yearly “For 2026 · …”, once only “Once only · …” — not how often the course is needed', async () => {
    const december: WaitingProof = { ...WAITING, id: 'p-dec', semester: '2026-S2', attendedOn: '2026-12-20', sentAt: '2026-12-31T02:00:00.000Z' };
    const yearly: WaitingProof = { ...LATER, id: 'p-year', semester: '2026-S2', attendedOn: '2026-12-20', sentAt: '2026-12-31T02:00:00.000Z' };
    const once: WaitingProof = { ...WAITING, id: 'p-once', courseId: 'c-monte', courseName: 'Montessori', frequency: 'ONCE', semester: '2027-S1' };
    api.read.mockResolvedValue(record({ waiting: [december, yearly, once], courses: COURSES }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const queue = await findQueue();
    const lines = within(queue).getAllByRole('listitem').map(li => li.textContent);
    expect(lines[0]).toContain('For Jul – Dec 2026 · Attended 20 Dec 2026 · Sent 31 Dec 2026');
    expect(lines[1]).toContain('For 2026 · Attended 20 Dec 2026 · Sent 31 Dec 2026');
    expect(lines[2]).toContain('Once only · Attended 26 Feb 2027 · Sent 3 Mar');
    expect(queue).not.toHaveTextContent(/Once a semester|Once a year/);
  });
});

/** Opens another address in the same app, as a second bell does, without the section remounting. */
function GoTo({ to }: { to: string }) {
  const go = useNavigate();
  return <button type="button" onClick={() => go(to)}>Open {to}</button>;
}

describe('The staff record’s Training section — a second bell for the same person', () => {
  it('checks the new proof again — the “no longer waiting” line goes, the new proof is tinted and its Approve focused', async () => {
    Element.prototype.scrollIntoView = () => {};
    const phonicsLink = '/teachers/t-ann?tab=training&proof=p-phonics';
    const aidLink = '/teachers/t-ann?tab=training&proof=p-aid';
    wrap(<><GoTo to={phonicsLink} /><GoTo to={aidLink} /><StaffTrainingSection teacherId="t-ann" /></>, '/teachers/t-ann?tab=training&proof=p-gone');
    expect(await screen.findByText('That proof is no longer waiting.', {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `Open ${phonicsLink}` }));
    await waitFor(() => expect(screen.queryByText('That proof is no longer waiting.')).toBeNull());
    const queue = findQueueNow();
    await waitFor(() => expect(document.activeElement).toBe(within(itemOf(queue, 'Phonics')).getByRole('button', { name: 'Approve' })));
    expect(tinted(itemOf(queue, 'Phonics'))).toBe(true);
    // And a third, for another proof: that one now.
    fireEvent.click(screen.getByRole('button', { name: `Open ${aidLink}` }));
    await waitFor(() => expect(document.activeElement).toBe(within(itemOf(findQueueNow(), 'First aid & CPR')).getByRole('button', { name: 'Approve' })));
    expect(tinted(itemOf(findQueueNow(), 'First aid & CPR'))).toBe(true);
  });
});

describe('The staff record’s Training section — a refresh while one’s own approval is on its way', () => {
  it('keeps the unsaved ticks, re-based, even when the record is read again before the approval answers', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    reads.now = record({ waiting: [WAITING] , courses: [{ ...COURSES[0], proof: waitingOn(WAITING) }, COURSES[1], COURSES[2]] });
    reads.gate = null;
    servedReads();
    let answer!: () => void;
    api.approve.mockImplementation(() => new Promise<void>(r => { answer = r; }));
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider><MemoryRouter initialEntries={['/teachers/t-ann?tab=training']}><StaffTrainingSection teacherId="t-ann" /></MemoryRouter></ToastProvider>
      </QueryClientProvider>,
    );
    const queue = await findQueue();
    fireEvent.click(checkbox(/Montessori/));
    fireEvent.click(within(itemOf(queue, 'First aid & CPR')).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(api.approve).toHaveBeenCalledTimes(1));
    // The server has approved; another screen (the bell) refreshes the record before the approval's answer arrives.
    reads.now = record({ waiting: [], doneCourseIds: ['c-aid'], courses: [AID_DONE, COURSES[1], COURSES[2]] });
    const readsBefore = api.read.mock.calls.length;
    await qc.invalidateQueries({ queryKey: ['training-records'] });
    await waitFor(() => expect(api.read.mock.calls.length).toBeGreaterThan(readsBefore));
    answer();
    // The card goes with the fresh read; the ticks move onto its Done set a moment later (after that render) — so wait
    // for both together: the screen in between, card gone and ticks not yet moved, must not count.
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Waiting for approval/ })).toBeNull();
      expect(checkbox(/Montessori/)).toBeChecked();
      expect(checkbox(/First aid/)).toBeChecked();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    const [, , courseIds, baseCourseIds] = api.save.mock.calls[0] as [string, string, string[], string[]];
    expect([...courseIds].sort()).toEqual(['c-aid', 'c-monte']);
    expect(baseCourseIds).toEqual(['c-aid']);
  });
});
