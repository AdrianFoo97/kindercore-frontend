import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

// The staff app's three report forms (SPEC-forms, 2026-12-31): Report an incident, Report a facility issue and Request an
// item / Edit request. The pages and their shared fields are drawn for real; only the server calls, the toast and the
// phone width are faked. Send stays off until the form can go, saying why just above it; a failed send says so there —
// the server's words, or the no-connection line — keeping everything typed, until the next change. The admin pop-ups
// draw the same fields with their own theme and keep their old look and words.

// A first render of a page can pass vitest's 5 s default when the machine is busy (TESTING.md).
vi.setConfig({ testTimeout: 30_000 });
const fake = vi.hoisted(() => ({
  toasts: [] as string[],
  mine: [] as unknown[],
  /** How many reads of the person's requests fail before one comes back. */
  mineFails: 0,
  /** The students the incident form can pick from. */
  students: [] as { id: string; childName: string; age: number | null }[],
  createIncident: vi.fn(),
  reportFacilityIssue: vi.fn(),
  requestPurchase: vi.fn(),
  updatePurchaseRequest: vi.fn(),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string) => { fake.toasts.push(m); } }) }));
vi.mock('../../api/incidents.js', async orig => ({
  ...(await orig<typeof import('../../api/incidents.js')>()),
  fetchIncidentStudentOptions: async () => fake.students,
  createIncident: fake.createIncident,
}));
vi.mock('../../api/facilityIssues.js', async orig => ({
  ...(await orig<typeof import('../../api/facilityIssues.js')>()),
  reportFacilityIssue: fake.reportFacilityIssue,
}));
vi.mock('../../api/purchaseRequests.js', async orig => ({
  ...(await orig<typeof import('../../api/purchaseRequests.js')>()),
  fetchMyPurchaseRequests: async () => {
    if (fake.mineFails > 0) { fake.mineFails -= 1; throw new TypeError('Failed to fetch'); }
    return fake.mine;
  },
  requestPurchase: fake.requestPurchase,
  updatePurchaseRequest: fake.updatePurchaseRequest,
  refreshPurchaseLists: () => {},
  fetchPurchasePhoto: async () => new Blob(),
}));

const { ApiError } = await import('../../api/client.js');
const { default: TeacherReportIncidentPage } = await import('../../pages/TeacherReportIncidentPage.js');
const { default: TeacherReportFacilityPage } = await import('../../pages/facilities/TeacherReportFacilityPage.js');
const { default: TeacherRequestItemPage } = await import('../../pages/purchases/TeacherRequestItemPage.js');
const { default: IncidentFormFields, ADMIN_INCIDENT_THEME, TEACHER_INCIDENT_THEME, emptyIncidentDraft } = await import('../../components/incidents/IncidentFormFields.js');
const { default: FacilityIssueFields, ADMIN_FACILITY_THEME, TEACHER_FACILITY_THEME } = await import('../../pages/facilities/FacilityIssueFields.js');
const { emptyFacilityDraft } = await import('../../pages/facilities/facilityDisplay.js');
const { default: PurchaseRequestFields, ADMIN_PURCHASE_THEME, TEACHER_PURCHASE_THEME } = await import('../../pages/purchases/PurchaseRequestFields.js');
const { emptyPurchaseDraft, SHOP_LINK_PROBLEM } = await import('../../pages/purchases/purchaseDisplay.js');

const NO_CONNECTION = 'Couldn’t send it. Check your connection and try again.';

