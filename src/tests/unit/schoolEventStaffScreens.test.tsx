import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { BoardEvent, BoardItem, PastItem } from '../../api/staffNotices.js';
import type { ComingUpItem, StaffEvent } from '../../api/schoolEvents.js';
import type { NoticeCategory } from '../../api/staffNoticeCategories.js';

// School events in the staff app (school-events.md BR-EV-22 to 27; AC-EV-17, 19; design spec E–G): an event's row on the
// Notices board and in Past notices, the board's Events filter, the event's own page (seen for the version on screen),
// and Home's Coming up card. The pages run for real; the server calls, the toast and the screen width are faked. Today is
// Tuesday 1 December 2026 in Malaysia unless a test moves the clock.

const fake = vi.hoisted(() => ({
  mobile: false,
  fetchBoard: vi.fn(), fetchUnread: vi.fn(), fetchPastNotices: vi.fn(), markNewsSeen: vi.fn(), fetchNoticeCategories: vi.fn(),
  fetchStaffEvent: vi.fn(), markEventSeen: vi.fn(), fetchComingUp: vi.fn(),
}));
vi.mock('../../api/staffNotices.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNotices.js')>()),
  fetchBoard: () => fake.fetchBoard(), fetchUnread: () => fake.fetchUnread(), fetchPastNotices: () => fake.fetchPastNotices(),
  markNewsSeen: (...a: unknown[]) => fake.markNewsSeen(...a), invalidateStaffNotices: async () => undefined,
}));
vi.mock('../../api/staffNoticeCategories.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNoticeCategories.js')>()), fetchNoticeCategories: () => fake.fetchNoticeCategories(),
}));
vi.mock('../../api/schoolEvents.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolEvents.js')>()),
  fetchStaffEvent: (id: string) => fake.fetchStaffEvent(id), markEventSeen: (...a: unknown[]) => fake.markEventSeen(...a), fetchComingUp: () => fake.fetchComingUp(),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => false, hasView: () => false, loading: false }),
}));
const { default: EventRow } = await import('../../pages/schoolEvents/EventRow.js');
const { default: TeacherEventPage } = await import('../../pages/schoolEvents/TeacherEventPage.js');
const { default: TeacherNoticesPage } = await import('../../pages/staffNotices/TeacherNoticesPage.js');
const { PastNoticesPage } = await import('../../pages/staffNotices/TeacherNoticeSubPages.js');
const { ComingUpCard } = await import('../../pages/teacherHome/ComingUpCard.js');
const { STAFF_THEME } = await import('../../pages/staffNotices/NoticeParts.js');

const EVENTS_TAG = { id: 'cat-events', name: 'Events', icon: 'faStar', color: '#ec4899' };
const GENERAL_TAG = { id: 'cat-general', name: 'General', icon: 'faBullhorn', color: '#14b8a6' };
const cat = (tag: typeof EVENTS_TAG, builtIn: NoticeCategory['builtIn'], sortOrder: number): NoticeCategory => ({ ...tag, sortOrder, builtIn });
const CATS = [cat(GENERAL_TAG, 'DEFAULT', 0), cat(EVENTS_TAG, 'EVENTS', 1)];
/** Sports day on Saturday 12 December, 9 AM to noon, in the Hall — confirmed, unread. */
const ev = (id: string, over: Partial<BoardEvent> = {}): BoardEvent => ({
  type: 'EVENT', id, title: id, at: '2026-12-01T01:00:00Z', pinned: false, waiting: false, seen: false, category: EVENTS_TAG,
  status: 'CONFIRMED', phase: 'UPCOMING', firstDay: '2026-12-12', lastDay: '2026-12-12', startMinute: 540, endMinute: 720, place: 'Hall',
  changed: false, changedFrom: null, reason: null, ...over,
});
const notice = (id: string, category = GENERAL_TAG): BoardItem => ({
  type: 'NOTICE', id, title: id, preview: '', at: '2026-12-01T00:00:00Z', editedAt: null, showUntil: null, pinned: false, asksConfirm: false,
  seen: true, confirmed: false, waiting: false, attachmentCount: 0, counts: null, category,
});
const staffEvent = (over: Partial<StaffEvent> = {}): StaffEvent => ({
  id: 'e1', status: 'CONFIRMED', phase: 'UPCOMING', title: 'Sports day', body: 'Bring hats.', firstDay: '2026-12-12', lastDay: '2026-12-12',
  startMinute: 540, endMinute: 720, place: 'Hall', changedFrom: null, reason: null, inChargeName: null, category: EVENTS_TAG, seen: false, version: 3, ...over,
});

