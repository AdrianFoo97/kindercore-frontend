import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { act, render, screen, within, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/common/Toast';
import { ApiError } from '../../api/client';
import type { PersonIncentives, RequiredTraining, Tier } from '../../api/payIncentives';
import type { GrowMyPay } from '../../api/growMyPay';
import type { TrainingList } from '../../api/externalTraining';

// Pay incentives on screen (1.268.0): Settings → Compensation & Benefits → Training & qualification (two cards, each with
// its own Save); the staff record's Salary section (HR ticks the courses a person finished in a semester and picks their
// tier; on one's own record both are read-only); and the person's own Earn more cards (Required training: Eligible only
// when every mandatory course and N optional ones are done, otherwise In progress; Qualification incentive: the tiers
// with "Your tier"). Since 2026-12-28 the Earn more cards come from Settings → Grow my pay (grow-my-pay.md BR-GMP-3 to 17):
// which cards show, their words (HR's, else the defaults; a blank note shows none) and numbers, with "See all" courses.
// Only the server calls are faked. Since external training (ADR 0095) the settings page's first card is the course list,
// read and saved at /api/training/courses (api/externalTraining): its positions are names only, from that same reply, and
// the allowance parts and the tiers are only for someone with pay.

vi.setConfig({ testTimeout: 15_000 });

const TRAINING: RequiredTraining = {
  allowanceSen: 20000, minOptional: 1, courses: [
    { id: 'c-aid', name: 'First aid', mandatory: true, removed: false },
    { id: 'c-phonics', name: 'Phonics', mandatory: false, removed: false },
    { id: 'c-monte', name: 'Montessori', mandatory: false, removed: false },
  ],
};
/** The course list as the server sends it to someone with the list function and pay. */
const LIST: TrainingList = {
  allowanceSen: 20000, minOptional: 1,
  courses: [
    { id: 'c-aid', name: 'First aid', mandatory: true, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: true },
    { id: 'c-phonics', name: 'Phonics', mandatory: false, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: true },
    { id: 'c-monte', name: 'Montessori', mandatory: false, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: true },
  ],
  positions: [{ id: 'P-TCH', name: 'Teacher' }, { id: 'P-COOK', name: 'Cook' }],
  access: { manageList: true, seePay: true },
};
/** The same list as sent to someone without pay: no amount, minimum or ticks. */
const withoutPay = (): TrainingList => ({
  courses: LIST.courses.map(({ countsToAllowance: _tick, ...c }) => c), positions: LIST.positions, access: { manageList: true, seePay: false },
});
const COUNTS_TOWARD = 'Counts toward the training allowance';
const TIERS: Tier[] = [
  { id: 'tier-dip', name: 'Diploma', condition: 'CGPA > 3', amountSen: 10000 },
  { id: 'tier-deg', name: 'Degree', condition: '', amountSen: 30000 },
];
const SEMESTERS = ['2026-S2', '2026-S1', '2025-S2', '2025-S1', '2024-S2', '2024-S1'];
const record = (over: Partial<PersonIncentives> = {}): PersonIncentives => ({
  semester: '2026-S2', semesters: SEMESTERS, allowanceSen: 20000, minOptional: 1, courses: TRAINING.courses,
  completedCourseIds: ['c-aid'], tiers: TIERS, tierId: null, qualificationAllowanceSen: null, ...over,
});

/** Settings → Grow my pay as the server sends it before anyone saves: every card on, the default words and numbers. */
const growDefaults = (): GrowMyPay => ({
  cards: {
    promotion: { enabled: true, description: null, note: null, appraisalRequired: 75, needsSupervisorApproval: true },
    level: { enabled: true, description: null, note: null },
    trainingDay: { enabled: true, description: null, note: null, perDaySen: 2000, driveBonusSen: 6000, conditions: null },
    enrolment: {
      enabled: true, description: null, note: null, conditions: null,
      tiers: [{ enrolments: 1, ratePct: 15 }, { enrolments: 2, ratePct: 20 }, { enrolments: 3, ratePct: 25 }, { enrolments: 4, ratePct: 30 }],
    },
    requiredTraining: { enabled: true, description: null, note: null },
    qualification: { enabled: true, description: null, note: null },
  },
  defaults: {
    promotion: { description: 'Step up to the next career stage.', note: 'Promotion is recorded by admin once all gates are met.' },
    level: { description: 'Your level allowance can move at each review.', note: 'Applied at the next review cycle.' },
    trainingDay: { description: 'Earn an allowance for each approved training day.', note: 'Submit attendance and trip details to HR.' },
    enrolment: { description: 'Earn commission for each enrolled student.', note: 'Tracked by HR.' },
    requiredTraining: { description: 'Allowance paid the following semester.', note: '' },
    qualification: { description: 'A monthly allowance for a qualification.', note: 'Submit qualification documents to HR for verification.' },
    trainingDayConditions: ['Attended approved training', 'Drives own vehicle (for drive bonus)'],
    enrolmentConditions: ['Successfully enrolled student', 'Full payment received'],
  },
});

const api = vi.hoisted(() => ({
  grow: vi.fn(),
  settings: vi.fn(),
  list: vi.fn(),
  saveTraining: vi.fn(),
  saveTiers: vi.fn(),
  person: vi.fn(),
  saveCompletions: vi.fn(),
  saveTier: vi.fn(),
}));
vi.mock('../../api/payIncentives.js', async orig => ({
  ...(await orig<typeof import('../../api/payIncentives.js')>()),
  fetchIncentiveSettings: () => api.settings(),
  saveTiers: (t: unknown) => api.saveTiers(t),
  fetchPersonIncentives: (id: string, s: string | null = null) => api.person(id, s),
  saveCompletions: (id: string, s: string, ids: string[]) => api.saveCompletions(id, s, ids),
  saveTier: (id: string, t: string | null) => api.saveTier(id, t),
}));
vi.mock('../../api/externalTraining.js', async orig => ({
  ...(await orig<typeof import('../../api/externalTraining.js')>()),
  fetchTrainingCourses: () => api.list(),
  saveTrainingCourses: (b: unknown) => api.saveTraining(b),
}));
vi.mock('../../api/growMyPay.js', async orig => ({
  ...(await orig<typeof import('../../api/growMyPay.js')>()),
  fetchGrowMyPay: () => api.grow(),
}));
const { default: PayIncentivesSettingsPage } = await import('../../pages/payIncentives/PayIncentivesSettingsPage');
const { default: StaffIncentivesSection } = await import('../../pages/payIncentives/StaffIncentivesSection');
const { MoneyQuests, compensationData, benefitRules } = await import('../../pages/TeacherCompensationPage');
/** The page's shared figures as they start, put back after each test that sets some. */
const COMPENSATION_AT_START = structuredClone(compensationData);
const RULES_AT_START = { ...benefitRules };

function wrap(node: ReactNode, path = '/x') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/teachers/:id/earn" element={node} />
            <Route path="*" element={node} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}