/** The browser's (or the phone's) own Back, wherever the app is. */
function BrowserBack() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(-1)}>Browser back</button>;
}
/** The staff app at `history`'s last entry (the ones before it are where Back goes). */
function open(history: string[], client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
        <Routes>
          <Route path="/teachers/:id/incidents/new" element={<TeacherReportIncidentPage />} />
          <Route path="/teachers/:id/facilities/new" element={<TeacherReportFacilityPage />} />
          <Route path="/teachers/:id/purchases/new" element={<TeacherRequestItemPage />} />
          <Route path="/teachers/:id/purchases/:requestId/edit" element={<TeacherRequestItemPage />} />
          <Route path="/teachers/:id/purchases" element={<div>REQUESTS LIST <Link to="/teachers/t-mei/purchases/pr-1/edit">Edit Glue sticks</Link></div>} />
          <Route path="/teachers/:id/home" element={<div>HOME <Link to="/teachers/t-mei/incidents/new">Report an incident</Link></div>} />
          <Route path="*" element={<div>ELSEWHERE</div>} />
        </Routes>
        <BrowserBack />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** The draft store (ADR 0091) lives in memory for the whole file, as it does for a visit to the app: each test starts with
 *  none kept. Loaded by name, so the file still runs while the store isn't built. */
async function forgetDrafts() {
  const where = '../../utils/formDrafts.js';
  const store = await import(/* @vite-ignore */ where).catch(() => null) as null | {
    draftKey: (k: { userId: string; staffId: string; form: string; recordId: string }) => string; dropDraft: (key: string) => void;
    /** Everything, as a reload does. */
    forgetAllDrafts?: () => void;
  };
  if (!store) return;
  if (store.forgetAllDrafts) { store.forgetAllDrafts(); return; }
  for (const form of ['incident', 'facility', 'purchase']) {
    for (const recordId of ['new', 'pr-1', 'pr-gone']) store.dropDraft(store.draftKey({ userId: 'u-mei', staffId: 't-mei', form, recordId }));
  }
}
const DRAFT_CHANGED = 'This was changed since you left it, so your changes weren’t kept.';
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
/** What the button says is still stopping it (the line it points at), or null. */
const whyOff = (b: HTMLButtonElement) => {
  const id = b.getAttribute('aria-describedby');
  return id ? document.getElementById(id)?.textContent?.trim() ?? null : null;
};
/** The failed-send line — not the shop link's own line under its field. */
const failedLine = () => screen.queryAllByRole('alert').find(a => a.textContent !== SHOP_LINK_PROBLEM) ?? null;

function pickTime() {
  fireEvent.change(screen.getByLabelText('Hour'), { target: { value: '10' } });
  fireEvent.change(screen.getByLabelText('Minute'), { target: { value: '30' } });
  fireEvent.change(screen.getByLabelText('AM or PM'), { target: { value: 'AM' } });
}
/** A whole incident report — a child not in the list, the time (the date starts as today), where, what happened and what was done. */
function fillIncident() {
  type('Other children involved', 'Aisyah');
  pickTime();
  type('Location', 'Playground');
  type('What happened', 'Fell off the slide');
  type('Immediate actions taken', 'Applied ice');
}
function fillRequest() {
  type(/What needs to be bought/, 'Glue sticks');
  type(/How many/, '2 boxes');
  type(/For which class/, 'Sunflower class');
}
/** A whole facility report — what, the kind, where and a photo. */
function fillFacility(container: HTMLElement) {
  type('What’s wrong?', 'Tap leaking');
  fireEvent.click(screen.getByRole('radio', { name: /Plumbing/ }));
  type('Where?', 'Level 1 toilet');
  const picker = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(picker, { target: { files: [new File(['x'], 'leak.jpg', { type: 'image/jpeg' })] } });
}
/** Whether closing or reloading the tab now would ask first (the browser's prompt shows when beforeunload is cancelled). */
function leavingAsks() {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}
/** A send that stays under way until `finish` is called. */
function heldSend(fn: ReturnType<typeof vi.fn>) {
  let finish!: () => void;
  fn.mockReturnValue(new Promise(r => { finish = () => r({ id: 'x-1' }); }));
  return () => act(async () => { finish(); });
}
/** A request on the person's own list, as the server sends it. */
const myRequest = (status: string) => ({
  id: 'pr-1', item: 'Glue sticks', quantity: '2 boxes', purpose: 'Sunflower class', note: null, link: null, status, buyer: 'SUPERVISOR',
  photos: [], declineReason: null, supervisorNote: null, supervisorNoteByName: null, history: [], requestedByUserId: 'u-mei',
  requestedByName: 'Mei', handledByName: null, handledAt: null, createdAt: '2026-12-29T02:00:00.000Z', updatedAt: '2026-12-29T02:00:00.000Z',
});

beforeAll(() => {
  // jsdom has no object URLs; the attachment tiles ask for one to show a picked photo.
  if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:photo';
  if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
});
beforeEach(async () => {
  await forgetDrafts();
  fake.toasts = []; fake.mine = []; fake.mineFails = 0; fake.students = [];
  for (const f of [fake.createIncident, fake.reportFacilityIssue, fake.requestPurchase, fake.updatePurchaseRequest]) f.mockReset();
  localStorage.setItem('user', JSON.stringify({ id: 'u-mei', email: 'mei@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-mei' }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Staff report forms — Send stays off until the form can go, saying why (SPEC-forms)', () => {
  it('keeps Send report off on Report an incident, saying above it what to fill next — then sends once it’s whole, the reason gone', async () => {
    fake.createIncident.mockResolvedValue({ id: 'inc-1' });
    open(['/teachers/t-mei/incidents', '/teachers/t-mei/incidents/new']);
    const send = button('Send report');
    expect(send.disabled).toBe(true);
    expect(whyOff(send)).toBe('Add at least one student.');
    type('Other children involved', 'Aisyah');
    // The date starts as today, so the time is next.
    expect(whyOff(send)).toBe('Add the time.');
    pickTime();
    expect(whyOff(send)).toBe('Add where it happened.');
    fireEvent.click(send);
    expect(fake.createIncident).not.toHaveBeenCalled();
    type('Location', 'Playground');
    type('What happened', 'Fell off the slide');
    expect(whyOff(send)).toBe('Add what was done straight away.');
    type('Immediate actions taken', 'Applied ice');
    expect(send.disabled).toBe(false);
    expect(send.getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByText('Add what was done straight away.')).toBeNull();
    fireEvent.click(send);
    await waitFor(() => expect(fake.createIncident).toHaveBeenCalledTimes(1));
    expect(fake.createIncident.mock.calls[0][0]).toEqual(expect.objectContaining({ location: 'Playground', incidentTime: '10:30' }));
    expect(await screen.findByText('ELSEWHERE')).toBeTruthy(); // back where it was opened from
    expect(fake.toasts).toEqual(['Report sent']);
  });

  it('marks a future date on Report an incident as wrong, keeping Send report off with “The date can’t be in the future.” until it’s today or earlier', () => {
    open(['/teachers/t-mei/incidents/new']);
    fillIncident();
    const date = screen.getByLabelText('Date') as HTMLInputElement;
    expect(date.getAttribute('aria-invalid') ?? 'false').toBe('false');
    fireEvent.change(date, { target: { value: '2099-01-01' } });
    expect(date.getAttribute('aria-invalid')).toBe('true');
    expect(whyOff(button('Send report'))).toBe('The date can’t be in the future.');
    expect(button('Send report').disabled).toBe(true);
    fireEvent.change(date, { target: { value: '2026-12-01' } });
    expect(date.getAttribute('aria-invalid') ?? 'false').toBe('false');
    expect(button('Send report').disabled).toBe(false);
  });

  it('keeps Send report off on Report a facility issue until a photo or video is added — marked Required — saying so above the button', () => {
    open(['/teachers/t-mei/facilities/new']);
    const send = button('Send report');
    expect(whyOff(send)).toBe('Say what’s wrong.');
    type('What’s wrong?', 'Tap leaking');
    fireEvent.click(screen.getByRole('radio', { name: /Plumbing/ }));
    type('Where?', 'Level 1 toilet');
    expect(send.disabled).toBe(true);
    expect(whyOff(send)).toBe('Add a photo or video of the problem.');
    expect(screen.getByText('Required').parentElement!.textContent).toBe('Photo or video Required');
    fireEvent.click(send);
    expect(fake.reportFacilityIssue).not.toHaveBeenCalled();
  });

  it('says “Fix the shop link, or clear it.” above Send request when the link is all that’s wrong — the link’s own words stay under the field (SPEC-forms §3)', () => {
    open(['/teachers/t-mei/purchases/new']);
    const send = button('Send request');
    expect(whyOff(send)).toBe('Say what needs to be bought.');
    type(/What needs to be bought/, 'Glue sticks');
    expect(whyOff(send)).toBe('Say how many.');
    fillRequest();
    expect(send.disabled).toBe(false);
    type(/Shop link/, 'http://shop.example/glue');
    expect(send.disabled).toBe(true);
    expect(whyOff(send)).toBe('Fix the shop link, or clear it.');
    expect(screen.getAllByText(SHOP_LINK_PROBLEM)).toHaveLength(1); // said once, under the field
    type(/Shop link/, '');
    expect(send.disabled).toBe(false);
    expect(screen.queryByText('Fix the shop link, or clear it.')).toBeNull();
  });
});

describe('Staff report forms — a failed send says so in the form, keeping everything (SPEC-forms)', () => {
  it('shows the server’s own words above Send request when it refuses, keeps what was typed, and clears the line on the next change — no toast', async () => {
    fake.requestPurchase.mockRejectedValue(new ApiError('Your account can’t request items yet.', 403));
    open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/new']);
    fillRequest();
    fireEvent.click(button('Send request'));
    await waitFor(() => expect(failedLine()?.textContent).toBe('Your account can’t request items yet.'));
    expect(fake.toasts).toEqual([]);
    expect(screen.queryByText('REQUESTS LIST')).toBeNull();
    expect((screen.getByLabelText(/What needs to be bought/) as HTMLInputElement).value).toBe('Glue sticks');
    expect((screen.getByLabelText(/How many/) as HTMLInputElement).value).toBe('2 boxes');
    expect((screen.getByLabelText(/For which class/) as HTMLTextAreaElement).value).toBe('Sunflower class');
    expect(button('Send request').disabled, 'Send is back on to try again').toBe(false);
    type(/How many/, '3 boxes');
    expect(failedLine()).toBeNull();
  });

  it('says “Couldn’t send it. Check your connection and try again.” when an incident report can’t reach the server — keeping the report, and the line goes on the next change', async () => {
    fake.createIncident.mockRejectedValue(new TypeError('Failed to fetch'));
    open(['/teachers/t-mei/incidents', '/teachers/t-mei/incidents/new']);
    fillIncident();
    fireEvent.click(button('Send report'));
    await waitFor(() => expect(failedLine()?.textContent).toBe(NO_CONNECTION));
    expect(fake.toasts).toEqual([]);
    expect((screen.getByLabelText('Location') as HTMLInputElement).value).toBe('Playground');
    expect((screen.getByLabelText('What happened') as HTMLTextAreaElement).value).toBe('Fell off the slide');
    expect(button('Send report').disabled).toBe(false);
    type('Location', 'Playground slide');
    expect(failedLine()).toBeNull();
  });

  it('says the same on Report a facility issue when the server fails (a 500 is never shown as its own words), keeping the photo', async () => {
    fake.reportFacilityIssue.mockRejectedValue(new ApiError('Internal server error', 500));
    const { container } = open(['/teachers/t-mei/facilities', '/teachers/t-mei/facilities/new']);
    type('What’s wrong?', 'Tap leaking');
    fireEvent.click(screen.getByRole('radio', { name: /Plumbing/ }));
    type('Where?', 'Level 1 toilet');
    const picker = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(picker, { target: { files: [new File(['x'], 'leak.jpg', { type: 'image/jpeg' })] } });
    const send = button('Send report');
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() => expect(failedLine()?.textContent).toBe(NO_CONNECTION));
    expect(fake.reportFacilityIssue.mock.calls[0][1]).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Remove/ }), 'the photo is still attached').toBeTruthy();
    expect(button('Send report').disabled).toBe(false);
  });
});

