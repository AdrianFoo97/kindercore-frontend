import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { EventHistoryEntry, ManagedEvent, ManagedEventRow } from '../../api/schoolEvents.js';

// School events — the managers' screens (school-events.md AC-EV-1 to 26 — the screen's side; design spec B–D): the list's
// views and clash marks, the add / edit form (Save off with the reason, the live staff count, two managers at once), and
// one event's page (Confirm, Postpone, Cancel, Delete and the history). The pages run for real; only the server calls,
// the toast and the screen width are faked — there's no server in frontend tests. Today is 1 December 2026 (Malaysia).

const fake = vi.hoisted(() => ({
  fetchManagedEvent: vi.fn(), fetchManagedEvents: vi.fn(), fetchEventHistory: vi.fn(), fetchEventCheck: vi.fn(), fetchInChargeOptions: vi.fn(),
  createEvent: vi.fn(), editEvent: vi.fn(), confirmEvent: vi.fn(), postponeEvent: vi.fn(), cancelEvent: vi.fn(), deleteEvent: vi.fn(),
  showToast: vi.fn(),
}));
vi.mock('../../api/schoolEvents.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolEvents.js')>()),
  fetchManagedEvent: (id: string) => fake.fetchManagedEvent(id),
  fetchManagedEvents: (view: string) => fake.fetchManagedEvents(view),
  fetchEventHistory: (id: string) => fake.fetchEventHistory(id),
  fetchEventCheck: (q: unknown) => fake.fetchEventCheck(q),
  fetchInChargeOptions: () => fake.fetchInChargeOptions(),
  createEvent: (...a: unknown[]) => fake.createEvent(...a),
  editEvent: (...a: unknown[]) => fake.editEvent(...a),
  confirmEvent: (...a: unknown[]) => fake.confirmEvent(...a),
  postponeEvent: (...a: unknown[]) => fake.postponeEvent(...a),
  cancelEvent: (...a: unknown[]) => fake.cancelEvent(...a),
  deleteEvent: (...a: unknown[]) => fake.deleteEvent(...a),
  invalidateSchoolEvents: async () => undefined,
}));
vi.mock('../../api/settings.js', async orig => ({
  ...(await orig<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => ({ company_branches: [{ id: 'br-a', name: 'Branch A' }, { id: 'br-b', name: 'Branch B' }] }),
}));
vi.mock('../../api/salary.js', async orig => ({ ...(await orig<typeof import('../../api/salary.js')>()), fetchDepartments: async () => [{ departmentId: 'ACADEMIC', name: 'Academic' }] }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: fake.showToast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: SchoolEventsPage } = await import('../../pages/schoolEvents/SchoolEventsPage.js');
const { default: SchoolEventFormPage } = await import('../../pages/schoolEvents/SchoolEventFormPage.js');
const { default: SchoolEventDetailPage } = await import('../../pages/schoolEvents/SchoolEventDetailPage.js');
const { default: AudienceField } = await import('../../pages/staffNotices/AudienceField.js');

const EVERYONE = { everyone: true, branchIds: [] as string[], departmentIds: [] as string[] };
const event = (over: Partial<ManagedEvent> = {}): ManagedEvent => ({
  id: 'e1', status: 'PLANNING', phase: 'PLANNING', title: 'Sports day', body: 'Bring hats.', firstDay: '2026-12-12', lastDay: '2026-12-12',
  startMinute: 540, endMinute: 720, place: 'Hall', audience: EVERYONE, audienceCount: 12, clashes: [], inCharge: null, reason: null,
  changedFrom: null, announced: null, confirmedAt: null, cancelledAt: null, updatedAt: '2026-12-01T01:00:00Z', updatedByName: 'Pat Principal',
  version: 1, firstDayLocked: false, category: null, canEdit: true, canConfirm: true, canPostpone: false, canCancel: false, canDelete: true, ...over,
});
const CONFIRMED = { status: 'CONFIRMED', phase: 'UPCOMING', canConfirm: false, canPostpone: true, canCancel: true, canDelete: false } as const;

function Detail() { const { eventId } = useParams(); return <div>DETAIL {eventId}</div>; }
/** The page at `address`, with stand-ins for where it can go next. */
function show(address: string, page: React.ReactNode, path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path={path} element={page} />
          {path !== '/operations/school-events' && <Route path="/operations/school-events" element={<div>LIST</div>} />}
          {path !== '/operations/school-events/:eventId' && <Route path="/operations/school-events/:eventId" element={<Detail />} />}
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const openNewForm = () => show('/operations/school-events/new', <SchoolEventFormPage />, '/operations/school-events/new');
const openEditForm = () => show('/operations/school-events/e1/edit', <SchoolEventFormPage />, '/operations/school-events/:eventId/edit');
const openDetail = () => show('/operations/school-events/e1', <SchoolEventDetailPage />, '/operations/school-events/:eventId');
const openList = (address = '/operations/school-events') => show(address, <SchoolEventsPage />, '/operations/school-events');
const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const menuItems = () => {
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
  const items = within(screen.getByRole('menu')).getAllByRole('menuitem').map(i => i.textContent);
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
  return items;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T02:00:00Z')); // 10 AM, 1 December 2026 in Malaysia
  for (const f of Object.values(fake)) f.mockReset();
  fake.fetchEventCheck.mockResolvedValue({ audienceCount: 12, clashes: [] });
  fake.fetchInChargeOptions.mockResolvedValue({ staff: [] });
  fake.fetchEventHistory.mockResolvedValue({ events: [] });
});
afterEach(() => { vi.useRealTimers(); });

describe('School events — adding and editing', () => {
  it('keeps Add event off with the reason until there’s a name and a date, then adds it as typed and opens it', async () => {
    fake.createEvent.mockResolvedValue({ id: 'new-1' });
    openNewForm();
    const add = await screen.findByRole('button', { name: 'Add event' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(screen.getByText('Add a name.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sports day' } });
    expect(screen.getByText('Choose the date.')).toBeTruthy();
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-12' } });
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    expect(await screen.findByText('DETAIL new-1')).toBeTruthy();
    expect(fake.createEvent).toHaveBeenCalledWith({
      title: 'Sports day', body: null, place: null, firstDay: '2026-12-12', lastDay: '2026-12-12', startMinute: null, endMinute: null,
      audience: EVERYONE, inChargeTeacherId: null,
    });
    expect(fake.showToast).toHaveBeenCalledWith('Event added');
  });

  it('keeps Save off, with the reason, for a past date, a missing start time, an end before the start, a last day before the first and nobody chosen (AC-EV-2)', async () => {
    openNewForm();
    const add = await screen.findByRole('button', { name: 'Add event' }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sports day' } });
    const reasonShown = (text: string) => { expect(screen.getAllByText(text).length, text).toBeGreaterThan(0); expect(add.disabled, text).toBe(true); };
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-11-30' } });
    reasonShown('The date can’t be before today.');
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-12' } });
    fireEvent.click(screen.getByRole('switch', { name: /Set times/ }));
    reasonShown('Choose a start time.');
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('End (optional)'), { target: { value: '09:00' } });
    reasonShown('The end time must be after the start.');
    fireEvent.change(screen.getByLabelText('End (optional)'), { target: { value: '12:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Runs over several days' }));
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2026-12-11' } });
    reasonShown('The last day can’t be before the first.');
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2026-12-13' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Some staff' }));
    reasonShown('Choose a branch or a department.');
    fireEvent.click(screen.getByRole('tab', { name: 'Everyone' }));
    expect(add.disabled).toBe(false);
    // What was typed is kept as typed.
    expect([value('Name'), value('First day'), value('Last day'), value('Start'), value('End (optional)')]).toEqual(['Sports day', '2026-12-12', '2026-12-13', '10:00', '12:00']);
  });

  it('shows how many staff an audience reaches before any date is picked', async () => {
    openNewForm();
    expect(await screen.findByText('12 staff')).toBeTruthy();
    expect(fake.fetchEventCheck).toHaveBeenCalledWith(expect.objectContaining({ firstDay: '', audience: EVERYONE }));
  });

  it('saves an edit with the version it opened from and goes back to the event', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event());
    fake.editEvent.mockResolvedValue(undefined);
    openEditForm();
    fireEvent.change(await screen.findByLabelText('Place (optional)'), { target: { value: 'Field' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('DETAIL e1')).toBeTruthy();
    expect(fake.editEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ title: 'Sports day', place: 'Field', startMinute: 540, endMinute: 720 }), 1);
    expect(fake.showToast).toHaveBeenCalledWith('Saved');
  });

  it('on a confirmed event says a new date tells staff — but picking a branch under Some staff and going back to Everyone tells nobody (AC-EV-8, AC-EV-10)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ ...CONFIRMED, canEdit: true }));
    openEditForm();
    await screen.findByLabelText('Name');
    fireEvent.click(screen.getByRole('tab', { name: 'Some staff' }));
    fireEvent.focus(await screen.findByLabelText('Branches'));
    fireEvent.mouseDown(screen.getByRole('option', { name: 'Branch A' }));
    expect(screen.getByText('Anyone new to the audience is told it’s on.')).toBeTruthy();
    // Back to Everyone: the branch picked stays behind in the form, but Everyone is Everyone — no change to tell.
    fireEvent.click(screen.getByRole('tab', { name: 'Everyone' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save and tell staff' })).toBeNull();
    expect(screen.queryByText(/told/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-13' } });
    expect(screen.getByRole('button', { name: 'Save and tell staff' })).toBeTruthy();
    expect(screen.getByText('12 staff will be told about the change.')).toBeTruthy();
  });

  it('when someone else saved first, says who and when, keeps what was typed — and “use their version” brings their last day and times, then saves from their version', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ startMinute: null, endMinute: null }));
    const theirs = event({ version: 2, title: 'Sports week', firstDay: '2026-12-14', lastDay: '2026-12-18', startMinute: 600, endMinute: 780, updatedByName: 'Oli Operations' });
    fake.editEvent.mockRejectedValueOnce(new ApiError('Someone else changed this event while you were editing.', 409, undefined,
      { message: 'x', event: theirs, updatedByName: 'Oli Operations', updatedAt: '2026-12-01T02:32:00Z' } as unknown as Record<string, unknown>))
      .mockResolvedValue(undefined);
    openEditForm();
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'My title' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const banner = await screen.findByRole('alert');
    expect(banner.textContent).toContain('Oli Operations changed this event on 1 Dec, 10:32 AM.');
    expect(banner.textContent).toContain('Your changes aren’t saved yet.');
    expect(value('Name')).toBe('My title');
    expect(screen.queryByText('DETAIL e1')).toBeNull();

    fireEvent.click(within(banner).getByRole('button', { name: 'use their version' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect([value('Name'), value('First day'), value('Last day'), value('Start'), value('End (optional)')]).toEqual(['Sports week', '2026-12-14', '2026-12-18', '10:00', '13:00']);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.editEvent).toHaveBeenCalledTimes(2));
    expect(fake.editEvent.mock.calls[1]).toEqual(['e1', expect.objectContaining({ title: 'Sports week', lastDay: '2026-12-18', startMinute: 600, endMinute: 780 }), 2]);
  });
});

