import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { FacilityIssue } from '../../api/facilityIssues.js';
import type { SopTemplateRevision } from '../../api/sop-revisions.js';
import type { PurchaseRequest } from '../../api/purchaseRequests.js';
import type { IncidentReport } from '../../api/incidents.js';

// The staff app's "Around school" lists, redesigned 2026-12-31 — Requests, Facilities, Incident log and My guide ideas
// (?app=teacher) — and the admin My guide ideas page, which must look as before. The pages run for real; only the
// server's answers, the toast and the screen width are faked. A wider screen unless a test says otherwise.

const fake = vi.hoisted(() => ({
  mobile: false,
  purchases: vi.fn(),
  incidents: vi.fn(),
  facilities: vi.fn(),
  revisions: vi.fn(),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-amy', name: 'Amirah', color: '#7c3aed' }],
}));
vi.mock('../../api/purchaseRequests.js', async orig => ({
  ...(await orig<typeof import('../../api/purchaseRequests.js')>()), fetchMyPurchaseRequests: () => fake.purchases(),
}));
vi.mock('../../api/incidents.js', async orig => ({ ...(await orig<typeof import('../../api/incidents.js')>()), fetchMyIncidents: () => fake.incidents() }));
vi.mock('../../api/facilityIssues.js', async orig => ({
  ...(await orig<typeof import('../../api/facilityIssues.js')>()), fetchMyFacilityIssues: () => fake.facilities(),
}));
vi.mock('../../api/sop-revisions.js', async orig => ({ ...(await orig<typeof import('../../api/sop-revisions.js')>()), fetchRevisions: () => fake.revisions() }));
const { default: TeacherPurchasesPage } = await import('../../pages/purchases/TeacherPurchasesPage.js');
const { default: TeacherIncidentsPage } = await import('../../pages/TeacherIncidentsPage.js');
const { default: TeacherFacilitiesPage } = await import('../../pages/facilities/TeacherFacilitiesPage.js');
const { default: MySuggestionsPage } = await import('../../pages/operations/MySuggestionsPage.js');

const facility = (id: string, title: string, over: Partial<FacilityIssue>): FacilityIssue => ({
  id, title, category: 'PLUMBING', location: 'Kitchen', description: null, urgency: 'NORMAL', status: 'OPEN', statusNote: null,
  attachments: null, reportedByUserId: 'u-amy', reportedByName: 'Amirah', statusUpdatedByName: null, statusUpdatedAt: null,
  resolvedAt: null, createdAt: '2026-12-20T02:00:00Z', updatedAt: '2026-12-20T02:00:00Z', ...over,
});
const idea = (id: string, title: string, over: Partial<SopTemplateRevision>): SopTemplateRevision => ({
  id, sopTemplateId: 'g1', title, goal: null, videoUrl: null, icon: null, stepsJson: [], improvementReasonsJson: null, categoryIdsJson: null,
  status: 'PENDING', trialStartedAt: null, trialStartedByName: null, versionNumber: null, proposedByUserId: 'u-amy', proposedByName: 'Amirah',
  reviewedByUserId: null, reviewedByName: null, reviewedAt: null, reviewNote: null, reviewCommentsJson: null,
  createdAt: '2026-11-13T02:00:00Z', updatedAt: '2026-11-13T02:00:00Z', ...over,
});
const request = (id: string, item: string, over: Partial<PurchaseRequest>): PurchaseRequest => ({
  id, item, quantity: '3', purpose: 'Art corner', note: null, link: null, status: 'REQUESTED', buyer: 'SUPERVISOR', photos: null,
  declineReason: null, supervisorNote: null, supervisorNoteByName: null, history: [], requestedByUserId: 'u-amy', requestedByName: 'Amirah',
  handledByName: null, handledAt: null, createdAt: '2026-12-20T02:00:00Z', updatedAt: '2026-12-20T02:00:00Z', ...over,
});
const incident = (id: string, childName: string, over: Partial<IncidentReport>): IncidentReport => ({
  id, incidentDate: '2026-12-08', incidentTime: '10:30', location: 'Playground', description: 'Fell', actionsTaken: 'Ice', otherChildren: null,
  status: 'OPEN', reportedByUserId: 'u-amy', reportedByName: 'Amirah', statusUpdatedByName: null, statusUpdatedAt: null,
  createdAt: '2026-12-08T02:30:00Z', updatedAt: '2026-12-08T02:30:00Z', students: [{ studentId: `s-${id}`, childName }], log: [], ...over,
});

