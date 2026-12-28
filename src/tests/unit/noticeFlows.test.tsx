import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { BoardItem, Notice } from '../../api/staffNotices.js';
import type { NoticeCategory } from '../../api/staffNoticeCategories.js';

// Staff noticeboard — the key flows on the screens (requirement staff-noticeboard.md). The pages run for real; only the
// server calls (and the toast, screen width and permissions) are faked — there's no server in frontend tests:
//  - the form posting a draft: save the edit (PATCH), read the notice back for its new version, then post that version;
//  - two people editing at once: the 409 banner says who changed it and when, keeps what was typed, "Save anyway" / "Use
//    their version";
//  - a withdrawn notice's ⋯ menu has no Edit or Pin (BR-NB-21);
//  - "I've read this" sends the version on screen; opening a notice marks it seen;
//  - the board marks the school news it shows as seen, after drawing it, and keeps its dots for this visit (BR-NB-39).

const fake = vi.hoisted(() => ({
  log: [] as string[],
  poster: false,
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
  fetchNoticeCategories: vi.fn<() => Promise<{ categories: NoticeCategory[] }>>(),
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
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../api/salary.js', async orig => ({ ...(await orig<typeof import('../../api/salary.js')>()), fetchDepartments: async () => [] }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: fake.showToast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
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
const category = (id: string, name: string, icon: string, color: string, over: Partial<NoticeCategory> = {}): NoticeCategory =>
  ({ id, name, icon, color, sortOrder: 0, builtIn: null, newNoticesAskConfirm: false, newNoticesNoEnd: false, ...over });
/** The school's list as the server sends it: General (the default), two with starting values, Events, New students. */
const CATS = [
  category('cat-general', 'General', 'faBullhorn', '#14b8a6', { builtIn: 'DEFAULT' }),
  category('cat-policy', 'Policy & procedure', 'faFileLines', '#3b82f6', { newNoticesAskConfirm: true, newNoticesNoEnd: true }),
  category('cat-health', 'Health & safety', 'faShieldHalved', '#ef4444', { newNoticesAskConfirm: true }),
  category('cat-events', 'Events', 'faStar', '#ec4899'),
  category('cat-news', 'New students', 'faChildren', '#84cc16', { builtIn: 'SCHOOL_NEWS', newNoticesAskConfirm: null, newNoticesNoEnd: null }),
];
const tagOf = (id: string) => { const c = CATS.find(x => x.id === id)!; return { id: c.id, name: c.name, icon: c.icon, color: c.color }; };
const notice = (over: Partial<Notice> = {}): Notice => ({
  id: 'n1', status: 'POSTED', title: 'Concert rehearsal', body: 'In the hall at 3 PM.', attachments: [], postedByName: 'Pat Principal',
  postedAt: '2026-12-01T02:00:00Z', editedAt: null, showUntil: null, current: true, pinned: false, asksConfirm: false, seenAt: null,
  confirmedAt: null, version: 2, canConfirm: false, counts: { total: 12, seen: 0, confirmed: 0 }, pinnedFlag: false, audience: EVERYONE,
  updatedAt: '2026-12-01T02:00:00Z', updatedByName: 'Pat Principal', withdrawnAt: null, lastRemindedAt: null, canRemind: false, category: tagOf('cat-general'), ...over,
});

function show(address: string, page: React.ReactNode, path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path={path} element={page} />
          <Route path="/teachers/:id/notices" element={<div>BOARD</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const openForm = () => show('/teachers/t-me/notices/n1/edit', <NoticeFormPage />, '/teachers/:id/notices/:noticeId/edit');

beforeEach(() => {
  fake.log = [];
  // Signed in as the page's own teacher: posting and seen marks are theirs on their own Notices only (user, 2026-12-28).
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' }));
  fake.poster = false;
  fake.modules = [];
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
    { type: 'NOTICE', id: 'n1', title: 'Staff meeting', preview: 'Friday 4 PM', at: '2026-12-01T02:00:00Z', postedByName: 'Pat Principal', editedAt: null, showUntil: null,
      pinned: false, asksConfirm: false, seen: false, confirmed: false, waiting: false, attachmentCount: 0, counts: null, category: tagOf('cat-general') },
    { type: 'SCHOOL_NEWS', id: 'news-1', title: 'Great news — a new student is joining Full Day (4Y)!', body: 'Starting Tue 5 Jan 2027. Let’s give them a warm welcome.', at: '2026-12-01T01:00:00Z', pinned: false, waiting: false, seen: false, category: tagOf('cat-news') },
    { type: 'SCHOOL_NEWS', id: 'news-2', title: 'Great news — a new student has joined Half Day (5Y)!', body: 'Started Tue 1 Dec 2026. Say hello and give them a warm welcome.', at: '2026-11-30T01:00:00Z', pinned: false, waiting: false, seen: true, category: tagOf('cat-news') },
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

describe('Staff notices — the category on the posting form', () => {
  const openNew = () => show('/teachers/t-me/notices/new', <NoticeFormPage />, '/teachers/:id/notices/new');
  const categoryBox = () => screen.getByLabelText('Category') as HTMLSelectElement;
  const confirmSwitch = () => screen.getByRole('switch', { name: /Ask staff to confirm/ }) as HTMLInputElement;
  const until = () => (document.getElementById('notice-until') as HTMLInputElement | null)?.value ?? null;
  const thirtyDays = () => defaultShowUntil(new Date(), 30);

  it('starts a new notice on General even when it isn’t first in the list, with its starting values — New students isn’t offered (AC-NB-43, 44)', async () => {
    fake.fetchNoticeCategories.mockResolvedValue({ categories: [CATS[1], CATS[3], CATS[0], CATS[2], CATS[4]] });
    fake.createNotice.mockResolvedValue({ id: 'n9' });
    openNew();
    await screen.findByRole('button', { name: 'Post' });
    expect(categoryBox().value).toBe('cat-general');
    expect([...categoryBox().options].map(o => o.textContent)).toEqual(['Policy & procedure', 'Events', 'General', 'Health & safety']);
    expect(confirmSwitch().checked).toBe(false);
    expect(until()).toBe(thirtyDays());
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Staff meeting' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Friday 4 PM in the hall.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(fake.createNotice).toHaveBeenCalledTimes(1));
    expect(fake.createNotice.mock.calls[0][0]).toMatchObject({ categoryId: 'cat-general', asksConfirm: false, showUntil: thirtyDays() });
  });

  it('picking Policy & procedure turns “Ask staff to confirm” on and clears Show until, and says so; picking General puts them back (AC-NB-50)', async () => {
    openNew();
    await screen.findByRole('button', { name: 'Post' });
    fireEvent.change(categoryBox(), { target: { value: 'cat-policy' } });
    expect(confirmSwitch().checked).toBe(true);
    expect(until()).toBeNull();
    expect(screen.getByText('No end date — it stays until withdrawn.')).toBeTruthy();
    expect(screen.getByText('New Policy & procedure notices ask staff to confirm and have no end date.')).toBeTruthy();
    fireEvent.change(categoryBox(), { target: { value: 'cat-general' } });
    expect(confirmSwitch().checked).toBe(false);
    expect(until()).toBe(thirtyDays());
    expect(screen.queryByText(/New .* notices ask staff to confirm/)).toBeNull();
  });

  it('keeps what the poster set by hand when another category is picked afterwards (AC-NB-50)', async () => {
    openNew();
    await screen.findByRole('button', { name: 'Post' });
    fireEvent.click(confirmSwitch()); // on, by hand
    fireEvent.click(screen.getByRole('button', { name: 'Clear' })); // no end, by hand
    fireEvent.change(categoryBox(), { target: { value: 'cat-events' } }); // Events starts with neither
    expect(confirmSwitch().checked).toBe(true);
    expect(until()).toBeNull();
    fireEvent.click(confirmSwitch()); // off, by hand
    fireEvent.change(categoryBox(), { target: { value: 'cat-health' } }); // Health & safety would ask
    expect(confirmSwitch().checked).toBe(false);
  });

  it('never applies a category’s starting values on an edit — the notice keeps its own (AC-NB-50)', async () => {
    fake.fetchNotice.mockResolvedValue(notice({ showUntil: '2027-01-31', asksConfirm: false }));
    openForm();
    await screen.findByRole('button', { name: 'Save' });
    fireEvent.change(categoryBox(), { target: { value: 'cat-policy' } });
    expect(confirmSwitch().checked).toBe(false);
    expect(until()).toBe('2027-01-31');
    expect(screen.queryByText(/New Policy & procedure notices/)).toBeNull();
  });

  it('a change of category alone offers no “ask everyone again” choice and saves keeping the confirmations — even if that choice was picked first (AC-NB-51)', async () => {
    fake.fetchNotice.mockResolvedValue(notice({ asksConfirm: true, counts: { total: 12, seen: 5, confirmed: 5 } }));
    fake.editNotice.mockResolvedValue(undefined);
    openForm();
    await screen.findByText('When you save');
    fireEvent.click(screen.getByRole('radio', { name: /Ask everyone to confirm again/ }));
    expect(screen.getByRole('button', { name: 'Save and ask again' })).toBeTruthy();
    fireEvent.change(categoryBox(), { target: { value: 'cat-policy' } });
    expect(screen.queryByText('When you save')).toBeNull();
    // Any other change too, and the choice is back.
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Concert rehearsal (hall)' } });
    expect(screen.getByText('When you save')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Concert rehearsal' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.editNotice).toHaveBeenCalledTimes(1));
    expect(fake.editNotice.mock.calls[0][1]).toMatchObject({ categoryId: 'cat-policy', title: 'Concert rehearsal', asksConfirm: true });
    expect(fake.editNotice.mock.calls[0][2]).toMatchObject({ reconfirm: false });
  });

  it('a category deleted while the form is open: says so in red and keeps Save off until another is picked', async () => {
    fake.fetchNotice.mockResolvedValue(notice({ category: { id: 'cat-gone', name: 'Old', icon: 'faStar', color: '#000000' } }));
    openForm();
    await screen.findByRole('button', { name: 'Save' });
    const gone = () => document.getElementById('notice-category-gone');
    expect(gone()?.textContent?.trim()).toBe('That category was deleted. Choose another.');
    expect(categoryBox().getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Concert rehearsal (hall)' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(categoryBox(), { target: { value: 'cat-events' } });
    expect(gone()).toBeNull();
    expect(screen.queryByText('That category was deleted. Choose another.')).toBeNull();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('Staff notices — the category list behind the posting form', () => {
  const openNew = () => show('/teachers/t-me/notices/new', <NoticeFormPage />, '/teachers/:id/notices/new');

  it('offers “Manage categories” (in a new tab) only to someone who may open Settings → Notice categories', async () => {
    fake.poster = true;
    fake.modules = ['HR'];
    const first = openNew();
    const link = await screen.findByRole('link', { name: /Manage categories/ });
    expect(link.getAttribute('href')).toBe('/settings/notice-categories');
    expect(link.getAttribute('target')).toBe('_blank');
    first.unmount();

    fake.modules = []; // "Post staff notices" without the HR module can't open that Settings page
    openNew();
    await screen.findByRole('button', { name: 'Post' });
    expect(screen.queryByRole('link', { name: /Manage categories/ })).toBeNull();
  });

  it('a save refused because the category was deleted meanwhile reloads the list — and the form then says so', async () => {
    fake.fetchNotice.mockResolvedValue(notice({ category: tagOf('cat-events') }));
    fake.editNotice.mockRejectedValueOnce(new ApiError('Pick a category.', 400));
    openForm();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Concert rehearsal (hall)' } });
    const before = fake.fetchNoticeCategories.mock.calls.length;
    fake.fetchNoticeCategories.mockResolvedValue({ categories: CATS.filter(c => c.id !== 'cat-events') });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.fetchNoticeCategories.mock.calls.length).toBeGreaterThan(before));
    await waitFor(() => expect(document.getElementById('notice-category-gone')?.textContent?.trim()).toBe('That category was deleted. Choose another.'));
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('any other refusal on save leaves the category list alone', async () => {
    fake.fetchNotice.mockResolvedValue(notice());
    fake.editNotice.mockRejectedValueOnce(new ApiError('Server error', 500));
    openForm();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Concert rehearsal (hall)' } });
    const before = fake.fetchNoticeCategories.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Server error')).toBeTruthy();
    await new Promise(r => setTimeout(r, 50));
    expect(fake.fetchNoticeCategories.mock.calls.length).toBe(before);
  });
});

describe('Staff notices — the board’s category filter', () => {
  const item = (id: string, title: string, categoryId: string, over: Partial<Extract<BoardItem, { type: 'NOTICE' }>> = {}): BoardItem => ({
    type: 'NOTICE', id, title, preview: '', at: '2026-12-01T02:00:00Z', postedByName: null, editedAt: null, showUntil: null, pinned: false,
    asksConfirm: false, seen: true, confirmed: false, waiting: false, attachmentCount: 0, counts: null, category: tagOf(categoryId), ...over,
  });
  const NEWS: BoardItem = { type: 'SCHOOL_NEWS', id: 'news-1', title: 'Great news — a new student is joining Full Day (4Y)!', body: 'Starting next week.', at: '2026-11-30T02:00:00Z', pinned: false, waiting: false, seen: false, category: tagOf('cat-news') };
  const BOARD = [
    item('n-policy', 'Medication policy', 'cat-policy', { asksConfirm: true, waiting: true }),
    item('n-events', 'Concert rehearsal', 'cat-events'),
    item('n-general', 'Staff meeting', 'cat-general'),
    NEWS,
  ];
  const openBoard = (query = '') => show(`/teachers/t-me/notices${query}`, <TeacherNoticesPage />, '/teachers/:id/notices');
  const titlesShown = () => ['Medication policy', 'Concert rehearsal', 'Staff meeting', 'Great news — a new student is joining Full Day (4Y)!'].filter(t => screen.queryByText(t));

  beforeEach(() => { fake.fetchBoard.mockResolvedValue(BOARD); fake.markNewsSeen.mockResolvedValue(undefined); });

  it('shows only the chosen category and says 1 notice is waiting in another — Show all brings the whole board back (AC-NB-54, 55)', async () => {
    openBoard('?category=cat-events');
    expect(await screen.findByText('Concert rehearsal')).toBeTruthy();
    expect(titlesShown()).toEqual(['Concert rehearsal']);
    // The banner is one of the page's status regions (the "New notices" one is always there, empty).
    expect(screen.getAllByRole('status').map(r => r.textContent).join(' | ')).toContain('1 notice is waiting for your confirmation in another category.');
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    await waitFor(() => expect(titlesShown()).toHaveLength(4));
    expect(screen.getAllByRole('status').map(r => r.textContent).join(' | ')).not.toContain('waiting for your confirmation');
  });

  it('offers All categories and every category in the filter, New students included, and filters when one is picked (AC-NB-54, 56)', async () => {
    openBoard();
    await screen.findByText('Staff meeting');
    const filter = screen.getByRole('combobox', { name: 'Category' }) as HTMLSelectElement;
    expect([...filter.options].map(o => o.textContent)).toEqual(['All categories', 'General', 'Policy & procedure', 'Health & safety', 'Events', 'New students']);
    fireEvent.change(filter, { target: { value: 'cat-news' } });
    await waitFor(() => expect(titlesShown()).toEqual(['Great news — a new student is joining Full Day (4Y)!']));
  });

  it('says a chosen category is empty, with a way to show all — New students in its own words (AC-NB-58)', async () => {
    fake.fetchBoard.mockResolvedValue(BOARD.filter(i => i.waiting === false));
    openBoard('?category=cat-health');
    expect(await screen.findByText('No notices in Health & safety.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all categories' }));
    await waitFor(() => expect(titlesShown()).toHaveLength(3));

    fake.fetchBoard.mockResolvedValue(BOARD.filter(i => i.type === 'NOTICE' && !i.waiting));
    openBoard('?category=cat-news');
    // The summary doesn't say the period here, so the board falls back to the 4-day default.
    expect(await screen.findByText('No new students in the last 4 days.')).toBeTruthy();
  });

  it('says how far back New students looked, from the period the server sends (AC-NB-84)', async () => {
    fake.fetchBoard.mockResolvedValue(BOARD.filter(i => i.type === 'NOTICE' && !i.waiting));
    fake.fetchUnread.mockResolvedValue({ unread: 0, waiting: 0, newsShowDays: 1 });
    openBoard('?category=cat-news');
    expect(await screen.findByText('No new students in the last day.')).toBeTruthy();
  });

  it('doesn’t mark school news seen while the filter hides it; shown under New students, it’s marked once drawn (AC-NB-56)', async () => {
    openBoard('?category=cat-events');
    await screen.findByText('Concert rehearsal');
    await new Promise(r => setTimeout(r, 50));
    expect(fake.markNewsSeen).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Category' }), { target: { value: 'cat-news' } });
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-1']));
    expect(fake.markNewsSeen).toHaveBeenCalledTimes(1);
  });

  it('marks nothing while a filtered board waits for the category list (its rows aren’t drawn yet), then what the filter shows (AC-NB-56)', async () => {
    let listReady!: (v: { categories: NoticeCategory[] }) => void;
    fake.fetchNoticeCategories.mockReturnValue(new Promise(r => { listReady = r; }));
    openBoard('?category=cat-news'); // New students: the school news IS in the filter — only the wait holds it back
    await waitFor(() => expect(fake.fetchBoard).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 50));
    expect(fake.markNewsSeen).not.toHaveBeenCalled();
    expect(screen.queryByText('Great news — a new student is joining Full Day (4Y)!')).toBeNull();
    listReady({ categories: CATS });
    expect(await screen.findByText('Great news — a new student is joining Full Day (4Y)!')).toBeTruthy();
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-1']));
    expect(fake.markNewsSeen).toHaveBeenCalledTimes(1);
  });

  it('drops the filter when the category list can’t load or the category is gone — the whole board shows, openly (AC-NB-57)', async () => {
    fake.fetchNoticeCategories.mockRejectedValue(new Error('Failed to fetch'));
    const first = openBoard('?category=cat-events');
    await waitFor(() => expect(titlesShown()).toHaveLength(4));
    await waitFor(() => expect(fake.markNewsSeen).toHaveBeenCalledWith(['news-1']));
    first.unmount();

    fake.fetchNoticeCategories.mockResolvedValue({ categories: CATS });
    openBoard('?category=cat-deleted');
    await waitFor(() => expect(titlesShown()).toHaveLength(4));
    expect((screen.getByRole('combobox', { name: 'Category' }) as HTMLSelectElement).value).toBe('');
  });
});
