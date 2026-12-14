import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Lead, Student } from '../../types/index.js';

// “Announce the good news to staff” on the three forms that add a child (staff-noticeboard.md BR-NB-72 to 75; AC-NB-72 to
// 75): Enroll Student on Leads, Add Student, and Add sibling. The real forms run, with the server faked, so each test
// sees the tick on screen and what the form sends. Today is 8 December 2026 in Malaysia unless a test moves the clock.
// What the server does with the choice: the backend's students.schoolNews.test.ts.

type Sent = Record<string, unknown>;
const api = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>,
  createStudent: vi.fn(async (_p: Sent) => ({})), createStudentWithLead: vi.fn(async (_p: Sent) => ({})),
  createSibling: vi.fn(async (_p: Sent) => ({})), updateStudent: vi.fn(async (_id: string, _p: Sent) => ({})),
}));
const LEAD = {
  id: 'lead-1', submittedAt: '2026-04-10T02:00:00.000Z', childName: 'Ali', parentPhone: '0123456789', childDob: '2021-01-01', enrolmentYear: 2026,
  status: 'FOLLOW_UP', notes: null, appointmentStart: '2026-04-21T02:00:00.000Z', appointmentEnd: null, programme: null, attended: true,
  deletedAt: null, visitOutcome: null, labels: [],
} as unknown as Lead;
const STUDENT = {
  id: 'stu-1', leadId: 'lead-1', enrolmentYear: 2026, enrolmentMonth: 1, packageId: 'pkg-2026', enrolledAt: '2026-01-05T00:00:00.000Z',
  startDate: '2026-01-05T00:00:00.000Z', notes: null, monthlyFee: 800, feeOverridden: false, ageOffset: 0, onboardingProgress: null,
  onboardingCompleted: true, withdrawnAt: null, withdrawReason: null, rfid: null, status: 'active', createdAt: '2026-01-05T00:00:00.000Z', siblings: [],
  lead: { childName: 'Ali', childDob: '2021-01-01', parentPhone: '0123456789', submittedAt: '2026-01-01T00:00:00.000Z' },
  package: { name: 'Full Day 5', programme: 'Full Day', age: 5, year: 2026 },
} as Student;

vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => api.settings }));
vi.mock('../../api/leads.js', () => ({
  fetchLeads: vi.fn(async () => ({ items: [LEAD], total: 1, page: 1, pageSize: 15 })),
  createAppointment: vi.fn(), updateLead: vi.fn(), deleteLead: vi.fn(), restoreLead: vi.fn(), permanentDeleteLead: vi.fn(),
  confirmAppointment: vi.fn(), confirmAppointmentNoCalendar: vi.fn(),
  fetchTrashedLeads: vi.fn(async () => []), fetchUpcomingAppointments: vi.fn(async () => []), fetchLeadStats: vi.fn(async () => ({})), fetchLeadPhones: vi.fn(async () => []),
}));
vi.mock('../../api/students.js', async orig => ({
  ...(await orig<typeof import('../../api/students.js')>()),
  createStudent: (p: Sent) => api.createStudent(p), createStudentWithLead: (p: Sent) => api.createStudentWithLead(p),
  createSibling: (p: Sent) => api.createSibling(p), updateStudent: (id: string, p: Sent) => api.updateStudent(id, p),
  fetchStudents: async () => ({ items: [STUDENT], total: 1 }), fetchEnrollments: async () => [],
}));
vi.mock('../../api/packages.js', async orig => ({
  ...(await orig<typeof import('../../api/packages.js')>()),
  fetchPackageYears: async () => [2026, 2027],
  fetchPackages: async (year: number) => ([2026, 2027].includes(year) ? [{ id: `pkg-${year}`, year, programme: 'Full Day', age: 5, name: 'Full Day 5', price: 800 }] : []),
}));
// jsdom has no EventSource (Leads' live updates): an inert one.
vi.stubGlobal('EventSource', class { addEventListener() {} removeEventListener() {} close() {} });
// Everything else the pages ask for never answers — no test reaches a real server.
vi.stubGlobal('fetch', () => new Promise(() => {}));
const { default: LeadsPage } = await import('../../pages/LeadsPage.js');
const { default: EditStudentPage } = await import('../../pages/EditStudentPage.js');
const { default: AddStudentModal } = await import('../../components/students/AddStudentModal.js');
const { default: SchoolNewsSettingsPage } = await import('../../pages/settings/SchoolNewsSettingsPage.js');
const { firstDayProblem, isOldStart } = await import('../../components/students/announceRules.js');

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const NOON_8_DEC = '2026-12-08T04:00:00.000Z'; // 12 PM in Malaysia
const SEVEN_AM_8_DEC = '2026-12-07T23:00:00.000Z'; // 7 AM in Malaysia — still 7 December in London
const TITLE = 'Announce the good news to staff';
const PLAIN = 'Staff see the programme, age group and first day, not the child’s name.';
const LEFT_UNTICKED = 'Left unticked because the first day is more than 30 days ago.';
const OLD_DAY = 'The first day is more than 30 days ago.';
const NEWS_OFF = 'School news is off in Settings → Students.';
const CHECK_YEAR = 'Check the year of the first day of school.';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(NOON_8_DEC);
  api.settings = {};
  localStorage.setItem('user', JSON.stringify({ id: 'u1', role: 'ADMIN' }));
  for (const f of [api.createStudent, api.createStudentWithLead, api.createSibling, api.updateStudent]) f.mockClear();
});
afterEach(() => { vi.useRealTimers(); localStorage.removeItem('user'); });