/** Where a create button led: the form's address, search included. */
function FormOpened() {
  const { pathname, search } = useLocation();
  return <p>Opened {pathname}{search}</p>;
}
const signInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
const openAt = (address: string, path: string, page: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path={path} element={page} />
        <Route path="*" element={<FormOpened />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
/** The row (list item) a title sits in. */
const rowOf = (title: string) => screen.getByText(title).closest('li') as HTMLElement;
const tabs = () => within(screen.getByRole('tablist', { name: 'Show reports' })).getAllByRole('tab');

beforeEach(() => { fake.mobile = false; signInAs('t-amy'); });
// Reset, not just clear: a test that stops early must not leave its one-off answers queued for the next.
afterEach(() => { cleanup(); localStorage.clear(); window.name = ''; for (const f of [fake.purchases, fake.incidents, fake.facilities, fake.revisions]) f.mockReset(); });

describe('Facilities — Ongoing / Resolved', () => {
  const reports = [
    facility('f1', 'Leaking tap', { status: 'OPEN', urgency: 'URGENT' }),
    facility('f2', 'Broken chair', { status: 'IN_PROGRESS', category: 'FURNITURE' }),
    facility('f3', 'Aircon dripping', { status: 'RESOLVED', urgency: 'URGENT', resolvedAt: '2026-12-22T02:00:00Z' }),
    facility('f4', 'Loose tile', { status: 'RESOLVED', resolvedAt: '2026-12-21T02:00:00Z' }),
  ];

  it('opens on Ongoing — the Open and In progress reports — with a count on each of its two segments, and Resolved shows only the resolved ones', async () => {
    fake.facilities.mockResolvedValue(reports);
    openAt('/teachers/t-amy/facilities', '/teachers/:id/facilities', <TeacherFacilitiesPage />);
    expect(await screen.findByText('Leaking tap')).toBeTruthy();
    // Two segments, not the old status chips — and no "No statuses selected" state to get into.
    expect(tabs().map(t => t.textContent)).toEqual(['Ongoing2', 'Resolved2']);
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Broken chair')).toBeTruthy();
    expect(screen.queryByText('Aircon dripping')).toBeNull();
    expect(screen.queryByText('Loose tile')).toBeNull();

    fireEvent.click(tabs()[1]);
    expect(await screen.findByText('Aircon dripping')).toBeTruthy();
    expect(screen.getByText('Loose tile')).toBeTruthy();
    expect(screen.queryByText('Leaking tap')).toBeNull();
    expect(screen.queryByText('Broken chair')).toBeNull();
    expect(screen.queryByText(/No statuses selected/)).toBeNull();
  });

  it('says “Nothing resolved yet.” on Resolved when every report is still ongoing', async () => {
    fake.facilities.mockResolvedValue(reports.slice(0, 2));
    openAt('/teachers/t-amy/facilities', '/teachers/:id/facilities', <TeacherFacilitiesPage />);
    expect(await screen.findByText('Leaking tap')).toBeTruthy();
    expect(tabs().map(t => t.textContent)).toEqual(['Ongoing2', 'Resolved0']);
    fireEvent.click(tabs()[1]);
    expect(await screen.findByText('Nothing resolved yet.')).toBeTruthy();
  });

  it('marks an urgent report Urgent only while it isn’t resolved', async () => {
    fake.facilities.mockResolvedValue(reports);
    openAt('/teachers/t-amy/facilities', '/teachers/:id/facilities', <TeacherFacilitiesPage />);
    expect(await screen.findByText('Leaking tap')).toBeTruthy();
    expect(within(rowOf('Leaking tap')).queryByText('Urgent')).toBeTruthy();
    expect(within(rowOf('Broken chair')).queryByText('Urgent')).toBeNull();
    fireEvent.click(tabs()[1]);
    // Urgent when it was reported, but fixed now: no red pill.
    expect(await screen.findByText('Aircon dripping')).toBeTruthy();
    expect(within(rowOf('Aircon dripping')).getByText('Resolved')).toBeTruthy();
    expect(within(rowOf('Aircon dripping')).queryByText('Urgent')).toBeNull();
  });
});

// Each page's "nothing yet" card and failed-load card. `form`: where its create button goes.
const PAGES = [
  {
    name: 'Requests', address: '/teachers/t-amy/purchases', path: '/teachers/:id/purchases', page: <TeacherPurchasesPage />, load: fake.purchases,
    empty: 'No requests yet.', create: 'Request an item', form: '/teachers/t-amy/purchases/new', failed: 'Couldn’t load your requests.',
    one: [{
      id: 'r1', item: 'Glue sticks', quantity: '3', purpose: 'Art corner', note: null, link: null, status: 'REQUESTED', buyer: 'SUPERVISOR',
      photos: null, declineReason: null, supervisorNote: null, supervisorNoteByName: null, history: [], requestedByUserId: 'u-amy',
      requestedByName: 'Amirah', handledByName: null, handledAt: null, createdAt: '2026-12-20T02:00:00Z', updatedAt: '2026-12-20T02:00:00Z',
    }],
    shows: 'Glue sticks',
  },
  {
    name: 'Facilities', address: '/teachers/t-amy/facilities', path: '/teachers/:id/facilities', page: <TeacherFacilitiesPage />, load: fake.facilities,
    empty: 'Nothing reported yet.', create: 'Report a facility issue', form: '/teachers/t-amy/facilities/new', failed: 'Couldn’t load your reports.',
    one: [facility('f1', 'Leaking tap', {})], shows: 'Leaking tap',
  },
  {
    name: 'Incident log', address: '/teachers/t-amy/incidents', path: '/teachers/:id/incidents', page: <TeacherIncidentsPage />, load: fake.incidents,
    empty: 'No incidents reported.', create: 'Report an incident', form: '/teachers/t-amy/incidents/new', failed: 'Couldn’t load your reports.',
    one: [{
      id: 'i1', incidentDate: '2026-12-10', incidentTime: '10:30', location: 'Playground', description: 'Fell', actionsTaken: 'Ice', otherChildren: null,
      status: 'OPEN', reportedByUserId: 'u-amy', reportedByName: 'Amirah', statusUpdatedByName: null, statusUpdatedAt: null,
      createdAt: '2026-12-10T02:30:00Z', updatedAt: '2026-12-10T02:30:00Z', students: [{ studentId: 's1', childName: 'Aisyah' }], log: [],
    }],
    shows: 'Aisyah',
  },
  {
    name: 'My guide ideas', address: '/operations/sops/my-suggestions?app=teacher', path: '/operations/sops/my-suggestions', page: <MySuggestionsPage />,
    load: fake.revisions, empty: 'No guide ideas yet.', create: 'Suggest a new guide', form: '/operations/sops/propose?app=teacher',
    failed: 'Couldn’t load your guide ideas.', one: [idea('g1', 'Washing hands', {})], shows: 'Washing hands',
  },
];

type ListPage = (typeof PAGES)[number];
const pageNamed = (name: string) => PAGES.find(p => p.name === name) as ListPage;

/** The "nothing yet" card says its words, and its create button opens the form. */
async function nothingYet(p: ListPage) {
  p.load.mockResolvedValue([]);
  openAt(p.address, p.path, p.page);
  const card = (await screen.findByText(p.empty)).parentElement as HTMLElement;
  fireEvent.click(within(card).getByRole('button', { name: p.create }));
  expect(await screen.findByText(`Opened ${p.form}`)).toBeTruthy();
}

/** A failed load: the error card, Retry, "Trying again…" while it asks, then the list. */
async function cantLoad(p: ListPage) {
  let answer: (rows: unknown[]) => void = () => {};
  p.load.mockResolvedValue(p.one).mockRejectedValueOnce(new Error('Network down')).mockImplementationOnce(() => new Promise(r => { answer = r; }));
  openAt(p.address, p.path, p.page);
  const alert = await screen.findByRole('alert');
  expect(within(alert).getByText(p.failed)).toBeTruthy();
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
  expect(await within(screen.getByRole('alert')).findByRole('button', { name: 'Trying again…' })).toBeTruthy();
  answer(p.one);
  expect(await screen.findByText(p.shows)).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
}

// Names written out in full, not built in a loop: both catalog checks read only quoted test names.
describe('Around school lists — when there is nothing, and when it can’t load', () => {
  it('Requests: with nothing yet, says “No requests yet.” and its Request an item button opens the form', () => nothingYet(pageNamed('Requests')));
  it('Requests: when the list can’t load, says “Couldn’t load your requests.” with Retry — “Trying again…” while it asks — and then shows the list', () => cantLoad(pageNamed('Requests')));
  it('Facilities: with nothing yet, says “Nothing reported yet.” and its Report a facility issue button opens the form', () => nothingYet(pageNamed('Facilities')));
  it('Facilities: when the list can’t load, says “Couldn’t load your reports.” with Retry — “Trying again…” while it asks — and then shows the list', () => cantLoad(pageNamed('Facilities')));
  it('Incident log: with nothing yet, says “No incidents reported.” and its Report an incident button opens the form', () => nothingYet(pageNamed('Incident log')));
  it('Incident log: when the list can’t load, says “Couldn’t load your reports.” with Retry — “Trying again…” while it asks — and then shows the list', () => cantLoad(pageNamed('Incident log')));
  it('My guide ideas: with nothing yet, says “No guide ideas yet.” and its Suggest a new guide button opens the form', () => nothingYet(pageNamed('My guide ideas')));
  it('My guide ideas: when the list can’t load, says “Couldn’t load your guide ideas.” with Retry — “Trying again…” while it asks — and then shows the list', () => cantLoad(pageNamed('My guide ideas')));
});

describe('Someone else’s staff app on a wider screen — no create button', () => {
  it('shows Amirah’s empty Requests, Facilities and Incident log with no create button beside the title or in the “nothing yet” card', async () => {
    signInAs('t-me');
    for (const p of PAGES.slice(0, 3)) {
      p.load.mockResolvedValue([]);
      openAt(p.address, p.path, p.page);
      expect(await screen.findByText(p.empty)).toBeTruthy();
      expect(await screen.findByText(/^Viewing Amirah’s/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: new RegExp(p.create) })).toBeNull();
      cleanup();
    }
  });
});

describe('My guide ideas — the admin page keeps its own look', () => {
  it('shows the admin page’s full-width Suggest a new guide button and its old “No guide ideas yet” card when nothing was sent', async () => {
    fake.revisions.mockResolvedValue([]);
    openAt('/operations/sops/my-suggestions', '/operations/sops/my-suggestions', <MySuggestionsPage />);
    expect(await screen.findByText('No guide ideas yet')).toBeTruthy();
    expect(screen.getByText('Open a guide and tap Suggest an Edit to improve it, or use the button above to suggest a new guide.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'My guide ideas' })).toBeTruthy();
    // One button, the old full-width one — not the staff card's outline pill as well.
    expect(screen.getAllByRole('button', { name: /Suggest a new guide/ })).toHaveLength(1);
    expect(screen.queryByText('No guide ideas yet.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Suggest a new guide/ }));
    expect(await screen.findByText('Opened /operations/sops/propose')).toBeTruthy();
  });

  it('shows the admin page’s old “Try again” line when the list can’t load — not the staff card’s Retry', async () => {
    fake.revisions.mockRejectedValue(new Error('Network down'));
    openAt('/operations/sops/my-suggestions', '/operations/sops/my-suggestions', <MySuggestionsPage />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Couldn’t load your guide ideas. Try again');
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('lists the admin page’s ideas as links without ?app=teacher, with its old “Nothing in progress” words', async () => {
    fake.revisions.mockResolvedValue([idea('g1', 'Washing hands', { status: 'APPROVED' })]);
    openAt('/operations/sops/my-suggestions', '/operations/sops/my-suggestions', <MySuggestionsPage />);
    expect(await screen.findByText('Nothing in progress — every idea you sent has been decided.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Done/ }));
    expect((await screen.findByRole('link', { name: /Washing hands/ })).getAttribute('href')).toBe('/operations/sops/my-suggestions/g1');
  });
});

describe('Requests — the Approved tab and buying it yourself', () => {
  /** A request's ⋯ items, read with the menu open, then closed again. */
  const menuOf = (item: string) => {
    fireEvent.click(screen.getByRole('button', { name: `Actions for ${item}` }));
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem').map(i => i.textContent?.trim());
    fireEvent.keyDown(document, { key: 'Escape' });
    return items;
  };
  const open = async (rows: PurchaseRequest[]) => {
    fake.purchases.mockResolvedValue(rows);
    openAt('/teachers/t-amy/purchases', '/teachers/:id/purchases', <TeacherPurchasesPage />);
    expect(await screen.findByRole('tablist', { name: 'Show requests' })).toBeTruthy();
  };

  it('splits Approved into “You’re buying it yourself” then “Being bought for you”, each with its count, and only yours has Mark as bought', async () => {
    await open([
      request('a1', 'Glue sticks', { status: 'APPROVED', buyer: 'SELF' }),
      request('a2', 'Paper plates', { status: 'APPROVED', buyer: 'SUPERVISOR' }),
      request('a3', 'Crepe paper', { status: 'APPROVED', buyer: 'SUPERVISOR' }),
    ]);
    fireEvent.click(screen.getByRole('tab', { name: /Approved/ }));
    const groups = await screen.findAllByRole('heading', { level: 2 });
    expect(groups.map(h => h.textContent)).toEqual(['You’re buying it yourself 1', 'Being bought for you 2']);
    const [yours, forYou] = groups.map(h => h.closest('section') as HTMLElement);
    expect(within(yours).getByText('Glue sticks')).toBeTruthy();
    expect(within(forYou).getByText('Paper plates')).toBeTruthy();
    expect(within(forYou).getByText('Crepe paper')).toBeTruthy();
    // The one thing left to do on your own approved item, shown on the row — nothing on the office's.
    expect(within(rowOf('Paper plates')).queryByRole('button', { name: /Mark as bought/ })).toBeNull();
    expect(menuOf('Glue sticks')).toEqual(['Show record']);
    fireEvent.click(within(rowOf('Glue sticks')).getByRole('button', { name: /Mark as bought/ }));
    expect(await screen.findByRole('dialog', { name: 'Mark as bought' })).toBeTruthy();
  });

  it('leaves a group out of Approved when nothing is in it', async () => {
    await open([request('a2', 'Paper plates', { status: 'APPROVED', buyer: 'SUPERVISOR' })]);
    fireEvent.click(screen.getByRole('tab', { name: /Approved/ }));
    expect(await screen.findByText('Paper plates')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Being bought for you 1']);
  });

  it('asks for the cost and receipt on your own bought item that has none — and, once it has a cost, shows it and keeps Cost & receipt in the ⋯', async () => {
    await open([
      request('b1', 'Crayons', { status: 'BOUGHT', buyer: 'SELF', cost: null }),
      request('b2', 'Paint', { status: 'BOUGHT', buyer: 'SELF', cost: '12.50' }),
      request('b3', 'Tissue', { status: 'BOUGHT', buyer: 'SUPERVISOR', cost: '4.00' }),
    ]);
    fireEvent.click(screen.getByRole('tab', { name: /Done/ }));
    expect(await screen.findByText('Crayons')).toBeTruthy();
    // No cost yet: the row's one action.
    expect(within(rowOf('Crayons')).getByRole('button', { name: /Add cost & receipt/ })).toBeTruthy();
    expect(menuOf('Crayons')).toEqual(['Show record']);
    // With a cost: no row button; the amount on the "You’re buying it" line, and Cost & receipt in the ⋯.
    expect(within(rowOf('Paint')).queryByRole('button', { name: /cost & receipt/i })).toBeNull();
    expect(within(rowOf('Paint')).getByText(/You’re buying it/).textContent).toBe('You’re buying it · RM 12.50');
    expect(menuOf('Paint')).toEqual(['Show record', 'Cost & receipt']);
    // Bought by the office: neither.
    expect(within(rowOf('Tissue')).queryByRole('button', { name: /cost & receipt/i })).toBeNull();
    expect(menuOf('Tissue')).toEqual(['Show record']);

    fireEvent.click(within(rowOf('Crayons')).getByRole('button', { name: /Add cost & receipt/ }));
    expect(await screen.findByRole('dialog', { name: 'Cost & receipt' })).toBeTruthy();
  });
});

describe('Incident log — when it happened', () => {
  /** A row's "when · where" line: as shown, and as read aloud (the date tile is hidden from screen readers). */
  const metaOf = (child: string) => {
    const line = [...rowOf(child).querySelectorAll('p')].find(p => p.textContent?.includes('·')) as HTMLElement;
    const shown = line.cloneNode(true) as HTMLElement;
    shown.querySelectorAll('[style*="position: absolute"][style*="width: 1px"]').forEach(n => n.remove());
    const tidy = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
    return { shown: tidy(shown.textContent), read: tidy(line.textContent) };
  };
  const openAtTime = async (now: string, rows: IncidentReport[]) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    fake.incidents.mockResolvedValue(rows);
    openAt('/teachers/t-amy/incidents', '/teachers/:id/incidents', <TeacherIncidentsPage />);
    expect(await screen.findByText(rows[0].students[0].childName)).toBeTruthy();
  };
  afterEach(() => { vi.useRealTimers(); });

  it('shows the weekday for an incident this year and the year for one in another year — and says the full date to a screen reader', async () => {
    await openAtTime('2026-12-10T04:00:00Z', [
      incident('i1', 'Aisyah', { incidentDate: '2026-12-08', incidentTime: '10:30', location: 'Playground' }),
      incident('i2', 'Daniel', { incidentDate: '2025-11-04', incidentTime: '09:05', location: 'Classroom' }),
    ]);
    // 8 Dec 2026 is a Tuesday.
    expect(metaOf('Aisyah')).toEqual({ shown: 'Tue, 10:30 am · Playground', read: 'Tue 8 Dec, 10:30 am · Playground' });
    expect(metaOf('Daniel')).toEqual({ shown: '2025, 9:05 am · Classroom', read: '4 Nov 2025, 9:05 am · Classroom' });
  });

  it('judges “this year” on the Malaysian clock — 31 December is last year from Malaysian midnight, though still 31 December in UTC', async () => {
    const newYearsEve = [incident('i1', 'Aisyah', { incidentDate: '2026-12-31', incidentTime: '18:00', location: 'Hall' })];
    // 11 pm in Malaysia: still 2026 — the weekday (31 Dec 2026 is a Thursday).
    await openAtTime('2026-12-31T15:00:00Z', newYearsEve);
    expect(metaOf('Aisyah').shown).toBe('Thu, 6:00 pm · Hall');
    cleanup();
    // 12:30 am on 1 Jan 2027 in Malaysia: now another year — the year instead.
    await openAtTime('2026-12-31T16:30:00Z', newYearsEve);
    expect(metaOf('Aisyah').shown).toBe('2026, 6:00 pm · Hall');
  });
});