describe('School events — one event’s page', () => {
  it('shows Confirm… switched off with the reason when a planned date has passed, and opens nothing (AC-EV-6)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ firstDay: '2026-11-30', lastDay: '2026-11-30', canConfirm: false }));
    openDetail();
    const confirm = await screen.findByRole('button', { name: 'Confirm…' });
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getAllByText(/The date has passed\. Edit it to confirm\./).length).toBeGreaterThan(0);
    fireEvent.click(confirm);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(fake.confirmEvent).not.toHaveBeenCalled();
  });

  it('confirms a planned event with its version, saying how many staff are told and which reminders follow (AC-EV-5)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ version: 3 }));
    fake.confirmEvent.mockResolvedValue(undefined);
    openDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm…' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Will be shown to 12 staff. They get a bell now and reminders 7 days and 1 day before.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(fake.confirmEvent).toHaveBeenCalledWith('e1', 3));
    expect(fake.showToast).toHaveBeenCalledWith('Event confirmed');
  });

  it('offers Delete only on a Planning event — Postpone and Cancel on a confirmed one, Cancel only once postponed (AC-EV-15)', async () => {
    fake.fetchManagedEvent.mockResolvedValueOnce(event());
    const planning = openDetail();
    await screen.findByRole('button', { name: 'Confirm…' });
    expect(menuItems()).toEqual(['Delete…']);
    planning.unmount();
    fake.fetchManagedEvent.mockResolvedValueOnce(event({ ...CONFIRMED }));
    const confirmed = openDetail();
    await screen.findByRole('button', { name: 'Edit' });
    expect(menuItems()).toEqual(['Postpone…', 'Cancel event…']);
    expect(screen.queryByRole('button', { name: 'Confirm…' })).toBeNull();
    confirmed.unmount();
    fake.fetchManagedEvent.mockResolvedValueOnce(event({ status: 'POSTPONED', phase: 'POSTPONED', canConfirm: true, canPostpone: false, canCancel: true, canDelete: false }));
    openDetail();
    await screen.findByRole('button', { name: 'Confirm…' });
    expect(menuItems()).toEqual(['Cancel event…']);
  });

  it('deletes a planned event after the delete dialog, then goes back to the list', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event());
    fake.deleteEvent.mockResolvedValue(undefined);
    openDetail();
    await screen.findByRole('button', { name: 'Confirm…' });
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete…' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('LIST')).toBeTruthy();
    expect(fake.deleteEvent).toHaveBeenCalledWith('e1');
  });

  it('takes Return in the postpone reason as a new line, not as postponing; then postpones with the reason', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ ...CONFIRMED }));
    fake.postponeEvent.mockResolvedValue(undefined);
    openDetail();
    await screen.findByRole('button', { name: 'Edit' });
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Postpone…' }));
    const reason = screen.getByLabelText('Reason (optional)');
    reason.focus();
    fireEvent.keyDown(reason, { key: 'Enter' });
    expect(fake.postponeEvent).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.change(reason, { target: { value: 'Haze' } });
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Postpone' }));
    await waitFor(() => expect(fake.postponeEvent).toHaveBeenCalledWith('e1', 'Haze'));
  });

  it('cancels only once a reason is given — “Keep event” closes and changes nothing (AC-EV-13)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ ...CONFIRMED }));
    fake.cancelEvent.mockResolvedValue(undefined);
    openDetail();
    await screen.findByRole('button', { name: 'Edit' });
    const ask = () => { fireEvent.click(screen.getByRole('button', { name: 'More actions' })); fireEvent.click(screen.getByRole('menuitem', { name: 'Cancel event…' })); };
    ask();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keep event' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    ask();
    const dialog = screen.getByRole('alertdialog');
    const go = within(dialog).getByRole('button', { name: 'Cancel event' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    expect(within(dialog).getByText('Add a reason.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: '   ' } });
    expect(go.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: ' Rain all week ' } });
    expect(go.disabled).toBe(false);
    fireEvent.click(go);
    await waitFor(() => expect(fake.cancelEvent).toHaveBeenCalledWith('e1', 'Rain all week'));
    expect(fake.cancelEvent).toHaveBeenCalledTimes(1);
  });

  it('shows each history step with who did it — and what changed, before → after: date, place and who it’s for (AC-EV-23)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ ...CONFIRMED }));
    const h = (id: string, kind: string, detail: Record<string, unknown> | null): EventHistoryEntry => ({ id, kind, byName: 'Pat Principal', at: '2026-12-01T02:00:00Z', detail });
    fake.fetchEventHistory.mockResolvedValue({ events: [
      h('h3', 'CHANGED', {
        dates: { from: ['2026-12-12', '2026-12-12'], to: ['2026-12-13', '2026-12-13'] }, place: { from: 'Hall', to: null },
        audience: { from: EVERYONE, to: { everyone: false, branchIds: ['br-a'], departmentIds: ['ACADEMIC'] } },
      }),
      h('h2', 'CONFIRMED', { told: 12 }),
      h('h1', 'ADDED', null),
    ] });
    openDetail();
    const changed = (await screen.findByText(/^Changed$/)).closest('div')!.parentElement!.textContent!.replace(/\s+/g, ' ');
    expect(changed).toContain('Changed by Pat Principal');
    expect(changed).toContain('Date Sat 12 Dec Sun 13 Dec');
    expect(changed).toContain('Place Hall No place');
    expect(changed).toContain('For Everyone Academic at Branch A');
    expect(document.body.textContent).toContain('Confirmed by Pat Principal · 12 staff told');
    expect(document.body.textContent).toContain('Added by Pat Principal');
  });
});

