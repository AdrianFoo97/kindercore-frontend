import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BoardItem, BoardNotice, ManagedNotice, Notice } from '../../api/staffNotices.js';
import type { NoticeCategoryTag } from '../../api/staffNoticeCategories.js';

// "Effective from" on HR's staff notices (staff-noticeboard.md §23, BR-NB-143 to 146; AC-NB-139, 140, 142 to 144;
// UI-CONVENTIONS §5 "Action required on the board"): "Effective 5 Jan" — "Effective today" on the day, Malaysia time —
// under the title of an Action required card and in a notice's time line; in every HRMS list and on HRMS's notice page;
// never on the board's other rows. The form has the field after "Ask staff to confirm" and sends what's chosen. The pages
// run for real; only the server calls, the toast, the screen width and permissions are faked.

const fake = vi.hoisted(() => ({
  poster: false,
  showToast: vi.fn(),
  fetchNotice: vi.fn<(id: string) => Promise<Notice>>(),
  fetchBoard: vi.fn<() => Promise<BoardItem[]>>(),
  fetchManagedNotices: vi.fn(),
  createNotice: vi.fn(),
  editNotice: vi.fn(),
}));
vi.mock('../../api/staffNotices.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNotices.js')>()),
  fetchNotice: (id: string) => fake.fetchNotice(id),
  fetchBoard: () => fake.fetchBoard(),
  fetchManagedNotices: () => fake.fetchManagedNotices(),
  createNotice: (...a: unknown[]) => fake.createNotice(...a),
  editNotice: (...a: unknown[]) => fake.editNotice(...a),
  fetchUnread: async () => ({ unread: 0, waiting: 0 }),
  markNoticeSeen: async () => undefined,
  markNewsSeen: async () => undefined,
  fetchReadList: async () => ({ asksConfirm: false, lastRemindedAt: null, canRemind: false, total: 12, seen: 0, confirmed: 0, people: [] }),
  fetchNoticeHistory: async () => ({ events: [], noLongerInAudience: [] }),
  fetchAudienceCount: async () => ({ count: 12 }),
  invalidateStaffNotices: async () => undefined,
}));
vi.mock('../../api/staffNoticeCategories.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNoticeCategories.js')>()),
  fetchNoticeCategories: async () => ({ categories: [ANNOUNCEMENT] }),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../api/salary.js', async orig => ({ ...(await orig<typeof import('../../api/salary.js')>()), fetchDepartments: async () => [] }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: fake.showToast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => true, hasView: (v: string) => fake.poster && v === 'HR_NOTICES_POST', loading: false }),
}));
Element.prototype.scrollIntoView = () => {};
vi.setConfig({ testTimeout: 20_000 });

const ANNOUNCEMENT: NoticeCategoryTag = { id: 'ANNOUNCEMENT', name: 'Announcement', icon: 'faBullhorn', color: '#14b8a6' };
const NEW_STUDENTS: NoticeCategoryTag = { id: 'NEW_STUDENTS', name: 'New students', icon: 'faChildren', color: '#84cc16' };
const EVERYONE = { everyone: true, branchIds: [], departmentIds: [] };

const { default: TeacherNoticesPage } = await import('../../pages/staffNotices/TeacherNoticesPage.js');
const { default: NoticeDetailPage } = await import('../../pages/staffNotices/NoticeDetailPage.js');
const { default: NoticeFormPage } = await import('../../pages/staffNotices/NoticeFormPage.js');
const { default: StaffNoticesAdminPage } = await import('../../pages/staffNotices/StaffNoticesAdminPage.js');
const { default: StaffNoticeAdminDetailPage } = await import('../../pages/staffNotices/StaffNoticeAdminDetailPage.js');
const { effectiveLabel, formProblem } = await import('../../pages/staffNotices/noticeDisplay.js');

