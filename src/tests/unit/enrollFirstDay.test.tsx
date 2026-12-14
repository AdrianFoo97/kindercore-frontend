import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { Lead } from '../../types/index.js';

// Leads → Enroll Student → First Day of School (staff-noticeboard.md BR-NB-70; AC-NB-68 to 70): it starts as a week after the
// visit (or the enquiry, with no visit), never a day already past — the Malaysian day, so never yesterday before 8 AM — nor before 1 January of the child's enrolment year. Only
// a starting value: what the admin types is kept and sent. The rule on its own, then the real form with the server faked.

const api = vi.hoisted(() => ({ lead: null as unknown as Lead, createStudent: vi.fn(async (_p: Record<string, unknown>) => ({})) }));
vi.mock('../../api/leads.js', () => ({
  fetchLeads: vi.fn(async () => ({ items: [api.lead], total: 1, page: 1, pageSize: 15 })),
  createAppointment: vi.fn(), updateLead: vi.fn(), deleteLead: vi.fn(), restoreLead: vi.fn(), permanentDeleteLead: vi.fn(),
  confirmAppointment: vi.fn(), confirmAppointmentNoCalendar: vi.fn(),
  fetchTrashedLeads: vi.fn(async () => []), fetchUpcomingAppointments: vi.fn(async () => []), fetchLeadStats: vi.fn(async () => ({})), fetchLeadPhones: vi.fn(async () => []),
}));
vi.mock('../../api/students.js', async orig => ({ ...(await orig<typeof import('../../api/students.js')>()), createStudent: (p: Record<string, unknown>) => api.createStudent(p) }));
vi.mock('../../api/packages.js', async orig => ({
  ...(await orig<typeof import('../../api/packages.js')>()),
  fetchPackageYears: async () => [2026, 2027],
  fetchPackages: async (year: number) => [{ id: `pkg-${year}`, year, programme: 'Full Day', age: 5, name: 'Full Day 5', price: 800 }],
}));
// jsdom has no EventSource (the page's live lead updates): an inert one.
vi.stubGlobal('EventSource', class { addEventListener() {} removeEventListener() {} close() {} });
// Everything else the page asks for (labels, campaigns, settings…) never answers — no test reaches a real server.
vi.stubGlobal('fetch', () => new Promise(() => {}));
const { default: LeadsPage } = await import('../../pages/LeadsPage.js');
const { suggestedFirstDay } = await import('../../pages/leads/firstDay.js');

const NOON_8_DEC = '2026-12-08T04:00:00.000Z'; // 12 PM in Malaysia
const SEVEN_AM_8_DEC = '2026-12-07T23:00:00.000Z'; // 7 AM in Malaysia — still 7 December in London
const at = (iso: string) => vi.setSystemTime(new Date(iso));
const lead = (over: Partial<Lead>): Lead => ({
  id: 'lead-1', submittedAt: '2026-04-10T02:00:00.000Z', childName: 'Ali', parentPhone: '0123456789', childDob: '2021-01-01', enrolmentYear: 2026,
  status: 'FOLLOW_UP', notes: null, appointmentStart: null, appointmentEnd: null, googleEventId: null, googleEventLink: null,
  appointmentCreatedByUserId: null, appointmentIsPlaceholder: false, lostReason: null, relationship: null, programme: null,
  preferredAppointmentTime: null, addressLocation: null, needsTransport: null, howDidYouKnow: null, statusChangedAt: null,
  ctaSource: null, utmSource: null, leadTemperature: null, deletedAt: null, promoCode: null, attended: true, visitOutcome: null, labels: [],
  ...over,
} as Lead);

const VISITED_21_APRIL = { appointmentStart: '2026-04-21T02:00:00.000Z' };