describe('Staff report forms — Edit request when it can’t be edited (SPEC-forms §3)', () => {
  it('says an approved request can’t be changed — as a status, not an alarm — with no fields to type in, and “Back to requests” goes back', async () => {
    fake.mine = [myRequest('APPROVED')];
    open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/pr-1/edit']);
    const words = await screen.findByText(/This request has been approved/);
    const note = words.closest('[role="status"]');
    expect(note, 'said as a status').not.toBeNull();
    expect(note!.textContent).toBe('This request has been approved, so it can’t be changed. Ask your supervisor if something needs to change.');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to requests' }));
    expect(await screen.findByText('REQUESTS LIST')).toBeTruthy();
  });

  it('says “This request isn’t available any more.” for a request that’s gone, with “Back to requests”', async () => {
    fake.mine = [];
    open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/pr-gone/edit']);
    expect(await screen.findByText('This request isn’t available any more.')).toBeTruthy();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Back to requests' }));
    expect(await screen.findByText('REQUESTS LIST')).toBeTruthy();
  });

  it('opens a waiting request with its words in the fields and “Save changes”, and saves the change with “Changes saved”', async () => {
    fake.mine = [myRequest('REQUESTED')];
    fake.updatePurchaseRequest.mockResolvedValue({ id: 'pr-1' });
    open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/pr-1/edit']);
    await waitFor(() => expect((screen.getByLabelText(/What needs to be bought/) as HTMLInputElement).value).toBe('Glue sticks'));
    type(/How many/, '3 boxes');
    fireEvent.click(button('Save changes'));
    await waitFor(() => expect(fake.updatePurchaseRequest).toHaveBeenCalledWith('pr-1', expect.objectContaining({ quantity: '3 boxes' }), undefined));
    expect(await screen.findByText('REQUESTS LIST')).toBeTruthy();
    expect(fake.toasts).toEqual(['Changes saved']);
  });

  it('says it couldn’t load the request — with a way to try again, never an endless spinner — and opens it once the next try works', async () => {
    fake.mine = [myRequest('REQUESTED')];
    fake.mineFails = 1;
    open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/pr-1/edit']);
    const card = await screen.findByRole('alert');
    expect(within(card).getByText('Couldn’t load your request.')).toBeTruthy();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    fireEvent.click(within(card).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect((screen.getByLabelText(/What needs to be bought/) as HTMLInputElement).value).toBe('Glue sticks'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('never spins for ever when the request was already loaded earlier in the visit but reading it afresh fails — it opens it, or says so with Retry', async () => {
    // The Requests list read the requests a minute ago; opening Edit reads them again, and that read fails.
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['my-purchase-requests'], [myRequest('REQUESTED')], { updatedAt: Date.now() - 60_000 });
    fake.mine = [myRequest('REQUESTED')];
    fake.mineFails = 1;
    open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/pr-1/edit'], client);
    const wayForward = () => screen.queryByRole('button', { name: 'Retry' }) ?? screen.queryByLabelText(/What needs to be bought/);
    await waitFor(() => expect(wayForward(), 'a Retry or the form — not only a spinner').not.toBeNull(), { timeout: 3000 });
    const retry = screen.queryByRole('button', { name: 'Retry' });
    if (retry) fireEvent.click(retry);
    await waitFor(() => expect((screen.getByLabelText(/What needs to be bought/) as HTMLInputElement).value).toBe('Glue sticks'));
  });
});

describe('Staff report forms — closing the tab while it sends still asks first (SPEC-forms)', () => {
  it('asks before the tab closes while an incident report is still sending — and not once it has gone', async () => {
    const finish = heldSend(fake.createIncident);
    open(['/teachers/t-mei/incidents', '/teachers/t-mei/incidents/new']);
    expect(leavingAsks(), 'nothing typed yet').toBe(false);
    fillIncident();
    expect(leavingAsks(), 'typed, not sent').toBe(true);
    fireEvent.click(button('Send report'));
    await screen.findByRole('button', { name: 'Sending…' });
    expect(leavingAsks(), 'still sending').toBe(true);
    await finish();
    await screen.findByText('ELSEWHERE');
    expect(leavingAsks(), 'sent').toBe(false);
  });

  it('asks before the tab closes while a facility report and its photo are still sending', async () => {
    const finish = heldSend(fake.reportFacilityIssue);
    const { container } = open(['/teachers/t-mei/facilities', '/teachers/t-mei/facilities/new']);
    fillFacility(container);
    const send = button('Send report');
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() => expect(fake.reportFacilityIssue).toHaveBeenCalled());
    expect(leavingAsks(), 'still sending').toBe(true);
    await finish();
    await screen.findByText('ELSEWHERE');
    expect(leavingAsks(), 'sent').toBe(false);
  });

  it('asks before the tab closes while a request is still sending', async () => {
    const finish = heldSend(fake.requestPurchase);
    open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/new']);
    fillRequest();
    fireEvent.click(button('Send request'));
    await screen.findByRole('button', { name: 'Sending…' });
    expect(leavingAsks(), 'still sending').toBe(true);
    await finish();
    await screen.findByText('REQUESTS LIST');
    expect(leavingAsks(), 'sent').toBe(false);
  });
});

describe('The admin pop-ups keep their own look and words (SPEC-forms: “must look exactly as before”)', () => {
  const withQueries = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
  /** The “ *” marks after the captions. */
  const asterisks = () => screen.queryAllByText('*').length;

  it('marks every Operation → Incidents field with a red asterisk, keeps the long example and adds no mark to a future date — the staff form marks none and shortens it', () => {
    const future = { ...emptyIncidentDraft(), incidentDate: '2099-01-01' };
    const admin = withQueries(<IncidentFormFields value={future} onChange={() => {}} theme={ADMIN_INCIDENT_THEME} />);
    expect(asterisks()).toBe(6);
    expect(screen.getByPlaceholderText('e.g. Cleaned the wound, applied ice, child rested in the office.')).toBeTruthy();
    expect(screen.getByLabelText(/^Date/).hasAttribute('aria-invalid'), 'no new attribute on the admin date').toBe(false);
    admin.unmount();
    withQueries(<IncidentFormFields value={emptyIncidentDraft()} onChange={() => {}} theme={TEACHER_INCIDENT_THEME} />);
    expect(asterisks()).toBe(0);
    expect(screen.getByPlaceholderText('e.g. Cleaned the wound, applied ice')).toBeTruthy();
  });

  it('keeps “(optional)” and no Required mark on the Facilities report pop-up, and no tick badge on the picked kind — the staff form has “Optional”, “Required” and the tick', () => {
    const draft = { ...emptyFacilityDraft(), category: 'PLUMBING' as const };
    const admin = render(<FacilityIssueFields value={draft} onChange={() => {}} theme={ADMIN_FACILITY_THEME} />);
    expect(screen.getByText('(optional)')).toBeTruthy();
    expect(screen.queryByText('Optional')).toBeNull();
    expect(screen.queryByText('Required')).toBeNull();
    expect(screen.getByRole('radio', { checked: true }).querySelector('svg[data-icon="check"]')).toBeNull();
    expect(screen.getByRole('switch', { name: /Urgent/ })).toBeTruthy();
    admin.unmount();
    render(<FacilityIssueFields value={draft} onChange={() => {}} theme={TEACHER_FACILITY_THEME} />);
    expect(screen.queryByText('(optional)')).toBeNull();
    expect(screen.getByText('Optional')).toBeTruthy();
    expect(screen.getByText('Required')).toBeTruthy();
    expect(screen.getByRole('radio', { checked: true }).querySelector('svg[data-icon="check"]')).not.toBeNull();
  });

  it('keeps “(optional)” on Shopping list → Add item’s shop link and notes, with the long examples — the staff form has “Optional” and the short ones', () => {
    const admin = render(<PurchaseRequestFields value={emptyPurchaseDraft()} onChange={() => {}} theme={ADMIN_PURCHASE_THEME} />);
    expect(screen.getAllByText('(optional)')).toHaveLength(2);
    expect(screen.queryByText('Optional')).toBeNull();
    expect(screen.getByPlaceholderText('https://… so the right one gets bought')).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. Sunflower class — art project on Friday, we ran out last week')).toBeTruthy();
    const buyers = within(screen.getByRole('radiogroup', { name: 'Who’s buying it?' })).getAllByRole('radio');
    expect(buyers.some(b => b.querySelector('svg[data-icon="check"]')), 'no tick badge on the admin buyer choice').toBe(false);
    admin.unmount();
    render(<PurchaseRequestFields value={emptyPurchaseDraft()} onChange={() => {}} theme={TEACHER_PURCHASE_THEME} />);
    expect(screen.queryByText('(optional)')).toBeNull();
    expect(screen.getAllByText('Optional').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByPlaceholderText('https://…')).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. Sunflower class, art on Friday')).toBeTruthy();
  });
});

describe('Staff report forms — a half-written form is kept until the page reloads (ADR 0091; staff-form-drafts.md)', () => {
  it('brings back what was typed and the child picked when they go Back and open Report an incident again — asking nothing — and opens it empty once it was sent (AC-DRAFT-1, 4)', async () => {
    fake.students = [{ id: 's-1', childName: 'Aisyah', age: 4 }];
    fake.createIncident.mockResolvedValue({ id: 'inc-1' });
    open(['/teachers/t-mei/home', '/teachers/t-mei/incidents/new']);
    fireEvent.focus(screen.getByLabelText('Search students'));
    fireEvent.click(await screen.findByRole('option', { name: 'Aisyah' }));
    pickTime();
    type('Location', 'Playground');
    type('What happened', 'Fell off the slide');

    fireEvent.click(button('Browser back'));
    await screen.findByText(/HOME/);
    expect(screen.queryByRole('alertdialog'), 'no “leave?” question').toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Report an incident' }));
    await screen.findByLabelText('Location');
    expect((screen.getByLabelText('Location') as HTMLInputElement).value).toBe('Playground');
    expect((screen.getByLabelText('What happened') as HTMLTextAreaElement).value).toBe('Fell off the slide');
    expect((screen.getByLabelText('Hour') as HTMLSelectElement).value).toBe('10');
    expect(screen.getByRole('button', { name: 'Remove Aisyah' }), 'the child picked').toBeTruthy();

    type('Immediate actions taken', 'Applied ice');
    fireEvent.click(button('Send report'));
    await screen.findByText(/HOME/);
    fireEvent.click(screen.getByRole('link', { name: 'Report an incident' }));
    await screen.findByLabelText('Location');
    expect((screen.getByLabelText('Location') as HTMLInputElement).value, 'sent: nothing kept').toBe('');
    expect(screen.queryByRole('button', { name: 'Remove Aisyah' })).toBeNull();
  });

  it('keeps an edit of a request as it was left when nothing changed it — and starts from the new version, saying so, when someone changed it meanwhile (AC-DRAFT-11)', async () => {
    fake.mine = [myRequest('REQUESTED')];
    // Each visit to the edit is a fresh render, as coming back through Requests reads the list again.
    const visit = async () => {
      const view = open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/pr-1/edit']);
      await waitFor(() => expect(screen.getByLabelText(/How many/)).toBeTruthy());
      return view;
    };
    const first = await visit();
    await waitFor(() => expect((screen.getByLabelText(/How many/) as HTMLInputElement).value).toBe('2 boxes'));
    type(/How many/, '3 boxes');
    first.unmount();

    const same = await visit();
    await waitFor(() => expect((screen.getByLabelText(/How many/) as HTMLInputElement).value, 'nothing changed it: the edit is back').toBe('3 boxes'));
    expect(screen.queryByText(DRAFT_CHANGED)).toBeNull();
    same.unmount();

    fake.mine = [{ ...myRequest('REQUESTED'), quantity: '5 boxes', updatedAt: '2026-12-30T09:00:00.000Z' }];
    await visit();
    await waitFor(() => expect((screen.getByLabelText(/How many/) as HTMLInputElement).value, 'the new version, not the draft').toBe('5 boxes'));
    const band = screen.getByText(DRAFT_CHANGED).closest('[role="status"]');
    expect(band, 'said as a status').not.toBeNull();
  });

  it('opens an edit that was approved meanwhile as approved, its lock band saying the changes weren’t kept — and none of them showing (AC-DRAFT-12)', async () => {
    fake.mine = [myRequest('REQUESTED')];
    const first = open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/pr-1/edit']);
    await waitFor(() => expect((screen.getByLabelText(/How many/) as HTMLInputElement).value).toBe('2 boxes'));
    type(/How many/, '3 boxes');
    first.unmount();

    fake.mine = [{ ...myRequest('APPROVED'), updatedAt: '2026-12-30T09:00:00.000Z' }];
    open(['/teachers/t-mei/purchases', '/teachers/t-mei/purchases/pr-1/edit']);
    const words = await screen.findByText(/This request has been approved/);
    expect(words.closest('[role="status"]')!.textContent).toBe(
      'This request has been approved, so it can’t be changed and your changes weren’t kept. Ask your supervisor if something needs to change.',
    );
    expect(screen.queryByDisplayValue('3 boxes')).toBeNull();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  });
});
