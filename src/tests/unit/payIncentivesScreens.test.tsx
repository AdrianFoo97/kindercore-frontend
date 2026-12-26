import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/common/Toast';
import { ApiError } from '../../api/client';
import type { PersonIncentives, RequiredTraining, Tier } from '../../api/payIncentives';

// Pay incentives on screen (1.268.0): Settings → Compensation & Benefits → Training & qualification (two cards, each with
// its own Save); the staff record's Salary section (HR ticks the courses a person finished in a semester and picks their
// tier; on one's own record both are read-only); and the person's own Earn more cards (Required training: Eligible only
// when every mandatory course and N optional ones are done, otherwise In progress; Qualification incentive: the tiers
// with "Your tier"). Only the server calls are faked.

vi.setConfig({ testTimeout: 15_000 });

const TRAINING: RequiredTraining = {
  allowanceSen: 20000, minOptional: 1, courses: [
    { id: 'c-aid', name: 'First aid', mandatory: true, removed: false },
    { id: 'c-phonics', name: 'Phonics', mandatory: false, removed: false },
    { id: 'c-monte', name: 'Montessori', mandatory: false, removed: false },
  ],
};
const TIERS: Tier[] = [
  { id: 'tier-dip', name: 'Diploma', condition: 'CGPA > 3', amountSen: 10000 },
  { id: 'tier-deg', name: 'Degree', condition: '', amountSen: 30000 },
];
const SEMESTERS = ['2026-S2', '2026-S1', '2025-S2', '2025-S1', '2024-S2', '2024-S1'];
const record = (over: Partial<PersonIncentives> = {}): PersonIncentives => ({
  semester: '2026-S2', semesters: SEMESTERS, allowanceSen: 20000, minOptional: 1, courses: TRAINING.courses,
  completedCourseIds: ['c-aid'], tiers: TIERS, tierId: null, qualificationAllowanceSen: null, ...over,
});

const api = vi.hoisted(() => ({
  settings: vi.fn(),
  saveTraining: vi.fn(),
  saveTiers: vi.fn(),
  person: vi.fn(),
  saveCompletions: vi.fn(),
  saveTier: vi.fn(),
}));
vi.mock('../../api/payIncentives.js', async orig => ({
  ...(await orig<typeof import('../../api/payIncentives.js')>()),
  fetchIncentiveSettings: () => api.settings(),
  saveRequiredTraining: (b: unknown) => api.saveTraining(b),
  saveTiers: (t: unknown) => api.saveTiers(t),
  fetchPersonIncentives: (id: string, s: string | null = null) => api.person(id, s),
  saveCompletions: (id: string, s: string, ids: string[]) => api.saveCompletions(id, s, ids),
  saveTier: (id: string, t: string | null) => api.saveTier(id, t),
}));
const { default: PayIncentivesSettingsPage } = await import('../../pages/payIncentives/PayIncentivesSettingsPage');
const { default: StaffIncentivesSection } = await import('../../pages/payIncentives/StaffIncentivesSection');
const { MoneyQuests } = await import('../../pages/TeacherCompensationPage');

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
  api.settings.mockResolvedValue({ training: TRAINING, tiers: TIERS, holders: {} });
  api.saveTraining.mockImplementation(async (b: RequiredTraining) => ({ training: b }));
  api.saveTiers.mockImplementation(async (tiers: Tier[]) => ({ tiers }));
  api.person.mockResolvedValue(record());
  api.saveCompletions.mockResolvedValue(record());
  api.saveTier.mockResolvedValue(record());
  signedInAs('t-hana');
});
afterEach(() => localStorage.removeItem('user'));

