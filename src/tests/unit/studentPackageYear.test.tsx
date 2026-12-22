import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor as rtlWaitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Enrollment, Package, Programme, Student } from '../../types/index.js';

// A student's package follows the year on the Student page (the 3Y/4Y bug, 2026-12-21; UI-CONVENTIONS "A select never
// shows an option it doesn't hold"; pages/packageForYear.ts). On production, Enrolments → Edit current → Year 2027 showed
// "2027 Full Day (4Y)" while the form still held the 3Y package, and Save kept 3Y. The real page runs, with the server
// faked, so each test sees what is on screen and what is sent: Edit current, Change package, Edit enrolment period, Cancel,
// and moving from one student to another. Today is 21 December 2026 in Malaysia; Ali was born in 2023, so he is 3 in the
// 2026 package year and 4 in 2027.

type Sent = Record<string, unknown>;
const pkg = (year: number, programme: Programme, age: number, price: number): Package =>
  ({ id: `p-${year}-${programme.replace(/\W+/g, '')}-${age}`, year, programme, age, name: `${year} ${programme} (${age}Y)`, price, updatedAt: '' });
const HD2_25 = pkg(2025, 'Half Day', 2, 450);
const FD2_25 = pkg(2025, 'Full Day', 2, 650);
const FD3_26 = pkg(2026, 'Full Day', 3, 700);
const HD3_26 = pkg(2026, 'Half Day', 3, 500);
const FD3_27 = pkg(2027, 'Full Day', 3, 750);
const FD4_27 = pkg(2027, 'Full Day', 4, 900);
const HD4_27 = pkg(2027, 'Half Day', 4, 550);
const SITI_26 = pkg(2026, 'Half Day', 5, 480);
const BY_YEAR: Record<number, Package[]> = { 2025: [HD2_25, FD2_25], 2026: [FD3_26, HD3_26, SITI_26], 2027: [FD3_27, FD4_27, HD4_27], 2028: [] };

const onPackage = (p: Package) => ({ name: p.name, programme: p.programme, age: p.age, year: p.year });
const student = (id: string, name: string, dob: string, p: Package, more: Partial<Student> = {}) => ({
  id, leadId: `lead-${id}`, enrolmentYear: p.year, enrolmentMonth: 1, packageId: p.id, enrolledAt: '2026-01-05T00:00:00.000Z',
  startDate: '2026-01-05T00:00:00.000Z', notes: null, monthlyFee: p.price, feeOverridden: false, ageOffset: 0, onboardingProgress: null,
  onboardingCompleted: true, withdrawnAt: null, withdrawReason: null, rfid: null, status: 'active', createdAt: '2026-01-05T00:00:00.000Z', siblings: [],
  lead: { childName: name, childDob: dob, parentPhone: '0123456789', submittedAt: '2025-01-01T00:00:00.000Z' },
  package: onPackage(p), ...more,
}) as Student;
const period = (id: string, studentId: string, p: Package, startDate: string, endDate: string | null): Enrollment => ({
  id, studentId, packageId: p.id, package: { id: p.id, ...onPackage(p), price: p.price }, monthlyFee: p.price ?? 0, feeOverridden: false,
  startDate, endDate, reason: null, createdAt: startDate,
} as Enrollment);

const api = vi.hoisted(() => ({
  students: [] as Student[],
  enrollments: {} as Record<string, Enrollment[]>,
  updateStudent: vi.fn(async (_id: string, _p: Record<string, unknown>) => ({})),
  createEnrollment: vi.fn(async (_id: string, _p: Record<string, unknown>) => ({})),
  updateEnrollment: vi.fn(async (_id: string, _p: Record<string, unknown>) => ({})),
  packages: {} as Record<number, unknown[]>,
}));
vi.mock('../../api/students.js', async orig => ({
  ...(await orig<typeof import('../../api/students.js')>()),
  fetchStudents: async () => ({ items: api.students, total: api.students.length }),
  fetchEnrollments: async (id: string) => api.enrollments[id] ?? [],
  updateStudent: (id: string, p: Sent) => api.updateStudent(id, p),
  createEnrollment: (id: string, p: Sent) => api.createEnrollment(id, p),
  updateEnrollment: (id: string, p: Sent) => api.updateEnrollment(id, p),
}));
vi.mock('../../api/packages.js', async orig => ({
  ...(await orig<typeof import('../../api/packages.js')>()),
  fetchPackageYears: async () => [2025, 2026, 2027, 2028],
  fetchPackages: async (year: number) => api.packages[year] ?? [],
}));
vi.mock('../../api/attendance.js', async orig => ({ ...(await orig<typeof import('../../api/attendance.js')>()), fetchStudentAttendance: async () => [] }));
vi.mock('../../api/tts.js', () => ({ fetchStudentSpeech: async () => ({ clip: null }), generateStudentSpeech: vi.fn(), fetchStudentSpeechAudio: vi.fn() }));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => ({ isAdmin: true, modules: ['STUDENTS'], views: [] }) }));
// Everything else the page asks for never answers — no test reaches a real server.
vi.stubGlobal('fetch', () => new Promise(() => {}));
const { default: EditStudentPage } = await import('../../pages/EditStudentPage.js');