describe('Enroll Student — the suggested first day of school', () => {
  const TODAY = '2026-12-08';
  const ENQUIRED = '2026-04-10T02:00:00.000Z';
  const suggest = (visit: string | null, enquiry = ENQUIRED, enrolmentYear = 2026, today = TODAY) => suggestedFirstDay({ appointmentStart: visit, submittedAt: enquiry, enrolmentYear }, today);

  it('is today, never a past day, when a week after the visit has already gone (AC-NB-68)', () => {
    expect(suggest('2026-04-21T02:00:00.000Z')).toBe(TODAY); // a week later was 28 April
    expect(suggest('2026-11-30T02:00:00.000Z')).toBe(TODAY); // a week later was yesterday
    expect(suggest('2026-12-01T02:00:00.000Z')).toBe(TODAY); // a week later is today
    expect(suggest('2025-12-20T02:00:00.000Z')).toBe(TODAY); // last year
  });

  it('is a week after the visit when that’s still to come, whatever the enquiry date (AC-NB-68)', () => {
    expect(suggest('2026-12-02T02:00:00.000Z')).toBe('2026-12-09');
    expect(suggest('2026-12-05T02:00:00.000Z')).toBe('2026-12-12');
    expect(suggest('2026-12-28T02:00:00.000Z')).toBe('2027-01-04'); // a visit booked ahead, into the new year
  });

  it('counts from the enquiry when there was no visit (AC-NB-68)', () => {
    expect(suggest(null, '2026-12-06T02:00:00.000Z')).toBe('2026-12-13');
    expect(suggest(null, '2026-04-10T02:00:00.000Z')).toBe(TODAY);
    expect(suggestedFirstDay({ submittedAt: '2026-12-06T02:00:00.000Z', enrolmentYear: 2026 }, TODAY)).toBe('2026-12-13');
  });

  it('is 1 January of next year for a child enrolling for next year, however long ago or soon the visit was (AC-NB-70)', () => {
    expect(suggest('2026-04-21T02:00:00.000Z', ENQUIRED, 2027)).toBe('2027-01-01');
    expect(suggest('2026-12-05T02:00:00.000Z', ENQUIRED, 2027)).toBe('2027-01-01'); // a week later is 12 December
    expect(suggest(null, '2026-12-06T02:00:00.000Z', 2027)).toBe('2027-01-01');
    expect(suggest('2026-04-21T02:00:00.000Z', ENQUIRED, 2028)).toBe('2028-01-01'); // the year after next
  });

  it('is still a week after the visit for next year’s child when that falls after 1 January (AC-NB-70)', () => {
    expect(suggest('2027-02-10T02:00:00.000Z', ENQUIRED, 2027)).toBe('2027-02-17');
    expect(suggest('2026-12-25T02:00:00.000Z', ENQUIRED, 2027)).toBe('2027-01-01'); // a week later is 1 January itself
    expect(suggest('2026-12-26T02:00:00.000Z', ENQUIRED, 2027)).toBe('2027-01-02');
  });

  it('isn’t changed by an enrolment year that has already begun or gone (AC-NB-68, 70)', () => {
    for (const year of [2026, 2025, 2020]) {
      expect(suggest('2026-04-21T02:00:00.000Z', ENQUIRED, year), `${year}`).toBe(TODAY);
      expect(suggest('2026-12-05T02:00:00.000Z', ENQUIRED, year), `${year}`).toBe('2026-12-12');
    }
    expect(suggest('2026-12-05T02:00:00.000Z', ENQUIRED, 2027, '2027-01-01')).toBe('2027-01-01'); // on New Year's Day
    expect(suggest('2026-12-05T02:00:00.000Z', ENQUIRED, 2027, '2027-03-08')).toBe('2027-03-08'); // enrolled in March 2027: today
  });

  it('counts Malaysian days — a visit or enquiry before 8 AM, or late at night, isn’t a day out', () => {
    expect(suggest('2026-12-04T23:00:00.000Z')).toBe('2026-12-12'); // 7 AM on 5 December in Malaysia
    expect(suggest('2026-12-05T15:59:00.000Z')).toBe('2026-12-12'); // 11:59 PM on 5 December
    expect(suggest(null, '2026-12-05T16:00:00.000Z')).toBe('2026-12-13'); // midnight, 6 December
  });
});