describe('School events — the managers’ list', () => {
  const row = (id: string, over: Partial<ManagedEventRow> = {}): ManagedEventRow => ({
    id, status: 'CONFIRMED', phase: 'UPCOMING', title: id, firstDay: '2026-12-12', lastDay: '2026-12-12', startMinute: null, endMinute: null, place: null,
    audience: EVERYONE, audienceCount: 12, announced: null, clashes: [], ...over,
  });

  it('shows Planning first, then Upcoming with a clash mark, and Past and cancelled behind a row with its count (BR-EV-31, AC-EV-4)', async () => {
    fake.fetchManagedEvents.mockImplementation(async (view: string) => (view === 'past'
      ? { events: [row('Open day', { status: 'CONFIRMED', phase: 'PAST' }), row('Trip', { status: 'CANCELLED', phase: 'CANCELLED' })] }
      : { events: [
        row('Book fair', { status: 'PLANNING', phase: 'PLANNING', clashes: [{ id: 'Sports day', title: 'Sports day', status: 'CONFIRMED', firstDay: '2026-12-12', lastDay: '2026-12-12' }] }),
        row('Sports day', { clashes: [{ id: 'Book fair', title: 'Book fair', status: 'PLANNING', firstDay: '2026-12-12', lastDay: '2026-12-12' }] }),
        row('Concert', { status: 'POSTPONED', phase: 'POSTPONED', announced: { firstDay: '2026-12-05', lastDay: '2026-12-05', startMinute: null, endMinute: null, place: null } }),
      ] }));
    openList();
    const planning = (await screen.findByText('Planning', { selector: 'div' })).closest('section')!;
    expect(within(planning).getByText('Book fair')).toBeTruthy();
    expect(within(planning).getByText('Clashes with Sports day')).toBeTruthy();
    const upcoming = screen.getByText('Upcoming', { selector: 'div' }).closest('section')!;
    expect(within(upcoming).getAllByRole('link').map(a => a.textContent)).toEqual(['Sports day', 'Concert']);
    expect(within(upcoming).getByText('Clashes with Book fair')).toBeTruthy();
    expect(within(upcoming).getByText('Was Sat 5 Dec')).toBeTruthy();
    const pastRow = await screen.findByRole('button', { name: /Past and cancelled/ });
    expect(pastRow.textContent).toContain('2');
    fireEvent.click(pastRow);
    expect(await screen.findByText('Past and cancelled', { selector: 'div' })).toBeTruthy();
    expect(screen.getAllByRole('link').map(a => a.textContent)).toEqual(expect.arrayContaining(['Open day', 'Trip']));
  });

  it('shows past events 50 at a time, with “Show 50 more” until all are shown', async () => {
    const past = Array.from({ length: 120 }, (_, i) => row(`Past ${String(i + 1).padStart(3, '0')}`, { phase: 'PAST', firstDay: '2026-11-01', lastDay: '2026-11-01' }));
    fake.fetchManagedEvents.mockImplementation(async (view: string) => ({ events: view === 'past' ? past : [] }));
    openList('/operations/school-events?view=past');
    await screen.findByText('Past 001');
    const shown = () => screen.getAllByRole('link').filter(a => a.textContent?.startsWith('Past ')).length;
    expect(shown()).toBe(50);
    fireEvent.click(screen.getByRole('button', { name: 'Show 50 more' }));
    await waitFor(() => expect(shown()).toBe(100));
    fireEvent.click(screen.getByRole('button', { name: 'Show 20 more' }));
    await waitFor(() => expect(shown()).toBe(120));
    expect(screen.queryByRole('button', { name: /Show \d+ more/ })).toBeNull();
  });
});

describe('School events — the shared “Who it’s for” field', () => {
  it('blocks a notice that reaches nobody in red, but lets an event match nobody yet with a grey note', () => {
    const field = (emptyAllowed: boolean) => render(
      <AudienceField idPrefix="x" accent="#5a67d8" labelStyle={{}} audience={{ everyone: false, branchIds: ['br-a'], departmentIds: [] }} onChange={() => {}}
        branches={[{ id: 'br-a', name: 'Branch A' }, { id: 'br-b', name: 'Branch B' }]} departments={[]} emptyAllowed={emptyAllowed}
        count={{ value: 0, stale: false, fetching: false }} />,
    );
    const notice = field(false);
    expect(screen.getByText(/No staff match\. Choose another branch or department\./)).toBeTruthy();
    notice.unmount();
    field(true);
    expect(screen.getByText(/No staff match yet, so nobody would be told\. You can still save\./)).toBeTruthy();
    expect(screen.queryByText(/Choose another branch or department/)).toBeNull();
  });
});
