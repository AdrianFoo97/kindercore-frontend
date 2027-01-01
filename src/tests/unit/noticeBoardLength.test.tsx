import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRef, type ReactNode } from 'react';
import { useScrollMemory } from '../../hooks/useScrollMemory.js';
import type { BoardItem, PastItem } from '../../api/staffNotices.js';
import type { NoticeCategoryTag } from '../../api/staffNoticeCategories.js';

// Staff app → Notices, the board 15 rows at a time and Past notices 10 (staff-noticeboard.md §15, BR-NB-63 to 69; AC-NB-60 to 67). The board and Past
// notices run for real inside a box that scrolls, as in the app; only the server calls (and the toast, screen width and
// permissions) are faked. jsdom draws nothing, so two things a browser does are played by hand: "the end of the list came
// into view" (the IntersectionObserver the list's sentinel watches — `reachEnd()`), and the scroll position (a number
// kept per element). Bells, the Notices tab and Home are plain links to the addresses the app's own links use.

const fake = vi.hoisted(() => ({
  poster: false,
  mobile: false,
  fetchBoard: vi.fn(), fetchUnread: vi.fn(), fetchPastNotices: vi.fn(), markNewsSeen: vi.fn(), fetchNoticeCategories: vi.fn(),
}));
vi.mock('../../api/staffNotices.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNotices.js')>()),
  fetchBoard: () => fake.fetchBoard(), fetchUnread: () => fake.fetchUnread(), fetchPastNotices: () => fake.fetchPastNotices(),
  markNewsSeen: (...a: unknown[]) => fake.markNewsSeen(...a), invalidateStaffNotices: async () => undefined,
}));
vi.mock('../../api/staffNoticeCategories.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNoticeCategories.js')>()), fetchNoticeCategories: () => fake.fetchNoticeCategories(),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => false, hasView: (v: string) => fake.poster && v === 'HR_NOTICES_POST', loading: false }),
}));
const { default: TeacherNoticesPage } = await import('../../pages/staffNotices/TeacherNoticesPage.js');
const { PastNoticesPage } = await import('../../pages/staffNotices/TeacherNoticeSubPages.js');
const { noticeBoardKey, noticeUnreadKey } = await import('../../api/staffNotices.js');
// Whole boards of 30 to 45 rows drawn per test, with waits of up to 5 s: vitest's 5 s default can't hold them under a busy
// machine (7 of this file's tests timed out together on 2026-12-30 while two type-checks and a backend run were going).
vi.setConfig({ testTimeout: 30_000 });

// ── What the browser does, played by hand ──────────────────────────────────────────────────────────────────────────────
/** Every IntersectionObserver the page made: what it watches, and whether it's still watching. */
const watchers: { cb: IntersectionObserverCallback; els: Element[]; live: boolean }[] = [];
class FakeIntersectionObserver {
  private w: (typeof watchers)[number];
  constructor(cb: IntersectionObserverCallback) { this.w = { cb, els: [], live: true }; watchers.push(this.w); }
  observe(el: Element) { this.w.els.push(el); }
  unobserve() {}
  disconnect() { this.w.live = false; }
  takeRecords() { return []; }
}
/** The sentinels still waiting at the end of a list on screen. */
const liveSentinels = () => watchers.filter(w => w.live && w.els.some(e => e.isConnected));
/** The staff member scrolls to the end of the rows shown: the sentinel there comes into view. */
function reachEnd() {
  const live = liveSentinels();
  expect(live, 'one sentinel at the end of the list').toHaveLength(1);
  act(() => { live[0].cb([{ isIntersecting: true, target: live[0].els[0] } as unknown as IntersectionObserverEntry], {} as IntersectionObserver); });
}
const scrolled = new WeakMap<Element, number>();
const savedScrollTop = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
const scrolledTo: Element[] = [];
const savedScrollTo = HTMLElement.prototype.scrollTo;
beforeAll(() => {
  // jsdom has no element scrollTo; a browser's moves the box (smoothly or not, it ends at `top`).
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, o?: ScrollToOptions | number) { if (typeof o === 'object' && typeof o.top === 'number') this.scrollTop = o.top; } as typeof HTMLElement.prototype.scrollTo;
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', { configurable: true, get() { return scrolled.get(this) ?? 0; }, set(v: number) { scrolled.set(this, v); } });
  Element.prototype.scrollIntoView = function (this: Element) { scrolledTo.push(this); };
});
afterAll(() => {
  vi.unstubAllGlobals();
  HTMLElement.prototype.scrollTo = savedScrollTo;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollTop;
  if (savedScrollTop) Object.defineProperty(Element.prototype, 'scrollTop', savedScrollTop);
});

