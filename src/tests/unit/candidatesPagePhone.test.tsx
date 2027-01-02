import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Candidate } from '../../types/index.js';

// Recruitment on a phone (the user, 2027-01-02: "Manager view pages must work on a phone"): the one-at-a-time review
// view doesn't fit, so a phone shows the list only, with no list / card switch — also on New, which opens in the review
// view on a computer. A tap on an applicant's row opens their quick view. The row isn't a button itself (it holds the ⋮
// and the stage buttons, and a button inside a button is lost on screen readers, WCAG 4.1.2): the applicant's name is a
// real button that opens it, which is what Tab, Enter and screen readers use. The ⋮ and the stage buttons do their own
// thing and don't open it. Only the server's answers are faked, and the quick view is a stand-in
// that says whose it is; the page renders for real.

const api = vi.hoisted(() => ({ candidates: [] as unknown[], contacted: [] as string[] }));
vi.mock('../../api/candidates.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/candidates.js')>()),
  fetchCandidates: async (q: { status?: string } = {}) => {
    const items = api.candidates.filter(c => !q.status || (c as Candidate).status === q.status);
    return { items, total: items.length, page: 1, pageSize: 2000 };
  },
  fetchCandidateStats: async () => ({ counts: { NEW: api.candidates.length } }),
  fetchCandidatePhoneIndex: async () => [],
  fetchCandidateFormOptions: async () => ({ positions: [] }),
  fetchUpcomingInterviews: async () => [],
  updateCandidate: async (id: string) => { api.contacted.push(id); return {}; },
}));
vi.mock('../../api/leads.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/leads.js')>()),
  fetchUpcomingAppointments: async () => [],
}));
vi.mock('../../api/settings.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => ({}),
}));
vi.mock('../../api/allowance.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/allowance.js')>()),
  fetchAllowanceTypes: async () => [],
}));
vi.mock('../../pages/candidates/CandidateQuickViewModal.js', () => ({
  CandidateQuickViewModal: ({ id }: { id: string }) => <div role="dialog" aria-label="Applicant quick view">{id}</div>,
}));
// jsdom has neither; the page uses them to keep the focused applicant in view and to size its panels.
Element.prototype.scrollIntoView = () => {};
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
const { default: CandidatesPage } = await import('../../pages/CandidatesPage.js');

const applicant = (id: string, fullName: string): Candidate => ({
  id, submittedAt: '2026-12-28T02:00:00Z', fullName, phone: '0123456789', dob: null, addressLocation: null, commuteTime: null,
  desiredPosition: 'Teacher', expectedSalary: null, expectedSalaryMax: null, availableFrom: null, preferredStartDate: null,
  experienceRange: null, qualification: null, qualificationOther: null, salaryJustification: null, careerGoals: null,
  whyKindergartenTeacher: null, resumePath: null, resumeOriginalName: null, howDidYouKnow: null, status: 'NEW',
  isShortlisted: false, statusChangedAt: null, interviewStart: null, interviewEnd: null, interviewLocation: null,
  interviewNotes: null, interviewEventId: null, interviewEventLink: null, interviewCalendarId: null, rejectionReason: null,
  hiredAt: null, notes: null, adminNotes: null, submissionSource: 'apply_form', utmSource: null, resumeUrl: null, deletedAt: null,
});

function open() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/hr/candidates']}><CandidatesPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}
/** The applicant's name on their row: a button that opens their quick view. */
const nameButton = (name: string) => screen.findByRole('button', { name });
/** Every element around `el`, up to the page, that acts as a button or sits in the Tab order: none should. */
const clickableAround = (el: HTMLElement) => {
  const found: string[] = [];
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (p.getAttribute('role') === 'button' || p.hasAttribute('tabindex') || p.tagName === 'BUTTON' || p.tagName === 'A') found.push(p.outerHTML.slice(0, 80));
  }
  return found;
};
/** The row around an applicant's name: the nearest part that also holds its ⋮. */
const row = async (name: string) => {
  let el: HTMLElement | null = await screen.findByText(name);
  while (el && !within(el).queryByTitle('More actions')) el = el.parentElement;
  expect(el, `${name}’s row with its ⋮`).not.toBeNull();
  return el!;
};
const quickView = () => screen.queryByRole('dialog', { name: 'Applicant quick view' });

const desktop = window.innerWidth;
beforeEach(() => {
  window.innerWidth = 390;
  api.candidates = [applicant('c-1', 'Nur Aisyah'), applicant('c-2', 'Mei Ling Tan')];
  api.contacted = [];
});
afterEach(() => { window.innerWidth = desktop; });

describe('Recruitment on a phone — the list only, and a row opens the applicant', () => {
  it('shows New applicants as a list on a phone, with no switch to the review view; a computer still has the switch', async () => {
    const phone = open();
    // Each applicant once, as a row — the review view shows them twice (its queue and its card).
    expect(await screen.findAllByText('Mei Ling Tan')).toHaveLength(1);
    expect(screen.getAllByText('Nur Aisyah')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Contact →/ })).toHaveLength(2);
    expect(screen.queryByTitle(/Card view/)).toBeNull();
    expect(screen.queryByTitle(/List view/)).toBeNull();
    phone.unmount();

    window.innerWidth = desktop;
    open();
    expect(await screen.findByTitle(/Card view/)).toBeInTheDocument();
  });

  it('opens the applicant’s quick view when their row is tapped, not only their name', async () => {
    open();
    fireEvent.click(await row('Nur Aisyah'));
    expect(quickView()).toHaveTextContent('c-1');
  });

  it('opens the quick view from the keyboard too — the applicant’s name is a button, reached with Tab — and the row itself isn’t a button', async () => {
    open();
    const name = await nameButton('Mei Ling Tan');
    expect(name).toHaveAttribute('type', 'button');
    expect(name.tabIndex, 'the name is in the Tab order').toBe(0);
    name.focus();
    expect(document.activeElement).toBe(name);
    // jsdom doesn't turn Enter on a button into a click as a browser does; the click is what Enter sends.
    fireEvent.click(name);
    expect(quickView()).toHaveTextContent('c-2');
    expect(clickableAround(name), 'nothing around the name is a button or in the Tab order').toEqual([]);
  });

  it('doesn’t open the quick view from the row’s ⋮ or its Contact → button — they do their own thing', async () => {
    open();
    const aisyah = await row('Nur Aisyah');
    fireEvent.click(within(aisyah).getByTitle('More actions'));
    expect(quickView()).toBeNull();
    fireEvent.click(within(aisyah).getByRole('button', { name: /Contact →/ }));
    expect(quickView()).toBeNull();
  });
});