/** Clicks and typing as a person does them, one event each (the project has no user-event). */
const userEvent = {
  setup: () => ({
    click: async (el: Element) => { fireEvent.click(el); },
    type: async (el: Element, text: string) => { fireEvent.change(el, { target: { value: (el as HTMLInputElement).value + text } }); },
    clear: async (el: Element) => { fireEvent.change(el, { target: { value: '' } }); },
    selectOptions: async (el: Element, value: string) => { fireEvent.change(el, { target: { value } }); },
  }),
};
const signedInAs = (teacherId: string | null) =>
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
const formOf = (title: string) => screen.getByRole('heading', { name: title }).closest('form') as HTMLElement;
const sectionOf = (title: string) => screen.getByRole('heading', { name: title }).closest('section') as HTMLElement;
const findForm = async (title: string) => (await screen.findByRole('heading', { name: title }, { timeout: 5000 })).closest('form') as HTMLElement;
const findSection = async (title: string) => (await screen.findByRole('heading', { name: title }, { timeout: 5000 })).closest('section') as HTMLElement;

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  api.grow.mockImplementation(async () => growDefaults());
  api.settings.mockResolvedValue({ tiers: TIERS, holders: {} });
  api.list.mockResolvedValue(LIST);
  api.saveTraining.mockResolvedValue(LIST);
  api.saveTiers.mockImplementation(async (tiers: Tier[]) => ({ tiers }));
  api.person.mockResolvedValue(record());
  api.saveCompletions.mockResolvedValue(record());
  api.saveTier.mockResolvedValue(record());
  signedInAs('t-hana');
});
afterEach(() => {
  localStorage.removeItem('user');
  Object.assign(compensationData, structuredClone(COMPENSATION_AT_START));
  Object.assign(benefitRules, RULES_AT_START);
});

