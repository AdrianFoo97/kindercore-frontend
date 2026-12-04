import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { EventHistoryEntry, ManagedEvent, ManagedEventRow } from '../../api/schoolEvents.js';

// School events — the managers' screens (school-events.md AC-EV-1 to 26 and §15.1–15.2 — the screen's side; ADR 0025, 0026;
// design spec B–D): the two pages (Event Planning for planners, Upcoming Events for anyone who tracks), the add / edit
// page (Save off with the reason, the live staff count, two managers at once), one event's page (Confirm, Edit, Cancel,
// Delete and the history), and the Set date / Confirm / Edit pop-ups. Three statuses only — no Postpone, Share or
// Tentative anywhere. The pages run for real; only the server calls, the permissions, the toast and the screen width are
// faked — there's no server in frontend tests. Today is 1 December 2026 (Malaysia).

const fake = vi.hoisted(() => ({
  fetchManagedEvent: vi.fn(), fetchManagedEvents: vi.fn(), fetchEventHistory: vi.fn(), fetchEventCheck: vi.fn(), fetchInChargeOptions: vi.fn(),
  createEvent: vi.fn(), editEvent: vi.fn(), confirmEventWith: vi.fn(), cancelEvent: vi.fn(), deleteEvent: vi.fn(),
  fetchEventStages: vi.fn(), moveEventStage: vi.fn(),
  showToast: vi.fn(), views: new Set<string>(), mobile: false,
}));
vi.mock('../../api/schoolEvents.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolEvents.js')>()),
  fetchManagedEvent: (id: string) => fake.fetchManagedEvent(id),
  fetchManagedEvents: (v: unknown) => fake.fetchManagedEvents(v),
  fetchEventHistory: (id: string) => fake.fetchEventHistory(id),
  fetchEventCheck: (q: unknown) => fake.fetchEventCheck(q),
  fetchInChargeOptions: () => fake.fetchInChargeOptions(),
  createEvent: (...a: unknown[]) => fake.createEvent(...a),
  editEvent: (...a: unknown[]) => fake.editEvent(...a),
  confirmEventWith: (...a: unknown[]) => fake.confirmEventWith(...a),
  cancelEvent: (...a: unknown[]) => fake.cancelEvent(...a),
  deleteEvent: (...a: unknown[]) => fake.deleteEvent(...a),
  fetchEventStages: () => fake.fetchEventStages(),
  moveEventStage: (...a: unknown[]) => fake.moveEventStage(...a),
  invalidateSchoolEvents: async () => undefined,
}));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => true, hasView: (v: string) => fake.views.has(v), loading: false }),
}));
vi.mock('../../api/settings.js', async orig => ({
  ...(await orig<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => ({ company_branches: [{ id: 'br-a', name: 'Branch A' }, { id: 'br-b', name: 'Branch B' }] }),
}));
vi.mock('../../api/salary.js', async orig => ({ ...(await orig<typeof import('../../api/salary.js')>()), fetchDepartments: async () => [{ departmentId: 'ACADEMIC', name: 'Academic' }] }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: fake.showToast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
const { default: SchoolEventsPage } = await import('../../pages/schoolEvents/SchoolEventsPage.js');
const { default: SchoolEventFormPage } = await import('../../pages/schoolEvents/SchoolEventFormPage.js');
const { default: SchoolEventDetailPage } = await import('../../pages/schoolEvents/SchoolEventDetailPage.js');
const { default: AudienceField } = await import('../../pages/staffNotices/AudienceField.js');

const PLAN = 'OPERATION_EVENTS_MANAGE';
const TRACK = 'OPERATION_EVENTS_TRACK';
const EVERYONE = { everyone: true, branchIds: [] as string[], departmentIds: [] as string[] };
const event = (over: Partial<ManagedEvent> = {}): ManagedEvent => ({
  id: 'e1', status: 'PLANNING', phase: 'PLANNING', title: 'Sports day', body: 'Bring hats.', firstDay: '2026-12-12', lastDay: '2026-12-12', month: null,
  startMinute: 540, endMinute: 720, place: 'Hall', audience: EVERYONE, audienceCount: 12, clashes: [], inCharge: null, reason: null,
  changedFrom: null, announced: null, confirmedAt: null, cancelledAt: null, updatedAt: '2026-12-01T01:00:00Z', updatedByName: 'Pat Principal',
  version: 1, firstDayLocked: false, category: null, canEdit: true, canConfirm: true, canCancel: false, canDelete: true,
  stage: 'Initial planning', stageId: 'stage-1', overdue: false, ...over,
});
const CONFIRMED = { status: 'CONFIRMED', phase: 'UPCOMING', canConfirm: false, canCancel: true, canDelete: false } as const;
const TRACKED = { ...CONFIRMED, canEdit: false, canCancel: false } as const;

function Detail() { const { eventId } = useParams(); const { search } = useLocation(); return <div>DETAIL {eventId}{search}</div>; }
/** The page at `address`, with stand-ins for where it can go next. */
function show(address: string, page: React.ReactNode, path: string, extra: React.ReactNode = null) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path={path} element={page} />
          {extra}
          {path !== '/operations/school-events' && <Route path="/operations/school-events" element={<div>LIST</div>} />}
          {path !== '/operations/school-events/planning' && <Route path="/operations/school-events/planning" element={<div>PLANNING</div>} />}
          {path !== '/operations/school-events/:eventId' && <Route path="/operations/school-events/:eventId" element={<Detail />} />}
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const openNewForm = () => show('/operations/school-events/new', <SchoolEventFormPage />, '/operations/school-events/new');
const openEditForm = () => show('/operations/school-events/e1/edit', <SchoolEventFormPage />, '/operations/school-events/:eventId/edit');
const openDetail = (address = '/operations/school-events/e1') => show(address, <SchoolEventDetailPage />, '/operations/school-events/:eventId');
const openUpcoming = (address = '/operations/school-events') => show(address, <SchoolEventsPage page="upcoming" />, '/operations/school-events');
const openPlanning = (address = '/operations/school-events/planning') => show(address, <SchoolEventsPage page="planning" />, '/operations/school-events/planning');
const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const menuItems = (name = 'More actions') => {
  fireEvent.click(screen.getByRole('button', { name }));
  const items = within(screen.getByRole('menu')).getAllByRole('menuitem').map(i => i.textContent);
  fireEvent.click(screen.getByRole('button', { name }));
  return items;
};
/** A pop-up once it has loaded its event and shows its main button. */
const loaded = (name: string, button: string) => waitFor(() => { const d = screen.getByRole('dialog', { name }); within(d).getByRole('button', { name: button }); return d; });
const primary = (d: HTMLElement, name: string) => within(d).getByRole('button', { name }) as HTMLButtonElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T02:00:00Z')); // 10 AM, 1 December 2026 in Malaysia
  for (const f of Object.values(fake)) if (typeof f === 'function' && 'mockReset' in f) f.mockReset();
  fake.views = new Set([PLAN, TRACK]);
  fake.mobile = false;
  fake.fetchEventCheck.mockResolvedValue({ audienceCount: 12, clashes: [] });
  fake.fetchInChargeOptions.mockResolvedValue({ staff: [] });
  fake.fetchEventHistory.mockResolvedValue({ events: [] });
  fake.fetchEventStages.mockResolvedValue({ stages: [{ id: 'stage-1', name: 'Initial planning', sortOrder: 0 }, { id: 'stage-2', name: 'Program design', sortOrder: 1 }] });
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
      audience: EVERYONE, inChargeTeacherId: null, month: null,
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
    expect(add.disabled).toBe(false);
    // What was typed is kept as typed.
    expect([value('Name'), value('First day'), value('Last day'), value('Start'), value('End (optional)')]).toEqual(['Sports day', '2026-12-12', '2026-12-13', '10:00', '12:00']);
  });

  it('shows how many staff an audience reaches before any date is picked', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ firstDay: null, lastDay: null, month: '2027-11', startMinute: null, endMinute: null }));
    openEditForm();
    expect(await screen.findByText('12 staff')).toBeTruthy();
    expect(fake.fetchEventCheck).toHaveBeenCalledWith(expect.objectContaining({ audience: EVERYONE }));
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

  it('sends an old “?confirm=1” edit address to the event with the Confirm pop-up open', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event());
    show('/operations/school-events/e1/edit?confirm=1', <SchoolEventFormPage />, '/operations/school-events/:eventId/edit');
    expect(await screen.findByText('DETAIL e1?ask=confirm')).toBeTruthy();
  });
});