// ── The school's rows ─────────────────────────────────────────────────────────────────────────────────────────────────
// The fixed kinds (ADR 0075).
const tag = (id: string, name: string): NoticeCategoryTag => ({ id, name, icon: 'faBullhorn', color: '#14b8a6' });
const GENERAL = tag('ANNOUNCEMENT', 'Announcement');
const NEWS = tag('NEW_STUDENTS', 'New students');
const POOL = tag('TEAM_POOL', 'Team pool');
const CATS: NoticeCategoryTag[] = [GENERAL, tag('EVENTS', 'Events'), tag('SCHOOL_VISITS', 'School visits'), NEWS, POOL];
/** A read notice titled "Row n" (Latest unless told otherwise). */
const row = (n: number, over: Partial<Extract<BoardItem, { type: 'NOTICE' }>> = {}): BoardItem => ({
  type: 'NOTICE', id: `l${n}`, title: `Row ${n}`, preview: '', at: '2026-12-01T02:00:00Z', editedAt: null, showUntil: null, effectiveFrom: null, pinned: false,
  asksConfirm: false, seen: true, confirmed: false, waiting: false, attachmentCount: 0, counts: null, category: GENERAL, ...over,
});
/** A school news post titled "Row n" — unread unless told otherwise. */
const newsRow = (n: number, seen = false): BoardItem => ({
  type: 'SCHOOL_NEWS', id: `news-${n}`, title: `Row ${n}`, body: '', at: '2026-12-01T02:00:00Z', pinned: false, waiting: false, seen, category: NEWS,
});
/** A Team pool row titled "Row n". */
const poolRow = (n: number): BoardItem => ({
  type: 'TEAM_POOL', id: `p${n}`, title: `Row ${n}`, body: 'See My Pay.', at: '2026-12-01T02:00:00Z', year: 2026, month: 10, quarter: '2026-Q4',
  category: POOL, pinned: false, waiting: false, seen: true,
});
/** An upcoming school event on `day`, one of the pinned next 2 when `rank` is given. */
const eventRow = (title: string, day: string, rank?: number): BoardItem => ({
  type: 'EVENT', id: `e-${title}`, title, at: '2026-11-25T02:00:00Z', pinned: rank !== undefined, ...(rank !== undefined ? { upcomingRank: rank } : {}),
  latest: false, waiting: false, seen: true, category: tag('EVENTS', 'Events'), status: 'CONFIRMED', phase: 'UPCOMING',
  firstDay: day, lastDay: day, startMinute: null, endMinute: null, place: null, changed: false, changedFrom: null, reason: null,
});
const THREE_EVENTS = [eventRow('Sports day', '2027-02-12', 0), eventRow('Concert', '2027-02-15', 1), eventRow('Fair', '2027-02-20')];
const rows = (n: number, from = 1) => Array.from({ length: n }, (_, i) => row(from + i));
/** The Latest rows drawn, top to bottom, by number. */
const drawn = () => screen.queryAllByText(/^Row \d+$/).map(el => Number(el.textContent!.slice(4)));
const upTo = (n: number, from = 1) => Array.from({ length: n - from + 1 }, (_, i) => from + i);
/** What the page's status regions say (the waiting banner, and the “New notices” region that's always there). */
const said = () => screen.getAllByRole('status').map(r => r.textContent).join(' | ');
/** The line naming a one-kind view (BR-NB-150): what holds its Show all notices and says "Showing only …" — or null. */
const viewLine = (): HTMLElement | null => {
  let el = screen.queryAllByRole('button', { name: 'Show all notices' })[0]?.parentElement ?? null;
  while (el && !el.textContent?.includes('Showing only')) el = el.parentElement;
  return el;
};