function EventStandIn() { const { eventId } = useParams(); return <div>EVENT {eventId}</div>; }
function show(address: string, page: React.ReactNode, path: string, qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path={path} element={page} />
          {path !== '/teachers/:id/notices/events/:eventId' && <Route path="/teachers/:id/notices/events/:eventId" element={<EventStandIn />} />}
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return qc;
}
const rowOf = (e: BoardEvent, endedOn?: string) => {
  const r = render(<EventRow e={e} t={STAFF_THEME} divider={false} onOpen={() => {}} endedOn={endedOn} />);
  const text = (r.container.textContent ?? '').replace(/\s+/g, ' ');
  return { text, r, struck: [...r.container.querySelectorAll('del')].map(d => d.textContent) };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T02:00:00Z'));
  fake.mobile = false;
  for (const f of Object.values(fake)) if (typeof f === 'function') f.mockReset();
  fake.fetchUnread.mockResolvedValue({ unread: 0, waiting: 0 });
  fake.fetchNoticeCategories.mockResolvedValue({ categories: CATS });
  fake.markNewsSeen.mockResolvedValue(undefined);
  fake.markEventSeen.mockResolvedValue(undefined);
});
afterEach(() => { vi.useRealTimers(); });

describe('School events — a row on the board and in Past notices', () => {
  it('shows an upcoming event’s day, time and place with its countdown — the event’s date, never when it was posted — unread', () => {
    const { text } = rowOf(ev('Sports day'));
    expect(text).toContain('Sat 12 Dec · 9:00 AM – 12:00 PM · Hall');
    expect(text).toContain('Events');
    expect(text).toContain('· In 11 days');
    expect(text).toContain('Unread.');
    expect(text).not.toContain('Changed');
  });

  it('says “On now · Day 2 of 3” on a later day of a several-day event, and Changed once its date or place moved', () => {
    expect(rowOf(ev('Book week', { firstDay: '2026-11-30', lastDay: '2026-12-02', phase: 'ON', changed: true })).text)
      .toMatch(/Changed.*On now · Day 2 of 3/);
  });

  it('shows a postponed event as “Was” its date struck out, with the reason or “New date to come.” — no countdown, no Changed, one “Was” (AC-EV-11)', () => {
    const withReason = rowOf(ev('Sports day', { status: 'POSTPONED', phase: 'POSTPONED', reason: 'Haze', changed: true }));
    expect(withReason.text).toContain('Was Sat 12 Dec · Haze');
    expect(withReason.struck).toEqual(['Sat 12 Dec']);
    expect(withReason.text).toContain('Postponed');
    expect(withReason.text).not.toMatch(/In 11 days|Changed/);
    expect(withReason.text.match(/Was/g)).toHaveLength(1);
    withReason.r.unmount();
    expect(rowOf(ev('Sports day', { status: 'POSTPONED', phase: 'POSTPONED' })).text).toContain('Was Sat 12 Dec · New date to come.');
  });

  it('shows a cancelled event as Cancelled with the reason and its date struck out (AC-EV-13)', () => {
    const { text, struck } = rowOf(ev('Sports day', { status: 'CANCELLED', phase: 'CANCELLED', reason: 'Rain' }));
    expect(text).toContain('Was Sat 12 Dec · Rain');
    expect(struck).toEqual(['Sat 12 Dec']);
    expect(text).toContain('Cancelled');
    expect(text).not.toContain('In 11 days');
  });

  it('in Past notices says when it ended — never a countdown or Changed — and a cancelled one stays Cancelled (AC-EV-14, AC-EV-16)', () => {
    const ended = rowOf(ev('Open day', { firstDay: '2026-11-28', lastDay: '2026-11-28', phase: 'PAST', changed: true, seen: true }), '2026-11-28');
    expect(ended.text).toContain('Ended Sat 28 Nov');
    expect(ended.text).not.toMatch(/Changed|In \d+ days|Today|Unread/);
    ended.r.unmount();
    const cancelled = rowOf(ev('Trip', { status: 'CANCELLED', phase: 'PAST', reason: 'Rain', firstDay: '2026-11-28', lastDay: '2026-11-28' }), '2026-11-28');
    expect(cancelled.text).toContain('Cancelled');
    expect(cancelled.text).not.toContain('Ended');
  });
});

