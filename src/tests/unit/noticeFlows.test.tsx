import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { BoardItem, Notice } from '../../api/staffNotices.js';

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
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../api/salary.js', async orig => ({ ...(await orig<typeof import('../../api/salary.js')>()), fetchDepartments: async () => [] }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: fake.showToast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => false, hasView: (v: string) => fake.poster && v === 'HR_NOTICES_POST', loading: false }),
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

const EVERYONE = { everyone: true, branchIds: [], departmentIds: [] };
const notice = (over: Partial<Notice> = {}): Notice => ({
  id: 'n1', status: 'POSTED', title: 'Concert rehearsal', body: 'In the hall at 3 PM.', attachments: [], postedByName: 'Pat Principal',
  postedAt: '2026-12-01T02:00:00Z', editedAt: null, showUntil: null, current: true, pinned: false, asksConfirm: false, seenAt: null,
  confirmedAt: null, version: 2, canConfirm: false, counts: { total: 12, seen: 0, confirmed: 0 }, pinnedFlag: false, audience: EVERYONE,
  updatedAt: '2026-12-01T02:00:00Z', updatedByName: 'Pat Principal', withdrawnAt: null, lastRemindedAt: null, canRemind: false, ...over,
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
  fake.poster = false;
  scrolledTo.length = 0;
  for (const f of [fake.showToast, fake.fetchNotice, fake.editNotice, fake.postDraft, fake.createNotice, fake.confirmNotice, fake.markNoticeSeen, fake.fetchBoard, fake.fetchUnread, fake.markNewsSeen, fake.fetchReadList]) f.mockReset();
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
      pinned: false, asksConfirm: false, seen: false, confirmed: false, waiting: false, attachmentCount: 0, counts: null },
    { type: 'SCHOOL_NEWS', id: 'news-1', title: 'A new friend is joining Full Day (4Y)!', body: 'Starting 5 Jan 2027 — let’s make them welcome.', at: '2026-12-01T01:00:00Z', pinned: false, waiting: false, seen: false },
    { type: 'SCHOOL_NEWS', id: 'news-2', title: 'A new friend is joining Half Day (5Y)!', body: 'Started 1 Dec.', at: '2026-11-30T01:00:00Z', pinned: false, waiting: false, seen: true },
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

  it('sends nothing when all the school news shown was seen already', async () => {
    fake.fetchBoard.mockResolvedValue(board.map(i => (i.type === 'SCHOOL_NEWS' ? { ...i, seen: true } : i)));
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('Staff meeting')).toBeTruthy();
    await waitFor(() => expect(fake.fetchUnread).toHaveBeenCalled());
    expect(fake.markNewsSeen).not.toHaveBeenCalled();
  });
});