// The whole page renders for each step: alone a step takes well under a second, but in the full run (every file at once)
// it can pass the 1-second wait and 5-second test defaults — seen while mutation-checking, 2026-12-21.
const WAIT = { timeout: 5000 };
vi.setConfig({ testTimeout: 30_000 });
const waitFor = (check: () => void) => rtlWaitFor(check, WAIT);

const ALI = () => student('stu-ali', 'Ali', '2023-03-01', FD3_26, { siblings: [{ id: 'stu-siti', childName: 'Siti' }] as never });
const SITI = () => student('stu-siti', 'Siti', '2021-05-01', SITI_26);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T04:00:00.000Z')); // noon in Malaysia
  api.students = [ALI(), SITI()];
  api.enrollments = {
    'stu-ali': [period('en-now', 'stu-ali', FD3_26, '2026-01-05T00:00:00.000Z', null), period('en-2025', 'stu-ali', HD2_25, '2025-01-06T00:00:00.000Z', '2026-01-05T00:00:00.000Z')],
  };
  api.packages = structuredClone(BY_YEAR);
  for (const f of [api.updateStudent, api.createEnrollment, api.updateEnrollment]) f.mockClear();
  localStorage.setItem('user', JSON.stringify({ id: 'u1', role: 'ADMIN' }));
});
afterEach(() => { vi.useRealTimers(); localStorage.removeItem('user'); });