const show = (ui: React.ReactElement, url = '/') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>
  </QueryClientProvider>,
);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
/** The field after a label that isn't tied to it (Add sibling's). */
const fieldUnder = (label: string) => within(screen.getByText(label).parentElement!).getByDisplayValue((_v, el) => ['INPUT', 'TEXTAREA'].includes(el!.tagName)) as HTMLInputElement;
const box = () => screen.getByRole('checkbox', { name: TITLE }) as HTMLInputElement;
/** The words under the tick, as a screen reader ties them to it. */
const helper = () => document.getElementById(box().getAttribute('aria-describedby')!)?.textContent;
const announced = () => within(box().closest('label')!.parentElement!).getByRole('status').textContent;

/** Each form: opened with everything else filled in and the tick on screen; its first day; pressing its button; what it sent. */
const FORMS = [
  {
    form: 'Enroll Student (Leads)', sent: api.createStudent, yearProblem: 'No packages for 26',
    open: async () => {
      show(<LeadsPage />, '/leads');
      fireEvent.click(await screen.findByTitle('Enroll'));
      await screen.findByLabelText('Programme'); // the packages are in
    },
    firstDay: () => screen.getByLabelText('First Day of School') as HTMLInputElement,
    save: async (day: string) => {
      if (day) await screen.findByLabelText('Programme'); // that year's packages are in
      click('Confirm Enrollment');
    },
    awayAndBack: null,
  },
  {
    form: 'Add Student', sent: api.createStudentWithLead, yearProblem: CHECK_YEAR,
    open: async () => {
      show(<AddStudentModal onClose={() => {}} onCreated={() => {}} />);
      type(screen.getByLabelText('Child Name'), 'Aisha');
      type(screen.getByLabelText('Parent Phone'), '0123456789');
      type(screen.getByLabelText('Date of Birth'), '2021-06-01');
      type(screen.getByLabelText(/^Marketing Channel/), 'Facebook');
      click('Package Details');
      await screen.findByLabelText('Programme');
      click('Enrolment Details');
    },
    firstDay: () => screen.getByLabelText('First Day of School') as HTMLInputElement,
    save: async () => click('Create Student'),
    awayAndBack: ['Personal Details', 'Package Details', 'Enrolment Details'],
  },
  {
    form: 'Add sibling', sent: api.createSibling, yearProblem: CHECK_YEAR,
    open: async () => {
      show(<Routes><Route path="/students/:id" element={<EditStudentPage />} /></Routes>, '/students/new?siblingOf=stu-1');
      await screen.findByText('Child Name');
      type(fieldUnder('Child Name'), 'Aisha');
      type(fieldUnder('Date of Birth'), '2021-06-01');
      click('Enrolments');
      await waitFor(() => expect(screen.getByDisplayValue('Full Day 5')).toBeTruthy()); // the package is picked
      click('Dates');
    },
    firstDay: () => fieldUnder('First Day of School'),
    save: async () => click('Create sibling'),
    awayAndBack: ['Personal', 'Enrolments', 'Dates'],
  },
];
type Form = (typeof FORMS)[number];
async function saved({ save, sent, firstDay }: Form): Promise<Sent> {
  await save(firstDay().value);
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  return sent.mock.calls[0][0];
}