// ── The app around the page ───────────────────────────────────────────────────────────────────────────────────────────
/** Where the app is, and how it got there (PUSH a new entry, REPLACE the same one, POP Back). */
let at = { pathname: '', search: '', how: '' };
function Address() {
  const { pathname, search } = useLocation();
  at = { pathname, search, how: useNavigationType() };
  return null;
}
function NoticeStandIn() {
  const { noticeId } = useParams();
  const navigate = useNavigate();
  return <div>NOTICE {noticeId} <button type="button" onClick={() => navigate(-1)}>Back</button></div>;
}
function EventStandIn() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  return <div>EVENT {eventId} <button type="button" onClick={() => navigate(-1)}>Back</button></div>;
}
/** The browser's (or the phone's) own Back, wherever the app is. */
function BrowserBack() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(-1)}>Browser back</button>;
}
/** A phone's layout (the user, 2027-01-01): no box of its own scrolls — the page itself does, through <html>. */
function PageBox({ children }: { children: ReactNode }) {
  return <div data-testid="page">{children}</div>;
}
/** The layout's box that scrolls (pages scroll inside it, not the window). */
function PlainBox({ children }: { children: ReactNode }) {
  return <div data-testid="scroller" style={{ overflowY: 'auto', height: 600 }}>{children}</div>;
}
/** The same box with the app's own scroll memory, as the layout has it (useScrollMemory in ProtectedLayout, App.tsx). */
function MemoryBox({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useScrollMemory(box);
  return <div ref={box} data-testid="scroller" style={{ overflowY: 'auto', height: 600 }}>{children}</div>;
}
let scroller: HTMLElement;
/** The person scrolls the box to `top` (a browser fires a scroll event, which the scroll memory hears; jsdom doesn't by itself). */
const scrollBoxTo = (top: number) => { scroller.scrollTop = top; fireEvent.scroll(scroller); };
/** Long enough for any late restore to have pulled the page away, had it tried. */
const aMomentLater = () => act(() => new Promise(r => setTimeout(r, 200)));
/** `address`: where the app opens — or the history up to it (e.g. Home, then the board), last entry current. */
function show(address: string | string[], qc = new QueryClient({ defaultOptions: { queries: { retry: false } } }), { memory = false, page = false } = {}) {
  const Box = page ? PageBox : memory ? MemoryBox : PlainBox;
  const entries = Array.isArray(address) ? address : [address];
  const r = render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
        {/* The layout's box that scrolls (pages scroll inside it, not the window), with the tab bar and a bell. */}
        <Box>
          <Routes>
            <Route path="/teachers/:id/notices" element={<TeacherNoticesPage />} />
            <Route path="/teachers/:id/notices/past" element={<PastNoticesPage />} />
            <Route path="/teachers/:id/notices/drafts" element={<div>DRAFTS</div>} />
            <Route path="/teachers/:id/notices/:noticeId" element={<NoticeStandIn />} />
            <Route path="/teachers/:id/notices/events/:eventId" element={<EventStandIn />} />
            <Route path="/teachers/:id/home" element={<div>HOME</div>} />
          </Routes>
          <nav>
            <Link to="/teachers/t-me/home">Home tab</Link>
            <Link to="/teachers/t-me/notices">Notices tab</Link>
            <Link to="/teachers/t-me/notices?news=news-20">School news bell</Link>
            <BrowserBack />
          </nav>
          <Address />
        </Box>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  scroller = page ? document.documentElement : screen.getByTestId('scroller');
  return { ...r, qc };
}
const openBoard = (query = '') => show(`/teachers/t-me/notices${query}`);

beforeEach(() => {
  watchers.length = 0;
  // Signed in as the page's own teacher: posting and seen marks are theirs on their own Notices only (user, 2026-12-28).
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' }));
  scrolledTo.length = 0;
  fake.poster = false;
  fake.mobile = false;
  for (const f of [fake.fetchBoard, fake.fetchUnread, fake.fetchPastNotices, fake.markNewsSeen, fake.fetchNoticeCategories]) f.mockReset();
  fake.fetchUnread.mockResolvedValue({ unread: 0, waiting: 0 });
  fake.fetchNoticeCategories.mockResolvedValue({ categories: CATS });
  fake.fetchPastNotices.mockResolvedValue([]);
  fake.markNewsSeen.mockResolvedValue(undefined);
});

describe('Staff notices — the board shows 15 Latest rows at a time', () => {
  it('shows the 2 to confirm, the 1 pinned and the 15 newest Latest rows, then 30, then all 40 as they scroll — and loads nothing more (AC-NB-60)', async () => {
    fake.fetchBoard.mockResolvedValue([
      row(101, { title: 'Confirm A', waiting: true, asksConfirm: true }), row(102, { title: 'Confirm B', waiting: true, asksConfirm: true }),
      row(103, { title: 'Pinned A', pinned: true }), ...rows(40),
    ]);
    openBoard();
    expect(await screen.findByText('Row 1')).toBeTruthy();
    expect(screen.getByText('Confirm A')).toBeTruthy();
    expect(screen.getByText('Confirm B')).toBeTruthy();
    expect(screen.getByText('Pinned A')).toBeTruthy();
    expect(drawn()).toEqual(upTo(15));

    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    // The count is in the address, in place (no extra step for Back).
    expect(at.search).toBe('?shown=30');
    expect(at.how).toBe('REPLACE');

    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(40)));
    // Every row shown: nothing left to watch for, so further scrolling loads nothing.
    expect(liveSentinels()).toHaveLength(0);
    expect(screen.getByText('Confirm A')).toBeTruthy();
    expect(screen.getByText('Pinned A')).toBeTruthy();
  });

  it('shows all 4 to confirm and all 3 pinned, never cut short, plus 15 Latest rows (AC-NB-61)', async () => {
    fake.fetchBoard.mockResolvedValue([
      ...[1, 2, 3, 4].map(n => row(200 + n, { title: `Confirm ${n}`, waiting: true, asksConfirm: true })),
      ...[1, 2, 3].map(n => row(300 + n, { title: `Pinned ${n}`, pinned: true })),
      ...rows(20),
    ]);
    openBoard();
    await screen.findByText('Row 1');
    expect(screen.getAllByText(/^Confirm \d$/)).toHaveLength(4);
    expect(screen.getAllByText(/^Pinned \d$/)).toHaveLength(3);
    expect(drawn()).toEqual(upTo(15));
  });

  it('shows a board of 15 or fewer whole, with nothing waiting at its end', async () => {
    fake.fetchBoard.mockResolvedValue(rows(15));
    openBoard();
    await screen.findByText('Row 15');
    expect(drawn()).toEqual(upTo(15));
    expect(liveSentinels()).toHaveLength(0);
  });

  it('counts in a one-kind view: 15 of 20 New students, then the other 5; Show all notices starts the whole board again at 15, at the top — the banner there until then (AC-NB-62)', async () => {
    fake.fetchBoard.mockResolvedValue([
      row(900, { title: 'Medication policy', waiting: true, asksConfirm: true }),
      ...Array.from({ length: 20 }, (_, i) => newsRow(i + 1, true)),
      ...Array.from({ length: 5 }, (_, i) => poolRow(21 + i)),
    ]);
    openBoard('?category=NEW_STUDENTS');
    await screen.findByText('Row 1');
    expect(drawn()).toEqual(upTo(15));
    expect(said()).toContain('1 notice is waiting for your confirmation.');
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(20)));
    expect(at.search).toBe('?category=NEW_STUDENTS&shown=30');
    expect(liveSentinels()).toHaveLength(0);

    scroller.scrollTop = 800;
    fireEvent.click(screen.getByRole('button', { name: 'Show all notices' }));
    await waitFor(() => expect(screen.getByText('Medication policy')).toBeTruthy());
    // The whole board starts again: the count is dropped from the address, and the list is back at the top.
    expect(drawn()).toEqual(upTo(15));
    expect(at.search).toBe('');
    expect(scroller.scrollTop).toBe(0);
    expect(said()).not.toContain('waiting for your confirmation');
  });

  it('goes back one step with Show all notices after See all 3 events — the whole board again at 15, at the top though it was left part-way down, focus on the title — so Back then leaves Notices, never showing the whole board twice (AC-NB-57, 147; BR-NB-60, 65)', async () => {
    fake.fetchBoard.mockResolvedValue([...THREE_EVENTS, ...rows(40)]);
    // With the layout's scroll memory, which would otherwise put the board back where it was left (300).
    show(['/teachers/t-me/home', '/teachers/t-me/notices'], undefined, { memory: true });
    await screen.findByText('Row 1');
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    scrollBoxTo(300);

    fireEvent.click(screen.getByRole('button', { name: 'See all 3 events' }));
    await waitFor(() => expect(at.search).toBe('?category=EVENTS'));
    expect(at.how).toBe('PUSH');
    expect(await screen.findByText('Fair')).toBeTruthy();
    expect(drawn()).toEqual([]);
    // Focus goes to the line naming the view.
    const line = viewLine();
    expect(line, 'a line naming the Events view').not.toBeNull();
    expect(line!.textContent).toContain('Showing only Events');
    await waitFor(() => expect(line!.contains(document.activeElement)).toBe(true));

    scrollBoxTo(200);
    fireEvent.click(within(line!).getByRole('button', { name: 'Show all notices' }));
    await waitFor(() => expect(at.search).toBe(''));
    await waitFor(() => expect(drawn()).toEqual(upTo(15)));
    expect(scroller.scrollTop).toBe(0);
    await aMomentLater();
    expect(scroller.scrollTop, 'still at the top a moment later — not pulled back to where the board was left').toBe(0);
    expect(drawn()).toEqual(upTo(15));
    expect(viewLine()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Notices' }));

    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(await screen.findByText('HOME')).toBeTruthy();
    expect(at.pathname).toBe('/teachers/t-me/home');
  });

  it('stays on the same step with Show all notices in a view opened from Home’s School news card — Back then goes Home (AC-NB-57, 147)', async () => {
    fake.fetchBoard.mockResolvedValue([...Array.from({ length: 3 }, (_, i) => newsRow(i + 1, true)), row(50, { title: 'Staff meeting' })]);
    show(['/teachers/t-me/home', '/teachers/t-me/notices?category=NEW_STUDENTS']);
    await screen.findByText('Row 1');
    expect(screen.queryByText('Staff meeting')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show all notices' }));
    expect(await screen.findByText('Staff meeting')).toBeTruthy();
    expect(at.search).toBe('');
    expect(at.how).toBe('REPLACE');
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(await screen.findByText('HOME')).toBeTruthy();
  });

  it('keeps the way back after opening an event from the Events view and coming back — Show all notices still steps back to the board, so Back then goes Home (AC-NB-57; BR-NB-60)', async () => {
    fake.fetchBoard.mockResolvedValue([...THREE_EVENTS, ...rows(20)]);
    show(['/teachers/t-me/home', '/teachers/t-me/notices']);
    await screen.findByText('Row 1');
    fireEvent.click(screen.getByRole('button', { name: 'See all 3 events' }));
    fireEvent.click(await screen.findByRole('button', { name: /Fair/ }));
    expect(await screen.findByText('EVENT e-Fair')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByText('Fair');
    expect(at.search).toBe('?category=EVENTS');
    fireEvent.click(screen.getByRole('button', { name: 'Show all notices' }));
    await waitFor(() => expect(at.search).toBe(''));
    expect(await screen.findByText('Row 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(await screen.findByText('HOME')).toBeTruthy();
  });

  it('keeps every row already shown when a refresh brings new rows above them — none is pulled off the screen (BR-NB-64)', async () => {
    fake.fetchBoard.mockResolvedValue(rows(40));
    const { qc } = openBoard();
    await screen.findByText('Row 1');
    reachEnd();
    await waitFor(() => expect(drawn()).toContain(30));
    fake.fetchBoard.mockResolvedValue([row(51), row(52), row(53), ...rows(40)]);
    await act(() => qc.refetchQueries());
    await waitFor(() => expect(drawn()).toEqual([51, 52, 53, ...upTo(30)]));
    expect(at.search).toBe('?shown=33');
  });
});

describe('Staff notices — only the school news drawn is seen', () => {
  it('marks the 15 drawn of 25 unread posts seen, then the other 10 once they appear — never one twice (AC-NB-63)', async () => {
    const unread = Array.from({ length: 25 }, (_, i) => newsRow(i + 1));
    fake.fetchBoard.mockResolvedValue(unread);
    openBoard();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledTimes(1));
    expect(fake.markNewsSeen).toHaveBeenLastCalledWith(upTo(15).map(n => `news-${n}`));
    reachEnd();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledTimes(2));
    expect(fake.markNewsSeen).toHaveBeenLastCalledWith(upTo(25, 16).map(n => `news-${n}`));
    const sent = fake.markNewsSeen.mock.calls.flatMap(c => c[0] as string[]);
    expect(new Set(sent).size).toBe(25);
    expect(sent).toHaveLength(25);
  });

  it('leaves the 10 not yet drawn unread when they leave without scrolling, and marks them when they come back and scroll (AC-NB-63)', async () => {
    fake.fetchBoard.mockResolvedValue(Array.from({ length: 25 }, (_, i) => newsRow(i + 1)));
    const first = openBoard();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledTimes(1));
    expect(fake.markNewsSeen).toHaveBeenLastCalledWith(upTo(15).map(n => `news-${n}`));
    first.unmount();

    // Next visit: the server now has the first 15 seen.
    fake.fetchBoard.mockResolvedValue(Array.from({ length: 25 }, (_, i) => newsRow(i + 1, i < 15)));
    openBoard();
    await screen.findByText('Row 15');
    await act(() => new Promise(r => setTimeout(r, 50)));
    expect(fake.markNewsSeen).toHaveBeenCalledTimes(1);
    reachEnd();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledTimes(2));
    expect(fake.markNewsSeen).toHaveBeenLastCalledWith(upTo(25, 16).map(n => `news-${n}`));
  });

  it('doesn’t send again on this visit after the seen call failed — the next visit sends it again', async () => {
    fake.markNewsSeen.mockRejectedValue(new Error('Failed to fetch'));
    fake.fetchBoard.mockResolvedValue(Array.from({ length: 25 }, (_, i) => newsRow(i + 1)));
    const first = openBoard();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledTimes(1));
    reachEnd();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledTimes(2));
    // Only the newly drawn 10 — the failed 15 aren't retried on this visit (no request loop on a bad connection).
    expect(fake.markNewsSeen).toHaveBeenLastCalledWith(upTo(25, 16).map(n => `news-${n}`));
    await act(() => new Promise(r => setTimeout(r, 50)));
    expect(fake.markNewsSeen).toHaveBeenCalledTimes(2);
    first.unmount();

    fake.markNewsSeen.mockResolvedValue(undefined);
    openBoard();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledTimes(3));
    expect(fake.markNewsSeen).toHaveBeenLastCalledWith(upTo(15).map(n => `news-${n}`));
  });
});

