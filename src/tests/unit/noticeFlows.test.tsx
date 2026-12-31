import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { BoardItem, Notice } from '../../api/staffNotices.js';
import type { NoticeCategoryTag } from '../../api/staffNoticeCategories.js';
import { categoryTone } from '../../components/common/categoryTone.js';

// Staff noticeboard — the key flows on the screens (requirement staff-noticeboard.md). The pages run for real; only the
// server calls (and the toast, screen width and permissions) are faked — there's no server in frontend tests:
//  - the form posting a draft: save the edit (PATCH), read the notice back for its new version, then post that version;
//  - two people editing at once: the 409 banner says who changed it and when, keeps what was typed, "Save anyway" / "Use
//    their version";
//  - a withdrawn notice's ⋯ menu has no Edit or Pin (BR-NB-21);
//  - "I've read this" sends the version on screen; opening a notice marks it seen;
//  - the board marks the school news it shows as seen, after drawing it, and keeps its dots for this visit (BR-NB-39);
//  - every notice is an Announcement (no category on the form); the board has no kind picker, and a one-kind view (from a
//    link) names its kind, with Show all notices back to the whole board (ADR 0075; §24).

const fake = vi.hoisted(() => ({
  log: [] as string[],
  poster: false,
  mobile: false,
  modules: [] as string[],
  showToast: vi.fn(),
  fetchNotice: vi.fn<(id: string) => Promise<Notice>>(),
  editNotice: vi.fn(),
  postDraft: vi.fn(),
  createNotice: vi.fn(),
  confirmNotice: vi.fn(),
  markNoticeSeen: vi.fn(),
  fetchBoard: vi.fn<() => Promise<BoardItem[]>>(),
  fetchUnread: vi.fn(),
  markNewsSeen: vi.fn(),
  fetchReadList: vi.fn(),
  fetchNoticeCategories: vi.fn<() => Promise<{ categories: NoticeCategoryTag[] }>>(),
  /** The school settings the form reads (show days, branches) fail to load. */
  settingsFail: false,
}));
vi.mock('../../api/staffNotices.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNotices.js')>()),
  fetchNotice: (id: string) => fake.fetchNotice(id),
  editNotice: (...a: unknown[]) => fake.editNotice(...a),
  postDraft: (...a: unknown[]) => fake.postDraft(...a),
  createNotice: (...a: unknown[]) => fake.createNotice(...a),
  confirmNotice: (...a: unknown[]) => fake.confirmNotice(...a),
  markNoticeSeen: (...a: unknown[]) => fake.markNoticeSeen(...a),
  fetchBoard: () => fake.fetchBoard(),
  fetchUnread: () => fake.fetchUnread(),
  markNewsSeen: (...a: unknown[]) => fake.markNewsSeen(...a),
  fetchReadList: (...a: unknown[]) => fake.fetchReadList(...a),
  fetchAudienceCount: async () => ({ count: 12 }),
  invalidateStaffNotices: async () => undefined,
}));
vi.mock('../../api/staffNoticeCategories.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNoticeCategories.js')>()),
  fetchNoticeCategories: () => fake.fetchNoticeCategories(),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => { if (fake.settingsFail) throw new Error('offline'); return {}; } }));
vi.mock('../../api/salary.js', async orig => ({ ...(await orig<typeof import('../../api/salary.js')>()), fetchDepartments: async () => [] }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: fake.showToast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: (m: string) => fake.modules.includes(m), hasView: (v: string) => fake.poster && v === 'HR_NOTICES_POST', loading: false }),
}));
// jsdom has no scrollIntoView (every browser does); the form brings its banner into view with it.
const scrolledTo: Element[] = [];
Element.prototype.scrollIntoView = function (this: Element) { scrolledTo.push(this); };
const { default: NoticeFormPage } = await import('../../pages/staffNotices/NoticeFormPage.js');
const { default: NoticeDetailPage } = await import('../../pages/staffNotices/NoticeDetailPage.js');
const { default: TeacherNoticesPage } = await import('../../pages/staffNotices/TeacherNoticesPage.js');
const { NoticeMenu } = await import('../../pages/staffNotices/NoticeMenu.js');
const { default: NoticeReadList } = await import('../../pages/staffNotices/NoticeReadList.js');
const { STAFF_THEME } = await import('../../pages/staffNotices/NoticeParts.js');
const { defaultShowUntil } = await import('../../pages/staffNotices/noticeDisplay.js');

const EVERYONE = { everyone: true, branchIds: [], departmentIds: [] };
/** The fixed kinds as the server sends them with every switch on, in the filter's order (ADR 0075). */
const CATS: NoticeCategoryTag[] = [
  { id: 'ANNOUNCEMENT', name: 'Announcement', icon: 'faBullhorn', color: '#14b8a6' },
  { id: 'EVENTS', name: 'Events', icon: 'faStar', color: '#ec4899' },
  { id: 'SCHOOL_VISITS', name: 'School visits', icon: 'faDoorOpen', color: '#3b82f6' },
  { id: 'NEW_STUDENTS', name: 'New students', icon: 'faChildren', color: '#84cc16' },
  { id: 'TEAM_POOL', name: 'Team pool', icon: 'faSackDollar', color: '#f59e0b' },
];
const tagOf = (id: string) => CATS.find(x => x.id === id)!;
const notice = (over: Partial<Notice> = {}): Notice => ({
  id: 'n1', status: 'POSTED', title: 'Concert rehearsal', body: 'In the hall at 3 PM.', attachments: [], postedByName: 'Pat Principal',
  postedAt: '2026-12-01T02:00:00Z', editedAt: null, showUntil: null, effectiveFrom: null, current: true, endedOn: null, pinned: false, asksConfirm: false, seenAt: null,
  confirmedAt: null, version: 2, canConfirm: false, counts: { total: 12, seen: 0, confirmed: 0 }, pinnedFlag: false, audience: EVERYONE,
  updatedAt: '2026-12-01T02:00:00Z', updatedByName: 'Pat Principal', withdrawnAt: null, lastRemindedAt: null, canRemind: false, category: tagOf('ANNOUNCEMENT'), ...over,
});