function open(url = '/students/stu-ali') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/students/:id" element={<EditStudentPage />} />
          <Route path="/students" element={<p>The students list</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const click = (name: string, scope: HTMLElement = document.body) => fireEvent.click(within(scope).getByRole('button', { name }));
/** The select under a label that isn't tied to it. */
const selectUnder = (label: string, scope: HTMLElement = document.body) =>
  within(within(scope).getByText(label, { selector: 'label' }).parentElement!).getByRole('combobox') as HTMLSelectElement;
const choose = (box: HTMLSelectElement, value: string | number) => fireEvent.change(box, { target: { value: String(value) } });
/** A pop-up by its title. */
const dialog = (title: string) => screen.getByRole('heading', { name: title }).parentElement!.parentElement as HTMLElement;
const shown = (box: HTMLSelectElement) => box.options[box.selectedIndex]?.textContent;
const feeBox = () => document.getElementById('monthly-fee') as HTMLInputElement;

async function editCurrent() {
  open();
  await screen.findByDisplayValue('Ali', {}, WAIT);
  click('Enrolments');
  fireEvent.click(await screen.findByRole('button', { name: 'Edit current' }, WAIT));
  await waitFor(() => expect(shown(selectUnder('Package'))).toBe(FD3_26.name));
}

describe('Student page — Edit current follows the year (the 3Y/4Y bug)', () => {
  it('saves the 2027 Full Day (4Y) package, the one it shows, when Year is set to 2027 — never a package it doesn’t show', async () => {
    await editCurrent();
    choose(selectUnder('Year'), 2027);
    // What production showed: the 4Y package in the box. What it saved is the test.
    await waitFor(() => expect(shown(selectUnder('Package'))).toBe('2027 Full Day (4Y)'));
    expect.soft(screen.queryByText('Changed to the 2027 package for age 4.')).toBeInTheDocument();
    // The fee follows the package one render later, so it is waited for (see followThenEmpty below).
    await waitFor(() => expect(feeBox().value).toBe('900'));
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    const [id, sent] = api.updateStudent.mock.calls[0];
    expect(id).toBe('stu-ali');
    expect(sent).toMatchObject({ packageId: FD4_27.id, enrolmentYear: 2027, monthlyFee: 900 });
  });

  it('opens with Year at the package’s own year and that package shown, not today’s year', async () => {
    api.students = [student('stu-ali', 'Ali', '2023-03-01', HD2_25), SITI()];
    api.enrollments = {};
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    click('Enrolments');
    click('Edit current');
    await waitFor(() => expect(shown(selectUnder('Package'))).toBe(HD2_25.name));
    expect(selectUnder('Year').value).toBe('2025');
    expect(selectUnder('Package').value).toBe(HD2_25.id);
    expect(screen.queryByText(/Changed to|isn’t in the/)).toBeNull();
  });

  it('keeps Save off with the reason when the year has no packages, or nothing of that programme for the child’s age', async () => {
    api.packages[2026] = [...BY_YEAR[2026], pkg(2026, 'Half Day + Enrichment', 3, 600)];
    await editCurrent();
    choose(selectUnder('Year'), 2028);
    expect(await screen.findByText('No packages for 2028 yet.', {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText('Choose a year with packages.')).toBeInTheDocument();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    // 2027 has no Half Day + Enrichment: picked by hand in 2026, a year change empties it with the reason.
    choose(selectUnder('Year'), 2026);
    await waitFor(() => expect(selectUnder('Package').value).toBe(FD3_26.id));
    choose(selectUnder('Package'), 'p-2026-HalfDayEnrichment-3');
    choose(selectUnder('Year'), 2027);
    expect(await screen.findByText('No 2027 Half Day + Enrichment package for age 4. Choose another.', {}, WAIT)).toBeInTheDocument();
    expect(selectUnder('Package').value).toBe('');
    expect(shown(selectUnder('Package'))).toBe('Choose a package');
    expect(screen.getByText('Choose a package.')).toBeInTheDocument();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    choose(selectUnder('Package'), HD4_27.id);
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('Cancel puts back the year, package, fee and start date, so a later Save on the page writes what was on record', async () => {
    await editCurrent();
    const start = within(screen.getByText('Period Start Date').parentElement!).getByDisplayValue('2026-01-05');
    fireEvent.change(start, { target: { value: '2026-02-02' } });
    choose(selectUnder('Year'), 2027);
    await waitFor(() => expect(selectUnder('Package').value).toBe(FD4_27.id));
    click('Cancel');
    click('Edit current');
    await waitFor(() => expect(shown(selectUnder('Package'))).toBe(FD3_26.name));
    expect([selectUnder('Year').value, selectUnder('Package').value, feeBox().value]).toEqual(['2026', FD3_26.id, '700']);
    expect(within(screen.getByText('Period Start Date').parentElement!).getByDisplayValue('2026-01-05')).toBeInTheDocument();
    expect(screen.queryByText(/Changed to/)).toBeNull();
    click('Cancel');
    click('Personal');
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    expect(api.updateStudent.mock.calls[0][1]).toMatchObject({ packageId: FD3_26.id, enrolmentYear: 2026, monthlyFee: 700 });
    expect(api.updateEnrollment).not.toHaveBeenCalled();
  });

  it('keeps a package that isn’t in its year’s list as it is — says to choose one, never swaps it quietly — and the page’s Save keeps it', async () => {
    const RETIRED = { ...FD3_26, id: 'p-retired' };
    api.students = [student('stu-ali', 'Ali', '2023-03-01', RETIRED), SITI()];
    api.enrollments = {};
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    click('Enrolments');
    click('Edit current');
    expect(await screen.findByText('Their package isn’t in the 2026 list. Choose one.', {}, WAIT)).toBeInTheDocument();
    expect(shown(selectUnder('Package'))).toBe('Choose a package');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    click('Cancel');
    click('Personal');
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    expect(api.updateStudent.mock.calls[0][1]).toMatchObject({ packageId: 'p-retired', enrolmentYear: 2026 });
  });

  it('Cancel puts back a custom fee as it was, not what was typed', async () => {
    api.students = [student('stu-ali', 'Ali', '2023-03-01', FD3_26, { feeOverridden: true, monthlyFee: 650 }), SITI()];
    await editCurrent();
    expect(feeBox().value).toBe('650');
    fireEvent.change(feeBox(), { target: { value: '999' } });
    click('Cancel');
    click('Edit current');
    await waitFor(() => expect(shown(selectUnder('Package'))).toBe(FD3_26.name));
    expect(feeBox().value).toBe('650');
    expect((screen.getByRole('checkbox', { name: 'Custom fee' }) as HTMLInputElement).checked).toBe(true);
    click('Cancel');
    click('Personal');
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    expect(api.updateStudent.mock.calls[0][1]).toMatchObject({ packageId: FD3_26.id, monthlyFee: 650, feeOverridden: true });
  });

  it('Cancel after a year change puts back a package that isn’t in its year’s list unchanged — never swapped for that year’s package', async () => {
    const RETIRED = { ...FD3_26, id: 'p-retired' };
    api.students = [student('stu-ali', 'Ali', '2023-03-01', RETIRED), SITI()];
    api.enrollments = {};
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    click('Enrolments');
    click('Edit current');
    await screen.findByText('Their package isn’t in the 2026 list. Choose one.', {}, WAIT);
    choose(selectUnder('Year'), 2027);
    await waitFor(() => expect(selectUnder('Package').value).toBe(FD4_27.id));
    click('Cancel');
    click('Edit current');
    expect(await screen.findByText('Their package isn’t in the 2026 list. Choose one.', {}, WAIT)).toBeInTheDocument();
    expect(selectUnder('Year').value).toBe('2026');
    expect(shown(selectUnder('Package'))).toBe('Choose a package');
    click('Cancel');
    click('Personal');
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    expect(api.updateStudent.mock.calls[0][1]).toMatchObject({ packageId: 'p-retired', enrolmentYear: 2026 });
  });

  it('never moves a student’s package when their class age is changed on Personal — only a year change does', async () => {
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Custom class age' }));
    fireEvent.change(document.getElementById('class-age')!, { target: { value: '4' } });
    expect((document.getElementById('class-age') as HTMLInputElement).value).toBe('4');
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    expect(api.updateStudent.mock.calls[0][1]).toMatchObject({ packageId: FD3_26.id, ageOffset: 1, monthlyFee: 700 });
  });
});

describe('Student page — the page’s Save writes the package, its year and its fee together, or none of them', () => {
  // The reviewer's case (2026-12-21): on RM 500, Year 2027 followed to a RM 550 package, then Year 2028 held none. A
  // Save from Personal then wrote year 2028 and RM 550 beside the RM 500 package kept.
  async function followThenEmpty() {
    api.students = [student('stu-ali', 'Ali', '2023-03-01', HD3_26), SITI()];
    api.enrollments = { 'stu-ali': [period('en-now', 'stu-ali', HD3_26, '2026-01-05T00:00:00.000Z', null)] };
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    click('Enrolments');
    click('Edit current');
    await waitFor(() => expect(shown(selectUnder('Package'))).toBe(HD3_26.name));
    choose(selectUnder('Year'), 2027);
    await waitFor(() => expect(selectUnder('Package').value).toBe(HD4_27.id));
    // The fee follows the package one render later (the page's fee effect), so it is waited for, not read at once — read
    // at once, the full run's load caught the RM 500 still showing (2026-12-22).
    await waitFor(() => expect(feeBox().value).toBe('550'));
    choose(selectUnder('Year'), 2028);
    await screen.findByText('No packages for 2028 yet.', {}, WAIT);
  }

  it('leaves the package, its year and its fee as they are when Save on Personal is pressed with no package held (the year left on one with none)', async () => {
    await followThenEmpty();
    click('Personal');
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    const [id, sent] = api.updateStudent.mock.calls[0];
    expect(id).toBe('stu-ali');
    for (const field of ['packageId', 'enrolmentYear', 'enrolmentMonth', 'monthlyFee', 'feeOverridden']) expect(sent).not.toHaveProperty(field);
    expect(sent).toMatchObject({ childName: 'Ali', childDob: '2023-03-01' });
    // Nor is the current period touched from here.
    expect(api.updateEnrollment).not.toHaveBeenCalled();
  });

  it('sends the package with its own year, month and fee when one is held — the 2027 package at RM 550 after a year change', async () => {
    await followThenEmpty();
    choose(selectUnder('Year'), 2027);
    await waitFor(() => expect(selectUnder('Package').value).toBe(HD4_27.id));
    click('Personal');
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    expect(api.updateStudent.mock.calls[0][1]).toMatchObject({
      packageId: HD4_27.id, enrolmentYear: 2027, enrolmentMonth: 1, monthlyFee: 550, feeOverridden: false,
    });
  });
});

describe('Student page — Change package and Edit enrolment period follow the year', () => {
  it('Change package starts on the same programme at the child’s age, and a Year change sends the new year’s package and its fee', async () => {
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    click('Enrolments');
    click('Change package');
    const box = dialog('Change Package');
    await waitFor(() => expect(selectUnder('New Package', box).value).toBe(FD3_26.id));
    choose(selectUnder('Year', box), 2027);
    await waitFor(() => expect(selectUnder('New Package', box).value).toBe(FD4_27.id));
    expect(within(box).getByText('Changed to the 2027 package for age 4.')).toBeInTheDocument();
    click('Change package', box);
    await waitFor(() => expect(api.createEnrollment).toHaveBeenCalledTimes(1));
    expect(api.createEnrollment.mock.calls[0]).toEqual(['stu-ali', expect.objectContaining({ packageId: FD4_27.id, monthlyFee: 900, feeOverridden: false })]);
  });

  it('Edit enrolment period opens on the period’s own package, and a Year change follows it to that year’s package for the age', async () => {
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    click('Enrolments');
    fireEvent.click(await screen.findByTitle('Edit this enrolment period', {}, WAIT));
    const box = dialog('Edit Enrolment Period');
    await waitFor(() => expect(shown(selectUnder('Package', box))).toBe(HD2_25.name));
    expect(selectUnder('Year', box).value).toBe('2025');
    expect(within(box).queryByText(/Changed to|isn’t in the/)).toBeNull();
    choose(selectUnder('Year', box), 2026);
    await waitFor(() => expect(selectUnder('Package', box).value).toBe(HD3_26.id));
    expect(within(box).getByText('Changed to the 2026 package for age 3.')).toBeInTheDocument();
    click('Save changes', box);
    await waitFor(() => expect(api.updateEnrollment).toHaveBeenCalledTimes(1));
    expect(api.updateEnrollment.mock.calls[0]).toEqual(['en-2025', expect.objectContaining({ packageId: HD3_26.id, monthlyFee: 500 })]);
  });

  it('Edit enrolment period on a package no longer in its year’s list keeps it, and a Year change finds that period’s programme', async () => {
    const GONE = { ...HD2_25, id: 'p-gone' };
    api.enrollments['stu-ali'][1] = period('en-2025', 'stu-ali', GONE, '2025-01-06T00:00:00.000Z', '2026-01-05T00:00:00.000Z');
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    click('Enrolments');
    fireEvent.click(await screen.findByTitle('Edit this enrolment period', {}, WAIT));
    const box = dialog('Edit Enrolment Period');
    expect(await within(box).findByText('Their package isn’t in the 2025 list. Choose one.', {}, WAIT)).toBeInTheDocument();
    expect((within(box).getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(true);
    choose(selectUnder('Year', box), 2026);
    await waitFor(() => expect(selectUnder('Package', box).value).toBe(HD3_26.id));
    click('Save changes', box);
    await waitFor(() => expect(api.updateEnrollment).toHaveBeenCalledTimes(1));
    expect(api.updateEnrollment.mock.calls[0]).toEqual(['en-2025', expect.objectContaining({ packageId: HD3_26.id, monthlyFee: 500 })]);
  });
});

describe('Student page — one form per student', () => {
  it('shows the next student’s own fields after moving from one to another (a sibling’s View), and saves them onto that student only', async () => {
    open();
    await screen.findByDisplayValue('Ali', {}, WAIT);
    click('View');
    expect(await screen.findByDisplayValue('Siti', {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Ali')).toBeNull();
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    expect(api.updateStudent.mock.calls[0]).toEqual(['stu-siti', expect.objectContaining({ childName: 'Siti', childDob: '2021-05-01', packageId: SITI_26.id, monthlyFee: 480 })]);
  });
});
