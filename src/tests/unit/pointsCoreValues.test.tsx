import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PointTransaction } from '../../api/points.js';
import { joinNames } from '../../utils/coreValues.js';

// The core values a grant was given for, on its row (ADR 0044; points-rewards.md BR-PTS-159, 160; AC-PTS-178 to 180 — the
// screen's half): on the person's own Point history and on HR's page of them (Staff points), computer and phone. Nothing shows
// on a row without any: another reason, a deduction, a redemption, points from before this. Only the server's answers, the
// reader's access and the screen size are faked.

const server = vi.hoisted(() => ({ history: [] as unknown[], mobile: false }));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchTeacherPoints: async () => ({
    balance: { current: 60, earnedThisMonth: 60, lifetimeEarned: 60 }, pointsLastSeenAt: null, name: 'Aisyah', fullName: 'Aisyah binti Rahman',
    positionName: 'Teacher', branchNames: ['Main'], lastWorkingDay: null, hasLeft: false, viewer: { changeRefusal: null },
  }),
  fetchTransactions: async () => server.history,
  fetchPointChanges: async () => [],
  fetchStaffPoints: async () => ({ staff: [], leftCount: 0, viewer: { canGrant: true, scope: 'all', onStaff: false } }),
}));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: true, hasAnyModule: true, loading: false, hasModule: () => true, hasView: () => true }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: server.mobile, isTablet: false, width: server.mobile ? 390 : 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PointHistoryPage } = await import('../../pages/rewards/PointHistoryPage.js');
const { default: StaffPointsPage } = await import('../../pages/hr/points/StaffPointsPage.js');