/** Any other page: where the app went. */
function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function show(address: string, page: React.ReactNode, path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { client, ...render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path={path} element={page} />
          <Route path="/teachers/:id/notices" element={<div>BOARD</div>} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  ) };
}
const openForm = () => show('/teachers/t-me/notices/n1/edit', <NoticeFormPage />, '/teachers/:id/notices/:noticeId/edit');

beforeEach(() => {
  fake.log = [];
  // Signed in as the page's own teacher: posting and seen marks are theirs on their own Notices only (user, 2026-12-28).
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' }));
  fake.poster = false;
  fake.mobile = false;
  fake.modules = [];
  fake.settingsFail = false;
  scrolledTo.length = 0;
  for (const f of [fake.showToast, fake.fetchNotice, fake.editNotice, fake.postDraft, fake.createNotice, fake.confirmNotice, fake.markNoticeSeen, fake.fetchBoard, fake.fetchUnread, fake.markNewsSeen, fake.fetchReadList, fake.fetchNoticeCategories]) f.mockReset();
  fake.fetchNoticeCategories.mockResolvedValue({ categories: CATS });
  fake.markNoticeSeen.mockResolvedValue(undefined);
  fake.fetchUnread.mockResolvedValue({ unread: 0, waiting: 0 });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Staff notices — posting a draft from the form', () => {
  it('saves the edit, reads the notice back for its new version, then posts that version — in that order', async () => {
    let version = 3;
    fake.fetchNotice.mockImplementation(async () => { fake.log.push(`read v${version}`); return notice({ status: 'DRAFT', version, postedAt: null }); });
    fake.editNotice.mockImplementation(async (_id: string, _f: unknown, o: { version: number }) => { fake.log.push(`edit from v${o.version}`); version += 1; });
    fake.postDraft.mockImplementation(async (id: string, v: number) => { fake.log.push(`post ${id} v${v}`); });
    openForm();
    const post = await screen.findByRole('button', { name: 'Post' });
    fake.log = [];
    fireEvent.click(post);
    expect(await screen.findByText('BOARD')).toBeTruthy();
    expect(fake.log).toEqual(['edit from v3', 'read v4', 'post n1 v4']);
    expect(fake.editNotice).toHaveBeenCalledWith('n1', expect.objectContaining({ title: 'Concert rehearsal', audience: EVERYONE }),
      { version: 3, keepAttachmentIds: [], reconfirm: false }, [], undefined);
    expect(fake.showToast).toHaveBeenCalledWith('Notice posted');
  });

  it('after a refused post, the next try saves from the new version — never the one the form opened with', async () => {
    let version = 3;
    fake.fetchNotice.mockImplementation(async () => notice({ status: 'DRAFT', version, postedAt: null }));
    fake.editNotice.mockImplementation(async (_id: string, _f: unknown, o: { version: number }) => { fake.log.push(`edit from v${o.version}`); version += 1; });
    fake.postDraft.mockRejectedValueOnce(new ApiError('No staff match this audience.', 400)).mockImplementation(async (_id: string, v: number) => { fake.log.push(`post v${v}`); });
    openForm();
    fireEvent.click(await screen.findByRole('button', { name: 'Post' }));
    expect(await screen.findByText('No staff match this audience.')).toBeTruthy();
    expect(screen.queryByText('BOARD')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByText('BOARD')).toBeTruthy();
    expect(fake.log).toEqual(['edit from v3', 'edit from v4', 'post v5']);
  });
});