describe('School events — on the board and in Past notices', () => {
  it('lists an event among the notices and opens its own page', async () => {
    fake.fetchBoard.mockResolvedValue([ev('Sports day'), notice('Staff meeting')]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    fireEvent.click(await screen.findByRole('button', { name: /Sports day/ }));
    expect(await screen.findByText('EVENT Sports day')).toBeTruthy();
  });

  it('shows the events and the Events notices on the Events filter, and nothing else (AC-EV-17)', async () => {
    fake.fetchBoard.mockResolvedValue([ev('Sports day'), notice('Costumes due Friday', EVENTS_TAG), notice('Staff meeting')]);
    show('/teachers/t-me/notices?category=cat-events', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('Sports day')).toBeTruthy();
    expect(screen.getByText('Costumes due Friday')).toBeTruthy();
    expect(screen.queryByText('Staff meeting')).toBeNull();
  });

  it('says “No events or notices in Events.” when the Events filter finds nothing', async () => {
    fake.fetchBoard.mockResolvedValue([notice('Staff meeting')]);
    show('/teachers/t-me/notices?category=cat-events', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('No events or notices in Events.')).toBeTruthy();
  });

  it('lists a past event in Past notices with the day it ended, opening its own page', async () => {
    const past: PastItem[] = [{ ...ev('Open day', { firstDay: '2026-11-28', lastDay: '2026-11-28', phase: 'PAST', seen: true }), endedOn: '2026-11-28' }];
    fake.fetchPastNotices.mockResolvedValue(past);
    show('/teachers/t-me/notices/past', <PastNoticesPage />, '/teachers/:id/notices/past');
    const row = await screen.findByRole('button', { name: /Open day/ });
    expect(row.textContent).toContain('Ended Sat 28 Nov');
    fireEvent.click(row);
    expect(await screen.findByText('EVENT Open day')).toBeTruthy();
  });
});

describe('School events — the event’s own page in the staff app', () => {
  const open = (qc?: QueryClient) => show('/teachers/t-me/notices/events/e1', <TeacherEventPage />, '/teachers/:id/notices/events/:eventId', qc);

  it('marks it seen once, for the version on screen (BR-EV-23)', async () => {
    fake.fetchStaffEvent.mockResolvedValue(staffEvent({ version: 3 }));
    open();
    await waitFor(() => expect(fake.markEventSeen).toHaveBeenCalledWith('e1', 3));
    await screen.findByText('Sports day');
    expect(fake.markEventSeen).toHaveBeenCalledTimes(1);
  });

  it('sends nothing for an event already seen', async () => {
    fake.fetchStaffEvent.mockResolvedValue(staffEvent({ seen: true }));
    open();
    await screen.findByText('Sports day');
    await new Promise(r => setTimeout(r, 50));
    expect(fake.markEventSeen).not.toHaveBeenCalled();
  });

  it('when it changed since it loaded (409), reloads it and marks the new version seen', async () => {
    fake.fetchStaffEvent.mockResolvedValueOnce(staffEvent({ version: 3 })).mockResolvedValue(staffEvent({ version: 4, firstDay: '2026-12-13', lastDay: '2026-12-13' }));
    fake.markEventSeen.mockRejectedValueOnce(new ApiError('This event changed. Reload it.', 409, 'EVENT_CHANGED')).mockResolvedValue(undefined);
    open();
    await waitFor(() => expect(fake.markEventSeen.mock.calls).toEqual([['e1', 3], ['e1', 4]]));
    expect(await screen.findByText('Sunday 13 December 2026')).toBeTruthy();
  });

  it('after any other failure tries again with the next load, rather than giving up', async () => {
    fake.fetchStaffEvent.mockResolvedValueOnce(staffEvent()).mockResolvedValue(staffEvent({ title: 'Sports day (indoor)' }));
    fake.markEventSeen.mockRejectedValueOnce(new ApiError('Unable to connect to server.', 0)).mockResolvedValue(undefined);
    const qc = open();
    await waitFor(() => expect(fake.markEventSeen).toHaveBeenCalledTimes(1));
    void qc.invalidateQueries();
    await waitFor(() => expect(fake.markEventSeen).toHaveBeenCalledTimes(2));
    expect(fake.markEventSeen.mock.calls[1]).toEqual(['e1', 3]);
  });

  it('shows each changed fact with what it was — date, time and place struck out — marked Changed, and who to ask (AC-EV-8)', async () => {
    fake.fetchStaffEvent.mockResolvedValue(staffEvent({
      firstDay: '2026-12-13', lastDay: '2026-12-13', startMinute: 600, endMinute: 780, place: 'Field', inChargeName: 'Sam Support',
      changedFrom: { firstDay: '2026-12-12', lastDay: '2026-12-12', startMinute: 540, endMinute: 720, place: 'Hall' },
    }));
    open();
    expect(await screen.findByText('Sunday 13 December 2026')).toBeTruthy();
    expect(screen.getByText('10:00 AM – 1:00 PM')).toBeTruthy();
    expect(screen.getByText('Field')).toBeTruthy();
    expect([...document.querySelectorAll('del')].map(d => d.textContent)).toEqual(['Saturday 12 December 2026', '9:00 AM – 12:00 PM', 'Hall']);
    expect(screen.getByText('Changed')).toBeTruthy();
    expect(screen.getByText('Ask Sam Support')).toBeTruthy();
    expect(screen.getByText('In 12 days')).toBeTruthy();
  });

  it('shows only the facts that changed as “Was” — a new place alone keeps the date and time plain', async () => {
    fake.fetchStaffEvent.mockResolvedValue(staffEvent({ place: 'Field', changedFrom: { firstDay: '2026-12-12', lastDay: '2026-12-12', startMinute: 540, endMinute: 720, place: 'Hall' } }));
    open();
    await screen.findByText('Field');
    expect([...document.querySelectorAll('del')].map(d => d.textContent)).toEqual(['Hall']);
  });

  it('shows a Postponed or Cancelled band with the reason, the date struck out, and no countdown or Changed (AC-EV-11, AC-EV-13)', async () => {
    fake.fetchStaffEvent.mockResolvedValueOnce(staffEvent({ status: 'POSTPONED', phase: 'POSTPONED', reason: 'Haze', changedFrom: { firstDay: '2026-12-05', lastDay: '2026-12-05', startMinute: 540, endMinute: 720, place: 'Hall' } }));
    open();
    expect(await screen.findByText('Postponed. New date to come.')).toBeTruthy();
    expect(document.body.textContent).toContain('Postponed. New date to come. Haze');
    expect([...document.querySelectorAll('del')].map(d => d.textContent)).toEqual(['Saturday 12 December 2026']);
    expect(screen.queryByText('Changed')).toBeNull();
    expect(screen.queryByText('In 11 days')).toBeNull();
  });

  it('shows a cancelled event’s band with the reason', async () => {
    fake.fetchStaffEvent.mockResolvedValue(staffEvent({ status: 'CANCELLED', phase: 'CANCELLED', reason: 'Rain all week' }));
    open();
    expect(await screen.findByText('Cancelled.')).toBeTruthy();
    expect(document.body.textContent).toContain('Cancelled. Rain all week');
  });

  it('reads at 17 px on a phone and 15 px wider, as a notice does', async () => {
    fake.fetchStaffEvent.mockResolvedValue(staffEvent());
    fake.mobile = true;
    open();
    expect((await screen.findByText('Saturday 12 December 2026')).style.fontSize).toBe('17px');
    document.body.innerHTML = '';
    fake.mobile = false;
    open();
    expect((await screen.findByText('Saturday 12 December 2026')).style.fontSize).toBe('15px');
  });

  it('says the event isn’t available when it’s gone or not for them', async () => {
    fake.fetchStaffEvent.mockRejectedValue(new ApiError('This event isn’t available.', 404));
    open();
    expect(await screen.findByText('This event isn’t available.')).toBeTruthy();
    expect(fake.markEventSeen).not.toHaveBeenCalled();
  });

  it('takes the unread dot off its row on the board once opened — and leaves the other rows as they were (BR-EV-23)', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData<BoardItem[]>(['staff-notices', 'board'], [ev('e1'), ev('e2'), { ...notice('e1'), seen: false }]);
    fake.fetchStaffEvent.mockResolvedValue(staffEvent());
    open(qc);
    const board = () => qc.getQueryData<BoardItem[]>(['staff-notices', 'board'])!;
    await waitFor(() => expect(board()[0].seen).toBe(true));
    expect(board().map(i => `${i.type} ${i.id} ${i.seen}`)).toEqual(['EVENT e1 true', 'EVENT e2 false', 'NOTICE e1 false']);
  });

  it('shows a past event as “Ended” with its last day — no countdown and no Changed mark (AC-EV-16)', async () => {
    vi.setSystemTime(new Date('2026-12-14T02:00:00Z'));
    fake.fetchStaffEvent.mockResolvedValue(staffEvent({
      phase: 'PAST', firstDay: '2026-12-11', lastDay: '2026-12-13', seen: true,
      changedFrom: { firstDay: '2026-12-10', lastDay: '2026-12-12', startMinute: 540, endMinute: 720, place: 'Hall' },
    }));
    open();
    expect(await screen.findByText('Ended Sun 13 Dec')).toBeTruthy();
    expect(screen.queryByText('Changed')).toBeNull();
    expect(document.body.textContent).not.toMatch(/Today|On now|In \d+ days|Tomorrow/);
  });

  it('says it couldn’t load the event, with Retry that asks again, after any failure other than not found', async () => {
    fake.fetchStaffEvent.mockRejectedValueOnce(new ApiError('Unable to connect to server.', 0)).mockResolvedValue(staffEvent());
    open();
    expect(await screen.findByText('Couldn’t load the event.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Sports day')).toBeTruthy();
    expect(fake.fetchStaffEvent).toHaveBeenCalledTimes(2);
  });

  it('offers “Back to Notices” from an event that isn’t available, and it opens the board', async () => {
    fake.fetchStaffEvent.mockRejectedValue(new ApiError('This event isn’t available.', 404));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teachers/t-me/notices/events/e1']}>
          <Routes>
            <Route path="/teachers/:id/notices/events/:eventId" element={<TeacherEventPage />} />
            <Route path="/teachers/:id/notices" element={<div>BOARD</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Back to Notices' }));
    expect(await screen.findByText('BOARD')).toBeTruthy();
  });

  it('asks the server for the staff view — a manager opening it in their own staff app sees what staff see', async () => {
    const real = await vi.importActual<typeof import('../../api/schoolEvents.js')>('../../api/schoolEvents.js');
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify(staffEvent()), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchSpy);
    try {
      await real.fetchStaffEvent('e 1');
      expect(String((fetchSpy.mock.calls[0] as unknown as [string])[0])).toMatch(/\/api\/school-events\/e%201\?view=staff$/);
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('School events — Home’s Coming up', () => {
  const item = (id: string, firstDay: string, over: Partial<ComingUpItem> = {}): ComingUpItem => ({ id, title: id, firstDay, lastDay: firstDay, startMinute: null, changed: false, ...over });
  const card = (items: ComingUpItem[] | Promise<never>, eventsCategoryId: string | null = 'cat-events') => {
    if (items instanceof Promise) fake.fetchComingUp.mockReturnValue(items);
    else fake.fetchComingUp.mockResolvedValue({ eventsCategoryId, items });
    return show('/teachers/t-me', <ComingUpCard teacherId="t-me" sectionLabelStyle={{}} />, '/teachers/:id');
  };
  const line = async (title: string) => (await screen.findByRole('link', { name: new RegExp(`^${title},`) })).textContent!.replace(/\s+/g, ' ');

  it('isn’t shown while loading, after an error, or with nothing coming up (AC-EV-19)', async () => {
    card(new Promise<never>(() => {}));
    await new Promise(r => setTimeout(r, 30));
    expect(screen.queryByText('Coming up')).toBeNull();
    document.body.innerHTML = '';
    card(Promise.reject(new Error('offline')) as Promise<never>);
    await waitFor(() => expect(fake.fetchComingUp).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 30));
    expect(screen.queryByText('Coming up')).toBeNull();
    document.body.innerHTML = '';
    card([]);
    await new Promise(r => setTimeout(r, 30));
    expect(screen.queryByText('Coming up')).toBeNull();
  });

  it('on 1 December reads “In 2 days · Thu, 9:00 AM”, “In 2 days · Thu, 2:00 PM” and “In 8 days · Wednesday” (AC-EV-19)', async () => {
    card([item('3rd 9:00', '2026-12-03', { startMinute: 540 }), item('3rd 14:00', '2026-12-03', { startMinute: 840 }), item('9th', '2026-12-09')]);
    expect(await screen.findByText('Coming up')).toBeTruthy();
    expect(await line('3rd 9:00')).toContain('In 2 days· Thu, 9:00 AM');
    expect(await line('3rd 14:00')).toContain('In 2 days· Thu, 2:00 PM');
    expect(await line('9th')).toContain('In 8 days· Wednesday');
    expect(screen.getAllByRole('link').filter(a => a.getAttribute('href')?.includes('/notices/events/'))).toHaveLength(3);
  });

  it('reads a three-day event “In 10 days · Fri – Sun”, then “Today · until Sun” on its first day and “On now · Day 2 of 3” with nothing more on its second (AC-EV-19)', async () => {
    const fair = item('Fair', '2026-12-11', { lastDay: '2026-12-13' });
    card([fair]);
    expect(await line('Fair')).toContain('In 10 days· Fri – Sun');
    document.body.innerHTML = '';
    vi.setSystemTime(new Date('2026-12-11T02:00:00Z'));
    card([fair]);
    expect(await line('Fair')).toContain('Today· until Sun');
    document.body.innerHTML = '';
    vi.setSystemTime(new Date('2026-12-12T02:00:00Z'));
    card([fair]);
    const onNow = await line('Fair');
    expect(onNow).toContain('On now · Day 2 of 3');
    expect(onNow).not.toContain('·  ');
    expect(onNow.match(/·/g)).toHaveLength(1);
  });

  it('says “Tomorrow · 9:00 AM” the day before and “Today · 9:00 AM” on the day, with the date tile violet on the day (AC-EV-19)', async () => {
    const third = item('3rd 9:00', '2026-12-03', { startMinute: 540 });
    vi.setSystemTime(new Date('2026-12-02T02:00:00Z'));
    card([third]);
    expect(await line('3rd 9:00')).toContain('Tomorrow· 9:00 AM');
    const tile = (await screen.findByRole('link', { name: /^3rd 9:00,/ })).querySelector('span[aria-hidden]') as HTMLElement;
    expect(tile.style.background).not.toBe('rgb(245, 243, 255)');
    document.body.innerHTML = '';
    vi.setSystemTime(new Date('2026-12-03T02:00:00Z'));
    card([third]);
    expect(await line('3rd 9:00')).toContain('Today· 9:00 AM');
    const onDay = (await screen.findByRole('link', { name: /^3rd 9:00,/ })).querySelector('span[aria-hidden]') as HTMLElement;
    expect(onDay.style.background).toBe('rgb(245, 243, 255)');
  });

  it('marks a changed event, opens each event from Home, and “See all” opens the board on Events', async () => {
    card([item('Sports day', '2026-12-12', { changed: true })]);
    const link = await screen.findByRole('link', { name: /^Sports day,.*, changed$/ });
    expect(link.textContent).toContain('Changed');
    expect(link.getAttribute('href')).toBe('/teachers/t-me/notices/events/Sports day?from=home');
    expect(screen.getByRole('link', { name: 'See all' }).getAttribute('href')).toBe('/teachers/t-me/notices?category=cat-events');
    document.body.innerHTML = '';
    card([item('Sports day', '2026-12-12')], null);
    expect((await screen.findByRole('link', { name: 'See all' })).getAttribute('href')).toBe('/teachers/t-me/notices');
  });

  it('leaves out an event that has already ended, and asks again when the day changes (the day is in its key)', async () => {
    const qc = card([item('Ended yesterday', '2026-11-30'), item('Sports day', '2026-12-12')]);
    await screen.findByText('Sports day');
    expect(screen.queryByText('Ended yesterday')).toBeNull();
    expect(qc.getQueryCache().findAll().map(q => q.queryKey)).toContainEqual(['school-events', 'coming-up', '2026-12-01']);
  });
});

describe('School events — the event row inside the board’s groups', () => {
  it('opens events through the board’s own handler, not the notice one', async () => {
    const { NoticeGroups } = await import('../../pages/staffNotices/NoticeParts.js');
    const onOpen = vi.fn();
    const onOpenEvent = vi.fn();
    render(<NoticeGroups items={[ev('Sports day'), notice('Staff meeting')]} t={STAFF_THEME} onOpen={onOpen} onOpenEvent={onOpenEvent} />);
    fireEvent.click(screen.getByRole('button', { name: /Sports day/ }));
    fireEvent.click(screen.getByRole('button', { name: /Staff meeting/ }));
    expect(onOpenEvent).toHaveBeenCalledWith('Sports day');
    expect(onOpen).toHaveBeenCalledWith('Staff meeting');
    expect(within(document.body).getAllByRole('button')).toHaveLength(2);
  });
});
