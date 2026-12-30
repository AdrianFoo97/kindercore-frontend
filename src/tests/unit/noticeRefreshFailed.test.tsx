import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

// Staff notices: a refresh that fails keeps the rows already on screen and adds one quiet "Couldn’t refresh …" line with
// Retry under them — never the "Couldn’t load …" card, which is only for a load that left nothing to show (UI-CONVENTIONS
// §5; staff-noticeboard.md §15). The read list (noticeFlows), the board and Past notices (noticeBoardLength) have their
// own tests; this covers the other pages sharing RefreshFailedLine: Drafts, a notice's History and HRMS → Staff notices.
// The pages render for real; the server is faked.

const fake = vi.hoisted(() => ({ drafts: vi.fn(), history: vi.fn(), manage: vi.fn() }));
vi.mock('../../api/staffNotices.js', async orig => ({
  ...(await orig<typeof import('../../api/staffNotices.js')>()),
  fetchDrafts: () => fake.drafts(),
  fetchNoticeHistory: () => fake.history(),
  fetchManagedNotices: () => fake.manage(),
  fetchUnread: async () => ({ unread: 0, waiting: 0 }),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../api/salary.js', async orig => ({ ...(await orig<typeof import('../../api/salary.js')>()), fetchDepartments: async () => [] }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: true, hasAnyModule: true, hasModule: () => true, hasView: () => true, loading: false }),
}));
vi.setConfig({ testTimeout: 15_000 });
const { NoticeDraftsPage } = await import('../../pages/staffNotices/TeacherNoticeSubPages.js');
const { default: NoticeHistory } = await import('../../pages/staffNotices/NoticeHistory.js');
const { default: StaffNoticesAdminPage } = await import('../../pages/staffNotices/StaffNoticesAdminPage.js');
const { STAFF_THEME } = await import('../../pages/staffNotices/NoticeParts.js');

const AT = '2026-12-30T02:00:00Z';
const PAGES: { name: string; what: string; row: string; answer: () => unknown; fetch: () => ReturnType<typeof vi.fn>; page: ReactNode; address: string; path: string }[] = [
  {
    name: 'Drafts', what: 'drafts', row: 'Sports day draft', fetch: () => fake.drafts,
    answer: () => [{ id: 'd1', title: 'Sports day draft', updatedAt: AT, updatedByName: 'Mei' }],
    page: <NoticeDraftsPage />, address: '/teachers/t-me/notices/drafts', path: '/teachers/:id/notices/drafts',
  },
  {
    name: 'a notice’s History', what: 'the history', row: 'Ana Lee', fetch: () => fake.history,
    answer: () => ({ events: [], noLongerInAudience: [{ name: 'Ana Lee', seenAt: AT, confirmedAt: null }] }),
    page: <NoticeHistory noticeId="n1" t={STAFF_THEME} />, address: '/history', path: '/history',
  },
  {
    name: 'HRMS → Staff notices', what: 'notices', row: 'Fire drill on Friday', fetch: () => fake.manage,
    answer: () => ({
      deletions: [],
      notices: [{
        id: 'n1', status: 'POSTED', title: 'Fire drill on Friday', audience: { everyone: true, branchIds: [], departmentIds: [] },
        pinned: false, asksConfirm: false, showUntil: null, effectiveFrom: null, current: true, postedAt: AT, postedByName: 'Mei',
        updatedAt: AT, updatedByName: null, withdrawnAt: null, counts: { total: 10, seen: 4, confirmed: 0 },
        category: { id: 'c1', name: 'Announcement', icon: 'bullhorn', color: '#7c3aed' },
      }],
    }),
    page: <StaffNoticesAdminPage />, address: '/hr/staff-notices', path: '/hr/staff-notices',
  },
];

beforeEach(() => {
  for (const f of Object.values(fake)) f.mockReset();
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', role: 'ADMIN', teacherId: 't-me' }));
});

describe('Staff notices — a failed refresh keeps the rows, with “Couldn’t refresh …” under them', () => {
  // One check, page by page (plain it() names so the Test Catalog sees each).
  async function keepsRowsOn(p: (typeof PAGES)[number]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    p.fetch().mockResolvedValue(p.answer());
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[p.address]}><Routes><Route path={p.path} element={p.page} /></Routes></MemoryRouter>
      </QueryClientProvider>,
    );
    expect((await screen.findAllByText(p.row, {}, { timeout: 5000 })).length).toBeGreaterThan(0);

    p.fetch().mockRejectedValue(new Error('offline'));
    await act(async () => { await client.refetchQueries(); });
    const line = await screen.findByText(new RegExp(`^Couldn’t refresh ${p.what}\\.`), {}, { timeout: 5000 });
    expect(screen.getAllByText(p.row).length).toBeGreaterThan(0); // the rows are still there
    expect(screen.queryByText(/^Couldn’t load /)).toBeNull();

    p.fetch().mockResolvedValue(p.answer());
    fireEvent.click(within(line.closest('[role="status"]') as HTMLElement).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText(/^Couldn’t refresh /)).toBeNull());
    expect(screen.getAllByText(p.row).length).toBeGreaterThan(0);
  }
  const page = (name: string) => PAGES.find(x => x.name === name)!;

  it('keeps the rows on Drafts when reading them again fails, adds “Couldn’t refresh drafts.” with Retry, and Retry clears it', () => keepsRowsOn(page('Drafts')));
  it('keeps a notice’s History when reading it again fails, adds “Couldn’t refresh the history.” with Retry, and Retry clears it', () => keepsRowsOn(page('a notice’s History')));
  it('keeps the rows on HRMS → Staff notices when reading them again fails, adds “Couldn’t refresh notices.” with Retry, and Retry clears it', () => keepsRowsOn(page('HRMS → Staff notices')));
});