describe('Staff notices — two people editing at once', () => {
  const theirs = notice({ version: 3, title: 'Concert rehearsal moved', body: 'In the hall at 4 PM.', updatedByName: 'Hana HR' });
  const clash = () => new ApiError('Someone else changed this notice.', 409, undefined, { notice: theirs, updatedByName: 'Hana HR', updatedAt: '2026-12-02T02:32:00Z' } as unknown as Record<string, unknown>);

  it('says who changed it and when and what they changed, keeps what was typed, and “Save anyway” saves against their version', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T03:00:00Z'));
    fake.fetchNotice.mockResolvedValue(notice());
    fake.editNotice.mockRejectedValueOnce(clash()).mockResolvedValue(undefined);
    openForm();
    const title = await screen.findByLabelText('Title');
    fireEvent.change(title, { target: { value: 'My new title' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    const banner = await screen.findByRole('alert');
    expect(banner.textContent).toContain('Hana HR changed this notice on 2 Dec, 10:32 AM.');
    expect(banner.textContent).toContain('They changed the title and the text.');
    expect(banner.textContent).toContain('Your changes aren’t saved yet.');
    expect(scrolledTo).toContain(banner); // pressed at the bottom of a long form, the banner is brought into view
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('My new title');
    expect(screen.queryByText('BOARD')).toBeNull();

    fireEvent.click(within(banner).getByRole('button', { name: 'Show their version' }));
    expect(within(banner).getByText('Concert rehearsal moved')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(await screen.findByText('BOARD')).toBeTruthy();
    expect(fake.editNotice).toHaveBeenCalledTimes(2);
    expect(fake.editNotice.mock.calls[0][2]).toMatchObject({ version: 2 });
    expect(fake.editNotice.mock.calls[1][1]).toMatchObject({ title: 'My new title' });
    expect(fake.editNotice.mock.calls[1][2]).toMatchObject({ version: 3 });
  });

  it('“Use their version” puts their words in the form and takes the banner away', async () => {
    fake.fetchNotice.mockResolvedValue(notice());
    fake.editNotice.mockRejectedValueOnce(clash());
    openForm();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'My new title' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Use their version' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Concert rehearsal moved');
    expect((screen.getByLabelText('Text') as HTMLTextAreaElement).value).toBe('In the hall at 4 PM.');
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });
});

describe('Staff notices — the ⋯ menu', () => {
  const menuOf = (n: Notice) => {
    const r = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><NoticeMenu n={n} base="/teachers/t-me/notices" onGone={() => {}} /></MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem').map(i => i.textContent);
    r.unmount();
    return items;
  };

  it('offers Edit, Pin, History, Withdraw and Delete on a posted notice — and only History and Delete once it’s withdrawn', () => {
    expect(menuOf(notice())).toEqual(['Edit', 'Pin to top', 'History', 'Withdraw…', 'Delete…']);
    expect(menuOf(notice({ pinnedFlag: true }))).toEqual(['Edit', 'Unpin', 'History', 'Withdraw…', 'Delete…']);
    expect(menuOf(notice({ status: 'WITHDRAWN', withdrawnAt: '2026-12-01T05:00:00Z' }))).toEqual(['History', 'Delete…']);
    expect(menuOf(notice({ status: 'DRAFT' }))).toEqual(['Edit', 'Pin to top', 'History', 'Delete…']);
  });

  it('Delete… says how many staff confirmed and that the record goes for good — a draft just goes (AC-NB-22)', () => {
    const deleteDialogOf = (n: Notice) => {
      const r = render(
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter><NoticeMenu n={n} base="/teachers/t-me/notices" onGone={() => {}} /></MemoryRouter>
        </QueryClientProvider>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Delete…' }));
      const text = screen.getByRole('dialog').textContent;
      r.unmount();
      return text;
    };
    expect(deleteDialogOf(notice({ asksConfirm: true, counts: { total: 12, seen: 10, confirmed: 9 } })))
      .toContain('9 staff confirmed reading this. Deleting it removes that record for good. To keep it, withdraw instead.');
    expect(deleteDialogOf(notice({ asksConfirm: true, counts: { total: 12, seen: 10, confirmed: 1 } }))).toContain('1 staff member confirmed reading this.');
    expect(deleteDialogOf(notice())).toContain('It’s removed for good, with its files and read list.');
    expect(deleteDialogOf(notice({ status: 'DRAFT' }))).toContain('This draft is removed for good.');
  });
});

describe('Staff notices — the posting form', () => {
  it('reminds the poster to leave out personal details, and that photos of children need parents’ consent (AC-NB-25)', async () => {
    show('/teachers/t-me/notices/new', <NoticeFormPage />, '/teachers/:id/notices/new');
    await screen.findByRole('button', { name: 'Post' });
    const text = document.body.textContent ?? '';
    expect(text).toContain('Leave out children’s personal details and staff pay, health or discipline.');
    expect(text).toContain('Photos showing children only with parents’ consent for staff use.');
  });
});

describe('Staff notices — the read list', () => {
  it('puts Remind under the count, for everyone not yet confirmed (Not yet and Seen), whichever pane is open', async () => {
    const person = (id: string, state: 'NOT_YET' | 'SEEN' | 'CONFIRMED') => ({ id, name: id, positionName: null, branchIds: [], state, seenAt: null, confirmedAt: null });
    fake.fetchReadList.mockResolvedValue({
      asksConfirm: true, lastRemindedAt: null, canRemind: true, total: 4, seen: 2, confirmed: 1,
      people: [person('Anna', 'NOT_YET'), person('Ben', 'NOT_YET'), person('Sam', 'SEEN'), person('Bo', 'CONFIRMED')],
    });
    render(<QueryClientProvider client={new QueryClient()}><NoticeReadList noticeId="n1" title="Safety policy" t={STAFF_THEME} /></QueryClientProvider>);
    const remind = await screen.findByRole('button', { name: 'Remind 3 staff' });
    const panes = screen.getByRole('tablist', { name: 'Who has read it' });
    // Under the count, above the panes.
    expect(screen.getByText('1 of 4 confirmed').compareDocumentPosition(remind) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(remind.compareDocumentPosition(panes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(panes).getByRole('tab', { name: /Confirmed/ }));
    expect(await screen.findByText('Bo')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remind 3 staff' })).toBeTruthy();
  });
});

describe('Staff notices — Retry after a failed load (useFailedLoad)', () => {
  it('keeps “Couldn’t load the read list.” on Retry, its button saying “Trying again…” and off — no spinner — until the list comes', async () => {
    let release: (list: unknown) => void = () => {};
    fake.fetchReadList.mockRejectedValueOnce(new Error('offline'));
    fake.fetchReadList.mockImplementationOnce(() => new Promise(res => { release = res; }));
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><NoticeReadList noticeId="n1" title="Safety policy" t={STAFF_THEME} /></QueryClientProvider>);
    expect(await screen.findByText('Couldn’t load the read list.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const busy = await screen.findByRole('button', { name: 'Trying again…' }, { timeout: 5000 });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    await act(() => new Promise(res => setTimeout(res, 300))); // past the spinner's delay
    expect(screen.getByText('Couldn’t load the read list.')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();

    await act(async () => release({ asksConfirm: true, lastRemindedAt: null, canRemind: false, total: 4, seen: 2, confirmed: 1, people: [] }));
    expect(await screen.findByText('1 of 4 confirmed', {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText('Couldn’t load the read list.')).toBeNull();
  }, 15_000);
});

describe('Staff notices — a refresh that fails keeps what is on screen (UI-CONVENTIONS §5; staff-noticeboard.md §15)', () => {
  const person = (id: string, state: 'NOT_YET' | 'SEEN' | 'CONFIRMED') => ({ id, name: id, positionName: null, branchIds: [], state, seenAt: null, confirmedAt: null });
  const LIST = { asksConfirm: true, lastRemindedAt: null, canRemind: false, total: 2, seen: 1, confirmed: 1, people: [person('Anna', 'NOT_YET'), person('Bo', 'CONFIRMED')] };

  it('keeps the read list when reading it again fails, with “Couldn’t refresh …” and Retry under it — never the failed card', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    fake.fetchReadList.mockResolvedValueOnce(LIST);
    render(<QueryClientProvider client={client}><NoticeReadList noticeId="n1" title="Safety policy" t={STAFF_THEME} /></QueryClientProvider>);
    expect(await screen.findByText('1 of 2 confirmed')).toBeTruthy();

    fake.fetchReadList.mockRejectedValueOnce(new Error('offline'));
    await act(async () => { await client.refetchQueries(); });
    const line = await screen.findByText(/^Couldn’t refresh/, {}, { timeout: 5000 });
    expect(screen.getByText('1 of 2 confirmed')).toBeTruthy(); // the list is still there
    expect(screen.queryByText('Couldn’t load the read list.')).toBeNull();

    fake.fetchReadList.mockResolvedValueOnce({ ...LIST, confirmed: 2, people: [person('Anna', 'CONFIRMED'), person('Bo', 'CONFIRMED')] });
    const retry = within(line.closest('[role="status"]') ?? line.parentElement!).getByRole('button', { name: 'Retry' });
    fireEvent.click(retry);
    expect(await screen.findByText('2 of 2 confirmed', {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText(/^Couldn’t refresh/)).toBeNull();
  }, 15_000);

  it('keeps what I typed in the notice form when its settings fail to load again behind it — the form stays', async () => {
    fake.fetchNotice.mockResolvedValue(notice());
    const { client } = openForm();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'My new title' } });
    fake.settingsFail = true;
    await act(async () => { await client.refetchQueries({ queryKey: ['settings'] }); });
    await act(() => new Promise(res => setTimeout(res, 300))); // past any spinner's delay
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('My new title');
    expect(screen.queryByText('Couldn’t load the form.')).toBeNull();
  }, 15_000);
});

describe('Staff notices — reading one', () => {
  const openNotice = () => show('/teachers/t-me/notices/n1', <NoticeDetailPage />, '/teachers/:id/notices/:noticeId');

  it('“I’ve read this” sends the version on screen, and opening the notice marks it seen once', async () => {
    fake.fetchNotice.mockResolvedValue(notice({ asksConfirm: true, canConfirm: true, version: 7 }));
    fake.confirmNotice.mockResolvedValue(undefined);
    openNotice();
    const button = await screen.findByRole('button', { name: 'I’ve read this' });
    await waitFor(() => expect(fake.markNoticeSeen).toHaveBeenCalledWith('n1'));
    fireEvent.click(button);
    await waitFor(() => expect(fake.confirmNotice).toHaveBeenCalledWith('n1', 7));
    expect(fake.markNoticeSeen).toHaveBeenCalledTimes(1);
  });

  it('opened in someone else’s app, marks nothing seen and offers no “I’ve read this” — both are the person’s own acts', async () => {
    fake.fetchNotice.mockResolvedValue(notice({ asksConfirm: true, canConfirm: true, version: 7 }));
    show('/teachers/t-amy/notices/n1', <NoticeDetailPage />, '/teachers/:id/notices/:noticeId');
    expect(await screen.findByText('Concert rehearsal')).toBeTruthy();
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: 'I’ve read this' })).toBeNull();
    expect(fake.markNoticeSeen).not.toHaveBeenCalled();
  });

  it('shows a staff member when it was posted and edited, in Malaysia time — and no poster’s name, even if one came along (AC-NB-10)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T02:00:00Z'));
    fake.fetchNotice.mockResolvedValue(notice({ postedAt: '2026-12-01T02:00:00Z', editedAt: '2026-12-01T16:30:00Z', postedByName: 'Pat Principal' }));
    openNotice();
    expect(await screen.findByText('1 Dec, 10:00 AM · Edited 2 Dec')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Pat Principal');
    expect(document.body.textContent).not.toContain('PP'); // no initials either
  });

  it('sends “I’ve read this” to the server as { version }, and asks for an attachment without its extension', async () => {
    const real = await vi.importActual<typeof import('../../api/staffNotices.js')>('../../api/staffNotices.js');
    const fetchSpy = vi.fn(async (url: string) => (String(url).includes('/attachments/') ? new Response(new Blob(['%PDF'])) : new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetchSpy);
    await real.confirmNotice('n 1', 7);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/staff-notices\/n%201\/confirm$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ version: 7 });

    await real.fetchNoticeAttachment('n1', 'f3a9.jpg');
    expect(String(fetchSpy.mock.calls[1][0])).toMatch(/\/api\/staff-notices\/n1\/attachments\/f3a9$/);
  });
});

describe('Staff notices — school news on the board', () => {
  const board: BoardItem[] = [
    { type: 'NOTICE', id: 'n1', title: 'Staff meeting', preview: 'Friday 4 PM', at: '2026-12-01T02:00:00Z', postedByName: 'Pat Principal', editedAt: null, showUntil: null, effectiveFrom: null,
      pinned: false, asksConfirm: false, seen: false, confirmed: false, waiting: false, attachmentCount: 0, counts: null, category: tagOf('ANNOUNCEMENT') },
    { type: 'SCHOOL_NEWS', id: 'news-1', title: 'Great news — a new student is joining Full Day (4Y)!', body: 'Starting Tue 5 Jan 2027. Let’s give them a warm welcome.', at: '2026-12-01T01:00:00Z', pinned: false, waiting: false, seen: false, category: tagOf('NEW_STUDENTS') },
    { type: 'SCHOOL_NEWS', id: 'news-2', title: 'Great news — a new student has joined Half Day (5Y)!', body: 'Started Tue 1 Dec 2026. Say hello and give them a warm welcome.', at: '2026-11-30T01:00:00Z', pinned: false, waiting: false, seen: true, category: tagOf('NEW_STUDENTS') },
  ];

  it('marks the unread school news it shows as seen after drawing it — once — and keeps its dot for this visit (AC-NB-37)', async () => {
    fake.fetchBoard.mockResolvedValue(board);
    let drawnWhenSent = false;
    fake.markNewsSeen.mockImplementation(async () => { drawnWhenSent = !!document.getElementById('news-news-1'); });
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-1']));
    expect(drawnWhenSent).toBe(true);
    // Only the tab badge is asked again; the board isn't reloaded, so the dot stays until the next visit.
    await waitFor(() => expect(fake.fetchUnread).toHaveBeenCalledTimes(2));
    expect(fake.fetchBoard).toHaveBeenCalledTimes(1);
    expect(fake.markNewsSeen).toHaveBeenCalledTimes(1);
    expect(within(document.getElementById('news-news-1')!).getByText('Unread.')).toBeTruthy();
    expect(within(document.getElementById('news-news-2')!).queryByText('Unread.')).toBeNull();
  });

  it('dresses school news as a welcome: both rows tinted in New students’ colour with a heart on the tile, only the unread one’s heart pops — a notice row has neither (AC-NB-77)', async () => {
    fake.fetchBoard.mockResolvedValue(board);
    fake.markNewsSeen.mockResolvedValue(undefined);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    await waitFor(() => expect(document.getElementById('news-news-2')).toBeTruthy());
    const lime = 'rgb(132, 204, 22)'; // New students' #84cc16, as the browser writes it
    const heartOf = (row: HTMLElement) => row.querySelector('svg[data-icon="heart"]')?.parentElement as HTMLElement | undefined;
    const unread = document.getElementById('news-news-1')!;
    const read = document.getElementById('news-news-2')!;
    for (const row of [unread, read]) {
      expect(row.style.background).toContain(lime);
      expect(row.querySelector('svg[data-icon="children"]')).toBeTruthy();
      expect(heartOf(row)).toBeTruthy();
    }
    expect(heartOf(unread)!.style.animation).toContain('kc-welcome-pop');
    expect(heartOf(read)!.style.animation).toBe('');
    // The notice row: no tint, no heart.
    const notice = screen.getByText('Staff meeting').closest('button')!;
    expect(notice.style.background).toBe('transparent');
    expect(notice.querySelector('svg[data-icon="heart"]')).toBeNull();
  });

  it('on someone else’s Notices (View Staff App, or a manager looking) gives a poster no New notice, Drafts or Hide, and marks no school news seen', async () => {
    fake.poster = true;
    fake.modules = ['STUDENTS'];
    fake.fetchUnread.mockResolvedValue({ unread: 1, waiting: 0, drafts: 2 });
    fake.fetchBoard.mockResolvedValue(board);
    fake.markNewsSeen.mockResolvedValue(undefined);
    show('/teachers/t-amy/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('Staff meeting')).toBeTruthy();
    await waitFor(() => expect(fake.fetchUnread).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: /New notice/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Drafts/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Hide “/ })).toBeNull();
    expect(fake.markNewsSeen).not.toHaveBeenCalled();
  });

  it('gives the same poster New notice, Drafts and Hide on their own Notices', async () => {
    fake.poster = true;
    fake.modules = ['STUDENTS'];
    fake.fetchUnread.mockResolvedValue({ unread: 1, waiting: 0, drafts: 2 });
    fake.fetchBoard.mockResolvedValue(board);
    fake.markNewsSeen.mockResolvedValue(undefined);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByRole('button', { name: 'Drafts (2)' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /New notice/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^Hide “/ }).length).toBeGreaterThan(0);
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-1']));
  });

  it('sends nothing when all the school news shown was seen already', async () => {
    fake.fetchBoard.mockResolvedValue(board.map(i => (i.type === 'SCHOOL_NEWS' ? { ...i, seen: true } : i)));
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('Staff meeting')).toBeTruthy();
    await waitFor(() => expect(fake.fetchUnread).toHaveBeenCalled());
    expect(fake.markNewsSeen).not.toHaveBeenCalled();
  });
});