describe('Settings → Training & qualification', () => {
  it('shows the saved allowance, courses and tiers in two cards, each with its own Save', async () => {
    wrap(<PayIncentivesSettingsPage />);
    expect(await screen.findByRole('heading', { name: 'Training & qualification', level: 1 }, { timeout: 5000 })).toBeInTheDocument();
    const training = await findForm('External training');
    const tiers = await findForm('Qualification incentive');
    expect(within(training).getByLabelText('A semester')).toHaveValue('200.00');
    expect(['Course 1 name', 'Course 2 name', 'Course 3 name'].map(l => (within(training).getByLabelText(l) as HTMLInputElement).value)).toEqual(['First aid', 'Phonics', 'Montessori']);
    expect(within(training).getByRole('combobox', { name: 'Kind of First aid' })).toHaveValue('mandatory');
    expect(within(training).getByRole('combobox', { name: 'Kind of Phonics' })).toHaveValue('optional');
    expect(within(training).getByRole('combobox', { name: 'How often for Montessori' })).toHaveValue('SEMESTER');
    expect(within(training).getAllByRole('checkbox', { name: COUNTS_TOWARD }).map(b => (b as HTMLInputElement).checked)).toEqual([true, true, true]);
    expect(within(training).getByLabelText('At least')).toHaveValue('1');
    expect(within(training).getByText('of the 2 optional courses that count')).toBeInTheDocument();
    expect(within(tiers).getByLabelText('Tier 1 qualification')).toHaveValue('Diploma');
    expect(within(tiers).getByLabelText('Tier 1 condition')).toHaveValue('CGPA > 3');
    expect(within(tiers).getByLabelText('Tier 2 amount a month')).toHaveValue('300.00');
    expect(within(training).getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(within(tiers).getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('saves the course list on its own — a new course, a kind changed, a course moved and one removed — keeping each saved course’s id', async () => {
    const user = userEvent.setup();
    wrap(<PayIncentivesSettingsPage />);
    const training = await findForm('External training');
    await user.click(within(training).getByRole('button', { name: 'Add course' }));
    await user.type(within(training).getByLabelText('Course 4 name'), '  Storytelling ');
    await user.selectOptions(within(training).getByRole('combobox', { name: 'Kind of Storytelling' }), 'optional');
    await user.selectOptions(within(training).getByRole('combobox', { name: 'How often for Storytelling' }), 'YEAR');
    // Montessori (3rd) is removed; Phonics moves up above First aid; First aid stops counting toward the allowance.
    await user.click(within(training).getAllByRole('button', { name: 'Remove course' })[2]);
    await user.click(within(training).getAllByRole('button', { name: 'Move up' })[1]);
    await user.click(within(training).getAllByRole('checkbox', { name: COUNTS_TOWARD })[1]);
    await user.clear(within(training).getByLabelText('A semester'));
    await user.type(within(training).getByLabelText('A semester'), '250.50');
    await user.clear(within(training).getByLabelText('At least'));
    await user.type(within(training).getByLabelText('At least'), '2');
    await user.click(within(training).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.saveTraining).toHaveBeenCalledTimes(1));
    expect(api.saveTraining).toHaveBeenCalledWith({
      allowanceSen: 25050, minOptional: 2, courses: [
        { id: 'c-phonics', name: 'Phonics', mandatory: false, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: true },
        { id: 'c-aid', name: 'First aid', mandatory: true, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: false },
        { name: 'Storytelling', mandatory: false, frequency: 'YEAR', positionIds: 'ALL', countsToAllowance: true },
      ],
    });
    expect(api.saveTiers).not.toHaveBeenCalled();
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('keeps Save off with the reason beside it — grey while a name is still to type, red when two courses share a name or too many optional are needed', async () => {
    const user = userEvent.setup();
    wrap(<PayIncentivesSettingsPage />);
    const training = await findForm('External training');
    const save = within(training).getByRole('button', { name: 'Save' });
    await user.click(within(training).getByRole('button', { name: 'Add course' }));
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(within(training).getByText('Give every course a name.')).not.toHaveAttribute('role', 'alert');
    await user.type(within(training).getByLabelText('Course 4 name'), 'phonics');
    expect(within(training).getByRole('alert')).toHaveTextContent('Two courses are called “phonics”.');
    await user.click(within(training).getAllByRole('button', { name: 'Remove course' })[3]);
    await user.clear(within(training).getByLabelText('At least'));
    await user.type(within(training).getByLabelText('At least'), '3');
    expect(within(training).getByRole('alert')).toHaveTextContent('There are only 2 optional courses, so at most 2 can be needed.');
    await user.click(save);
    expect(api.saveTraining).not.toHaveBeenCalled();
  });

  it('shows a training list keeper without pay the courses to change but no allowance amount, minimum, ticks or tiers — and saves the list without them', async () => {
    const user = userEvent.setup();
    api.list.mockResolvedValue(withoutPay());
    wrap(<PayIncentivesSettingsPage />);
    const training = await findForm('External training');
    expect(within(training).queryByLabelText('A semester')).toBeNull();
    expect(within(training).queryByLabelText('At least')).toBeNull();
    expect(within(training).queryByRole('checkbox', { name: COUNTS_TOWARD })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Qualification incentive' })).toBeNull();
    expect(api.settings).not.toHaveBeenCalled();
    await user.type(within(training).getByLabelText('Course 1 name'), ' & CPR');
    await user.click(within(training).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.saveTraining).toHaveBeenCalledTimes(1));
    expect(api.saveTraining).toHaveBeenCalledWith({
      courses: [
        { id: 'c-aid', name: 'First aid & CPR', mandatory: true, frequency: 'SEMESTER', positionIds: 'ALL' },
        { id: 'c-phonics', name: 'Phonics', mandatory: false, frequency: 'SEMESTER', positionIds: 'ALL' },
        { id: 'c-monte', name: 'Montessori', mandatory: false, frequency: 'SEMESTER', positionIds: 'ALL' },
      ],
    });
  });

  it('shows someone with pay but not the list function the courses read-only, saying why, and lets them change only the allowance parts', async () => {
    const user = userEvent.setup();
    api.list.mockResolvedValue({ ...LIST, access: { manageList: false, seePay: true } });
    wrap(<PayIncentivesSettingsPage />);
    const training = await findForm('External training');
    expect(within(training).getByText('Only someone who manages the training list can change the courses.')).toBeInTheDocument();
    expect(within(training).getByLabelText('Course 1 name')).toHaveAttribute('readonly');
    expect(within(training).getByRole('combobox', { name: 'Kind of First aid' })).toBeDisabled();
    expect(within(training).getByRole('combobox', { name: 'How often for First aid' })).toBeDisabled();
    expect(within(training).queryByRole('button', { name: 'Add course' })).toBeNull();
    expect(within(training).queryByRole('button', { name: 'Remove course' })).toBeNull();
    await user.click(within(training).getAllByRole('checkbox', { name: COUNTS_TOWARD })[2]);
    await user.click(within(training).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.saveTraining).toHaveBeenCalledTimes(1));
    expect(api.saveTraining).toHaveBeenCalledWith({
      allowanceSen: 20000, minOptional: 1, courses: [
        { id: 'c-aid', name: 'First aid', mandatory: true, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: true },
        { id: 'c-phonics', name: 'Phonics', mandatory: false, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: true },
        { id: 'c-monte', name: 'Montessori', mandatory: false, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: false },
      ],
    });
  });

  it('saves the tiers on their own, with their ids, and shows the server’s refusal of removing a tier someone has', async () => {
    const user = userEvent.setup();
    api.saveTiers.mockRejectedValueOnce(new ApiError('Diploma is given to 1 staff member. Choose another tier on their staff record before removing it.', 409));
    wrap(<PayIncentivesSettingsPage />);
    const tiers = await findForm('Qualification incentive');
    await user.click(within(tiers).getAllByRole('button', { name: 'Remove tier' })[0]);
    await user.click(within(tiers).getByRole('button', { name: 'Save' }));
    expect(await within(tiers).findByRole('alert')).toHaveTextContent('Diploma is given to 1 staff member. Choose another tier on their staff record before removing it.');
    expect(api.saveTiers).toHaveBeenLastCalledWith([{ id: 'tier-deg', name: 'Degree', condition: '', amountSen: 30000 }]);
    await user.click(within(tiers).getByRole('button', { name: 'Add tier' }));
    await user.type(within(tiers).getByLabelText('Tier 2 qualification'), 'Master’s');
    await user.type(within(tiers).getByLabelText('Tier 2 condition'), ' MQA ');
    await user.type(within(tiers).getByLabelText('Tier 2 amount a month'), '500');
    await user.click(within(tiers).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.saveTiers).toHaveBeenCalledTimes(2));
    expect(api.saveTiers).toHaveBeenLastCalledWith([
      { id: 'tier-deg', name: 'Degree', condition: '', amountSen: 30000 },
      { name: 'Master’s', condition: 'MQA', amountSen: 50000 },
    ]);
    expect(api.saveTraining).not.toHaveBeenCalled();
  });

  it('warns, before saving, how many people’s Qualification Allowance a price change of their tier rewrites', async () => {
    const user = userEvent.setup();
    api.settings.mockResolvedValue({ tiers: TIERS, holders: { 'tier-dip': 2, 'tier-deg': 1 } });
    wrap(<PayIncentivesSettingsPage />);
    const tiers = await findForm('Qualification incentive');
    expect(within(tiers).queryByText(/Saving changes the Qualification Allowance/)).toBeNull();
    // A name change alone rewrites nobody's pay.
    await user.type(within(tiers).getByLabelText('Tier 1 qualification'), ' in ECE');
    expect(within(tiers).queryByText(/Saving changes the Qualification Allowance/)).toBeNull();
    await user.clear(within(tiers).getByLabelText('Tier 1 amount a month'));
    await user.type(within(tiers).getByLabelText('Tier 1 amount a month'), '120');
    expect(within(tiers).getByText('Saving changes the Qualification Allowance of 2 staff members.')).toBeInTheDocument();
    await user.clear(within(tiers).getByLabelText('Tier 2 amount a month'));
    await user.type(within(tiers).getByLabelText('Tier 2 amount a month'), '350');
    expect(within(tiers).getByText('Saving changes the Qualification Allowance of 3 staff members.')).toBeInTheDocument();
  });

  it('keeps Save off, with the server’s reason beside it, when a tier someone holds is removed', async () => {
    const user = userEvent.setup();
    api.settings.mockResolvedValue({ tiers: TIERS, holders: { 'tier-dip': 2 } });
    wrap(<PayIncentivesSettingsPage />);
    const tiers = await findForm('Qualification incentive');
    await user.click(within(tiers).getAllByRole('button', { name: 'Remove tier' })[0]);
    expect(within(tiers).getByRole('alert')).toHaveTextContent('Diploma is given to 2 staff members. Choose another tier on their staff record before removing it.');
    expect(within(tiers).getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(within(tiers).getByRole('button', { name: 'Save' }));
    expect(api.saveTiers).not.toHaveBeenCalled();
  });

  it('shows the optional minimum as 0, off, with “No optional course counts” when every course is mandatory — or no optional one counts toward the allowance', async () => {
    const user = userEvent.setup();
    wrap(<PayIncentivesSettingsPage />);
    const training = await findForm('External training');
    const offWithZero = () => {
      const min = within(training).getByLabelText('At least');
      expect(min).toHaveValue('0');
      expect(min).toHaveAttribute('aria-disabled', 'true');
      expect(min).toHaveAttribute('readonly');
      expect(within(training).getByText('No optional course counts')).toBeInTheDocument();
      expect(within(training).getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled');
    };
    // Phonics and Montessori stop counting toward the allowance.
    for (const n of [1, 2]) await user.click(within(training).getAllByRole('checkbox', { name: COUNTS_TOWARD })[n]);
    offWithZero();
    for (const n of [1, 2]) await user.click(within(training).getAllByRole('checkbox', { name: COUNTS_TOWARD })[n]);
    expect(within(training).getByLabelText('At least')).toHaveValue('1');
    for (const name of ['Phonics', 'Montessori']) await user.selectOptions(within(training).getByRole('combobox', { name: `Kind of ${name}` }), 'mandatory');
    offWithZero();
  });

  it('names the tier whose amount is wrong and keeps Save off', async () => {
    const user = userEvent.setup();
    wrap(<PayIncentivesSettingsPage />);
    const tiers = await findForm('Qualification incentive');
    await user.clear(within(tiers).getByLabelText('Tier 2 amount a month'));
    await user.type(within(tiers).getByLabelText('Tier 2 amount a month'), 'abc');
    expect(within(tiers).getByRole('alert')).toHaveTextContent('Degree: Use numbers only, e.g. 15.00.');
    expect(within(tiers).getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('says so when the settings can’t be loaded, and Retry loads them', async () => {
    const user = userEvent.setup();
    api.list.mockRejectedValueOnce(new ApiError('Server error', 500));
    wrap(<PayIncentivesSettingsPage />);
    expect(await screen.findByText('Couldn’t load the training.', {}, { timeout: 5000 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'External training' }, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('The staff record’s Salary section — required training and qualification', () => {
  it('lets HR tick the courses a person finished this semester and save them — only the listed ones, in order', async () => {
    const user = userEvent.setup();
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    const card = await findSection('Required training');
    expect(api.person).toHaveBeenCalledWith('t-ann', null);
    expect(within(card).getByRole('checkbox', { name: 'First aid' })).toBeChecked();
    expect(within(card).getByRole('checkbox', { name: 'Phonics' })).not.toBeChecked();
    expect(within(card).getByText('Optional · at least 1')).toBeInTheDocument();
    expect(card).toHaveTextContent('1 of 2 met · In progress');
    await user.click(within(card).getByRole('checkbox', { name: 'Montessori' }));
    expect(card).toHaveTextContent('2 of 2 met · Eligible');
    await user.click(within(card).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.saveCompletions).toHaveBeenCalledWith('t-ann', '2026-S2', ['c-aid', 'c-monte']));
  });

  it('says “All met”, not an amount, when everything is done but the allowance is RM 0', async () => {
    api.person.mockResolvedValue(record({ allowanceSen: 0, completedCourseIds: ['c-aid', 'c-phonics'] }));
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    const card = await findSection('Required training');
    expect(card).toHaveTextContent('2 of 2 met · All met');
    expect(card).not.toHaveTextContent('Eligible for');
  });

  it('shows a course removed from the list but done that semester, greyed and not changeable, and leaves it out of the save', async () => {
    const user = userEvent.setup();
    api.person.mockResolvedValue(record({
      courses: [...TRAINING.courses, { id: 'c-old', name: 'Old safety course', mandatory: true, removed: true }],
      completedCourseIds: ['c-aid', 'c-old'],
    }));
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    const card = await findSection('Required training');
    expect(within(card).getByText('Removed from the list')).toBeInTheDocument();
    const old = within(card).getByRole('checkbox', { name: 'Old safety course' });
    expect(old).toBeChecked();
    expect(old).toBeDisabled();
    await user.click(within(card).getByRole('button', { name: 'Save training' }));
    await waitFor(() => expect(api.saveCompletions).toHaveBeenCalledWith('t-ann', '2026-S2', ['c-aid']));
  });

  it('opens a past semester from the picker, and keeps unsaved ticks when HR goes there and back', async () => {
    const user = userEvent.setup();
    api.person.mockImplementation(async (_id: string, s: string | null) => record(s ? { semester: s, completedCourseIds: [] } : {}));
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    const card = await findSection('Required training');
    const picker = within(card).getByRole('combobox', { name: 'Semester' });
    expect([...picker.querySelectorAll('option')].map(o => o.textContent)).toEqual([
      'Jul – Dec 2026 (this semester)', 'Jan – Jun 2026', 'Jul – Dec 2025', 'Jan – Jun 2025', 'Jul – Dec 2024', 'Jan – Jun 2024',
    ]);
    await user.click(within(card).getByRole('checkbox', { name: 'Phonics' }));
    fireEvent.change(picker, { target: { value: '2026-S1' } });
    await waitFor(() => expect(api.person).toHaveBeenCalledWith('t-ann', '2026-S1'));
    await waitFor(() => expect(within(sectionOf('Required training')).getByRole('checkbox', { name: 'First aid' })).not.toBeChecked());
    fireEvent.change(within(sectionOf('Required training')).getByRole('combobox', { name: 'Semester' }), { target: { value: '2026-S2' } });
    await waitFor(() => expect(within(sectionOf('Required training')).getByRole('checkbox', { name: 'Phonics' })).toBeChecked());
    expect(within(sectionOf('Required training')).getByRole('checkbox', { name: 'First aid' })).toBeChecked();
  });

  it('lets HR pick a person’s tier from the school’s tiers, or none, and saves it', async () => {
    const user = userEvent.setup();
    api.person.mockResolvedValue(record({ tierId: 'tier-dip' }));
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    const card = await findSection('Qualification incentive');
    const select = within(card).getByRole('combobox', { name: 'Qualification incentive tier' });
    expect(select).toHaveValue('tier-dip');
    expect([...select.querySelectorAll('option')].map(o => o.textContent)).toEqual(['None', 'Diploma · RM 100 a month', 'Degree · RM 300 a month']);
    await user.selectOptions(select, 'tier-deg');
    await user.click(within(card).getByRole('button', { name: 'Save tier' }));
    await waitFor(() => expect(api.saveTier).toHaveBeenCalledWith('t-ann', 'tier-deg'));
    await user.selectOptions(within(sectionOf('Qualification incentive')).getByRole('combobox', { name: 'Qualification incentive tier' }), '');
    await user.click(within(sectionOf('Qualification incentive')).getByRole('button', { name: 'Save tier' }));
    await waitFor(() => expect(api.saveTier).toHaveBeenLastCalledWith('t-ann', null));
  });

  it('says what picking a tier will do to their Qualification Allowance before HR saves', async () => {
    const user = userEvent.setup();
    api.person.mockResolvedValue(record({ tierId: 'tier-dip', qualificationAllowanceSen: 10000 }));
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    const card = await findSection('Qualification incentive');
    expect(within(card).queryByText(/Their Qualification Allowance/)).toBeNull();
    await user.selectOptions(within(card).getByRole('combobox', { name: 'Qualification incentive tier' }), 'tier-deg');
    expect(within(sectionOf('Qualification incentive')).getByText('Their Qualification Allowance will change from RM 100 to RM 300 a month.')).toBeInTheDocument();
    await user.selectOptions(within(sectionOf('Qualification incentive')).getByRole('combobox', { name: 'Qualification incentive tier' }), '');
    expect(within(sectionOf('Qualification incentive')).getByText('Their Qualification Allowance of RM 100 a month will be removed.')).toBeInTheDocument();
  });

  it('is read-only on one’s own record — nothing to tick, no tier to pick, no Save — and says someone else in HR records them', async () => {
    signedInAs('t-ann');
    api.person.mockResolvedValue(record({ tierId: 'tier-dip' }));
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    const training = await findSection('Required training');
    const tier = sectionOf('Qualification incentive');
    for (const box of within(training).getAllByRole('checkbox')) expect(box).toBeDisabled();
    expect(within(tier).getByRole('combobox', { name: 'Qualification incentive tier' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(screen.getAllByText('This is your own record. Someone else in HR records these for you.')).toHaveLength(2);
  });

  it('says nothing is set up yet, with a link to the settings, when HR has no courses or tiers', async () => {
    api.person.mockResolvedValue(record({ courses: [], completedCourseIds: [], tiers: [], minOptional: 0, allowanceSen: 0 }));
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    const training = await findSection('Required training');
    expect(training).toHaveTextContent('No required training set up · Open Settings');
    expect(sectionOf('Qualification incentive')).toHaveTextContent('No qualification tiers set up · Open Settings');
    for (const link of screen.getAllByRole('link', { name: 'Open Settings' })) expect(link).toHaveAttribute('href', '/settings/training-qualification');
    expect(screen.queryByRole('combobox', { name: 'Semester' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  it('says so when the record can’t be loaded, and Retry loads it', async () => {
    const user = userEvent.setup();
    api.person.mockRejectedValueOnce(new ApiError('Server error', 500));
    wrap(<StaffIncentivesSection teacherId="t-ann" />);
    expect(await screen.findByText('Couldn’t load the training and qualification.', {}, { timeout: 5000 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Required training' }, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('Earn more — the Required training and Qualification cards', () => {
  const cardOf = async (title: string) => (await screen.findByText(title, {}, { timeout: 5000 })).closest('.tcomp-card') as HTMLElement;
  const showEarnMore = () => wrap(<MoneyQuests eligibility="eligible" />, '/teachers/t-ann/earn');

  it('reads the person’s own record, and shows Eligible with the allowance when every mandatory course and enough optional ones are done', async () => {
    signedInAs('t-ann');
    api.person.mockResolvedValue(record({ completedCourseIds: ['c-aid', 'c-phonics'] }));
    showEarnMore();
    const card = await cardOf('Complete all required training');
    await waitFor(() => expect(card).toHaveTextContent('RM 200 · per semester'));
    expect(api.person).toHaveBeenCalledWith('t-ann', null);
    expect(within(card).getByText('Eligible')).toBeInTheDocument();
    expect(within(card).getByText('First aid')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'See all courses' }).parentElement).toHaveTextContent('At least 1 optional course (1 done) See all');
    expect(card).toHaveTextContent('2 / 2 met');
  });

  it('shows In progress while a mandatory course or the optional minimum is still to do', async () => {
    showEarnMore();
    const card = await cardOf('Complete all required training');
    await waitFor(() => expect(within(card).getByText('In progress')).toBeInTheDocument());
    expect(within(card).queryByText('Eligible')).toBeNull();
    expect(card).toHaveTextContent('1 / 2 met');
  });

  it('says “No required training set up”, with no badge, when nothing is required — and “No allowance set”, with no badge, when courses are listed but the allowance is RM 0', async () => {
    api.person.mockResolvedValueOnce(record({ courses: [], completedCourseIds: [], minOptional: 0 }));
    const first = showEarnMore();
    const empty = await cardOf('Complete all required training');
    await waitFor(() => expect(empty).toHaveTextContent('No required training set up'));
    for (const badge of ['Eligible', 'In progress', 'Locked', 'Achieved']) expect(within(empty).queryByText(badge), badge).toBeNull();
    first.unmount();
    api.person.mockResolvedValueOnce(record({ allowanceSen: 0, completedCourseIds: ['c-aid', 'c-phonics'] }));
    showEarnMore();
    const noAllowance = await cardOf('Complete all required training');
    await waitFor(() => expect(noAllowance).toHaveTextContent('No allowance set'));
    expect(within(noAllowance).getByText('First aid')).toBeInTheDocument();
    for (const badge of ['Eligible', 'In progress', 'Locked', 'Achieved']) expect(within(noAllowance).queryByText(badge), badge).toBeNull();
  });

  it('shows the school’s tiers, lowest to highest a month, with “Your tier” on theirs and Achieved — or Locked with none', async () => {
    api.person.mockResolvedValueOnce(record({ tierId: 'tier-deg' }));
    const first = showEarnMore();
    const card = await cardOf('Earn a qualification');
    expect(card).toHaveTextContent('RM 100 – RM 300 / month · ongoing');
    expect(within(card).getByText('Achieved')).toBeInTheDocument();
    const yours = within(card).getByText('Your tier').closest('li') as HTMLElement;
    expect(yours).toHaveTextContent('Degree');
    expect(within(card).getAllByText('Your tier')).toHaveLength(1);
    expect(within(card).getByText('CGPA > 3')).toBeInTheDocument();
    first.unmount();
    api.person.mockResolvedValueOnce(record({ tierId: null }));
    showEarnMore();
    const locked = await cardOf('Earn a qualification');
    expect(within(locked).getByText('Locked')).toBeInTheDocument();
    expect(within(locked).queryByText('Your tier')).toBeNull();
  });

  it('leaves the Qualification card out when HR has set up no tiers', async () => {
    api.person.mockResolvedValue(record({ tiers: [] }));
    showEarnMore();
    const training = await cardOf('Complete all required training');
    await waitFor(() => expect(training).toHaveTextContent('RM 200 · per semester'));
    expect(screen.queryByText('Earn a qualification')).toBeNull();
  });

  it('says it couldn’t load the training and the tiers, with Try again, when the record can’t be read', async () => {
    const user = userEvent.setup();
    api.person.mockRejectedValueOnce(new ApiError('Server error', 500));
    showEarnMore();
    const card = await cardOf('Complete all required training');
    await waitFor(() => expect(card).toHaveTextContent('Couldn’t load your training.'));
    expect(await cardOf('Earn a qualification')).toHaveTextContent('Couldn’t load the tiers.');
    await user.click(within(card).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Complete all required training').closest('.tcomp-card')).toHaveTextContent('RM 200 · per semester'));
  });
});

describe('Earn more — the cards from Settings → Grow my pay (grow-my-pay.md)', () => {
  const cardOf = async (title: string | RegExp) => (await screen.findByText(title, {}, { timeout: 5000 })).closest('.tcomp-card') as HTMLElement;
  const showEarnMore = (whenEmpty?: 'hide' | 'say') => wrap(<MoneyQuests eligibility="eligible" whenEmpty={whenEmpty} />, '/teachers/t-ann/earn');
  const withCards = (change: (g: GrowMyPay) => void) => api.grow.mockImplementation(async () => { const g = growDefaults(); change(g); return g; });
  /** Someone with a next rank and a level table, as the page fills them in from the server. */
  const onTheLadder = () => Object.assign(compensationData, {
    nextPositionName: 'Senior EI', positionName: 'Junior EI', positionMaxLevel: 3, level: 1, isFixedSalary: false,
    incentiveByLevel: { 1: 100, 2: 160, 3: 280 }, promotionAppraisalRequired: 70, promotionMissionsTotal: 2, promotionMissionsCompleted: 1,
  });

  it('leaves out a card HR switched off, and shows the others (AC-GMP-2)', async () => {
    withCards(g => { g.cards.trainingDay.enabled = false; });
    showEarnMore();
    expect(await cardOf('Enrol new student with full payment')).toBeInTheDocument();
    expect(screen.queryByText('Attend approved training')).toBeNull();
    expect(await cardOf('Complete all required training')).toBeInTheDocument();
  });

  it('with every card off, says “No ways to earn more are set up yet.” on Earn more, and shows nothing on the pay page', async () => {
    withCards(g => { for (const c of Object.values(g.cards)) c.enabled = false; });
    const say = showEarnMore('say');
    expect(await screen.findByText('No ways to earn more are set up yet.')).toBeInTheDocument();
    expect(screen.getByText('Ways your earnings can grow')).toBeInTheDocument();
    say.unmount();
    const hide = showEarnMore('hide');
    await waitFor(() => expect(api.grow).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.person).toHaveBeenCalled());
    // Both answers in and drawn: still nothing.
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    expect(hide.container.textContent?.trim()).toBe('');
    expect(screen.queryByText('Ways your earnings can grow')).toBeNull();
  });

  // The Grow My Pay page has its own h1 above the cards: they come without their own heading there (no second title).
  it('shows the cards under their own “Ways your earnings can grow” heading on the pay page, and without it on the Grow My Pay page — no second title under its own', async () => {
    const titled = showEarnMore();
    expect(await cardOf('Enrol new student with full payment')).toBeInTheDocument();
    expect(screen.getByText('Ways your earnings can grow')).toBeInTheDocument();
    titled.unmount();
    wrap(<MoneyQuests eligibility="eligible" whenEmpty="say" titled={false} />, '/teachers/t-ann/earn');
    expect(await cardOf('Enrol new student with full payment')).toBeInTheDocument();
    expect(screen.queryByText('Ways your earnings can grow')).toBeNull();
    expect(screen.queryByText('Earn More')).toBeNull();
  });

  it('shows HR’s words where saved, else the defaults — and no note line for a blank note (AC-GMP-3, 4)', async () => {
    withCards(g => { g.cards.trainingDay.description = 'Our own words for training days.'; g.cards.trainingDay.note = ''; });
    showEarnMore();
    const training = await cardOf('Attend approved training');
    expect(training).toHaveTextContent('Our own words for training days.');
    expect(training).not.toHaveTextContent('Earn an allowance for each approved training day.');
    expect(training).not.toHaveTextContent('Submit attendance and trip details to HR.');
    const enrolment = await cardOf('Enrol new student with full payment');
    expect(enrolment).toHaveTextContent('Earn commission for each enrolled student.');
    expect(enrolment).toHaveTextContent('Tracked by HR.');
  });

  it('shows the allowance a day HR set and no drive bonus when it’s RM 0, with exactly the condition lines saved (AC-GMP-7, 10)', async () => {
    withCards(g => { g.cards.trainingDay.perDaySen = 2500; g.cards.trainingDay.driveBonusSen = 0; g.cards.enrolment.conditions = ['Bring the enrolment form to the office', 'Successfully enrolled student']; });
    showEarnMore();
    const training = await cardOf('Attend approved training');
    expect(training).toHaveTextContent('RM 25 / day');
    expect(training).not.toHaveTextContent('drive bonus / trip');
    expect(training).toHaveTextContent('Attended approved training');
    const enrolment = await cardOf('Enrol new student with full payment');
    expect(enrolment).toHaveTextContent('Bring the enrolment form to the office');
    expect(enrolment).not.toHaveTextContent('Full payment received');
  });

  it('reads the commission as the tiers’ range, and labels each tier in HR’s order with “+” on the last (AC-GMP-9)', async () => {
    withCards(g => { g.cards.enrolment.tiers[3].ratePct = 35; });
    const first = showEarnMore();
    const card = await cardOf('Enrol new student with full payment');
    expect(card).toHaveTextContent('15% – 35% of monthly fees');
    expect(card).toHaveTextContent('115%220%325%4+35%');
    first.unmount();
    withCards(g => { g.cards.enrolment.tiers = [{ enrolments: 2, ratePct: 20 }]; });
    showEarnMore();
    const one = await cardOf('Enrol new student with full payment');
    expect(one).toHaveTextContent('20% of monthly fees');
    expect(one).toHaveTextContent('2+20%');
  });

  it('shows the level-up strip from the tier marks: “Score 60+ · +1 level” and “Score 80+ · +2 levels” (AC-GMP-8)', async () => {
    onTheLadder();
    Object.assign(benefitRules, { minimumAppraisalForEligibility: 60, highPerformerAppraisalThreshold: 80 });
    showEarnMore();
    const card = await cardOf('Level up within Junior EI');
    expect(within(card).getByText('Score 60+ · +1 level')).toBeInTheDocument();
    expect(within(card).getByText('Score 80+ · +2 levels')).toBeInTheDocument();
  });

  it('lists “Supervisor approval” on the promotion card only while HR has it on, beside the saved mark (AC-GMP-5, 6)', async () => {
    onTheLadder();
    const on = showEarnMore();
    const card = await cardOf('Get promoted to Senior EI');
    expect(card).toHaveTextContent('Average appraisal— / 70%');
    expect(card).toHaveTextContent('Supervisor approval');
    on.unmount();
    withCards(g => { g.cards.promotion.needsSupervisorApproval = false; });
    showEarnMore();
    const off = await cardOf('Get promoted to Senior EI');
    expect(off).toHaveTextContent('Average appraisal— / 70%');
    expect(off).not.toHaveTextContent('Supervisor approval');
  });

  /** A requirement row on the promotion card: its words, and whether it's ticked (met) or still open. */
  const promotionRow = async (name: string) => {
    const li = within(await cardOf('Get promoted to Senior EI')).getByText(name).closest('li') as HTMLElement;
    return { text: li.textContent, met: li.querySelector('svg[data-icon="check"]') != null };
  };

  it('shows no note on the promotion card by default, and HR’s note once one is saved (AC-GMP-17)', async () => {
    onTheLadder();
    withCards(g => { g.defaults.promotion.note = ''; });
    const before = showEarnMore();
    const card = await cardOf('Get promoted to Senior EI');
    expect(card).not.toHaveTextContent('Promotion is recorded');
    expect(card.textContent).toMatch(/Supervisor approval$/);
    before.unmount();
    withCards(g => { g.defaults.promotion.note = ''; g.cards.promotion.note = 'Ask HR about the review dates.'; });
    showEarnMore();
    expect(await cardOf('Get promoted to Senior EI')).toHaveTextContent('Ask HR about the review dates.');
  });

  it('shows “Required missions 1 / 2”, not yet met, while required missions are left', async () => {
    onTheLadder();
    showEarnMore();
    expect(await promotionRow('Required missions')).toEqual({ text: 'Required missions1 / 2', met: false });
  });

  it('shows “None required”, ticked as met, when the next rank has no required missions (user, 2026-12-29)', async () => {
    onTheLadder();
    Object.assign(compensationData, { promotionMissionsTotal: 0, promotionMissionsCompleted: 0, promotionMissionsMet: true });
    showEarnMore();
    expect(await promotionRow('Required missions')).toEqual({ text: 'Required missionsNone required', met: true });
  });

  it('shows the average against the mark and how far to go — “74% / 75%”, “1% to go”, and “72%” is “3% to go” — not yet met (AC-GMP-16)', async () => {
    onTheLadder();
    Object.assign(compensationData, { promotionAppraisalRequired: 75, promotionAppraisalValue: 74, promotionAppraisalMet: false });
    const at74 = showEarnMore();
    expect(await promotionRow('Average appraisal')).toEqual({ text: 'Average appraisal74% / 75%1% to go', met: false });
    at74.unmount();
    Object.assign(compensationData, { promotionAppraisalValue: 72 });
    showEarnMore();
    expect(await promotionRow('Average appraisal')).toEqual({ text: 'Average appraisal72% / 75%3% to go', met: false });
  });

  it('says “Met”, ticked, once the average reaches the mark', async () => {
    onTheLadder();
    Object.assign(compensationData, { promotionAppraisalRequired: 75, promotionAppraisalValue: 75, promotionAppraisalMet: true });
    showEarnMore();
    expect(await promotionRow('Average appraisal')).toEqual({ text: 'Average appraisal75% / 75%Met', met: true });
  });

  it('says “No appraisal yet”, with a dash for the figure, before any appraisal is recorded', async () => {
    onTheLadder();
    showEarnMore();
    expect(await promotionRow('Average appraisal')).toEqual({ text: 'Average appraisal— / 70%No appraisal yet', met: false });
  });

  it('opens every course of the semester from “See all”, grouped Mandatory and Optional, each Done or Not done — read only (AC-GMP-12)', async () => {
    api.person.mockResolvedValue(record({ completedCourseIds: ['c-aid'] }));
    showEarnMore();
    const card = await cardOf('Complete all required training');
    fireEvent.click(await within(card).findByRole('button', { name: 'See all courses' }));
    const sheet = await screen.findByRole('dialog', { name: 'Courses for Jul – Dec 2026' });
    const group = (title: string) => within(sheet).getByRole('heading', { name: title }).closest('section') as HTMLElement;
    const rows = (title: string) => within(group(title)).getAllByRole('listitem').map(li => li.textContent);
    expect(rows('Mandatory')).toEqual(['First aidDone']);
    expect(rows('Optional · at least 1')).toEqual(['PhonicsNot done', 'MontessoriNot done']);
    expect(group('Mandatory')).toHaveTextContent('1 of 1 done');
    expect(group('Optional · at least 1')).toHaveTextContent('0 of 2 done');
    expect(within(sheet).queryAllByRole('checkbox')).toEqual([]);
  });

  it('says it couldn’t load the ways to earn more, with Retry, when Grow my pay can’t be read', async () => {
    api.grow.mockRejectedValueOnce(new ApiError('Server error', 500));
    showEarnMore();
    expect(await screen.findByText('Couldn’t load the ways to earn more.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry|Try again/ }));
    expect(await cardOf('Attend approved training')).toBeInTheDocument();
  });
});