describe('Staff notices — a School news bell shows its post', () => {
  /** 40 Latest rows; the 20th is an unread school news post, the rest read notices. */
  const board = () => [...rows(19), newsRow(20), ...rows(20, 21)];

  // Forty rows drawn twice over: give a loaded machine time (it raced before).
  it('opens the board showing 30 rows, scrolled to the 20th row’s post and highlighted, marks it seen and drops the post from the address (AC-NB-64)', async () => {
    fake.fetchBoard.mockResolvedValue(board());
    openBoard('?news=news-20');
    await waitFor(() => expect(drawn()).toEqual(upTo(30)), { timeout: 5_000 });
    const post = document.getElementById('news-news-20')!;
    await waitFor(() => expect(scrolledTo).toContain(post));
    expect(post.className).toBe('notice-flash');
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-20']));
    // The address change is a router transition, a moment after the scroll — wait for it rather than race it under load.
    await waitFor(() => expect(at.search).toBe('?shown=30'));
    expect(at.how).toBe('REPLACE');
  });

  it('does the same when the bell is tapped while the board is already open (AC-NB-64)', async () => {
    fake.fetchBoard.mockResolvedValue(board());
    openBoard();
    await screen.findByText('Row 1');
    expect(drawn()).toEqual(upTo(15));
    expect(fake.markNewsSeen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'School news bell' }));
    await waitFor(() => expect(drawn()).toEqual(upTo(30)), { timeout: 5_000 });
    const post = document.getElementById('news-news-20')!;
    await waitFor(() => expect(scrolledTo).toContain(post));
    expect(post.className).toBe('notice-flash');
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-20']));
    await waitFor(() => expect(at.search).toBe('?shown=30'));
  });

  it('shows one step when the post is among the first 15 — or already gone from the board', async () => {
    fake.fetchBoard.mockResolvedValue([newsRow(1), ...rows(39, 2)]);
    openBoard('?news=news-1');
    await waitFor(() => expect(scrolledTo).toContain(document.getElementById('news-news-1')));
    expect(drawn()).toEqual(upTo(15));
    // The address change is a router transition, a moment after the scroll — wait for it rather than race it.
    await waitFor(() => expect(at.search).toBe(''));
    expect(drawn()).toEqual(upTo(15));
  });
});