const boardNotice = (over: Partial<BoardNotice>): BoardNotice => ({
  type: 'NOTICE', id: 'n1', title: 'New pick-up procedure', preview: 'Parents collect at gate B.', at: '2027-01-01T02:00:00Z', editedAt: null,
  showUntil: null, effectiveFrom: null, pinned: false, asksConfirm: false, seen: true, confirmed: false, waiting: false, attachmentCount: 0,
  counts: null, category: ANNOUNCEMENT, ...over,
});
const notice = (over: Partial<Notice> = {}): Notice => ({
  id: 'n1', status: 'POSTED', title: 'New pick-up procedure', body: 'Parents collect at gate B.', attachments: [], postedByName: 'Pat Principal',
  postedAt: '2027-01-01T02:00:00Z', editedAt: null, showUntil: null, effectiveFrom: null, current: true, endedOn: null, pinned: false, asksConfirm: false,
  seenAt: null, confirmedAt: null, version: 2, canConfirm: false, counts: { total: 12, seen: 0, confirmed: 0 }, pinnedFlag: false, audience: EVERYONE,
  updatedAt: '2027-01-01T02:00:00Z', updatedByName: 'Pat Principal', withdrawnAt: null, lastRemindedAt: null, canRemind: false, category: ANNOUNCEMENT, ...over,
});
const managed = (over: Partial<ManagedNotice>): ManagedNotice => ({
  id: 'n1', status: 'POSTED', title: 'New pick-up procedure', audience: EVERYONE, pinned: false, asksConfirm: false, showUntil: null, effectiveFrom: null,
  current: true, postedAt: '2027-01-01T02:00:00Z', postedByName: 'Pat Principal', updatedAt: '2027-01-01T02:00:00Z', updatedByName: 'Pat Principal',
  withdrawnAt: null, counts: { total: 12, seen: 3, confirmed: 0 }, category: ANNOUNCEMENT, ...over,
});

function show(address: string, page: React.ReactNode, path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path={path} element={page} />
          <Route path="*" element={<div>Left the page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** Malaysia's clock at this moment (UTC+8). */
const atMalaysia = (iso: string) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)); };