describe('Settings → Training & qualification', () => {
  it('shows the saved allowance, courses and tiers in two cards, each with its own Save', async () => {
    wrap(<PayIncentivesSettingsPage />);
    expect(await screen.findByRole('heading', { name: 'Training & qualification', level: 1 }, { timeout: 5000 })).toBeInTheDocument();
    const training = await findForm('Required training');
    const tiers = formOf('Qualification incentive');
    expect(within(training).getByLabelText('Allowance per semester')).toHaveValue('200.00');
    expect(['Course 1 name', 'Course 2 name', 'Course 3 name'].map(l => (within(training).getByLabelText(l) as HTMLInputElement).value)).toEqual(['First aid', 'Phonics', 'Montessori']);
    expect(within(within(training).getByRole('radiogroup', { name: 'Course 1 kind' })).getByRole('radio', { name: 'Mandatory' })).toHaveAttribute('aria-checked', 'true');
    expect(within(within(training).getByRole('radiogroup', { name: 'Course 2 kind' })).getByRole('radio', { name: 'Optional' })).toHaveAttribute('aria-checked', 'true');
    expect(within(training).getByLabelText('At least')).toHaveValue('1');
    expect(within(training).getByText('of the 2 optional courses')).toBeInTheDocument();
    expect(within(tiers).getByLabelText('Tier 1 qualification')).toHaveValue('Diploma');
    expect(within(tiers).getByLabelText('Tier 1 condition')).toHaveValue('CGPA > 3');
    expect(within(tiers).getByLabelText('Tier 2 amount a month')).toHaveValue('300.00');
    expect(within(training).getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(within(tiers).getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('saves the course list on its own — a new course, a kind changed, a course moved and one removed — keeping each saved course’s id', async () => {
    const user = userEvent.setup();
    wrap(<PayIncentivesSettingsPage />);
    const training = await findForm('Required training');
    await user.click(within(training).getByRole('button', { name: 'Add course' }));
    await user.type(within(training).getByLabelText('Course 4 name'), '  Storytelling ');
    await user.click(within(within(training).getByRole('radiogroup', { name: 'Course 4 kind' })).getByRole('radio', { name: 'Optional' }));
    // Montessori (3rd) is removed; Phonics moves up above First aid.
    await user.click(within(training).getAllByRole('button', { name: 'Remove course' })[2]);
    await user.click(within(training).getAllByRole('button', { name: 'Move up' })[1]);
    await user.clear(within(training).getByLabelText('Allowance per semester'));
    await user.type(within(training).getByLabelText('Allowance per semester'), '250.50');
    await user.clear(within(training).getByLabelText('At least'));
    await user.type(within(training).getByLabelText('At least'), '2');
    await user.click(within(training).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.saveTraining).toHaveBeenCalledTimes(1));
    expect(api.saveTraining).toHaveBeenCalledWith({
      allowanceSen: 25050, minOptional: 2, courses: [
        { id: 'c-phonics', name: 'Phonics', mandatory: false },
        { id: 'c-aid', name: 'First aid', mandatory: true },
        { name: 'Storytelling', mandatory: false },
      ],
    });
    expect(api.saveTiers).not.toHaveBeenCalled();
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('keeps Save off with the reason beside it — grey while a name is still to type, red when two courses share a name or too many optional are needed', async () => {
    const user = userEvent.setup();
    wrap(<PayIncentivesSettingsPage />);
    const training = await findForm('Required training');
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
    api.settings.mockResolvedValue({ training: TRAINING, tiers: TIERS, holders: { 'tier-dip': 2, 'tier-deg': 1 } });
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
    api.settings.mockResolvedValue({ training: TRAINING, tiers: TIERS, holders: { 'tier-dip': 2 } });
    wrap(<PayIncentivesSettingsPage />);
    const tiers = await findForm('Qualification incentive');
    await user.click(within(tiers).getAllByRole('button', { name: 'Remove tier' })[0]);
    expect(within(tiers).getByRole('alert')).toHaveTextContent('Diploma is given to 2 staff members. Choose another tier on their staff record before removing it.');
    expect(within(tiers).getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(within(tiers).getByRole('button', { name: 'Save' }));
    expect(api.saveTiers).not.toHaveBeenCalled();
  });

  it('shows the optional minimum as 0, off, with “No optional courses” when every course is mandatory', async () => {
    const user = userEvent.setup();
    wrap(<PayIncentivesSettingsPage />);
    const training = await findForm('Required training');
    for (const n of [2, 3]) await user.click(within(within(training).getByRole('radiogroup', { name: `Course ${n} kind` })).getByRole('radio', { name: 'Mandatory' }));
    const min = within(training).getByLabelText('At least');
    expect(min).toHaveValue('0');
    expect(min).toHaveAttribute('aria-disabled', 'true');
    expect(min).toHaveAttribute('readonly');
    expect(within(training).getByText('No optional courses')).toBeInTheDocument();
    expect(within(training).getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled');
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
    api.settings.mockRejectedValueOnce(new ApiError('Server error', 500));
    wrap(<PayIncentivesSettingsPage />);
    expect(await screen.findByText('Couldn’t load these settings.', {}, { timeout: 5000 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Required training' }, { timeout: 5000 })).toBeInTheDocument();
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
    expect(within(card).getByText('At least 1 optional course (1 done)')).toBeInTheDocument();
    expect(card).toHaveTextContent('2 / 2 met');
  });

  it('shows In progress while a mandatory course or the optional minimum is still to do', async () => {
    showEarnMore();
    const card = await cardOf('Complete all required training');
    await waitFor(() => expect(within(card).getByText('In Progress')).toBeInTheDocument());
    expect(within(card).queryByText('Eligible')).toBeNull();
    expect(card).toHaveTextContent('1 / 2 met');
  });

  it('says “No required training set up”, with no badge, when nothing is required — and “No allowance set”, with no badge, when courses are listed but the allowance is RM 0', async () => {
    api.person.mockResolvedValueOnce(record({ courses: [], completedCourseIds: [], minOptional: 0 }));
    const first = showEarnMore();
    const empty = await cardOf('Complete all required training');
    await waitFor(() => expect(empty).toHaveTextContent('No required training set up'));
    for (const badge of ['Eligible', 'In Progress', 'Locked', 'Achieved']) expect(within(empty).queryByText(badge), badge).toBeNull();
    first.unmount();
    api.person.mockResolvedValueOnce(record({ allowanceSen: 0, completedCourseIds: ['c-aid', 'c-phonics'] }));
    showEarnMore();
    const noAllowance = await cardOf('Complete all required training');
    await waitFor(() => expect(noAllowance).toHaveTextContent('No allowance set'));
    expect(within(noAllowance).getByText('First aid')).toBeInTheDocument();
    for (const badge of ['Eligible', 'In Progress', 'Locked', 'Achieved']) expect(within(noAllowance).queryByText(badge), badge).toBeNull();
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