describe('Staff notices — Back keeps the place; entering afresh starts at the top', () => {
  it('goes back from the 27th row to the same 30 rows and the same place; tapping the Notices tab then starts again at 15, at the top (AC-NB-65)', async () => {
    fake.fetchBoard.mockResolvedValue(rows(40));
    // The place is the layout's scroll memory's (useScrollMemory), so it's here as in the app.
    show('/teachers/t-me/notices', undefined, { memory: true });
    await screen.findByText('Row 1');
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    scrollBoxTo(1234);
    fireEvent.click(screen.getByRole('button', { name: /Row 27/ }));
    expect(await screen.findByText(/NOTICE l27/)).toBeTruthy();
    expect(scroller.scrollTop, 'the notice opens at the top').toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    expect(at.how).toBe('POP');
    await waitFor(() => expect(scroller.scrollTop).toBe(1234));
    await aMomentLater();
    expect(scroller.scrollTop, 'still at Row 27 a moment later').toBe(1234);

    // The tab tapped while the board is open: the same page stays — it starts again by itself.
    fireEvent.click(screen.getByRole('link', { name: 'Notices tab' }));
    await waitFor(() => expect(drawn()).toEqual(upTo(15)));
    expect(at.search).toBe('');
    expect(scroller.scrollTop).toBe(0);
  });

  it('goes back to where the board was last left — after Back from a notice and scrolling on, Home then Back lands at the new place, not the one before the notice (BR-NB-68)', async () => {
    fake.fetchBoard.mockResolvedValue(rows(40));
    show('/teachers/t-me/notices', undefined, { memory: true });
    await screen.findByText('Row 1');
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    scrollBoxTo(800);
    fireEvent.click(screen.getByRole('button', { name: /Row 20/ }));
    await screen.findByText(/NOTICE l20/);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(scroller.scrollTop).toBe(800));

    scrollBoxTo(1600);
    fireEvent.click(screen.getByRole('link', { name: 'Home tab' }));
    await screen.findByText('HOME');
    expect(scroller.scrollTop, 'Home opens at the top').toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    await waitFor(() => expect(scroller.scrollTop).toBe(1600));
    await aMomentLater();
    expect(scroller.scrollTop, 'still where it was last left a moment later — never the 800 from before the notice').toBe(1600);
  });

  it('shows 15 rows when Notices is entered from Home after 30 were showing, and puts back no old place (AC-NB-65)', async () => {
    fake.fetchBoard.mockResolvedValue(rows(40));
    openBoard();
    await screen.findByText('Row 1');
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    scroller.scrollTop = 1234;
    fireEvent.click(screen.getByRole('button', { name: /Row 27/ }));
    await screen.findByText(/NOTICE l27/);
    fireEvent.click(screen.getByRole('link', { name: 'Home tab' }));
    await screen.findByText('HOME');
    scroller.scrollTop = 0;
    fireEvent.click(screen.getByRole('link', { name: 'Notices tab' }));
    await waitFor(() => expect(drawn()).toEqual(upTo(15)));
    await act(() => new Promise(r => setTimeout(r, 50)));
    expect(scroller.scrollTop).toBe(0);
  });
});