describe('Announce to staff — which first days are old, or can’t be right', () => {
  it('counts a first day as old from 31 days back — 30 days, today and later aren’t (AC-NB-73)', () => {
    expect(isOldStart('2026-11-07', '2026-12-08')).toBe(true); // 31 days
    expect(isOldStart('2026-11-08', '2026-12-08')).toBe(false); // 30 days
    expect(isOldStart('2026-12-08', '2026-12-08')).toBe(false);
    expect(isOldStart('2027-01-01', '2026-12-08')).toBe(false);
    expect(isOldStart('2026-12-01', '2026-12-31')).toBe(false); // across months of different lengths, and a year
    expect(isOldStart('2026-12-01', '2027-01-01')).toBe(true);
    expect(isOldStart('2000-01-01', '2026-12-08')).toBe(true);
  });

  it('doesn’t call a blank or half-typed first day old — the tick doesn’t flicker while someone types the year', () => {
    for (const day of ['', '0002-12-08', '0020-12-08', '0202-12-08']) expect(isOldStart(day, '2026-12-08'), day).toBe(false);
  });

  it('asks to check a year before 2000, and lets a blank or real day through', () => {
    for (const day of ['0026-12-08', '0202-12-08', '1999-12-31']) expect(firstDayProblem(day), day).toBe(CHECK_YEAR);
    for (const day of ['', '2000-01-01', '2026-12-08', '2027-01-01']) expect(firstDayProblem(day), day).toBeNull();
  });
});

describe.each(FORMS)('Announce to staff — $form', form => {
  const { open, firstDay, sent } = form;

  it('starts ticked with today as the first day, and enrolling as it is announces (AC-NB-72)', async () => {
    await open();
    expect(firstDay().value).toBe('2026-12-08');
    expect([box().checked, box().disabled, helper()]).toEqual([true, false, PLAIN]);
    expect(await saved(form)).toMatchObject({ startDate: '2026-12-08', announce: true });
  });

  it('unticked, enrols the child without announcing (AC-NB-72)', async () => {
    await open();
    fireEvent.click(box());
    expect(box().checked).toBe(false);
    expect(await saved(form)).toMatchObject({ startDate: '2026-12-08', announce: false });
  });

  it('follows the first day until it’s clicked — 30 days ago ticked, 31 unticked, back again — with the line only at 31 (AC-NB-73, 74)', async () => {
    await open();
    type(firstDay(), '2026-11-08');
    expect([box().checked, helper(), announced()]).toEqual([true, PLAIN, '']);
    type(firstDay(), '2026-11-07');
    expect([box().checked, helper(), announced()]).toEqual([false, LEFT_UNTICKED, `${TITLE} is unticked, because the first day is more than 30 days ago.`]);
    type(firstDay(), '2026-11-08');
    expect([box().checked, helper(), announced()]).toEqual([true, PLAIN, '']);
    type(firstDay(), '2027-01-01');
    expect([box().checked, helper()]).toEqual([true, PLAIN]);
  });

  it('left alone at 31 days ago, the child can still be enrolled, without announcing (AC-NB-69, 74)', async () => {
    await open();
    type(firstDay(), '2026-11-07');
    expect(await saved(form)).toMatchObject({ startDate: '2026-11-07', announce: false });
  });

  it('ticked by the admin for 31 days ago stays ticked, still says it’s old, and announces (AC-NB-73, 74)', async () => {
    await open();
    type(firstDay(), '2026-11-07');
    fireEvent.click(box());
    expect([box().checked, helper(), announced()]).toEqual([true, OLD_DAY, OLD_DAY]);
    expect(await saved(form)).toMatchObject({ startDate: '2026-11-07', announce: true });
  });

  it('once unticked, stays unticked whatever first day is chosen next (AC-NB-73)', async () => {
    await open();
    fireEvent.click(box());
    for (const day of ['2027-01-01', '2026-11-07', '2026-12-20']) {
      type(firstDay(), day);
      expect(box().checked, day).toBe(false);
    }
    expect(await saved(form)).toMatchObject({ startDate: '2026-12-20', announce: false });
  });

  it('with School news off, is shown unticked and disabled with the reason — the child is enrolled, not announced (AC-NB-75)', async () => {
    api.settings = { school_news_enrolments: false };
    await open();
    await waitFor(() => expect(box().disabled).toBe(true));
    expect([box().checked, helper(), box().closest('label')!.title]).toEqual([false, NEWS_OFF, NEWS_OFF]);
    type(firstDay(), '2026-11-07');
    expect([box().checked, helper(), announced()]).toEqual([false, `${NEWS_OFF} ${OLD_DAY}`, OLD_DAY]);
    type(firstDay(), '2026-12-08');
    expect(await saved(form)).toMatchObject({ announce: false });
  });

  it('won’t enrol a child with a first day in the year 0026, and says why', async () => {
    await open();
    type(firstDay(), '0026-12-08');
    expect(box().checked).toBe(true); // not “more than 30 days ago”
    await form.save('');
    expect(await screen.findByText(form.yearProblem)).toBeTruthy();
    expect(firstDay().value).toBe('0026-12-08'); // kept as typed, to be fixed
    expect(sent).not.toHaveBeenCalled();
    // Once put right, it goes through.
    type(firstDay(), '2026-12-09');
    expect(await saved(form)).toMatchObject({ startDate: '2026-12-09', announce: true });
  });
});

