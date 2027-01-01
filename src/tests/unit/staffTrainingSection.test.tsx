import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useState, type ReactNode } from 'react';
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/common/Toast';
import { ApiError } from '../../api/client';
import type { RecordCourse, TrainingRecord } from '../../api/externalTraining';

// The staff record's Training section (external-training.md BR-TRN-11, 17, 29; ADR 0095 §2, §5, §6; the designer's spec
// §2): which courses on the list for the person's position they have Done, for this semester or one of the 5 before it.
// Whoever records their training ticks and saves; on their own record everything is shown but off, with the band saying
// why. The allowance line shows only when the server sent the allowance (pay access). These tests moved here from the
// Salary section's "Required training" card (payIncentivesScreens.test.tsx), so what they proved is still proved.
// Only the server calls, the reader's access and the screen size are faked.

vi.setConfig({ testTimeout: 15_000 });

const course = (id: string, name: string, over: Partial<RecordCourse> = {}): RecordCourse =>
  ({ id, name, mandatory: false, frequency: 'SEMESTER', countsToAllowance: true, ...over });
/** First aid (mandatory), Phonics and Montessori (optional), all counted; Child protection once only, not counted. */
const COURSES: RecordCourse[] = [
  course('c-aid', 'First aid', { mandatory: true }),
  course('c-phonics', 'Phonics'),
  course('c-monte', 'Montessori'),
  course('c-safe', 'Child protection', { frequency: 'ONCE', countsToAllowance: false }),
];
const SEMESTERS = ['2026-S2', '2026-S1', '2025-S2', '2025-S1', '2024-S2', '2024-S1'];
/** The record as the server sends it to someone with pay: RM 200 a semester, at least 1 optional, First aid done. */
const record = (over: Partial<TrainingRecord> = {}): TrainingRecord => ({
  semester: '2026-S2', semesters: SEMESTERS, courses: COURSES, doneCourseIds: ['c-aid'], allowanceSen: 20000, minOptional: 1, ...over,
});
/** The same, as sent to a recorder without pay: no allowance, minimum or ticks. */
const withoutPay = (over: Partial<TrainingRecord> = {}): TrainingRecord => {
  const { allowanceSen: _a, minOptional: _m, ...rest } = record(over);
  return { ...rest, courses: rest.courses.map(({ countsToAllowance: _c, ...c }) => c) };
};

const api = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
const access = vi.hoisted(() => ({ views: new Set<string>() }));
vi.mock('../../api/externalTraining.js', async orig => ({
  ...(await orig<typeof import('../../api/externalTraining.js')>()),
  fetchTrainingRecord: (id: string, s: string | null = null) => api.read(id, s),
  saveTrainingRecord: (...args: unknown[]) => api.save(...args),
}));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({
    isAdmin: false, hasAnyModule: true, loading: false, hasModule: (m: string) => m === 'HR', hasView: (v: string) => access.views.has(v),
  }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: StaffTrainingSection } = await import('../../pages/externalTraining/StaffTrainingSection');
const { forgetAllDrafts } = await import('../../utils/formDrafts');

function wrap(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider><MemoryRouter>{node}</MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  );
}
const signedInAs = (teacherId: string | null) =>
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
const COURSES_TITLE = 'Courses';
const findCard = async () => (await screen.findByRole('heading', { name: COURSES_TITLE }, { timeout: 5000 })).closest('section') as HTMLElement;
const card = () => screen.getByRole('heading', { name: COURSES_TITLE }).closest('section') as HTMLElement;
/** A course's row: its box, kind and status. */
const rowOf = (name: RegExp) => within(card()).getByRole('checkbox', { name }).closest('li') as HTMLElement;
const picker = () => within(card()).getByRole('combobox', { name: 'Semester' }) as HTMLSelectElement;
const pickSemester = (value: string) => fireEvent.change(within(card()).getByRole('combobox', { name: 'Semester' }), { target: { value } });
/** A server that remembers what was saved: each read answers the semester's saved ticks (this one starts with First aid). */
function savingServer() {
  const saved: Record<string, string[]> = { '2026-S2': ['c-aid'] };
  api.read.mockImplementation(async (_id: string, s: string | null) => record({ semester: s ?? '2026-S2', doneCourseIds: saved[s ?? '2026-S2'] ?? [] }));
  api.save.mockImplementation(async (_id: string, s: string, ids: string[]) => { saved[s] = ids; return record({ semester: s, doneCourseIds: ids }); });
}
/** The record for a past semester: nothing done yet. */
const pastOrNow = async (_id: string, s: string | null) => record(s ? { semester: s, doneCourseIds: [] } : {});