describe('School events — one event’s page', () => {
  it('confirms a planned event from one pop-up — how many staff are told now and which reminders follow, then one press sends the fields and the version (AC-EV-5, AC-EV-55)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ version: 3 }));
    fake.confirmEventWith.mockResolvedValue(undefined);
    openDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm…' }));
    const d = await screen.findByRole('dialog', { name: 'Confirm event' });
    await waitFor(() => expect(d.textContent).toContain('12 staff are told now. Reminders 7 days and 1 day before.'));
    fireEvent.click(primary(d, 'Confirm'));
    await waitFor(() => expect(fake.confirmEventWith).toHaveBeenCalledWith('e1', expect.objectContaining({ title: 'Sports day', firstDay: '2026-12-12', place: 'Hall', month: null }), 3));
    expect(fake.confirmEventWith).toHaveBeenCalledTimes(1);
    expect(fake.showToast).toHaveBeenCalledWith('Event confirmed');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Confirm event' })).toBeNull());
    // No second dialog on top.
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('keeps Confirm off with the reason for a plan whose day has passed, one with no place, and a month — sending nothing (AC-EV-6, AC-EV-31, AC-EV-55)', async () => {
    const tryConfirm = async (over: Partial<ManagedEvent>, reason: string) => {
      fake.fetchManagedEvent.mockResolvedValue(event(over));
      const r = openDetail();
      fireEvent.click(await screen.findByRole('button', { name: 'Confirm…' }));
      const d = await screen.findByRole('dialog', { name: 'Confirm event' });
      const go = primary(d, 'Confirm');
      expect(go.disabled, reason).toBe(true);
      expect(within(d).getAllByText(new RegExp(reason.replace(/[.?]/g, '\\$&'))).length, reason).toBeGreaterThan(0);
      fireEvent.click(go);
      r.unmount();
    };
    await tryConfirm({ firstDay: '2026-11-30', lastDay: '2026-11-30', canConfirm: false }, 'The date can’t be before today.');
    await tryConfirm({ place: null }, 'Add the place to confirm.');
    await tryConfirm({ month: '2027-11', firstDay: null, lastDay: null, startMinute: null, endMinute: null }, 'Choose the date.');
    expect(fake.confirmEventWith).not.toHaveBeenCalled();
  });

  it('lets the place be typed in the Confirm pop-up and confirms with it in the same press (AC-EV-55)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ place: null }));
    fake.confirmEventWith.mockResolvedValue(undefined);
    openDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm…' }));
    const d = await screen.findByRole('dialog', { name: 'Confirm event' });
    fireEvent.change(within(d).getByLabelText('Place'), { target: { value: 'Field' } });
    expect(primary(d, 'Confirm').disabled).toBe(false);
    fireEvent.click(primary(d, 'Confirm'));
    await waitFor(() => expect(fake.confirmEventWith).toHaveBeenCalledWith('e1', expect.objectContaining({ place: 'Field' }), 1));
    expect(fake.editEvent).not.toHaveBeenCalled();
  });

  it('offers Edit, Confirm… and Delete on a Planning event, Edit and Cancel on a confirmed one — never Postpone — and nothing to someone who only tracks (AC-EV-15, AC-EV-32, AC-EV-49)', async () => {
    fake.fetchManagedEvent.mockResolvedValueOnce(event());
    const planning = openDetail();
    await screen.findByRole('button', { name: 'Confirm…' });
    expect(screen.getByRole('button', { name: 'Edit…' })).toBeTruthy();
    expect(menuItems()).toEqual(['Delete…']);
    planning.unmount();
    fake.fetchManagedEvent.mockResolvedValueOnce(event({ ...CONFIRMED }));
    const confirmed = openDetail();
    await screen.findByRole('button', { name: 'Edit…' });
    expect(menuItems()).toEqual(['Cancel event…']);
    expect(screen.queryByRole('button', { name: 'Confirm…' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/Postpone|Share/);
    confirmed.unmount();
    fake.fetchManagedEvent.mockResolvedValueOnce(event({ ...TRACKED }));
    openDetail();
    await screen.findByText('Sports day');
    for (const name of ['Edit…', 'Confirm…', 'More actions']) expect(screen.queryByRole('button', { name }), name).toBeNull();
  });

  it('deletes a planned event after the delete dialog, then goes back to Event Planning', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event());
    fake.deleteEvent.mockResolvedValue(undefined);
    openDetail();
    await screen.findByRole('button', { name: 'Confirm…' });
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete…' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('PLANNING')).toBeTruthy();
    expect(fake.deleteEvent).toHaveBeenCalledWith('e1');
  });

  it('cancels only once a reason is given — “Keep event” closes and changes nothing (AC-EV-13)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ ...CONFIRMED }));
    fake.cancelEvent.mockResolvedValue(undefined);
    openDetail();
    await screen.findByRole('button', { name: 'Edit…' });
    const ask = () => { fireEvent.click(screen.getByRole('button', { name: 'More actions' })); fireEvent.click(screen.getByRole('menuitem', { name: 'Cancel event…' })); };
    ask();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keep event' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    ask();
    const d = screen.getByRole('alertdialog');
    const go = within(d).getByRole('button', { name: 'Cancel event' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    expect(within(d).getByText('Add a reason.')).toBeTruthy();
    fireEvent.change(within(d).getByLabelText('Reason'), { target: { value: '   ' } });
    expect(go.disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText('Reason'), { target: { value: ' Rain all week ' } });
    expect(go.disabled).toBe(false);
    fireEvent.click(go);
    await waitFor(() => expect(fake.cancelEvent).toHaveBeenCalledWith('e1', 'Rain all week'));
    expect(fake.cancelEvent).toHaveBeenCalledTimes(1);
  });

  it('opens straight on the Confirm pop-up or the Cancel dialog from “?ask=”, only when that is allowed', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event());
    const a = openDetail('/operations/school-events/e1?ask=confirm');
    expect(await screen.findByRole('dialog', { name: 'Confirm event' })).toBeTruthy();
    a.unmount();
    fake.fetchManagedEvent.mockResolvedValue(event({ ...CONFIRMED }));
    const b = openDetail('/operations/school-events/e1?ask=cancel');
    expect(await screen.findByRole('alertdialog')).toBeTruthy();
    b.unmount();
    fake.fetchManagedEvent.mockResolvedValue(event({ ...TRACKED }));
    openDetail('/operations/school-events/e1?ask=cancel');
    await screen.findByText('Sports day');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('shows each history step with who did it — and what changed, before → after: date, place and who it’s for (AC-EV-23)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ ...CONFIRMED }));
    const h = (id: string, kind: string, detail: Record<string, unknown> | null, byName: string | null = 'Pat Principal'): EventHistoryEntry => ({ id, kind, byName, at: '2026-12-01T02:00:00Z', detail });
    fake.fetchEventHistory.mockResolvedValue({ events: [
      h('h4', 'STATUS_SIMPLIFIED', { from: 'TENTATIVE', to: 'PLANNING' }, null),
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
    // The start-up move of old statuses reads in words, never its kind.
    expect(document.body.textContent).toContain('Status updated');
    expect(document.body.textContent).not.toContain('STATUS_SIMPLIFIED');
  });
});

describe('School events — the Edit and Set date pop-ups', () => {
  it('keeps Save on whenever the Edit pop-up is valid — with nothing changed it just closes, sending nothing and saying nothing (user, 2026-12-03)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event());
    fake.editEvent.mockResolvedValue(undefined);
    openDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit…' }));
    const d = await screen.findByRole('dialog', { name: 'Edit event' });
    expect(primary(d, 'Save').disabled).toBe(false);
    expect(d.textContent).not.toMatch(/Change something to save|Pick a new date to save/);
    fireEvent.click(primary(d, 'Save'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit event' })).toBeNull());
    expect(fake.editEvent).not.toHaveBeenCalled();
    expect(fake.showToast).not.toHaveBeenCalled();
  });

  it('saves a change in the Edit pop-up with the version it opened from — on a confirmed event saying first who is told (AC-EV-8)', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event({ ...CONFIRMED, version: 4 }));
    fake.editEvent.mockResolvedValue(undefined);
    openDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit…' }));
    const d = await screen.findByRole('dialog', { name: 'Edit event' });
    fireEvent.change(within(d).getByLabelText('Place'), { target: { value: 'Field' } });
    expect(d.textContent).toContain('12 staff are told about the change.');
    fireEvent.click(primary(d, 'Save and tell staff'));
    await waitFor(() => expect(fake.editEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ place: 'Field' }), 4));
    expect(fake.showToast).toHaveBeenCalledWith('Saved — staff told');
  });

  it('puts focus in the pop-up’s first field, closes on Escape — but not while saving, so the answer never lands on a closed pop-up', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event());
    fake.editEvent.mockReturnValue(new Promise(() => {})); // never answers
    openDetail();
    const edit = await screen.findByRole('button', { name: 'Edit…' });
    fireEvent.click(edit);
    const d = await screen.findByRole('dialog', { name: 'Edit event' });
    await waitFor(() => expect(document.activeElement).toBe(within(d).getByLabelText('Name')));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit event' })).toBeNull());
    // Busy: Escape is ignored.
    fireEvent.click(screen.getByRole('button', { name: 'Edit…' }));
    const again = await screen.findByRole('dialog', { name: 'Edit event' });
    fireEvent.change(within(again).getByLabelText('Name'), { target: { value: 'Sports day (indoor)' } });
    fireEvent.click(primary(again, 'Save'));
    await waitFor(() => expect(fake.editEvent).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(within(again).getByLabelText('Name'), { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Edit event' })).toBeTruthy();
  });

  it('lets Escape close an open person-in-charge list without closing the pop-up — a second Escape closes it', async () => {
    fake.fetchManagedEvent.mockResolvedValue(event());
    fake.fetchInChargeOptions.mockResolvedValue({ staff: [{ id: 't-anna', name: 'Anna Academic', positionName: 'Teacher' }] });
    openDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit…' }));
    const d = await screen.findByRole('dialog', { name: 'Edit event' });
    fireEvent.click(within(d).getByRole('tab', { name: 'Details' }));
    const pick = within(d).getByLabelText('Person in charge (optional)');
    fireEvent.focus(pick);
    expect(await screen.findByRole('option', { name: /Anna Academic/ })).toBeTruthy();
    fireEvent.keyDown(pick, { key: 'Escape' });
    expect(screen.queryByRole('option', { name: /Anna Academic/ })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Edit event' })).toBeTruthy();
    fireEvent.keyDown(pick, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit event' })).toBeNull());
  });

  it('keeps Set date’s Save on whenever the date is valid — unchanged it just closes; a new month is saved with the version and “Date saved” (BR-EV-58, AC-EV-54)', async () => {
    const plan = event({ id: 'p1', title: 'Concert', month: '2027-11', firstDay: null, lastDay: null, startMinute: null, endMinute: null, place: null, version: 2 });
    fake.fetchManagedEvent.mockResolvedValue(plan);
    fake.fetchManagedEvents.mockResolvedValue({ events: [row('Concert', { id: 'p1', status: 'PLANNING', phase: 'PLANNING', month: '2027-11', firstDay: null, lastDay: null, filedMonth: '2027-11' })] });
    fake.editEvent.mockResolvedValue(undefined);
    openPlanning('/operations/school-events/planning?year=2027');
    fireEvent.click(await screen.findByRole('button', { name: /Set date/ }));
    const d = await loaded('Set date', 'Save');
    expect(primary(d, 'Save').disabled).toBe(false);
    fireEvent.click(primary(d, 'Save'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Set date' })).toBeNull());
    expect(fake.editEvent).not.toHaveBeenCalled();
    expect(fake.showToast).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Set date/ }));
    const again = await loaded('Set date', 'Save');
    fireEvent.change(within(again).getByLabelText('Month'), { target: { value: '10' } });
    fireEvent.click(primary(again, 'Save'));
    await waitFor(() => expect(fake.editEvent).toHaveBeenCalledWith('p1', expect.objectContaining({ month: '2027-10', title: 'Concert' }), 2));
    expect(fake.showToast).toHaveBeenCalledWith('Date saved');
  });
});

const row = (id: string, over: Partial<ManagedEventRow> = {}): ManagedEventRow => ({
  id, status: 'CONFIRMED', phase: 'UPCOMING', title: id, firstDay: '2026-12-12', lastDay: '2026-12-12', month: null, startMinute: null, endMinute: null, place: null,
  audience: EVERYONE, audienceCount: 12, announced: null, clashes: [], overdue: false, filedMonth: (over.firstDay ?? '2026-12-12').slice(0, 7),
  stage: 'Initial planning', stagePosition: { at: 1, of: 2 }, stageId: 'stage-1', inCharge: null, ...over,
});

describe('School events — the two pages', () => {
  it('shows Event Planning to a planner: the plan with each Planning row’s Set date and Confirm, the clash mark, and Edit in the row’s menu (BR-EV-53, AC-EV-4)', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [
      row('Book fair', { status: 'PLANNING', phase: 'PLANNING', clashes: [{ id: 'Sports day', title: 'Sports day', status: 'CONFIRMED', firstDay: '2026-12-12', lastDay: '2026-12-12' }] }),
      row('Sports day', { clashes: [{ id: 'Book fair', title: 'Book fair', status: 'PLANNING', firstDay: '2026-12-12', lastDay: '2026-12-12' }] }),
    ] });
    openPlanning();
    expect(await screen.findByRole('heading', { name: 'Event planning' })).toBeTruthy();
    await screen.findByText('Book fair');
    expect(fake.fetchManagedEvents).toHaveBeenCalledWith({ view: 'year', year: 2026 });
    expect(screen.getAllByRole('button', { name: /Set date/ })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Confirm' })).toHaveLength(1);
    expect(screen.getByText('Clashes with Sports day')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add event/ })).toBeTruthy();
    expect(menuItems('Actions for Book fair')).toEqual(['Edit…', 'Open event']);
    expect(menuItems('Actions for Sports day')).toEqual(['Edit…', 'Open event', 'Cancel event…']);
    expect(document.body.textContent).not.toMatch(/Postpone|Share|Tentative/);
  });

  it('shows Upcoming Events to someone who only tracks: Confirmed events, no Add, no link to Event Planning, only Open event in a row’s menu (BR-EV-51, 53, AC-EV-46, AC-EV-49)', async () => {
    fake.views = new Set([TRACK]);
    fake.fetchManagedEvents.mockImplementation(async (v: { view: string }) => (v.view === 'past'
      ? { events: [row('Open day', { phase: 'PAST', firstDay: '2026-11-20', lastDay: '2026-11-20' })] }
      : { events: [row('Sports day'), row('Concert', { firstDay: '2026-12-20', lastDay: '2026-12-20' })] }));
    openUpcoming();
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeTruthy();
    await screen.findByText('Concert');
    expect(screen.getAllByRole('link').map(a => a.textContent)).toEqual(expect.arrayContaining(['Sports day', 'Concert']));
    expect(screen.queryByRole('button', { name: /Add event/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Event planning/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Set date/ })).toBeNull();
    expect(menuItems('Actions for Sports day')).toEqual(['Open event']);
    const pastRow = await screen.findByRole('button', { name: /Past and cancelled/ });
    expect(pastRow.textContent).toContain('1');
  });

  it('sends an old bookmark of the Planning tab (“?view=planning”) to Event Planning', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [] });
    openUpcoming('/operations/school-events?view=planning');
    expect(await screen.findByText('PLANNING')).toBeTruthy();
  });

  it('shows past events 50 at a time, with “Show 50 more” until all are shown', async () => {
    const past = Array.from({ length: 120 }, (_, i) => row(`Past ${String(i + 1).padStart(3, '0')}`, { phase: 'PAST', firstDay: '2026-11-01', lastDay: '2026-11-01' }));
    fake.fetchManagedEvents.mockImplementation(async (v: { view: string }) => ({ events: v.view === 'past' ? past : [] }));
    openUpcoming('/operations/school-events?view=past');
    await screen.findByText('Past 001');
    const shown = () => screen.getAllByRole('link').filter(a => a.textContent?.startsWith('Past ')).length;
    expect(shown()).toBe(50);
    fireEvent.click(screen.getByRole('button', { name: 'Show 50 more' }));
    await waitFor(() => expect(shown()).toBe(100));
    fireEvent.click(screen.getByRole('button', { name: 'Show 20 more' }));
    await waitFor(() => expect(shown()).toBe(120));
    expect(screen.queryByRole('button', { name: /Show \d+ more/ })).toBeNull();
  }, 30_000); // 120 rows drawn three times — past the 5-second default on a busy machine

  const rowOf = (title: string) => screen.getByRole('link', { name: title }).closest('tr')!;
  const whenOf = (title: string) => rowOf(title).querySelector('td')!.textContent;

  it('reads Upcoming’s When as the countdown, then the date and start time — and Planning’s as the date (or “No date yet”), then the countdown or “Not confirmed in time” (design §5)', async () => {
    fake.fetchManagedEvents.mockImplementation(async (v: { view: string }) => (v.view === 'past' ? { events: [] } : v.view === 'upcoming'
      ? { events: [row('Sports day', { startMinute: 540 })] }
      : { events: [
        row('Book fair', { status: 'PLANNING', phase: 'PLANNING', startMinute: 540 }),
        row('Concert', { status: 'PLANNING', phase: 'PLANNING', month: '2026-12', firstDay: null, lastDay: null, filedMonth: '2026-12' }),
        row('Fair', { status: 'PLANNING', phase: 'PLANNING', firstDay: '2026-11-20', lastDay: '2026-11-20', overdue: true }),
      ] }));
    const up = openUpcoming();
    await screen.findByText('Sports day');
    expect(whenOf('Sports day')).toBe('In 11 daysSat 12 Dec · 9:00 AM');
    up.unmount();
    openPlanning();
    await screen.findByText('Book fair');
    expect(whenOf('Book fair')).toBe('Sat 12 Dec · 9:00 AMIn 11 days');
    expect(whenOf('Concert')).toBe('No date yetThis month');
    expect(whenOf('Fair')).toBe('Fri 20 Nov Not confirmed in time');
  });

  it('shows a Confirmed row on Event Planning with only its ⋯ — Set date and Confirm are for Planning rows (design §5)', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [row('Sports day'), row('Book fair', { status: 'PLANNING', phase: 'PLANNING' })] });
    openPlanning();
    await screen.findByText('Sports day');
    expect(within(rowOf('Sports day')).queryByRole('button', { name: /Set date|^Confirm$/ })).toBeNull();
    expect(within(rowOf('Sports day')).getByRole('button', { name: 'Actions for Sports day' })).toBeTruthy();
    expect(within(rowOf('Book fair')).getAllByRole('button').map(b => b.textContent?.trim() || b.getAttribute('aria-label'))).toEqual(['Set date', 'Confirm', 'Actions for Book fair']);
  });

  it('joins a run of empty months into one line, and shows a date’s year only when it isn’t the year on screen (design §5)', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [
      row('Gala', { status: 'PLANNING', phase: 'PLANNING', firstDay: '2027-12-12', lastDay: '2027-12-12', filedMonth: '2027-12' }),
      row('Camp', { status: 'PLANNING', phase: 'PLANNING', firstDay: '2027-12-30', lastDay: '2028-01-02', filedMonth: '2027-12' }),
    ] });
    openPlanning('/operations/school-events/planning?year=2027&months=all');
    await screen.findByText('Gala');
    expect(screen.getByText('January – November · Nothing planned')).toBeTruthy();
    expect(screen.getAllByText(/Nothing planned$/, { selector: 'th' })).toHaveLength(1);
    expect(whenOf('Gala')).toMatch(/^Sun 12 Dec(?! 2027)/);
    expect(whenOf('Camp')).toContain('2028');
    expect(whenOf('Camp')).not.toContain('2027');
  });

  it('draws a stage as its name in dark grey on one line, the whole name on hover, and “Stage 3 of 4: …” for screen readers (design §5)', async () => {
    const name = 'Student preparation & material readiness';
    fake.fetchManagedEvents.mockImplementation(async (v: { view: string }) => ({ events: v.view === 'upcoming' ? [row('Sports day', { stage: name, stagePosition: { at: 3, of: 4 } })] : [] }));
    openUpcoming();
    await screen.findByText('Sports day');
    const meter = rowOf('Sports day').querySelector(`[title="${name}"]`) as HTMLElement;
    expect(meter).toBeTruthy();
    expect(meter.textContent).toContain(`Stage 3 of 4: ${name}`);
    const shown = [...meter.querySelectorAll('span')].find(s => s.textContent === name && s.getAttribute('aria-hidden') !== null) as HTMLElement;
    expect(shown.style.color).toBe('rgb(51, 65, 85)');
    expect(shown.style.whiteSpace).toBe('nowrap');
  });

  it('links each page to the other, keeping the year shown — Event planning only for planners (design §5)', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [] });
    const up = openUpcoming('/operations/school-events?year=2027');
    expect((await screen.findByRole('link', { name: /Event planning/ })).getAttribute('href')).toBe('/operations/school-events/planning?year=2027');
    up.unmount();
    const plan = openPlanning('/operations/school-events/planning?year=2027');
    expect((await screen.findByRole('link', { name: /Upcoming events/ })).getAttribute('href')).toBe('/operations/school-events?year=2027');
    plan.unmount();
    fake.views = new Set([TRACK]);
    openUpcoming('/operations/school-events?year=2027');
    await screen.findByText('Nothing coming up in 2027.');
    expect(screen.queryByRole('link', { name: /Event planning/ })).toBeNull();
  });

  it('says “Nothing coming up in 2026.” with “Go to Event planning” for a planner — not for a tracker — and on Planning “Nothing planned from December on.” with “Show all months” (design §5)', async () => {
    fake.fetchManagedEvents.mockImplementation(async (v: { view: string }) => ({ events: v.view === 'year'
      ? [row('Spring fair', { status: 'PLANNING', phase: 'PLANNING', firstDay: '2026-03-14', lastDay: '2026-03-14' })] : [] }));
    const up = openUpcoming();
    expect(await screen.findByText('Nothing coming up in 2026.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go to Event planning' }));
    expect(await screen.findByText('PLANNING')).toBeTruthy();
    up.unmount();
    fake.views = new Set([TRACK]);
    const tracked = openUpcoming();
    await screen.findByText('Nothing coming up in 2026.');
    expect(screen.queryByRole('button', { name: 'Go to Event planning' })).toBeNull();
    tracked.unmount();
    fake.views = new Set([PLAN, TRACK]);
    openPlanning();
    expect(await screen.findByText('Nothing planned from December on.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all months' }));
    expect(await screen.findByText('Spring fair')).toBeTruthy();
  });

  it('shows a cancelled event on Upcoming once “Show cancelled” is pressed — its pill, its date struck out and its title grey (design §5)', async () => {
    fake.fetchManagedEvents.mockImplementation(async (v: { view: string }) => (v.view === 'past'
      ? { events: [row('Trip', { status: 'CANCELLED', phase: 'CANCELLED', firstDay: '2026-12-20', lastDay: '2026-12-20', stage: null, stagePosition: null })] }
      : { events: [row('Sports day')] }));
    openUpcoming();
    await screen.findByText('Sports day');
    expect(screen.queryByText('Trip')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show cancelled' }));
    const trip = await screen.findByRole('link', { name: 'Trip' });
    expect(trip.style.color).toBe('rgb(100, 116, 139)');
    const when = rowOf('Trip').querySelector('td')!;
    expect(when.textContent).toContain('Cancelled');
    expect([...when.querySelectorAll('span')].some(s => s.style.textDecoration === 'line-through' && s.textContent?.includes('Sun 20 Dec'))).toBe(true);
    expect((screen.getByRole('link', { name: 'Sports day' }) as HTMLElement).style.color).not.toBe('rgb(100, 116, 139)');
  });

  it('draws a row’s ⋯ menu on top of the page, moves through it with the arrow keys, and Escape closes it back onto its button', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [row('Sports day')] });
    openPlanning();
    const button = await screen.findByRole('button', { name: 'Actions for Sports day' });
    fireEvent.click(button);
    const menu = screen.getByRole('menu');
    expect(menu.parentElement).toBe(document.body);
    const items = within(menu).getAllByRole('menuitem');
    await waitFor(() => expect(document.activeElement).toBe(items[0]));
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(document, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(document, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[items.length - 1]);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

describe('School events — the list pages’ toolbar (UI-CONVENTIONS §4, §5)', () => {
  const cancelledRows = async (v: { view: string }) => (v.view === 'past'
    ? { events: [row('Trip', { status: 'CANCELLED', phase: 'CANCELLED', firstDay: '2026-12-20', lastDay: '2026-12-20', stage: null, stagePosition: null }), row('Open day', { phase: 'PAST', firstDay: '2026-11-20', lastDay: '2026-11-20' })] }
    : { events: [row('Sports day')] });

  it('makes the toolbar the card’s first row and “Past and cancelled” its last on a computer — on a phone the archive is its own box', async () => {
    fake.fetchManagedEvents.mockImplementation(cancelledRows);
    const desk = openUpcoming();
    await screen.findByText('Sports day');
    const year = screen.getByRole('button', { name: 'Previous year' });
    const archive = await screen.findByRole('button', { name: /Past and cancelled/ });
    const card = archive.parentElement!;
    expect(card.contains(year)).toBe(true);
    expect(card.firstElementChild!.contains(year)).toBe(true);
    expect(card.lastElementChild).toBe(archive);
    expect(card.contains(screen.getByRole('link', { name: 'Sports day' }))).toBe(true);
    desk.unmount();
    fake.mobile = true;
    openUpcoming();
    await screen.findByText('Sports day');
    const box = await screen.findByRole('button', { name: /Past and cancelled/ });
    expect(box.parentElement!.contains(screen.getByText('Sports day'))).toBe(true);
    expect(box.parentElement!.style.borderRadius).toBe('');
    expect(box.style.borderRadius).not.toBe('');
    expect(box.style.marginTop).toBe('16px');
  });

  it('steps the year inside one pill — “Previous year” / “Next year”, read out politely — and offers “This year” only when another year is shown', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [] });
    openPlanning();
    await screen.findByText('Nothing planned for 2026.');
    const live = () => [...document.querySelectorAll('[aria-live="polite"]')].map(e => e.textContent);
    expect(live()).toContain('2026');
    expect(screen.queryByRole('button', { name: 'This year' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next year' }));
    expect(await screen.findByText('Nothing planned for 2027.')).toBeTruthy();
    expect(fake.fetchManagedEvents).toHaveBeenCalledWith({ view: 'year', year: 2027 });
    expect(live()).toContain('2027');
    fireEvent.click(screen.getByRole('button', { name: 'This year' }));
    expect(await screen.findByText('Nothing planned for 2026.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'This year' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Previous year' }));
    expect(await screen.findByText('Nothing planned for 2025.')).toBeTruthy();
  });

  it('on a phone makes the year itself the way back — “2027, back to this year” — with no separate “This year”', async () => {
    fake.mobile = true;
    fake.fetchManagedEvents.mockResolvedValue({ events: [] });
    openPlanning('/operations/school-events/planning?year=2027');
    await screen.findByText('Nothing planned for 2027.');
    expect(screen.queryByRole('button', { name: 'This year' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '2027, back to this year' }));
    expect(await screen.findByText('Nothing planned for 2026.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /back to this year/ })).toBeNull();
  });

  it('turns “Show cancelled” on and off as a pressed pill with a ✓ — off to start, kept in the address as “?cancelled=1”', async () => {
    fake.fetchManagedEvents.mockImplementation(cancelledRows);
    const first = openUpcoming();
    await screen.findByText('Sports day');
    const toggle = screen.getByRole('button', { name: 'Show cancelled' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.querySelector('[data-icon="check"]')).toBeTruthy();
    expect(await screen.findByText('Trip')).toBeTruthy();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    await waitFor(() => expect(screen.queryByText('Trip')).toBeNull());
    first.unmount();
    openUpcoming('/operations/school-events?cancelled=1');
    expect(await screen.findByText('Trip')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show cancelled' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('folds every month at once with the Collapse all pill, and opens them again with Expand all', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [
      row('Spring fair', { status: 'PLANNING', phase: 'PLANNING', firstDay: '2027-03-14', lastDay: '2027-03-14' }),
      row('Gala', { status: 'PLANNING', phase: 'PLANNING', firstDay: '2027-12-12', lastDay: '2027-12-12' }),
    ] });
    openPlanning('/operations/school-events/planning?year=2027&months=all');
    expect(await screen.findByText('Spring fair')).toBeTruthy();
    const collapse = screen.getByRole('button', { name: 'Collapse all' });
    expect(collapse.className).toContain('pill-select');
    fireEvent.click(collapse);
    expect(screen.queryByText('Gala')).toBeNull();
    expect(screen.queryByText('Spring fair')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getByText('Gala')).toBeTruthy();
  });

  it('shows loading as a 200 px box and the empty and error states inside the card, under the toolbar — each with its action', async () => {
    fake.fetchManagedEvents.mockReturnValue(new Promise(() => {}));
    const loading = openPlanning();
    const year = await screen.findByRole('button', { name: 'Previous year' });
    const box = [...document.querySelectorAll('div')].find(d => d.style.height === '200px')!;
    expect(box).toBeTruthy();
    expect(box.parentElement!.firstElementChild!.contains(year)).toBe(true);
    loading.unmount();
    fake.fetchManagedEvents.mockRejectedValue(new Error('down'));
    const failed = openPlanning();
    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.getByText('Couldn’t load the 2026 plan.')).toBeTruthy();
    expect(retry.parentElement!.parentElement!.contains(screen.getByRole('button', { name: 'Previous year' }))).toBe(true);
    failed.unmount();
    fake.fetchManagedEvents.mockResolvedValue({ events: [] });
    openPlanning();
    const add = await screen.findByText('Nothing planned for 2026.');
    expect(add.parentElement!.parentElement!.contains(screen.getByRole('button', { name: 'Previous year' }))).toBe(true);
    expect(within(add.parentElement!).getByRole('button', { name: 'Add event' })).toBeTruthy();
  });

  it('names a month band’s year only when it isn’t the year shown', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [row('Gala', { status: 'PLANNING', phase: 'PLANNING', firstDay: '2027-12-12', lastDay: '2027-12-12' })] });
    openPlanning('/operations/school-events/planning?year=2027&months=all');
    await screen.findByText('Gala');
    const band = screen.getByRole('button', { name: /^December/ });
    expect(band.textContent).toMatch(/^December1 event$/);
    expect(band.textContent).not.toContain('2027');
  });
});