describe.each(FORMS.filter(f => f.awayAndBack))('Announce to staff — $form, between its tabs', form => {
  const awayAndBack = () => form.awayAndBack!.forEach(click);

  it('keeps the admin’s tick or untick when they look at another tab and come back', async () => {
    await form.open();
    fireEvent.click(box());
    awayAndBack();
    expect(box().checked).toBe(false);
    type(form.firstDay(), '2026-11-07');
    fireEvent.click(box());
    awayAndBack();
    expect([form.firstDay().value, box().checked, helper()]).toEqual(['2026-11-07', true, OLD_DAY]);
  });

  it('still follows the first day after a look at another tab, when it hasn’t been clicked', async () => {
    await form.open();
    awayAndBack();
    type(form.firstDay(), '2026-11-07');
    awayAndBack();
    expect([box().checked, helper()]).toEqual([false, LEFT_UNTICKED]);
    type(form.firstDay(), '2026-12-08');
    expect(box().checked).toBe(true);
  });

  it('refusing the year 0026 from another tab brings the admin back to the first day', async () => {
    await form.open();
    type(form.firstDay(), '0026-12-08');
    click(form.awayAndBack![0]);
    await form.save('');
    expect(screen.getByText(CHECK_YEAR)).toBeTruthy();
    expect(form.firstDay().value).toBe('0026-12-08');
    expect(form.sent).not.toHaveBeenCalled();
  });

  it('goes by the payment date when there’s no first day (BR-NB-73)', async () => {
    const paymentDate = () => form.form === 'Add sibling' ? fieldUnder('Payment Date') : screen.getByLabelText('Payment Date');
    await form.open();
    type(form.firstDay(), '');
    expect(box().checked).toBe(true);
    type(paymentDate(), '2026-11-07');
    expect([form.firstDay().value, box().checked]).toEqual(['', false]);
    type(paymentDate(), '2026-11-08');
    expect(box().checked).toBe(true);
  });
});

describe('Announce to staff — where else', () => {
  it('counts the 30 days by Malaysia’s date — at 7 AM on 8 December, 7 November is already 31 days ago', async () => {
    at(SEVEN_AM_8_DEC);
    await FORMS[0].open();
    type(FORMS[0].firstDay(), '2026-11-07');
    expect(box().checked).toBe(false);
    type(FORMS[0].firstDay(), '2026-11-08');
    expect(box().checked).toBe(true);
  });

  it('isn’t on the page that edits a child already enrolled, and saving there sends no choice', async () => {
    show(<Routes><Route path="/students/:id" element={<EditStudentPage />} /><Route path="/students" element={<p>The list</p>} /></Routes>, '/students/stu-1');
    await screen.findByText('Child Name');
    click('Dates');
    expect(fieldUnder('First Day of School').value).toBe('2026-01-05');
    expect(screen.queryByRole('checkbox', { name: TITLE })).toBeNull();
    click('Save');
    await waitFor(() => expect(api.updateStudent).toHaveBeenCalledTimes(1));
    expect(api.updateStudent.mock.calls[0][1]).toMatchObject({ startDate: '2026-01-05' });
    expect(api.updateStudent.mock.calls[0][1]).not.toHaveProperty('announce');
  });

  it('Settings → School news says whoever enrols a child can choose, and that old first days aren’t announced unless they tick it', async () => {
    show(<SchoolNewsSettingsPage />);
    expect((await screen.findByRole('switch', { name: 'Share new enrolments' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('note').textContent).toBe('Posts share only the class and start date, never the child’s name. '
      + 'Whoever enrols a child can choose not to announce it. A first day more than 30 days ago isn’t announced unless they tick it.');
  });
});