beforeEach(() => {
  // Unsaved ticks are kept in the app's shared draft store (ADR 0091): each test starts as after a reload.
  forgetAllDrafts();
  api.read.mockReset().mockResolvedValue(record());
  api.save.mockReset().mockResolvedValue(record());
  // A recorder with pay who may open the training settings.
  access.views = new Set(['HR_TRAINING_RECORD', 'HR_SEE_PAY']);
  signedInAs('t-hana');
});
afterEach(() => localStorage.removeItem('user'));

describe('The staff record’s Training section', () => {
  it('lets a recorder tick the courses a person finished this semester and save them — every course for their position, by period, a course that doesn’t count toward the allowance included', async () => {
    savingServer();
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    expect(api.read).toHaveBeenCalledWith('t-ann', null);
    expect(c).toHaveTextContent('This semester · Jul – Dec 2026');
    expect(c).toHaveTextContent('Once only');
    expect(within(c).getByRole('checkbox', { name: /First aid/ })).toBeChecked();
    expect(within(c).getByRole('checkbox', { name: /Phonics/ })).not.toBeChecked();
    expect(c).toHaveTextContent('1 of 2 met · In progress');
    fireEvent.click(within(c).getByRole('checkbox', { name: /Montessori/ }));
    fireEvent.click(within(c).getByRole('checkbox', { name: /Child protection/ }));
    // The allowance line shows what is saved: it moves only once Save has gone through (UI-CONVENTIONS).
    expect(card()).toHaveTextContent('1 of 2 met · In progress');
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('t-ann', '2026-S2', ['c-aid', 'c-monte', 'c-safe'], ['c-aid']));
    await waitFor(() => expect(card()).toHaveTextContent('2 of 2 met · Eligible'));
  });

  it('says “All met”, and no amount at all, when everything is done but the allowance is RM 0 — “Training allowance: 2 of 2 met · All met”', async () => {
    api.read.mockResolvedValue(record({ allowanceSen: 0, doneCourseIds: ['c-aid', 'c-phonics'] }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    expect(c).toHaveTextContent('Training allowance: 2 of 2 met · All met');
    expect(c).not.toHaveTextContent(/RM\s?0/);
    expect(c).not.toHaveTextContent('Eligible');
  });

  it('shows a recorder without pay the courses to tick but no allowance line — and still lets them save', async () => {
    access.views = new Set(['HR_TRAINING_RECORD']);
    api.read.mockResolvedValue(withoutPay());
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    expect(c).not.toHaveTextContent('Training allowance');
    expect(c).not.toHaveTextContent(/RM\s?\d/);
    fireEvent.click(within(c).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('t-ann', '2026-S2', ['c-aid', 'c-phonics'], ['c-aid']));
  });

  it('keeps Save on when nothing changed, and then sends nothing — it just says Saved', async () => {
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    const save = within(c).getByRole('button', { name: 'Save training' });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(api.save).not.toHaveBeenCalled();
  });

  it('opens a past semester from the picker — this one and the 5 before it', async () => {
    api.read.mockImplementation(pastOrNow);
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    expect([...picker().querySelectorAll('option')].map(o => o.textContent)).toEqual([
      'Jul – Dec 2026 (this semester)', 'Jan – Jun 2026', 'Jul – Dec 2025', 'Jan – Jun 2025', 'Jul – Dec 2024', 'Jan – Jun 2024',
    ]);
    expect(within(c).getByRole('checkbox', { name: /First aid/ })).toBeChecked();
    pickSemester('2026-S1');
    await waitFor(() => expect(api.read).toHaveBeenCalledWith('t-ann', '2026-S1'));
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /First aid/ })).not.toBeChecked());
  });

  it('is read-only on one’s own record — every box off and pointing to the band that says why, and no Save', async () => {
    signedInAs('t-ann');
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    const band = screen.getByText('This is your own training. Someone else records it and decides your proofs.');
    for (const box of within(c).getAllByRole('checkbox')) {
      expect(box).toBeDisabled();
      expect(box).toHaveAttribute('aria-describedby', band.id);
    }
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  it('says no external training is set up for their position, with a link to the settings for whoever may open them — and no picker or Save', async () => {
    api.read.mockResolvedValue(record({ courses: [], doneCourseIds: [] }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    expect(c).toHaveTextContent('No external training for their position · Open Settings');
    expect(within(c).getByRole('link', { name: 'Open Settings' })).toHaveAttribute('href', '/settings/training-qualification');
    expect(within(c).queryByRole('combobox', { name: 'Semester' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  it('leaves the settings link out for a recorder who may not open the settings', async () => {
    access.views = new Set(['HR_TRAINING_RECORD']);
    api.read.mockResolvedValue(withoutPay({ courses: [], doneCourseIds: [] }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    expect(c).toHaveTextContent('No external training for their position');
    expect(within(c).queryByRole('link', { name: 'Open Settings' })).toBeNull();
  });

  it('shows a course removed from the list but done that semester, greyed and not changeable, and leaves it out of the save', async () => {
    // The read marks such a course removed, after the listed ones (backend hr.trainingRecords, ADR 0095 §2).
    const removed = { ...course('c-old', 'Old safety course', { mandatory: true }), removed: true } as RecordCourse;
    api.read.mockResolvedValue(record({ courses: [...COURSES, removed], doneCourseIds: ['c-aid', 'c-old'] }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    const c = await findCard();
    expect(within(c).getByText('Removed from the list')).toBeInTheDocument();
    const old = within(c).getByRole('checkbox', { name: /Old safety course/ });
    expect(old).toBeChecked();
    expect(old).toBeDisabled();
    fireEvent.click(within(c).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('t-ann', '2026-S2', ['c-aid', 'c-phonics'], ['c-aid', 'c-old']));
  });

  it('says so when the training can’t be loaded, and Retry loads it', async () => {
    api.read.mockRejectedValueOnce(new ApiError('Server error', 500));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    expect(await screen.findByText('Couldn’t load the training.', {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await findCard()).toBeInTheDocument();
  });
});

// The designer's review (2027-01-01; the rule is in UI-CONVENTIONS): the box shows the unsaved change, the status beside it
// and the allowance line show what is saved. Unsaved ticks outlive a trip to another section of the record.
describe('The staff record’s Training section — unsaved ticks', () => {
  it('keeps a ticked course “Not done”, and the allowance count as it was, until Save — then it reads Done and the count moves', async () => {
    savingServer();
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    expect(rowOf(/Phonics/)).toHaveTextContent('Not done');
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).toBeChecked();
    expect(rowOf(/Phonics/)).toHaveTextContent('Not done');
    expect(card()).toHaveTextContent('1 of 2 met · In progress');
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(rowOf(/Phonics/)).not.toHaveTextContent('Not done'));
    expect(rowOf(/Phonics/)).toHaveTextContent('Done');
    expect(card()).toHaveTextContent('2 of 2 met · Eligible');
  });

  it('keeps unsaved ticks when the recorder opens another section of the record and comes back', async () => {
    function Record() {
      const [onTraining, setOnTraining] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOnTraining(t => !t)}>Switch section</button>
          {onTraining ? <StaffTrainingSection teacherId="t-ann" /> : <p>Salary</p>}
        </>
      );
    }
    wrap(<Record />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch section' }));
    expect(await screen.findByText('Salary')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Switch section' }));
    await findCard();
    expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).toBeChecked();
  });

  it('keeps Save’s own label while another semester loads — it isn’t saving', async () => {
    api.read.mockImplementation(async (_id: string, s: string | null) => (s ? new Promise(() => {}) : record()));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    pickSemester('2026-S1');
    await waitFor(() => expect(api.read).toHaveBeenCalledWith('t-ann', '2026-S1'));
    expect(within(card()).queryByRole('button', { name: /Saving/ })).toBeNull();
    expect(within(card()).getByRole('button', { name: 'Save training' })).toBeInTheDocument();
  });
});

// What the read says about each Done record (backend hr.trainingRecords; ADR 0095 §2; the designer's spec §2): who ticked
// it and when, or the date attended on an approved proof, and a record too old to change here — its box off. A proof's
// "View proof" comes with proofs (slice 4).
type Done = { source: 'TICK' | 'PROOF'; semester: string; recordedAt: string; recordedByName: string; attendedOn: string | null; tooOld: boolean };
const doneCourse = (c: RecordCourse, done: Done) => ({ ...c, removed: false, done }) as RecordCourse;
const tick = (over: Partial<Done> = {}): Done =>
  ({ source: 'TICK', semester: '2026-S2', recordedAt: '2026-08-03T02:00:00.000Z', recordedByName: 'Lee Lim', attendedOn: null, tooOld: false, ...over });

describe('The staff record’s Training section — how each Done course was recorded', () => {
  it('says who ticked a course and when — “Ticked by Lee, 3 Aug”', async () => {
    api.read.mockResolvedValue(record({ courses: [doneCourse(COURSES[0], tick()), ...COURSES.slice(1)], doneCourseIds: ['c-aid'] }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    expect(rowOf(/First aid/)).toHaveTextContent('Ticked by Lee, 3 Aug');
  });

  it('says a course was done from the person’s proof, with the date attended — “From proof, attended 12 Jul”', async () => {
    const proof = tick({ source: 'PROOF', recordedByName: 'Ada Admin', attendedOn: '2026-07-12' });
    api.read.mockResolvedValue(record({ courses: [COURSES[0], doneCourse(COURSES[1], proof), ...COURSES.slice(2)], doneCourseIds: ['c-phonics'] }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    expect(rowOf(/Phonics/)).toHaveTextContent('From proof, attended 12 Jul');
    expect(rowOf(/Phonics/)).not.toHaveTextContent('Ticked by');
  });

  // A record older than this semester and the 5 before it can't be unticked: the server refuses (409). So its course is
  // sent ticked, as it is, and the recorder can't change it.
  it('shows a record too old to change ticked and off — “Done Jan – Jun 2024, too long ago to change here” — and keeps it as it is in the save', async () => {
    const old = tick({ semester: '2024-S1', recordedAt: '2024-03-01T02:00:00.000Z', tooOld: true });
    api.read.mockResolvedValue(record({ courses: [...COURSES.slice(0, 3), doneCourse(COURSES[3], old)], doneCourseIds: ['c-aid', 'c-safe'] }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    const box = within(card()).getByRole('checkbox', { name: /Child protection/ });
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
    expect(rowOf(/Child protection/)).toHaveTextContent('Done Jan – Jun 2024, too long ago to change here');
    // (A click on the switched-off box isn't tried: browsers never deliver it, but jsdom flips the box's look without React.
    // That it stays as it is shows in what the save sends.)
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('t-ann', '2026-S2', ['c-aid', 'c-phonics', 'c-safe'], ['c-aid', 'c-safe']));
  });

  it('shows the server’s reason when the read is refused, not “Couldn’t load the training.”', async () => {
    api.read.mockRejectedValue(new ApiError('That’s only for staff in your team.', 403));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    expect(await screen.findByText('That’s only for staff in your team.', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('Couldn’t load the training.')).toBeNull();
  });
});

// The code review (2027-01-01): a save says what the page was showing, so it can't undo a colleague's change unseen; unsaved
// ticks kept from an older record are dropped, saying so; a save's answer shows at once; boxes are off while it saves.
describe('The staff record’s Training section — saving safely', () => {
  /** The section on a page the recorder can leave for another section and come back to. */
  function RecordPage() {
    const [onTraining, setOnTraining] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setOnTraining(t => !t)}>Switch section</button>
        {onTraining ? <StaffTrainingSection teacherId="t-ann" /> : <p>Salary</p>}
      </>
    );
  }
  const away = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Switch section' }));
    expect(await screen.findByText('Salary')).toBeInTheDocument();
  };
  const back = async () => { fireEvent.click(screen.getByRole('button', { name: 'Switch section' })); await findCard(); };

  it('sends with the save what the page was showing for that semester, so the server can tell if someone changed it meanwhile', async () => {
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('t-ann', '2026-S2', ['c-aid', 'c-phonics'], ['c-aid']));
  });

  it('drops unsaved ticks when the record was changed while the recorder was away, and says so, naming the semester — “The training for Jul – Dec 2026 was changed since you left it, so your ticks weren’t kept.”', async () => {
    wrap(<RecordPage />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    await away();
    // Meanwhile a colleague recorded Montessori.
    api.read.mockResolvedValue(record({ doneCourseIds: ['c-aid', 'c-monte'] }));
    await back();
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /Montessori/ })).toBeChecked());
    expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).not.toBeChecked();
    const band = await screen.findByText('The training for Jul – Dec 2026 was changed since you left it, so your ticks weren’t kept.');
    expect(band.closest('[role="status"]')).not.toBeNull();
  });

  it('shows a saved semester’s answer at once — the boxes don’t flip back while the record reloads', async () => {
    let reads = 0;
    api.read.mockImplementation(async () => (reads++ === 0 ? record() : new Promise(() => {})));
    api.save.mockImplementation(async (_id: string, s: string, ids: string[]) => record({ semester: s, doneCourseIds: ids }));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalled());
    await waitFor(() => expect(rowOf(/Phonics/)).not.toHaveTextContent('Not done'));
    expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).toBeChecked();
    expect(within(card()).getByRole('checkbox', { name: /First aid/ })).toBeChecked();
  });

  it('turns the boxes off while a save is running', async () => {
    api.save.mockImplementation(() => new Promise(() => {}));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalled());
    for (const box of within(card()).getAllByRole('checkbox')) expect(box).toBeDisabled();
  });
});

// One semester at a time (code + design review, 2027-01-01): saving one semester can change another's Done set (a yearly
// or once-only course), so unsaved ticks are kept for one semester only. Picking another semester with unsaved ticks asks
// first — Save (the default), Discard (red) or Cancel (Escape too) — and the picker doesn't move until it's answered.
const CHANGED_BAND = 'The training for Jul – Dec 2026 was changed since you left it, so your ticks weren’t kept.';

describe('The staff record’s Training section — one semester at a time', () => {
  const ASK_S2 = 'Save your ticks for Jul – Dec 2026?';
  const ASK_S1 = 'Save your ticks for Jan – Jun 2026?';
  const WHY = 'Unsaved ticks can’t be kept while you look at another semester.';
  const asked = (title: string) => screen.getByRole('alertdialog', { name: title });
  function RecordPage() {
    const [onTraining, setOnTraining] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setOnTraining(t => !t)}>Switch section</button>
        {onTraining ? <StaffTrainingSection teacherId="t-ann" /> : <p>Salary</p>}
      </>
    );
  }

  it('asks before leaving a semester with unsaved ticks — Save, Discard or Cancel — and the picker stays put until answered', async () => {
    api.read.mockImplementation(pastOrNow);
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    pickSemester('2026-S1');
    const ask = asked(ASK_S2);
    expect(ask).toHaveTextContent(WHY);
    expect(within(ask).getAllByRole('button').map(b => b.textContent)).toEqual(expect.arrayContaining(['Save', 'Discard', 'Cancel']));
    expect(within(ask).getAllByRole('button')).toHaveLength(3);
    expect(picker().value).toBe('2026-S2');
    expect(api.read).not.toHaveBeenCalledWith('t-ann', '2026-S1');
  });

  it('Save in the question saves the semester being left, then shows the one picked, and says Saved', async () => {
    savingServer();
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    pickSemester('2026-S1');
    fireEvent.click(within(asked(ASK_S2)).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('t-ann', '2026-S2', ['c-aid', 'c-phonics'], ['c-aid']));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(picker().value).toBe('2026-S1'));
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /First aid/ })).not.toBeChecked());
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    pickSemester('2026-S2');
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).toBeChecked());
    expect(api.save).toHaveBeenCalledTimes(1);
  });

  it('says “Saving…” and turns all three buttons off while the question’s Save runs', async () => {
    api.read.mockImplementation(pastOrNow);
    api.save.mockImplementation(() => new Promise(() => {}));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    pickSemester('2026-S1');
    fireEvent.click(within(asked(ASK_S2)).getByRole('button', { name: 'Save' }));
    const ask = await screen.findByRole('alertdialog', { name: ASK_S2 });
    await waitFor(() => expect(within(ask).getByRole('button', { name: 'Saving…' })).toBeDisabled());
    expect(within(ask).getByRole('button', { name: 'Discard' })).toBeDisabled();
    expect(within(ask).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('Discard drops the ticks of the semester being left and shows the one picked — nothing saved, no “Saved”', async () => {
    api.read.mockImplementation(pastOrNow);
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    pickSemester('2026-S1');
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /First aid/ })).not.toBeChecked());
    fireEvent.click(within(card()).getByRole('checkbox', { name: /First aid/ }));
    pickSemester('2026-S2');
    fireEvent.click(within(asked(ASK_S1)).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(picker().value).toBe('2026-S2'));
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /First aid/ })).toBeChecked());
    pickSemester('2026-S1');
    await waitFor(() => expect(picker().value).toBe('2026-S1'));
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /First aid/ })).not.toBeChecked());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.save).not.toHaveBeenCalled();
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('Cancel — or Escape — stays on the semester with its ticks, and puts the focus back on the picker', async () => {
    api.read.mockImplementation(pastOrNow);
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    pickSemester('2026-S1');
    fireEvent.click(within(asked(ASK_S2)).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(picker().value).toBe('2026-S2');
    expect(document.activeElement).toBe(picker());
    expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).toBeChecked();
    pickSemester('2026-S1');
    asked(ASK_S2);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(picker().value).toBe('2026-S2');
    expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).toBeChecked();
    expect(api.save).not.toHaveBeenCalled();
  });

  it('doesn’t ask when nothing is ticked unsaved — ticks put back as they were saved count as none', async () => {
    api.read.mockImplementation(pastOrNow);
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    pickSemester('2026-S1');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(picker().value).toBe('2026-S1'));
  });

  it('keeps the ticks when the question’s Save fails, stays on that semester, and says why beside “Save training”', async () => {
    api.read.mockImplementation(pastOrNow);
    api.save.mockRejectedValue(new ApiError('Server error', 500));
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    pickSemester('2026-S1');
    fireEvent.click(within(asked(ASK_S2)).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    const why = await within(card()).findByRole('alert');
    expect(why.textContent).not.toBe('');
    expect(picker().value).toBe('2026-S2');
    expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).toBeChecked();
  });

  it('drops the ticks when the question’s Save finds the record changed by someone else (409), and the band names that semester', async () => {
    api.read.mockImplementation(pastOrNow);
    api.save.mockImplementation(async () => {
      api.read.mockImplementation(async (_id: string, s: string | null) => record(s ? { semester: s, doneCourseIds: [] } : { doneCourseIds: ['c-aid', 'c-monte'] }));
      throw new ApiError('This record was changed since you opened it. Reload it and try again.', 409, 'RECORD_CHANGED');
    });
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    pickSemester('2026-S1');
    fireEvent.click(within(asked(ASK_S2)).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(picker().value).toBe('2026-S2');
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /Montessori/ })).toBeChecked());
    expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).not.toBeChecked();
    const band = await screen.findByText(CHANGED_BAND);
    expect(band.closest('[role="status"]')).not.toBeNull();
  });

  // The review's scenario: a once-only course saved in one semester makes it Done in the next, so that semester's page has
  // to be read again before ticking there — or its save would carry an old base and be refused.
  it('keeps both: a once-only course ticked for Jan – Jun 2026 and saved, then a tick for Jul – Dec 2026 saved', async () => {
    const own: Record<string, string[]> = { '2026-S2': ['c-aid'] };
    let onceIn: string | null = null;
    const doneIn = (s: string) => [...(own[s] ?? []), ...(onceIn && onceIn <= s ? ['c-safe'] : [])];
    const same = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();
    api.read.mockImplementation(async (_id: string, s: string | null) => record({ semester: s ?? '2026-S2', doneCourseIds: doneIn(s ?? '2026-S2') }));
    api.save.mockImplementation(async (_id: string, s: string, ids: string[], base: string[]) => {
      if (!same(base, doneIn(s))) throw new ApiError('This record was changed since you opened it. Reload it and try again.', 409, 'RECORD_CHANGED');
      own[s] = ids.filter(id => id !== 'c-safe');
      if (ids.includes('c-safe') && !(onceIn && onceIn <= s)) onceIn = s;
      return record({ semester: s, doneCourseIds: doneIn(s) });
    });
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await findCard();
    pickSemester('2026-S1');
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /First aid/ })).not.toBeChecked());
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Child protection/ }));
    pickSemester('2026-S2');
    fireEvent.click(within(asked(ASK_S1)).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(picker().value).toBe('2026-S2'));
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /Child protection/ })).toBeChecked());
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(rowOf(/Phonics/)).not.toHaveTextContent('Not done'));
    expect(within(card()).queryByRole('alert')).toBeNull();
    expect({ onceIn, s2: own['2026-S2'] }).toEqual({ onceIn: '2026-S1', s2: ['c-aid', 'c-phonics'] });
  });

  it('reopens on the semester the kept ticks are for when the recorder comes back to the section, not this semester', async () => {
    api.read.mockImplementation(pastOrNow);
    wrap(<RecordPage />);
    await findCard();
    pickSemester('2026-S1');
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /First aid/ })).not.toBeChecked());
    fireEvent.click(within(card()).getByRole('checkbox', { name: /First aid/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch section' }));
    expect(await screen.findByText('Salary')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Switch section' }));
    await findCard();
    await waitFor(() => expect(picker().value).toBe('2026-S1'));
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /First aid/ })).toBeChecked());
  });
});