describe('Enroll Student — the form', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(NOON_8_DEC);
    localStorage.setItem('user', JSON.stringify({ id: 'u1', role: 'ADMIN' }));
    api.createStudent.mockClear();
  });
  afterEach(() => { vi.useRealTimers(); localStorage.removeItem('user'); });

  const firstDay = () => screen.getByLabelText('First Day of School') as HTMLInputElement;
  const paymentDate = () => screen.getByLabelText('Payment Date') as HTMLInputElement;
  /** Opens Enroll Student for this lead, from its row on the Leads page. */
  async function openForm(over: Partial<Lead>) {
    api.lead = lead(over);
    const r = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/leads']}><LeadsPage /></MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByTitle('Enroll'));
    await screen.findByRole('heading', { name: 'Enroll Student' });
    return r;
  }
  /** Enrols the child and gives what was sent to the server. */
  async function confirm() {
    await screen.findByLabelText('Programme'); // the packages are in
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Enrollment' }));
    await waitFor(() => expect(api.createStudent).toHaveBeenCalledTimes(1));
    return api.createStudent.mock.calls[0][0];
  }

  it('opens on today for a lead who visited in April — and enrolling without touching it sends today (AC-NB-68)', async () => {
    await openForm(VISITED_21_APRIL);
    expect(firstDay().value).toBe('2026-12-08');
    expect(await confirm()).toMatchObject({ leadId: 'lead-1', startDate: '2026-12-08', enrolmentYear: 2026, enrolmentMonth: 12 });
  });

  it('opens on 12 December for a visit on the 5th, and 13 December for an enquiry on the 6th with no visit (AC-NB-68)', async () => {
    const visited = await openForm({ appointmentStart: '2026-12-05T02:00:00.000Z' });
    expect(firstDay().value).toBe('2026-12-12');
    visited.unmount();
    await openForm({ submittedAt: '2026-12-06T02:00:00.000Z' });
    expect(firstDay().value).toBe('2026-12-13');
  });

  it('opens on 1 January 2027 for a child enrolling for 2027 — and enrolling sends that day, in 2027 (AC-NB-70)', async () => {
    await openForm({ ...VISITED_21_APRIL, enrolmentYear: 2027 });
    expect(firstDay().value).toBe('2027-01-01');
    expect((screen.getByLabelText('Enrolment Year') as HTMLInputElement).value).toBe('2027');
    expect(await confirm()).toMatchObject({ startDate: '2027-01-01', enrolmentYear: 2027, enrolmentMonth: 1, packageId: 'pkg-2027' });
  });

  it('keeps a December day typed for a 2027 child, and enrols them on 2026’s package (AC-NB-70)', async () => {
    await openForm({ ...VISITED_21_APRIL, enrolmentYear: 2027 });
    fireEvent.change(firstDay(), { target: { value: '2026-12-14' } });
    expect(firstDay().value).toBe('2026-12-14');
    expect((screen.getByLabelText('Enrolment Year') as HTMLInputElement).value).toBe('2026');
    expect(await confirm()).toMatchObject({ startDate: '2026-12-14', enrolmentYear: 2026, enrolmentMonth: 12, packageId: 'pkg-2026' });
  });

  it('at 7 AM in Malaysia opens on 8 December, never the 7th — the payment date too (AC-NB-68)', async () => {
    at(SEVEN_AM_8_DEC);
    await openForm(VISITED_21_APRIL);
    expect([firstDay().value, paymentDate().value]).toEqual(['2026-12-08', '2026-12-08']);
  });

  it('keeps and sends a past first day the admin types — 10 days ago, or 31 (AC-NB-69)', async () => {
    for (const [typed, month] of [['2026-11-28', 11], ['2026-11-07', 11]] as const) {
      api.createStudent.mockClear();
      const form = await openForm(VISITED_21_APRIL);
      fireEvent.change(firstDay(), { target: { value: typed } });
      expect(firstDay().value).toBe(typed);
      expect(await confirm()).toMatchObject({ startDate: typed, enrolmentMonth: month });
      form.unmount();
    }
  });
});