describe('Staff notices — Drafts and Past notices without scrolling the whole board', () => {
  it('puts Drafts (3) and Past notices at the top of the list with 40 rows — above the first row — and they open their pages (AC-NB-66)', async () => {
    fake.poster = true;
    fake.fetchUnread.mockResolvedValue({ unread: 0, waiting: 0, drafts: 3 });
    fake.fetchBoard.mockResolvedValue(rows(40));
    openBoard();
    const drafts = await screen.findByRole('button', { name: 'Drafts (3)' });
    const past = screen.getByRole('button', { name: 'Past notices' });
    const firstRow = screen.getByText('Row 1');
    expect(drawn()).toEqual(upTo(15));
    for (const link of [drafts, past]) expect(link.compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(past);
    expect(await screen.findByText('Past notices', { selector: 'h1' })).toBeTruthy();
  });

  it('opens Drafts from its link, and shows no Drafts link to someone who doesn’t post notices (AC-NB-66)', async () => {
    fake.poster = true;
    fake.fetchUnread.mockResolvedValue({ unread: 0, waiting: 0, drafts: 2 });
    fake.fetchBoard.mockResolvedValue(rows(40));
    const first = openBoard();
    fireEvent.click(await screen.findByRole('button', { name: 'Drafts (2)' }));
    expect(await screen.findByText('DRAFTS')).toBeTruthy();
    first.unmount();

    fake.poster = false;
    openBoard();
    await screen.findByText('Row 1');
    expect(screen.getByRole('button', { name: 'Past notices' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Drafts/ })).toBeNull();
  });

  it('puts the links on the first group’s heading line — beside “To confirm”, not down in Latest — as 44 px taps on a phone, 28 px wider', async () => {
    fake.poster = true;
    fake.mobile = true;
    fake.fetchUnread.mockResolvedValue({ unread: 0, waiting: 0, drafts: 1 });
    fake.fetchBoard.mockResolvedValue([row(900, { title: 'Medication policy', waiting: true, asksConfirm: true }), ...rows(20)]);
    const phone = openBoard();
    const toConfirm = await screen.findByRole('region', { name: 'Action required' });
    const headingLine = within(toConfirm).getByRole('heading', { level: 2, name: 'Action required, 1 notice to confirm' }).parentElement!;
    const links = [within(headingLine).getByRole('button', { name: 'Drafts (1)' }), within(headingLine).getByRole('button', { name: 'Past notices' })];
    expect(within(screen.getByRole('region', { name: 'Latest' })).queryByRole('button', { name: 'Past notices' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Past notices' })).toHaveLength(1);
    for (const link of links) expect(link.style.minHeight).toBe('44px');
    phone.unmount();

    fake.mobile = false;
    openBoard();
    expect((await screen.findByRole('button', { name: 'Past notices' })).style.minHeight).toBe('28px');
  });

  it('keeps Past notices reachable above an empty board', async () => {
    fake.fetchBoard.mockResolvedValue([]);
    openBoard();
    const empty = await screen.findByText('No notices yet.');
    const past = screen.getByRole('button', { name: 'Past notices' });
    expect(past.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('Staff notices — when the board can’t refresh', () => {
  it('keeps the rows already here after a failed refresh, with “Couldn’t refresh notices.” and a Retry that asks again', async () => {
    fake.fetchBoard.mockResolvedValue(rows(20));
    const { qc } = openBoard();
    await screen.findByText('Row 1');
    fake.fetchBoard.mockRejectedValue(new Error('Failed to fetch'));
    await act(() => qc.refetchQueries());
    expect(await screen.findByText(/Couldn’t refresh notices\./)).toBeTruthy();
    expect(drawn()).toEqual(upTo(15));
    expect(screen.queryByText('Couldn’t load notices.')).toBeNull();

    fake.fetchBoard.mockResolvedValue(rows(20));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText(/Couldn’t refresh notices\./)).toBeNull());
    expect(drawn()).toEqual(upTo(15));
  });

  it('shows the “Couldn’t load notices.” card with Retry when nothing loaded — no links, nothing waiting at the end', async () => {
    fake.fetchBoard.mockRejectedValue(new Error('Failed to fetch'));
    openBoard();
    expect(await screen.findByText('Couldn’t load notices.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Past notices' })).toBeNull();
    expect(liveSentinels()).toHaveLength(0);
  });
});

describe('Staff notices — Past notices 10 at a time', () => {
  const past = (n: number): PastItem[] => Array.from({ length: n }, (_, i) => ({
    type: 'NOTICE', id: `l${i + 1}`, title: `Row ${i + 1}`, preview: '', at: '2026-11-01T02:00:00Z', showUntil: '2026-11-20', endedOn: '2026-11-20',
    asksConfirm: false, seen: true, confirmed: false, attachmentCount: 0, category: GENERAL,
  }));

  it('shows 10 of 25 at first, 10 more each time the end is reached, up to 25 — then nothing more (AC-NB-67)', async () => {
    fake.fetchPastNotices.mockResolvedValue(past(25));
    show('/teachers/t-me/notices/past');
    await screen.findByText('Row 1');
    expect(drawn()).toEqual(upTo(10));
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(20)));
    expect(at.search).toBe('?shown=20');
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(25)));
    expect(liveSentinels()).toHaveLength(0);
  });

  it('goes back from a past notice to the same rows and place (BR-NB-68, 69)', async () => {
    fake.fetchPastNotices.mockResolvedValue(past(60));
    // The place is the layout's scroll memory's (useScrollMemory), so it's here as in the app.
    show('/teachers/t-me/notices/past', undefined, { memory: true });
    await screen.findByText('Row 1');
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(20)));
    reachEnd();
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    scrollBoxTo(900);
    fireEvent.click(screen.getByRole('button', { name: /Row 22/ }));
    await screen.findByText(/NOTICE l22/);
    expect(scroller.scrollTop, 'the notice opens at the top').toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    await waitFor(() => expect(scroller.scrollTop).toBe(900));
    await aMomentLater();
    expect(scroller.scrollTop, 'still at Row 22 a moment later').toBe(900);
  });

  it('puts nothing to load more under the “Couldn’t load past notices.” card on a first load — and on a failed refresh keeps the rows, with “Couldn’t refresh past notices.” and Retry under them', async () => {
    fake.fetchPastNotices.mockRejectedValue(new Error('Failed to fetch'));
    const first = show('/teachers/t-me/notices/past');
    expect(await screen.findByText('Couldn’t load past notices.')).toBeTruthy();
    expect(liveSentinels()).toHaveLength(0);
    first.unmount();

    // Rows loaded, then a refresh fails: the rows stay, with one quiet line and Retry under them — never the card
    // (UI-CONVENTIONS §5; staff-noticeboard.md §15).
    fake.fetchPastNotices.mockResolvedValue(past(60));
    const { qc } = show('/teachers/t-me/notices/past');
    await screen.findByText('Row 1');
    fake.fetchPastNotices.mockRejectedValue(new Error('Failed to fetch'));
    await act(() => qc.refetchQueries());
    const line = await screen.findByText(/^Couldn’t refresh past notices\./);
    expect(screen.getByText('Row 1')).toBeTruthy();
    expect(screen.queryByText('Couldn’t load past notices.')).toBeNull();
    fake.fetchPastNotices.mockResolvedValue(past(60));
    fireEvent.click(within(line.closest('[role="status"]') as HTMLElement).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText(/^Couldn’t refresh past notices/)).toBeNull());
    expect(screen.getByText('Row 1')).toBeTruthy();
  });
});