describe('Staff notices — a half-typed Effective from (BR-NB-144)', () => {
  // Chrome keeps a part-typed date (12/__/____) as the value '' and fires no change event: only the field's own
  // validity.badInput says it isn't finished. jsdom has no date typing, so that flag is set by hand.
  const halfTyped = (input: HTMLElement) => Object.defineProperty(input, 'validity', { configurable: true, value: { badInput: true, valid: false } });
  const fillNew = async () => {
    fake.createNotice.mockResolvedValue({ id: 'n9' });
    show('/teachers/t-me/notices/new', <NoticeFormPage />, '/teachers/:id/notices/new');
    await screen.findByRole('button', { name: 'Post' });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New pick-up procedure' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Parents collect at gate B.' } });
    return screen.getByLabelText('Effective from (optional)');
  };

  it('says so on leaving the field, and keeps Post and Save draft off with the reason until it’s finished or cleared', async () => {
    const field = await fillNew();
    halfTyped(field);
    fireEvent.blur(field);
    expect(await screen.findAllByText('Choose a valid Effective from date.')).not.toHaveLength(0);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect((screen.getByRole('button', { name: 'Post' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Save draft' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Effective from' }));
    expect(screen.queryByText('Choose a valid Effective from date.')).toBeNull();
    expect((screen.getByRole('button', { name: 'Post' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('never saves it as “no date” when Post is pressed while it’s still half-typed — it stops on the field with the reason', async () => {
    const field = await fillNew();
    halfTyped(field);
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findAllByText('Choose a valid Effective from date.')).not.toHaveLength(0);
    expect(document.activeElement).toBe(field);
    expect(fake.createNotice).not.toHaveBeenCalled();
  });
});

describe('Staff notices — every notice an Announcement (ADR 0075)', () => {
  it('has no category field and sends no category — and starts Show until 7 days on when nothing was saved (AC-NB-108, 129)', async () => {
    fake.createNotice.mockResolvedValue({ id: 'n9' });
    show('/teachers/t-me/notices/new', <NoticeFormPage />, '/teachers/:id/notices/new');
    await screen.findByRole('button', { name: 'Post' });
    expect(screen.queryByLabelText('Category')).toBeNull();
    expect(screen.queryByRole('link', { name: /Manage categories/ })).toBeNull();
    expect((document.getElementById('notice-until') as HTMLInputElement).value).toBe(defaultShowUntil(new Date(), 7));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Staff meeting' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Friday 4 PM in the hall.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(fake.createNotice).toHaveBeenCalledTimes(1));
    expect(fake.createNotice.mock.calls[0][0]).not.toHaveProperty('categoryId');
    expect(fake.createNotice.mock.calls[0][0]).toMatchObject({ title: 'Staff meeting', showUntil: defaultShowUntil(new Date(), 7) });
  });

  it('saves an edit with no category either, whatever kind the notice came with', async () => {
    fake.fetchNotice.mockResolvedValue(notice({ category: { id: 'cat-old', name: 'Policy & procedure', icon: 'faFileLines', color: '#3b82f6' } }));
    fake.editNotice.mockResolvedValue(undefined);
    openForm();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Concert rehearsal (hall)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.editNotice).toHaveBeenCalledTimes(1));
    expect(fake.editNotice.mock.calls[0][1]).not.toHaveProperty('categoryId');
    expect(document.body.textContent).not.toContain('That category was deleted');
  });
});

describe('Staff notices — the whole board and the one-kind views (BR-NB-56 to 61, 150; AC-NB-146, 147)', () => {
  const item = (id: string, title: string, over: Partial<Extract<BoardItem, { type: 'NOTICE' }>> = {}): BoardItem => ({
    type: 'NOTICE', id, title, preview: '', at: '2026-12-01T02:00:00Z', postedByName: null, editedAt: null, showUntil: null, effectiveFrom: null, pinned: false,
    asksConfirm: false, seen: true, confirmed: false, waiting: false, attachmentCount: 0, counts: null, category: tagOf('ANNOUNCEMENT'), ...over,
  });
  const NEWS: BoardItem = { type: 'SCHOOL_NEWS', id: 'news-1', title: 'Great news — a new student is joining Full Day (4Y)!', body: 'Starting next week.', at: '2026-11-30T02:00:00Z', pinned: true, waiting: false, seen: false, category: tagOf('NEW_STUDENTS') };
  const POOL: BoardItem = {
    type: 'TEAM_POOL', id: 'pub-11', title: 'November’s team pool is published', body: 'See My Pay.', at: '2026-12-02T02:00:00Z', year: 2026, month: 10, quarter: '2026-Q4',
    category: tagOf('TEAM_POOL'), pinned: false, waiting: false, seen: true,
  };
  const BOARD = [item('n-policy', 'Medication policy', { asksConfirm: true, waiting: true }), NEWS, item('n-general', 'Staff meeting'), POOL];
  const ALL_TITLES = ['Medication policy', 'Great news — a new student is joining Full Day (4Y)!', 'Staff meeting', 'November’s team pool is published'];
  const openBoard = (query = '') => show(`/teachers/t-me/notices${query}`, <TeacherNoticesPage />, '/teachers/:id/notices');
  const titlesShown = () => ALL_TITLES.filter(t => screen.queryByText(t));
  const squash = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
  const isSrOnly = (el: Element) => (el as HTMLElement).style.position === 'absolute' && (el as HTMLElement).style.width === '1px';
  /** The line naming a one-kind view: what holds its Show all notices and says "Showing only …" — or null. */
  const viewLine = (): HTMLElement | null => {
    let el = screen.queryAllByRole('button', { name: 'Show all notices' })[0]?.parentElement ?? null;
    while (el && !el.textContent?.includes('Showing only')) el = el.parentElement;
    return el;
  };
  /** What the line says on screen (without what only screen readers hear) and to a screen reader. */
  const lineWords = (line: HTMLElement) => {
    const copy = line.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('button').forEach(b => b.remove());
    const heard = squash(copy.textContent);
    copy.querySelectorAll('*').forEach(s => { if (isSrOnly(s)) s.remove(); });
    return { shown: squash(copy.textContent), heard, srOnly: [...line.querySelectorAll('*')].filter(isSrOnly).map(s => squash(s.textContent)) };
  };
  /** What the line says to a screen reader — failing plainly when there's no line. */
  const heardLine = () => {
    const line = viewLine();
    expect(line, 'a line naming the view, with Show all notices').not.toBeNull();
    return lineWords(line!).heard;
  };
  /** A colour as the browser reads it back (rgb), to compare with an element's style. */
  const asRead = (colour: string) => { const probe = document.createElement('span'); probe.style.color = colour; return probe.style.color; };

  beforeEach(() => { fake.fetchBoard.mockResolvedValue(BOARD); fake.markNewsSeen.mockResolvedValue(undefined); });

  it('has no kind picker beside the Notices title or anywhere on the board, at phone and desktop width — the whole board shows every kind, with no line naming one, and New notice where it was (AC-NB-146)', async () => {
    fake.poster = true;
    for (const mobile of [false, true]) {
      fake.mobile = mobile;
      const r = openBoard();
      await waitFor(() => expect(titlesShown(), `mobile ${mobile}`).toEqual(ALL_TITLES));
      expect(screen.queryAllByRole('combobox'), `mobile ${mobile}`).toHaveLength(0);
      expect(screen.queryByRole('listbox')).toBeNull();
      expect(screen.queryByText('All notices')).toBeNull();
      expect(screen.queryByText(/Showing only/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Show all notices' })).toBeNull();
      const newNotice = screen.getByRole('button', { name: 'New notice' });
      // Desktop: in the title row, beside the heading; a phone: the floating button, as before.
      if (!mobile) expect(screen.getByRole('heading', { level: 1, name: 'Notices' }).parentElement!.contains(newNotice)).toBe(true);
      r.unmount();
    }
  });

  it('names the view at the top — New students, with its icon in its colour, “Showing only” for screen readers — as a label, not a picker; Show all notices shows the whole board with no such line, focus on the title (AC-NB-54, 147; BR-NB-150)', async () => {
    openBoard('?category=NEW_STUDENTS');
    await waitFor(() => expect(titlesShown()).toEqual(['Great news — a new student is joining Full Day (4Y)!']));
    const line = viewLine();
    expect(line, 'a line naming the view, with Show all notices').not.toBeNull();
    expect(lineWords(line!)).toEqual({ shown: 'New students', heard: 'Showing only New students', srOnly: ['Showing only'] });
    // Its icon (faChildren), in New students' own tone — never colour alone: the name is beside it.
    const glyph = line!.querySelector('svg[data-icon="children"]');
    expect(glyph, 'the New students icon').not.toBeNull();
    expect((glyph!.closest('span[aria-hidden]') as HTMLElement).style.color).toBe(asRead(categoryTone(tagOf('NEW_STUDENTS').color).fg));
    // A label, not a picker: nothing to choose another kind with.
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(within(line!).getAllByRole('button').map(b => b.textContent)).toEqual(['Show all notices']);

    fireEvent.click(within(line!).getByRole('button', { name: 'Show all notices' }));
    await waitFor(() => expect(titlesShown()).toEqual(ALL_TITLES));
    expect(viewLine()).toBeNull();
    expect(screen.queryByText(/Showing only/)).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Notices' }));
  });

  it('keeps the line with the banner for one confirmation of another kind, whose “Show it” shows the whole board and puts focus on the first Action required card (AC-NB-55, 147; BR-NB-58)', async () => {
    openBoard('?category=TEAM_POOL');
    await waitFor(() => expect(titlesShown()).toEqual(['November’s team pool is published']));
    expect(heardLine()).toBe('Showing only Team pool');
    expect(screen.getAllByRole('status').map(r => r.textContent).join(' | ')).toContain('1 notice is waiting for your confirmation.');
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show them' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show it' }));
    await waitFor(() => expect(titlesShown()).toEqual(ALL_TITLES));
    expect(viewLine()).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Medication policy'));
    expect(screen.getByRole('region', { name: 'Action required' }).contains(document.activeElement)).toBe(true);
  });

  it('says “Show them” on the banner when 2 notices of another kind are waiting for confirmation (BR-NB-58; design)', async () => {
    fake.fetchBoard.mockResolvedValue([...BOARD, item('n-fire', 'Fire drill plan', { asksConfirm: true, waiting: true })]);
    openBoard('?category=TEAM_POOL');
    await waitFor(() => expect(titlesShown()).toEqual(['November’s team pool is published']));
    expect(screen.getAllByRole('status').map(r => r.textContent).join(' | ')).toContain('2 notices are waiting for your confirmation.');
    expect(screen.queryByRole('button', { name: 'Show it' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
    await waitFor(() => expect(screen.getByText('Fire drill plan')).toBeTruthy());
  });

  it('heads the pinned school news “Pinned” in the New students view — “New students” only on the whole board (design)', async () => {
    openBoard('?category=NEW_STUDENTS');
    await waitFor(() => expect(titlesShown()).toEqual(['Great news — a new student is joining Full Day (4Y)!']));
    expect(within(screen.getByRole('region', { name: 'Pinned' })).getByText('Great news — a new student is joining Full Day (4Y)!')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'New students' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show all notices' }));
    await waitFor(() => expect(titlesShown()).toEqual(ALL_TITLES));
    expect(within(screen.getByRole('region', { name: 'New students' })).getByText('Great news — a new student is joining Full Day (4Y)!')).toBeTruthy();
  });

  it('shows the Team pool row with “See My Pay.”, never as unread, and opens My Pay’s pools on its quarter (AC-NB-118, 122)', async () => {
    openBoard();
    const row = (await screen.findByText('November’s team pool is published')).closest('button')!;
    expect(row.textContent).toContain('See My Pay.');
    expect(row.textContent).not.toMatch(/Unread|RM/);
    fireEvent.click(row);
    expect((await screen.findByTestId('where')).textContent).toBe('/teachers/t-me/my-compensation/pools?quarter=2026-Q4&from=notices');
  });

  it('says an empty view is empty in its own words, on the kind’s own tile, under the line naming it — the card offering Past notices, with no separate Past notices link above it (BR-NB-61; AC-NB-58, 147; design)', async () => {
    fake.fetchBoard.mockResolvedValue(BOARD.filter(i => !i.waiting));
    const first = openBoard('?category=SCHOOL_VISITS');
    const empty = await screen.findByText('No school visits booked.');
    expect(heardLine()).toBe('Showing only School visits');
    // The card (the nearest box round the words holding a button — never the line above, which has its own tile): the School
    // visits tile (faDoorOpen in the kind's own tone), not the filter or pin icon; its one button is Past notices.
    let card = empty.parentElement!;
    while (!card.querySelector('button') && card.parentElement) card = card.parentElement;
    expect(card.contains(viewLine()), 'the card alone, not the line above it').toBe(false);
    const glyph = card.querySelector('svg[data-icon="door-open"]');
    expect(glyph, 'the School visits tile').not.toBeNull();
    expect((glyph!.closest('span[aria-hidden]') as HTMLElement).style.color).toBe(asRead(categoryTone(tagOf('SCHOOL_VISITS').color).fg));
    expect(card.querySelector('svg[data-icon="filter"]')).toBeNull();
    expect(within(card).getAllByRole('button').map(b => b.textContent?.trim())).toEqual(['Past notices']);
    expect(screen.getAllByRole('button', { name: 'Past notices' }), 'no second Past notices link above the card').toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Show all notices' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Show all notices' }));
    await waitFor(() => expect(titlesShown()).toHaveLength(3));
    expect(viewLine()).toBeNull();
    first.unmount();

    openBoard('?category=SCHOOL_VISITS');
    fireEvent.click(await screen.findByRole('button', { name: 'Past notices' }));
    expect((await screen.findByTestId('where')).textContent).toBe('/teachers/t-me/notices/past');
  });

  it('doesn’t mark school news seen while a one-kind view leaves it out; once Show all notices shows it, it’s marked once drawn (AC-NB-56)', async () => {
    openBoard('?category=ANNOUNCEMENT');
    await screen.findByText('Staff meeting');
    await new Promise(r => setTimeout(r, 50));
    expect(fake.markNewsSeen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Show all notices' }));
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-1']));
    expect(fake.markNewsSeen).toHaveBeenCalledTimes(1);
  });

  it('marks nothing while a filtered board waits for the kinds (its rows aren’t drawn yet), then what the filter shows (AC-NB-56)', async () => {
    let listReady!: (v: { categories: NoticeCategoryTag[] }) => void;
    fake.fetchNoticeCategories.mockReturnValue(new Promise(r => { listReady = r; }));
    openBoard('?category=NEW_STUDENTS');
    await waitFor(() => expect(fake.fetchBoard).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 50));
    expect(fake.markNewsSeen).not.toHaveBeenCalled();
    expect(screen.queryByText('Great news — a new student is joining Full Day (4Y)!')).toBeNull();
    listReady({ categories: CATS });
    expect(await screen.findByText('Great news — a new student is joining Full Day (4Y)!')).toBeTruthy();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-1']));
    expect(fake.markNewsSeen).toHaveBeenCalledTimes(1);
  });

  it('drops the view when the kinds can’t load, the kind was switched off meanwhile, or an old link names a category id — the whole board shows, with no line naming a kind (AC-NB-57, 108)', async () => {
    fake.fetchNoticeCategories.mockRejectedValue(new Error('Failed to fetch'));
    const first = openBoard('?category=TEAM_POOL');
    await waitFor(() => expect(titlesShown()).toHaveLength(4));
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-1']));
    expect(viewLine()).toBeNull();
    first.unmount();

    fake.fetchNoticeCategories.mockResolvedValue({ categories: CATS.filter(c => c.id !== 'TEAM_POOL') });
    const second = openBoard('?category=TEAM_POOL');
    await waitFor(() => expect(titlesShown()).toHaveLength(4));
    expect(viewLine()).toBeNull();
    expect(screen.queryByText(/Showing only/)).toBeNull();
    second.unmount();

    fake.fetchNoticeCategories.mockResolvedValue({ categories: CATS });
    openBoard('?category=cat-events');
    await waitFor(() => expect(titlesShown()).toHaveLength(4));
    expect(viewLine()).toBeNull();
    expect(screen.queryByText(/Showing only/)).toBeNull();
  });
});