const tx = (id: string, label: string, over: Partial<PointTransaction> = {}): PointTransaction => ({
  id, teacherId: 't-ai', kind: 'earned', label, delta: 20, balanceAfter: 20, date: '2026-12-10', ruleId: null, redemptionId: null, note: null,
  createdByName: null, was: null, createdAt: '2026-12-10T02:00:00Z', ...over,
});
const KINDNESS = { id: 'cv-1', name: 'Kindness', icon: 'hand-heart' };
const RESPECT = { id: 'cv-2', name: 'Respect', icon: 'scales' };
const ROWS = [
  tx('1', 'Helped a colleague', { coreValues: [KINDNESS, RESPECT] }),
  tx('2', 'On time', { coreValues: [KINDNESS] }),
  tx('3', 'Sports day', { coreValues: null }),
  tx('4', 'Late twice', { kind: 'deducted', delta: -5, coreValues: null }),
  tx('5', 'Coffee', { kind: 'redeemed', delta: -5, coreValues: null }),
  // As an older server sends it: no such field at all.
  tx('6', 'Great term'),
];
function open(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/teachers/:id/rewards/history" element={<PointHistoryPage />} />
          <Route path="/hr/points/:teacherId" element={<StaffPointsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** A history row: on HR's page the one its ⋯ is in (a table row, or a phone's row); in Point history the list item. */
const rowOf = (label: string) => {
  const menu = screen.queryByRole('button', { name: new RegExp(`^Actions for (.*: )?${label}$`) });
  return menu ? menu.closest('tr') ?? menu.parentElement! : screen.getByText(new RegExp(`${label}$`)).closest('li')!;
};
/** What each row says about core values. */
const valuesByRow = () => ROWS.map(r => {
  const line = rowOf(r.label);
  return line.textContent!.match(/Core values: (Kindness(?:(?:\u00A0· |, )Respect)?)/)?.[1] ?? (/core value/i.test(line.textContent!) ? 'says something' : null);
});
/** HR's page names them only, joined with a dot (BR-PTS-277); the staff app draws each with its icon, read out with commas. */
const EXPECTED = ['Kindness\u00A0· Respect', 'Kindness', null, null, null, null];
const EXPECTED_STAFF = ['Kindness, Respect', 'Kindness', null, null, null, null];
/** The icons drawn on a row, by Font Awesome name. */
const iconsOn = (label: string) => [...rowOf(label).querySelectorAll('svg[data-icon]')].map(s => s.getAttribute('data-icon'));

beforeEach(() => {
  server.history = ROWS; server.mobile = false;
  localStorage.setItem('user', JSON.stringify({ id: 'u-ai', email: 'ai@example.test', name: 'Aisyah', role: 'USER', teacherId: 't-ai' }));
});

describe('The core values points were given for', () => {
  it('show on the grant’s row in the person’s Point history, and nothing on a row without any (AC-PTS-178, 180)', async () => {
    open('/teachers/t-ai/rewards/history');
    await screen.findByText('Helped a colleague');
    expect(valuesByRow()).toEqual(EXPECTED_STAFF);
  });

  it('draw each value with its own icon in the person’s Point history, hidden from screen readers — and none on HR’s page (BR-PTS-275, 277; AC-PTS-302, 309)', async () => {
    const page = open('/teachers/t-ai/rewards/history');
    await screen.findByText('Helped a colleague');
    expect(iconsOn('Helped a colleague')).toEqual(expect.arrayContaining(['hand-holding-heart', 'scale-balanced']));
    for (const svg of rowOf('Helped a colleague').querySelectorAll('svg[data-icon="hand-holding-heart"]')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    page.unmount();
    localStorage.setItem('user', JSON.stringify({ id: 'u-boss', email: 'boss@example.test', name: 'Boss', role: 'ADMIN', teacherId: null }));
    open('/hr/points/t-ai');
    await screen.findByText('Helped a colleague');
    expect(iconsOn('Helped a colleague')).not.toEqual(expect.arrayContaining(['hand-holding-heart']));
    expect(iconsOn('Helped a colleague')).not.toContain('heart');
  });

  it('show on the grant’s row on HR’s page of the person, on a computer and on a phone, and nothing on a row without any (AC-PTS-178, 180)', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-boss', email: 'boss@example.test', name: 'Boss', role: 'ADMIN', teacherId: null }));
    for (const mobile of [false, true]) {
      server.mobile = mobile;
      const page = open('/hr/points/t-ai');
      await screen.findByText('Helped a colleague');
      expect(valuesByRow(), mobile ? 'phone' : 'computer').toEqual(EXPECTED);
      page.unmount();
    }
  });

  it('are joined with a dot that never starts a line', () => {
    expect([joinNames(['Kindness', 'Respect', 'Love']), joinNames(['Kindness'])]).toEqual(['Kindness\u00A0· Respect\u00A0· Love', 'Kindness']);
  });
});

describe('A grant’s core values: no Chinese on staff screens for now (BR-PTS-282, 285; AC-PTS-322)', () => {
  const ZH_ROWS = [
    tx('1', 'Helped a colleague', { coreValues: [{ ...KINDNESS, nameZh: '仁爱' }, { ...RESPECT, nameZh: null }] }),
    tx('2', 'On time', { coreValues: [{ ...KINDNESS, nameZh: '  ' }] }),
  ];
  const zhOn = (label: string) => [...rowOf(label).querySelectorAll('[lang="zh"]')].map(z => z.textContent);

  it('shows each value in English only in the person’s Point history — “Kindness, Respect”, never “Kindness 仁爱” — while the staff app has no language switch', async () => {
    server.history = ZH_ROWS;
    open('/teachers/t-ai/rewards/history');
    await screen.findByText('Helped a colleague');
    expect(rowOf('Helped a colleague').textContent).toContain('Kindness, Respect');
    expect([zhOn('Helped a colleague'), zhOn('On time')]).toEqual([[], []]);
    expect(document.body.textContent).not.toContain('仁爱');
  });

  it('keeps HR’s page of the person in English only', async () => {
    server.history = ZH_ROWS;
    localStorage.setItem('user', JSON.stringify({ id: 'u-boss', email: 'boss@example.test', name: 'Boss', role: 'ADMIN', teacherId: null }));
    open('/hr/points/t-ai');
    await screen.findByText('Helped a colleague');
    expect(rowOf('Helped a colleague').textContent).toContain('Kindness\u00A0· Respect');
    expect(document.body.textContent).not.toContain('仁爱');
  });
});
