import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { BoardEvent, BoardItem, PastItem } from '../../api/staffNotices.js';
import type { StaffEvent } from '../../api/schoolEvents.js';
import type { NoticeCategoryTag } from '../../api/staffNoticeCategories.js';

// School events in the staff app (school-events.md BR-EV-22 to 27; AC-EV-17, 19; design spec E–G): an event's row on the
// Notices board and in Past notices, the board's Events view, the event's own page (seen for the version on screen),
// and Home's Upcoming events card. The pages run for real; the server calls, the toast and the screen width are faked. Today is
// Tuesday 1 December 2026 in Malaysia unless a test moves the clock.

const fake = vi.hoisted(() => ({
  mobile: false,
  fetchBoard: vi.fn(), fetchUnread: vi.fn(), fetchPastNotices: vi.fn(), markNewsSeen: vi.fn(), fetchNoticeCategories: vi.fn(),
  fetchStaffEvent: vi.fn(), markEventSeen: vi.fn(), 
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
  fetchStaffEvent: (id: string) => fake.fetchStaffEvent(id), markEventSeen: (...a: unknown[]) => fake.markEventSeen(...a),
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
const { STAFF_THEME } = await import('../../pages/staffNotices/NoticeParts.js');

// The fixed kinds (ADR 0075).
const EVENTS_TAG: NoticeCategoryTag = { id: 'EVENTS', name: 'Events', icon: 'faStar', color: '#ec4899' };
const GENERAL_TAG: NoticeCategoryTag = { id: 'ANNOUNCEMENT', name: 'Announcement', icon: 'faBullhorn', color: '#14b8a6' };
const CATS = [GENERAL_TAG, EVENTS_TAG];
/** Sports day on Saturday 12 December, 9 AM to noon, in the Hall — confirmed, unread. */
const ev = (id: string, over: Partial<BoardEvent> = {}): BoardEvent => ({
  type: 'EVENT', id, title: id, at: '2026-12-01T01:00:00Z', pinned: false, latest: false, waiting: false, seen: false, category: EVENTS_TAG,
  status: 'CONFIRMED', phase: 'UPCOMING', firstDay: '2026-12-12', lastDay: '2026-12-12', startMinute: 540, endMinute: 720, place: 'Hall',
  changed: false, changedFrom: null, reason: null, ...over,
});
const notice = (id: string, category = GENERAL_TAG): BoardItem => ({
  type: 'NOTICE', id, title: id, preview: '', at: '2026-12-01T00:00:00Z', editedAt: null, showUntil: null, effectiveFrom: null, pinned: false, asksConfirm: false,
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
const squash = (s: string | null) => (s ?? '').replace(/\s+/g, ' ');
const isSrOnly = (el: Element) => (el as HTMLElement).style.position === 'absolute' && (el as HTMLElement).style.width === '1px';
/** The line naming a one-kind view (BR-NB-150): what holds its Show all notices and says "Showing only …" — or null. */
const viewLine = (): HTMLElement | null => {
  let el = screen.queryAllByRole('button', { name: 'Show all notices' })[0]?.parentElement ?? null;
  while (el && !el.textContent?.includes('Showing only')) el = el.parentElement;
  return el;
};
/** An event's date tile inside a staff board row (hidden from screen readers — the words beside it say the date): what it
 *  reads and its look. The board's tile is 40 × 44 (v4 look, SPEC “EventDateTile”): the day on top, the month under it. */
const tileIn = (row: Element) => {
  const el = [...row.querySelectorAll<HTMLElement>('span[aria-hidden]')].find(s => s.style.width === '40px' && s.style.height === '44px')!;
  const day = el.firstElementChild as HTMLElement;
  return {
    reads: [...el.children].map(c => c.textContent).join(' '),
    background: el.style.background, outlined: el.style.border.startsWith('1px solid'), dayStruck: day.style.textDecoration === 'line-through',
    dayColour: day.style.color,
  };
};
/** The four looks of the board's date tile (SPEC “EventDateTile”, the staff tones): today a violet fill with white text;
 *  upcoming #F3F1F8 with an ink day; cancelled / ended white and outlined with a dusk day, struck through when cancelled. */
const TILE = {
  upcoming: { background: 'rgb(243, 241, 248)', outlined: false, dayStruck: false, dayColour: 'rgb(59, 51, 85)' },
  today: { background: 'rgb(124, 58, 237)', outlined: false, dayStruck: false, dayColour: 'rgb(255, 255, 255)' },
  off: { background: 'rgb(255, 255, 255)', outlined: true, dayStruck: true, dayColour: 'rgb(87, 80, 107)' },
  ended: { background: 'rgb(255, 255, 255)', outlined: true, dayStruck: false, dayColour: 'rgb(87, 80, 107)' },
};
const rowOf = (e: BoardEvent, endedOn?: string) => {
  const r = render(<EventRow e={e} t={STAFF_THEME} divider={false} onOpen={() => {}} endedOn={endedOn} />);
  const text = squash(r.container.textContent);
  // What's on screen: the text without the parts only screen readers hear.
  const copy = r.container.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('span').forEach(s => { if (isSrOnly(s)) s.remove(); });
  return { text, shown: squash(copy.textContent), r, tile: tileIn(r.container), struck: [...r.container.querySelectorAll('del')].map(d => d.textContent) };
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
  it('shows an upcoming event as Home does — its date tile, the title, then “In 11 days · Sat, 9:00 AM” — with no place, no Events name, unread (AC-EV-17)', () => {
    const { shown, text, tile } = rowOf(ev('Sports day'));
    expect(tile).toMatchObject({ reads: '12 Dec', ...TILE.upcoming });
    expect(shown).toBe('12DecSports dayIn 11 days· Sat, 9:00 AM');
    expect(shown).not.toMatch(/Hall|Events|12:00 PM|Changed/);
    // A screen reader hears that it's unread, that it's an event, then its title and the date in full.
    expect(text).toContain('Unread. Event. Sports day, Saturday 12 December 2026');
  });

  it('says “On now · Day 2 of 3” on a later day of a several-day event, and Changed once its date or place moved', () => {
    const { shown, tile } = rowOf(ev('Book week', { firstDay: '2026-11-30', lastDay: '2026-12-02', phase: 'ON', changed: true }));
    // Changed sits beside the countdown, in words; the tile shows the first day, violet while it's on.
    expect(shown).toMatch(/On now · Day 2 of 3\s*Changed$/);
    expect(tile).toMatchObject({ reads: '30 Nov', ...TILE.today });
    const later = rowOf(ev('Sports day', { changed: true, seen: true }));
    expect(later.shown).toMatch(/In 11 days· Sat, 9:00 AM\s*Changed$/);
    expect(later.text).toMatch(/^12DecEvent\. Sports day/);
  });

  it('shows a cancelled event as Cancelled first with the reason, then “Was” its date struck out — its tile struck, no countdown (AC-EV-13, AC-EV-27)', () => {
    const { shown, struck, tile, r } = rowOf(ev('Sports day', { status: 'CANCELLED', phase: 'CANCELLED', reason: 'Rain' }));
    expect(shown).toMatch(/^12DecSports day\s*Cancelled· RainWas Sat 12 Dec$/);
    expect(struck).toEqual(['Sat 12 Dec']);
    expect(tile).toMatchObject(TILE.off);
    expect(shown).not.toContain('In 11 days');
    r.unmount();
    // With no reason given: just Cancelled — never “New date to come.”
    expect(rowOf(ev('Sports day', { status: 'CANCELLED', phase: 'CANCELLED' })).shown).toMatch(/^12DecSports day\s*CancelledWas Sat 12 Dec$/);
  });

  it('reads “Today · 3:00 PM”, “Tomorrow · 10:00 AM” and “Today · until Fri” under date tiles of their first day — violet on the day (AC-EV-27)', () => {
    const today = rowOf(ev('Assembly', { firstDay: '2026-12-01', lastDay: '2026-12-01', startMinute: 900, endMinute: null, phase: 'ON' }));
    expect(today.shown).toBe('1DecAssemblyToday· 3:00 PM');
    expect(today.tile).toMatchObject({ reads: '1 Dec', ...TILE.today });
    today.r.unmount();
    const tomorrow = rowOf(ev('Fire drill', { firstDay: '2026-12-02', lastDay: '2026-12-02', startMinute: 600, endMinute: null }));
    expect(tomorrow.shown).toBe('2DecFire drillTomorrow· 10:00 AM');
    expect(tomorrow.tile).toMatchObject({ reads: '2 Dec', ...TILE.upcoming });
    tomorrow.r.unmount();
    const week = rowOf(ev('Book week', { firstDay: '2026-12-01', lastDay: '2026-12-04', startMinute: null, endMinute: null, phase: 'ON' }));
    expect(week.shown).toBe('1DecBook weekToday· until Fri');
    expect(week.tile).toMatchObject({ reads: '1 Dec', ...TILE.today });
    expect(week.text).toContain('Book week, Tuesday 1 – Friday 4 December 2026');
  });

  it('shows the date tile outlined and grey with “Ended” in Past notices, and on the board for an event that ended while it stayed open (AC-EV-27)', () => {
    const past = rowOf(ev('Book fair', { firstDay: '2026-11-26', lastDay: '2026-11-28', phase: 'PAST', seen: true }), '2026-11-28');
    expect(past.shown).toBe('26NovBook fairEnded Sat 28 Nov');
    expect(past.tile).toMatchObject({ reads: '26 Nov', ...TILE.ended });
    past.r.unmount();
    // Still on the board from yesterday (until its next refresh): never a countdown — ended on its last day.
    const stale = rowOf(ev('Open day', { firstDay: '2026-11-30', lastDay: '2026-11-30', phase: 'UPCOMING', seen: true, changed: true }));
    expect(stale.shown).toBe('30NovOpen dayEnded Mon 30 Nov');
    expect(stale.tile).toMatchObject(TILE.ended);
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
  it('lists one of the 2 pinned events in Upcoming events and opens its own page', async () => {
    fake.fetchBoard.mockResolvedValue([ev('Sports day', { pinned: true, upcomingRank: 0 }), notice('Staff meeting')]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    fireEvent.click(await screen.findByRole('button', { name: /Sports day/ }));
    expect(await screen.findByText('EVENT Sports day')).toBeTruthy();
  });

  it('shows each of the 2 pinned events with its date tile, title and countdown with time — soonest first, not the Events name — while notice rows stay as they were (AC-EV-17; BR-NB-97)', async () => {
    fake.fetchBoard.mockResolvedValue([
      ev('Sports day', { pinned: true, upcomingRank: 1 }), notice('Staff meeting'),
      ev('Concert', { firstDay: '2026-12-03', lastDay: '2026-12-03', startMinute: 600, seen: true, pinned: true, upcomingRank: 0 }),
    ]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    const sports = await screen.findByRole('button', { name: /Sports day/ });
    const concert = screen.getByRole('button', { name: /Concert/ });
    expect(tileIn(sports).reads).toBe('12 Dec');
    expect(sports.textContent).toContain('In 11 days· Sat, 9:00 AM');
    expect(tileIn(concert).reads).toBe('3 Dec');
    expect(concert.textContent).toContain('In 2 days· Thu, 10:00 AM');
    for (const row of [sports, concert]) expect(row.textContent).not.toMatch(/Events|Hall/);
    // Under its own heading, soonest first.
    const group = screen.getByRole('region', { name: 'Upcoming events' });
    expect(within(group).getAllByRole('button').map(b => b.textContent?.match(/Concert|Sports day/)?.[0]).filter(Boolean)).toEqual(['Concert', 'Sports day']);
    // A notice row keeps its kind's tile and “Announcement · <when>” line, and has no date tile.
    const meeting = screen.getByRole('button', { name: /Staff meeting/ });
    expect(meeting.textContent).toMatch(/Announcement · /);
    expect([...meeting.querySelectorAll<HTMLElement>('span[aria-hidden]')].some(s => s.style.height === '44px' && /^\d{1,2}$/.test(s.firstElementChild?.textContent ?? ''))).toBe(false);
  });

  it('shows no event outside the pinned 2 on the board with no filter — not in Latest either (BR-NB-138; AC-NB-134)', async () => {
    fake.fetchBoard.mockResolvedValue([ev('Sports day', { pinned: true, upcomingRank: 0 }), ev('Concert', { firstDay: '2026-12-20', lastDay: '2026-12-20' }), notice('Staff meeting')]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('Staff meeting')).toBeTruthy();
    expect(screen.getByText('Sports day')).toBeTruthy();
    expect(screen.queryByText('Concert')).toBeNull();
    expect(screen.queryByRole('button', { name: /See all/ })).toBeNull();
  });

  it('with 3 or more upcoming, ends Upcoming events with “See all 3 events”, which opens the Events view — named at the top, with its icon, focus on that line (AC-NB-147; design: Upcoming events)', async () => {
    fake.fetchBoard.mockResolvedValue([
      ev('Sports day', { pinned: true, upcomingRank: 0 }), ev('Concert', { pinned: true, upcomingRank: 1, firstDay: '2026-12-15', lastDay: '2026-12-15' }),
      ev('Fair', { firstDay: '2026-12-20', lastDay: '2026-12-20' }), notice('Staff meeting'),
    ]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    fireEvent.click(await screen.findByRole('button', { name: 'See all 3 events' }));
    expect(await screen.findByText('Fair')).toBeTruthy();
    expect(screen.queryByText('Staff meeting')).toBeNull();
    const line = viewLine();
    expect(line, 'a line naming the Events view, with Show all notices').not.toBeNull();
    expect(squash(line!.textContent)).toContain('Showing only Events');
    expect(line!.querySelector('svg[data-icon="star"]'), 'the Events icon').not.toBeNull();
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    await waitFor(() => expect(line!.contains(document.activeElement)).toBe(true));
  });

  it('under the Events view shows every upcoming and cancelled event, soonest first — the pinned 2 and further ones — and nothing else (AC-EV-17; AC-NB-134)', async () => {
    fake.fetchBoard.mockResolvedValue([
      ev('Sports day', { pinned: true, upcomingRank: 0 }), ev('Fair', { firstDay: '2026-12-20', lastDay: '2026-12-20' }),
      ev('Picnic', { status: 'CANCELLED', phase: 'CANCELLED', reason: 'Rain', firstDay: '2026-12-14', lastDay: '2026-12-14' }), notice('Staff meeting'),
    ]);
    show('/teachers/t-me/notices?category=EVENTS', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('Sports day')).toBeTruthy();
    expect(screen.getByText('Fair')).toBeTruthy();
    expect(screen.getByText('Picnic')).toBeTruthy();
    expect(screen.queryByText('Staff meeting')).toBeNull();
  });

  it('says “No upcoming events.” under the line naming the Events view when it finds nothing (AC-NB-58, 147)', async () => {
    fake.fetchBoard.mockResolvedValue([notice('Staff meeting')]);
    show('/teachers/t-me/notices?category=EVENTS', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('No upcoming events.')).toBeTruthy();
    expect(squash(viewLine()?.textContent ?? null)).toContain('Showing only Events');
  });

  it('with Upcoming events switched off, shows every event as a row in Latest, in the server’s order, with its date tile and countdown — no Upcoming events group and no See all (AC-NB-135)', async () => {
    fake.fetchBoard.mockResolvedValue([
      { ...notice('HR pinned'), pinned: true },
      ev('Picnic', { latest: true, status: 'CANCELLED', phase: 'CANCELLED', reason: 'Rain', firstDay: '2026-12-14', lastDay: '2026-12-14' }),
      ev('Fair', { latest: true, firstDay: '2026-12-20', lastDay: '2026-12-20' }), notice('Staff meeting'),
      ev('Concert', { latest: true, firstDay: '2026-12-03', lastDay: '2026-12-03', startMinute: 600 }), ev('Sports day', { latest: true }),
    ]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    const fair = await screen.findByRole('button', { name: /Fair/ });
    expect(screen.queryByRole('region', { name: 'Upcoming events' })).toBeNull();
    expect(screen.queryByRole('button', { name: /See all/ })).toBeNull();
    const latest = screen.getByRole('region', { name: 'Latest' });
    expect(within(latest).getAllByRole('button').map(b => b.textContent?.match(/Picnic|Fair|Staff meeting|Concert|Sports day/)?.[0]).filter(Boolean))
      .toEqual(['Picnic', 'Fair', 'Staff meeting', 'Concert', 'Sports day']);
    expect(tileIn(fair).reads).toBe('20 Dec');
    expect(fair.textContent).toContain('In 19 days');
    expect(tileIn(screen.getByRole('button', { name: /Picnic/ })).dayStruck).toBe(true);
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

  it('sends nothing when it is opened in someone else’s staff app — a manager on their page, or an admin’s View Staff App window', async () => {
    fake.fetchStaffEvent.mockResolvedValue(staffEvent({ version: 3 }));
    localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' }));
    try {
      show('/teachers/t-amy/notices/events/e1', <TeacherEventPage />, '/teachers/:id/notices/events/:eventId');
      await screen.findByText('Sports day');
      cleanup();
      window.name = 'kc-staff-app-t-amy';
      show('/teachers/t-amy/notices/events/e1', <TeacherEventPage />, '/teachers/:id/notices/events/:eventId');
      await screen.findByText('Sports day');
      await new Promise(r => setTimeout(r, 50));
      expect(fake.markEventSeen).not.toHaveBeenCalled();
    } finally {
      window.name = '';
      localStorage.removeItem('user');
    }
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

  it('shows a Cancelled band with the reason, the date struck out, and no countdown or Changed — even after a change of date (AC-EV-13)', async () => {
    fake.fetchStaffEvent.mockResolvedValueOnce(staffEvent({ status: 'CANCELLED', phase: 'CANCELLED', reason: 'Haze: new date to come', changedFrom: { firstDay: '2026-12-05', lastDay: '2026-12-05', startMinute: 540, endMinute: 720, place: 'Hall' } }));
    open();
    expect(await screen.findByText('Cancelled.')).toBeTruthy();
    expect(document.body.textContent).toContain('Cancelled. Haze: new date to come');
    expect([...document.querySelectorAll('del')].map(d => d.textContent)).toEqual(['Saturday 12 December 2026']);
    expect(screen.queryByText('Changed')).toBeNull();
    expect(screen.queryByText('In 11 days')).toBeNull();
    expect(document.body.textContent).not.toMatch(/Postponed|New date to come./);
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

describe('School events — the event row inside the board’s groups', () => {
  it('opens events through the board’s own handler, not the notice one', async () => {
    const { NoticeGroups } = await import('../../pages/staffNotices/NoticeParts.js');
    const onOpen = vi.fn();
    const onOpenEvent = vi.fn();
    render(<NoticeGroups items={[ev('Sports day', { pinned: true }), notice('Staff meeting')]} t={STAFF_THEME} onOpen={onOpen} onOpenEvent={onOpenEvent} onOpenPool={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Sports day/ }));
    fireEvent.click(screen.getByRole('button', { name: /Staff meeting/ }));
    expect(onOpenEvent).toHaveBeenCalledWith('Sports day');
    expect(onOpen).toHaveBeenCalledWith('Staff meeting');
    expect(within(document.body).getAllByRole('button')).toHaveLength(2);
  });
});