beforeEach(() => {
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' }));
  fake.poster = false;
  for (const f of [fake.showToast, fake.fetchNotice, fake.fetchBoard, fake.fetchManagedNotices, fake.createNotice, fake.editNotice]) f.mockReset();
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

describe('Staff notices — the words for Effective from (BR-NB-145)', () => {
  it('reads “Effective 5 Jan” before the day and after it, and “Effective today” on the day — by the Malaysian day', () => {
    expect(effectiveLabel('2027-01-05', new Date('2027-01-02T02:00:00Z'))).toBe('Effective 5 Jan');
    expect(effectiveLabel('2027-01-05', new Date('2027-01-05T02:00:00Z'))).toBe('Effective today');
    // 4 Jan 4:30 PM UTC is already 5 Jan in Malaysia; 5 Jan 3:59 PM UTC is still 5 Jan there.
    expect(effectiveLabel('2027-01-05', new Date('2027-01-04T16:30:00Z'))).toBe('Effective today');
    expect(effectiveLabel('2027-01-05', new Date('2027-01-05T15:59:00Z'))).toBe('Effective today');
    expect(effectiveLabel('2027-01-05', new Date('2027-01-05T16:00:00Z'))).toBe('Effective 5 Jan');
    expect(effectiveLabel('2026-12-01', new Date('2026-12-03T02:00:00Z'))).toBe('Effective 1 Dec'); // a past day reads the same way (AC-NB-140)
  });

  it('adds the year to a day in another year, as the app’s other short dates do', () => {
    expect(effectiveLabel('2027-01-05', new Date('2026-12-01T02:00:00Z'))).toBe('Effective 5 Jan 2027');
  });

  it('lets the form post with no Effective from or any real day, past included, and stops it for a day that doesn’t exist (AC-NB-140)', () => {
    const f = { title: 'New pick-up procedure', body: 'Gate B.', audience: EVERYONE, pinned: false, asksConfirm: false, showUntil: null, effectiveFrom: null as string | null };
    const o = { forPosting: true, audienceCount: 12, today: '2026-12-03', checkDate: true };
    for (const day of [null, '2026-12-01', '2026-12-03', '2027-01-05']) expect(formProblem({ ...f, effectiveFrom: day }, o), String(day)).toBeNull();
    for (const day of ['2027-02-30', '2027-13-01']) expect(formProblem({ ...f, effectiveFrom: day }, o), day).toEqual({ text: 'Choose a valid Effective from date.', tone: 'wrong' });
  });
});

describe('Staff notices — Effective from where staff see it (BR-NB-145; AC-NB-139, 142, 144)', () => {
  it('shows “Effective 5 Jan” under the title of an Action required card, read with the card — and nothing on a card with no date', async () => {
    atMalaysia('2027-01-02T02:00:00Z');
    fake.fetchBoard.mockResolvedValue([
      boardNotice({ id: 'n1', asksConfirm: true, waiting: true, effectiveFrom: '2027-01-05' }),
      boardNotice({ id: 'n2', title: 'Fire drill', asksConfirm: true, waiting: true }),
    ]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    const card = await screen.findByRole('button', { name: 'Review notice: New pick-up procedure' });
    expect(card.textContent).toContain('Effective 5 Jan');
    const described = (card.getAttribute('aria-describedby') ?? '').split(' ').map(id => document.getElementById(id)?.textContent);
    expect(described).toContain('Effective 5 Jan');
    const other = screen.getByRole('button', { name: 'Review notice: Fire drill' });
    expect(other.textContent).not.toContain('Effective');
  });

  it('says “Effective today” on the card on that day', async () => {
    atMalaysia('2027-01-05T01:00:00Z');
    fake.fetchBoard.mockResolvedValue([boardNotice({ asksConfirm: true, waiting: true, effectiveFrom: '2027-01-05' })]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    const card = await screen.findByRole('button', { name: 'Review notice: New pick-up procedure' });
    expect(card.textContent).toContain('Effective today');
  });

  it('shows no Effective line on the board’s Pinned or Latest rows, nor on school news', async () => {
    atMalaysia('2027-01-02T02:00:00Z');
    fake.fetchBoard.mockResolvedValue([
      boardNotice({ id: 'n-pin', title: 'Pinned rota', pinned: true, effectiveFrom: '2027-01-05' }),
      boardNotice({ id: 'n-latest', title: 'Latest gate change', effectiveFrom: '2027-01-05' }),
      { type: 'SCHOOL_NEWS', id: 'news-1', title: 'A new student is joining Full Day (4Y)!', body: 'Starting Tue 5 Jan 2027.', at: '2027-01-01T01:00:00Z', pinned: true, waiting: false, seen: true, category: NEW_STUDENTS },
    ]);
    show('/teachers/t-me/notices', <TeacherNoticesPage />, '/teachers/:id/notices');
    expect(await screen.findByText('Pinned rota')).toBeTruthy();
    expect(screen.getByText('Latest gate change')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Effective');
  });

  it('puts the day in the reading view’s time line beside when it was posted — and nothing extra with no date', async () => {
    atMalaysia('2027-01-02T02:00:00Z');
    fake.fetchNotice.mockResolvedValue(notice({ postedAt: '2026-12-01T02:00:00Z', effectiveFrom: '2027-01-05' }));
    const r = show('/teachers/t-me/notices/n1', <NoticeDetailPage />, '/teachers/:id/notices/:noticeId');
    expect(await screen.findByText('1 Dec 2026, 10:00 AM · Effective 5 Jan')).toBeTruthy();
    r.unmount();
    fake.fetchNotice.mockResolvedValue(notice({ postedAt: '2026-12-01T02:00:00Z' }));
    show('/teachers/t-me/notices/n1', <NoticeDetailPage />, '/teachers/:id/notices/:noticeId');
    expect(await screen.findByText('1 Dec 2026, 10:00 AM')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Effective');
  });
});

describe('Staff notices — Effective from where posters see it (BR-NB-146; AC-NB-142)', () => {
  it('shows “Effective 5 Jan” with the other dates on every HRMS list — Current, Drafts and Past — and nothing on a row with no date', async () => {
    atMalaysia('2027-01-02T02:00:00Z');
    fake.poster = true;
    fake.fetchManagedNotices.mockResolvedValue({
      notices: [
        managed({ id: 'c1', title: 'Current with date', effectiveFrom: '2027-01-05' }),
        managed({ id: 'c2', title: 'Current without date' }),
        managed({ id: 'd1', title: 'Draft with date', status: 'DRAFT', postedAt: null, postedByName: null, effectiveFrom: '2027-01-05' }),
        managed({ id: 'p1', title: 'Past with date', current: false, effectiveFrom: '2026-12-15' }),
      ],
      deletions: [],
    });
    show('/hr/staff-notices', <StaffNoticesAdminPage />, '/hr/staff-notices');
    const rowOf = async (title: string) => (await screen.findByRole('link', { name: title })).closest('tr')!;
    expect((await rowOf('Current with date')).textContent).toContain('Effective 5 Jan');
    expect((await rowOf('Current without date')).textContent).not.toContain('Effective');
    fireEvent.click(screen.getByRole('tab', { name: /Drafts/ }));
    expect((await rowOf('Draft with date')).textContent).toContain('Effective 5 Jan');
    fireEvent.click(screen.getByRole('tab', { name: /Past/ }));
    expect((await rowOf('Past with date')).textContent).toContain('Effective 15 Dec 2026');
  });

  it('shows it on HRMS’s page for the notice, after Show until', async () => {
    atMalaysia('2027-01-02T02:00:00Z');
    fake.poster = true;
    fake.fetchNotice.mockResolvedValue(notice({ showUntil: '2027-01-31', effectiveFrom: '2027-01-05' }));
    show('/hr/staff-notices/n1', <StaffNoticeAdminDetailPage />, '/hr/staff-notices/:noticeId');
    expect(await screen.findByText('Until 31 Jan · Effective 5 Jan')).toBeTruthy();
  });
});

describe('Staff notices — the Effective from field on the form (BR-NB-143, 144; AC-NB-140, 143)', () => {
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New pick-up procedure' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Parents collect at gate B.' } });
  };

  it('comes right after “Ask staff to confirm”, empty on a new notice, and posts a day before today as chosen', async () => {
    atMalaysia('2026-12-03T02:00:00Z');
    fake.poster = true;
    fake.createNotice.mockResolvedValue({ id: 'n9' });
    show('/teachers/t-me/notices/new', <NoticeFormPage />, '/teachers/:id/notices/new');
    await screen.findByRole('button', { name: 'Post' });
    const field = screen.getByLabelText('Effective from (optional)') as HTMLInputElement;
    expect(field.value).toBe('');
    const confirmSwitch = screen.getByText('Ask staff to confirm');
    expect(confirmSwitch.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText('Show until').compareDocumentPosition(field) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    fill();
    fireEvent.change(field, { target: { value: '2026-12-01' } });
    expect((screen.getByRole('button', { name: 'Post' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(fake.createNotice).toHaveBeenCalledTimes(1));
    expect(fake.createNotice.mock.calls[0][0]).toMatchObject({ effectiveFrom: '2026-12-01' });
  });

  it('posts a notice with no Effective from as none', async () => {
    fake.poster = true;
    fake.createNotice.mockResolvedValue({ id: 'n9' });
    show('/teachers/t-me/notices/new', <NoticeFormPage />, '/teachers/:id/notices/new');
    await screen.findByRole('button', { name: 'Post' });
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(fake.createNotice).toHaveBeenCalledTimes(1));
    expect(fake.createNotice.mock.calls[0][0]).toMatchObject({ effectiveFrom: null });
  });

  it('opens an edit with the saved day, and saves a moved day — or none once Clear is pressed', async () => {
    fake.poster = true;
    fake.fetchNotice.mockResolvedValue(notice({ effectiveFrom: '2027-01-05' }));
    fake.editNotice.mockResolvedValue(undefined);
    const r = show('/teachers/t-me/notices/n1/edit', <NoticeFormPage />, '/teachers/:id/notices/:noticeId/edit');
    const field = await screen.findByLabelText('Effective from (optional)') as HTMLInputElement;
    await waitFor(() => expect(field.value).toBe('2027-01-05'));
    fireEvent.change(field, { target: { value: '2027-01-12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.editNotice).toHaveBeenCalledTimes(1));
    expect(fake.editNotice.mock.calls[0][1]).toMatchObject({ effectiveFrom: '2027-01-12' });
    r.unmount();

    show('/teachers/t-me/notices/n1/edit', <NoticeFormPage />, '/teachers/:id/notices/:noticeId/edit');
    await waitFor(() => expect((screen.getByLabelText('Effective from (optional)') as HTMLInputElement).value).toBe('2027-01-05'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear Effective from' }));
    expect((screen.getByLabelText('Effective from (optional)') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.editNotice).toHaveBeenCalledTimes(2));
    expect(fake.editNotice.mock.calls[1][1]).toMatchObject({ effectiveFrom: null });
  });
});