// A 409 on save always drops the unsaved ticks (the review's last nit, 2027-01-01). Only "changed since you opened it" means
// someone else changed the record, so only that one gets the band naming the semester; the list having changed, or a record
// too old to change, are said in the server's own words in the red line beside "Save training".
describe('The staff record’s Training section — when a save is refused as out of date (409)', () => {
  const STALE = 'This record was changed since you opened it. Reload it and try again.';
  const OTHER_409S = ['The course list has changed. Reload the page and try again.', 'Training can only be recorded for this semester and the 5 before it.'];
  /** A 409 as the server sends it: only "changed since you opened it" carries the RECORD_CHANGED code. */
  const refuseWith = (message: string, code: string | null = message === STALE ? 'RECORD_CHANGED' : null) => api.save.mockImplementation(async () => {
    // What is stored now: a colleague's Montessori.
    api.read.mockImplementation(async (_id: string, s: string | null) => record(s ? { semester: s, doneCourseIds: [] } : { doneCourseIds: ['c-aid', 'c-monte'] }));
    throw new ApiError(message, 409, code ?? undefined);
  });
  /** Ticks Phonics on this semester and saves — with "Save training", or through the question on picking Jan – Jun 2026. */
  const tickAndSave = async (via: 'Save training' | 'the question') => {
    await findCard();
    fireEvent.click(within(card()).getByRole('checkbox', { name: /Phonics/ }));
    if (via === 'Save training') {
      fireEvent.click(within(card()).getByRole('button', { name: 'Save training' }));
    } else {
      pickSemester('2026-S1');
      fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Save your ticks for Jul – Dec 2026?' })).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(picker().value).toBe('2026-S2');
    }
    await waitFor(() => expect(api.save).toHaveBeenCalled());
  };

  it('drops the ticks on “Save training” when someone else changed the record, and the band names the semester — not the server’s words', async () => {
    api.read.mockImplementation(pastOrNow);
    refuseWith(STALE);
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await tickAndSave('Save training');
    const band = await screen.findByText(CHANGED_BAND);
    expect(band.closest('[role="status"]')).not.toBeNull();
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).not.toBeChecked());
    expect(screen.queryByText(STALE)).toBeNull();
  });

  it('drops the ticks on “Save training” when the list changed or a record is too old, and says so in the server’s words beside Save — no band', async () => {
    for (const message of OTHER_409S) {
      forgetAllDrafts();
      api.read.mockReset().mockImplementation(pastOrNow);
      api.save.mockReset();
      refuseWith(message);
      const { unmount } = wrap(<StaffTrainingSection teacherId="t-ann" />);
      await tickAndSave('Save training');
      expect(await within(card()).findByRole('alert'), message).toHaveTextContent(message);
      await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /Phonics/ }), message).not.toBeChecked());
      expect(screen.queryByText(CHANGED_BAND), message).toBeNull();
      unmount();
    }
  });

  it('drops the ticks on the question’s Save when the list changed or a record is too old, and says so in the server’s words beside Save — no band', async () => {
    for (const message of OTHER_409S) {
      forgetAllDrafts();
      api.read.mockReset().mockImplementation(pastOrNow);
      api.save.mockReset();
      refuseWith(message);
      const { unmount } = wrap(<StaffTrainingSection teacherId="t-ann" />);
      await tickAndSave('the question');
      expect(await within(card()).findByRole('alert'), message).toHaveTextContent(message);
      await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /Phonics/ }), message).not.toBeChecked());
      expect(screen.queryByText(CHANGED_BAND), message).toBeNull();
      unmount();
    }
  });

  it('tells the refusals apart by the server’s RECORD_CHANGED code, not its words — a 409 without the code gets its words beside Save, not the band', async () => {
    api.read.mockImplementation(pastOrNow);
    refuseWith(STALE, null);
    wrap(<StaffTrainingSection teacherId="t-ann" />);
    await tickAndSave('Save training');
    expect(await within(card()).findByRole('alert')).toHaveTextContent(STALE);
    await waitFor(() => expect(within(card()).getByRole('checkbox', { name: /Phonics/ })).not.toBeChecked());
    expect(screen.queryByText(CHANGED_BAND)).toBeNull();
  });
});