describe('Staff notices — the “New notices” prompt while the board is open', () => {
  // The board doesn't reload by itself while open (that would clear the school-news dots and move rows): when the badge's
  // count, checked every minute, goes up, a “New notices” prompt offers the new rows (UI-CONVENTIONS §5). The minute's check
  // and the board's own reloads are played by hand, a few ms apart so each has its own time.
  const tick = () => new Promise(r => setTimeout(r, 5));
  /** The badge's next check answers `unread`. */
  async function check(qc: QueryClient, unread: number) {
    await tick();
    fake.fetchUnread.mockResolvedValue({ unread, waiting: 0 });
    // React Query hands the answer to the page on its next tick — let it land before looking.
    await act(async () => { await qc.refetchQueries({ queryKey: noticeUnreadKey }); await tick(); });
  }
  /** The board reloads on its own (coming back to the app, the Notices tab tapped again). */
  async function boardReloads(qc: QueryClient) {
    await tick();
    await act(async () => { await qc.refetchQueries({ queryKey: noticeBoardKey }); await tick(); });
  }
  const prompt = () => screen.queryByRole('button', { name: 'Show new notices' });
  /** Opens the board with `unread` on the badge, and waits for the first check to land. */
  async function openWith(unread: number, query = '') {
    fake.fetchUnread.mockResolvedValue({ unread, waiting: 0 });
    const { qc } = openBoard(query);
    await screen.findByText('Row 1');
    await waitFor(() => expect(qc.getQueryState(noticeUnreadKey)?.status).toBe('success'));
    return qc;
  }

  it('offers “New notices” when the unread count goes up between two checks — not on the first check, not when it goes down — and says so to screen readers', async () => {
    fake.fetchBoard.mockResolvedValue(rows(5));
    const qc = await openWith(2);
    expect(prompt()).toBeNull();
    expect(said()).not.toContain('New notices are available.');
    await check(qc, 1);
    expect(prompt()).toBeNull();
    await check(qc, 3);
    expect(prompt()?.textContent).toContain('New notices');
    expect(said()).toContain('New notices are available.');
  });

  it('offers nothing when the board has already reloaded since the last check — coming back to the app reloads both, and the rows already hold what’s new', async () => {
    fake.fetchBoard.mockResolvedValue(rows(5));
    const qc = await openWith(2);
    await boardReloads(qc);
    await check(qc, 3);
    expect(prompt()).toBeNull();
    expect(said()).not.toContain('New notices are available.');
  });

  it('after coming back with nothing new, still offers the next rise — the last check is always the one compared with', async () => {
    fake.fetchBoard.mockResolvedValue(rows(5));
    const qc = await openWith(2);
    await boardReloads(qc);
    await check(qc, 2);
    await check(qc, 3);
    expect(prompt()).not.toBeNull();
  });

  it('takes the prompt away whenever the board reloads by itself — what’s new is then on screen', async () => {
    fake.fetchBoard.mockResolvedValue(rows(5));
    const qc = await openWith(2);
    await check(qc, 3);
    expect(prompt()).not.toBeNull();
    await boardReloads(qc);
    await waitFor(() => expect(prompt()).toBeNull());
    expect(said()).not.toContain('New notices are available.');
  });

  it('tapped: goes to the top, shows the new rows and 15 in all (from 30 shown), keeps the category, and puts focus on the first row — not on Past notices', async () => {
    fake.fetchBoard.mockResolvedValue(rows(40));
    const qc = await openWith(2, '?category=ANNOUNCEMENT&shown=30');
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    scroller.scrollTop = 900;
    await check(qc, 5);
    fake.fetchBoard.mockResolvedValue([row(41), row(42), row(43), ...rows(40)]);
    fireEvent.click(prompt()!);
    expect(prompt()).toBeNull();
    expect(scroller.scrollTop).toBe(0);
    await waitFor(() => expect(drawn()).toEqual([41, 42, 43, ...upTo(12)]));
    expect(at.search).toBe('?category=ANNOUNCEMENT');
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Row 41'));
    expect(document.activeElement?.textContent).not.toContain('Past notices');
  });

  it('on a phone, where the page itself scrolls, tapping “New notices” takes the page back to the top', async () => {
    fake.fetchBoard.mockResolvedValue(rows(40));
    fake.fetchUnread.mockResolvedValue({ unread: 2, waiting: 0 });
    const { qc } = show('/teachers/t-me/notices?shown=30', undefined, { page: true });
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    await waitFor(() => expect(qc.getQueryState(noticeUnreadKey)?.status).toBe('success'));
    // Scrolled 900 down the page itself — no box inside the layout scrolls.
    scroller.scrollTop = 900;
    try {
      await check(qc, 5);
      fireEvent.click(prompt()!);
      expect(scroller.scrollTop).toBe(0);
    } finally {
      scroller.scrollTop = 0;
    }
  });

  it('when the reload it asks for fails, changes nothing — and a later reload doesn’t start the board again unasked', async () => {
    fake.fetchBoard.mockResolvedValue(rows(40));
    const qc = await openWith(2, '?shown=30');
    await waitFor(() => expect(drawn()).toEqual(upTo(30)));
    await check(qc, 3);
    fake.fetchBoard.mockRejectedValue(new Error('offline'));
    fireEvent.click(prompt()!);
    expect(await screen.findByText(/Couldn’t refresh notices\./)).toBeTruthy();
    expect(drawn()).toEqual(upTo(30));
    expect(at.search).toBe('?shown=30');

    const focused = document.activeElement;
    fake.fetchBoard.mockResolvedValue(rows(40));
    await boardReloads(qc);
    await waitFor(() => expect(screen.queryByText(/Couldn’t refresh notices\./)).toBeNull());
    expect(drawn()).toEqual(upTo(30));
    expect(at.search).toBe('?shown=30');
    expect(document.activeElement).toBe(focused);
  });
});