describe('School events — Event planning’s months filter (UI-CONVENTIONS §5)', () => {
  const plan = (title: string, firstDay: string, over: Partial<ManagedEventRow> = {}) =>
    row(title, { status: 'PLANNING', phase: 'PLANNING', firstDay, lastDay: firstDay, ...over });
  const pill = () => screen.getByRole('button', { name: /^Months: / });
  const panel = () => screen.getByRole('group', { name: 'Months' });
  const box = (month: string) => within(panel()).getByRole('checkbox', { name: new RegExp(`^${month}`) }) as HTMLInputElement;
  const preset = (name: string) => within(panel()).getByRole('button', { name });
  const ticked = () => within(panel()).getAllByRole('checkbox').filter(c => (c as HTMLInputElement).checked).map(c => c.closest('label')!.textContent!.replace(/\d+$/, ''));

  it('names the months it lists — a preset, “April”, “April, May”, “March – May” for a run, else “5 months”', async () => {
    const { monthsLabel } = await import('../../pages/schoolEvents/MonthsFilter.js');
    expect(monthsLabel([], 'active')).toBe('Active months');
    expect(monthsLabel(['01'], 'all')).toBe('All months');
    expect(monthsLabel(['04'], null)).toBe('April');
    expect(monthsLabel(['05', '04'], null)).toBe('April, May');
    expect(monthsLabel(['03', '05', '04'], null)).toBe('March – May');
    expect(monthsLabel(['01', '03', '05', '07', '09'], null)).toBe('5 months');
    expect(monthsLabel(['01', '03', '05'], null)).toBe('3 months');
  });

  it('opens from a pill named “Months: Active months” onto its presets and twelve tick boxes with each month’s count — focus moving into it', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [plan('Gala', '2026-12-12'), plan('Carols', '2026-12-20'), plan('Fair', '2026-03-14', { overdue: true })] });
    openPlanning();
    await screen.findByText('Gala');
    expect(pill().getAttribute('aria-haspopup')).toBe('true');
    expect(pill().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('combobox', { name: 'Months' })).toBeNull();
    fireEvent.click(pill());
    expect(pill().getAttribute('aria-expanded')).toBe('true');
    expect(preset('Active months').getAttribute('aria-pressed')).toBe('true');
    expect(preset('All months').getAttribute('aria-pressed')).toBe('false');
    expect(within(panel()).getAllByRole('checkbox')).toHaveLength(12);
    expect(box('December').closest('label')!.textContent).toBe('December2');
    expect(box('March').closest('label')!.textContent).toBe('March1');
    expect(box('April').closest('label')!.textContent).toBe('April');
    await waitFor(() => expect(panel().contains(document.activeElement)).toBe(true));
    // Active months: this month on — plus an earlier month still holding an event not confirmed in time (BR-EV-38).
    expect(ticked()).toEqual(['March', 'December']);
  });

  it('keeps an earlier month with an event not confirmed in time in Active months — but not one with plans that are fine', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [plan('Gala', '2026-12-12'), plan('Fair', '2026-03-14', { overdue: true }), plan('Done', '2026-02-10', { status: 'CONFIRMED', phase: 'PAST' })] });
    openPlanning();
    await screen.findByText('Gala');
    expect(screen.getByText('Fair')).toBeTruthy();
    expect(screen.queryByText('Done')).toBeNull();
    expect(pill().getAttribute('aria-label')).toBe('Months: Active months');
  });

  it('edits the listed months by ticking — “March, December”, kept in the address — and unticking the last one goes back to Active months', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [plan('Gala', '2026-12-12'), plan('Spring fair', '2026-03-14')] });
    openPlanning();
    await screen.findByText('Gala');
    expect(screen.queryByText('Spring fair')).toBeNull();
    fireEvent.click(pill());
    fireEvent.click(box('March'));
    expect(await screen.findByText('Spring fair')).toBeTruthy();
    expect(pill().getAttribute('aria-label')).toBe('Months: March, December');
    expect(preset('Active months').getAttribute('aria-pressed')).toBe('false');
    // The pop-over stays open while ticking.
    fireEvent.click(box('December'));
    await waitFor(() => expect(screen.queryByText('Gala')).toBeNull());
    expect(pill().getAttribute('aria-label')).toBe('Months: March');
    fireEvent.click(box('March'));
    expect(await screen.findByText('Gala')).toBeTruthy();
    expect(pill().getAttribute('aria-label')).toBe('Months: Active months');
    fireEvent.click(preset('All months'));
    expect(await screen.findByText('Spring fair')).toBeTruthy();
    expect(pill().getAttribute('aria-label')).toBe('Months: All months');
  });

  it('reads “?months=03,04” and the old one-month “?months=03” from the address — and in a past year, with no Active months, unticking the last goes to All months', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [plan('Spring fair', '2027-03-14'), plan('Book week', '2027-04-20'), plan('May day', '2027-05-01')] });
    const a = openPlanning('/operations/school-events/planning?year=2027&months=03,04');
    await screen.findByText('Spring fair');
    expect(screen.getByText('Book week')).toBeTruthy();
    expect(screen.queryByText('May day')).toBeNull();
    expect(pill().getAttribute('aria-label')).toBe('Months: March, April');
    a.unmount();
    const b = openPlanning('/operations/school-events/planning?year=2027&months=03');
    await screen.findByText('Spring fair');
    expect(screen.queryByText('Book week')).toBeNull();
    expect(pill().getAttribute('aria-label')).toBe('Months: March');
    b.unmount();
    fake.fetchManagedEvents.mockResolvedValue({ events: [plan('Old plan', '2025-03-14', { overdue: true })] });
    openPlanning('/operations/school-events/planning?year=2025&months=03');
    await screen.findByText('Old plan');
    fireEvent.click(pill());
    expect(within(panel()).queryByRole('button', { name: 'Active months' })).toBeNull();
    fireEvent.click(box('March'));
    await waitFor(() => expect(pill().getAttribute('aria-label')).toBe('Months: All months'));
  });

  it('closes on Escape with focus back on the pill, on a click outside and when the page scrolls or resizes — but not when its own list scrolls', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [plan('Gala', '2026-12-12')] });
    openPlanning();
    await screen.findByText('Gala');
    fireEvent.click(pill());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Months' })).toBeNull();
    expect(document.activeElement).toBe(pill());
    fireEvent.click(pill());
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('group', { name: 'Months' })).toBeNull();
    fireEvent.click(pill());
    fireEvent.scroll(panel());
    expect(screen.queryByRole('group', { name: 'Months' })).toBeTruthy();
    fireEvent.scroll(document); // the page scrolling — its scroll events come from the document
    expect(screen.queryByRole('group', { name: 'Months' })).toBeNull();
    fireEvent.click(pill());
    fireEvent(window, new Event('resize'));
    expect(screen.queryByRole('group', { name: 'Months' })).toBeNull();
  });

  it('joins only months that really follow each other into one empty line — March and July stay apart, March and April join', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [plan('Picnic', '2027-08-08')] });
    const a = openPlanning('/operations/school-events/planning?year=2027&months=03,07,08');
    await screen.findByText('Picnic');
    const lines = () => screen.getAllByText(/Nothing planned$/, { selector: 'th' }).map(t => t.textContent);
    expect(lines()).toEqual(['March · Nothing planned', 'July · Nothing planned']);
    a.unmount();
    openPlanning('/operations/school-events/planning?year=2027&months=03,04,08');
    await screen.findByText('Picnic');
    expect(lines()).toEqual(['March – April · Nothing planned']);
  });

  it('says “Nothing planned in April.” for one empty month and “Nothing planned in these months.” for several — each with “Show all months”', async () => {
    fake.fetchManagedEvents.mockResolvedValue({ events: [plan('Picnic', '2027-08-08')] });
    const a = openPlanning('/operations/school-events/planning?year=2027&months=04');
    expect(await screen.findByText('Nothing planned in April.')).toBeTruthy();
    a.unmount();
    openPlanning('/operations/school-events/planning?year=2027&months=04,05');
    expect(await screen.findByText('Nothing planned in these months.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all months' }));
    expect(await screen.findByText('Picnic')).toBeTruthy();
    expect(pill().getAttribute('aria-label')).toBe('Months: All months');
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
