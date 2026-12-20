import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RedemptionSummary } from '../../api/points.js';

// Settings → Points & rewards, the "To deliver" card (FB-102 F3; points-rewards.md BR-PTS-111; AC-PTS-129): how many
// rewards whole-school HR still has to deliver, how long the oldest has waited, and — first, in amber — how many are for
// leavers; the whole card opens Rewards to deliver. It replaces "Redemption tracking — Coming soon". A "Staff points ›"
// link opens Staff points. The page renders for real; the server's answers are faked; today is 18 December 2026.

const server = vi.hoisted(() => ({ summary: null as RedemptionSummary | null, asked: 0 }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchAllEarningRules: async () => [],
  fetchAllRewards: async () => [],
  fetchRedemptionSummary: async () => {
    server.asked += 1;
    if (!server.summary) throw new Error('offline');
    return server.summary;
  },
}));
vi.mock('../../api/planner.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [],
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PointsRewardsSettingsPage } = await import('../../pages/settings/PointsRewardsSettingsPage.js');

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-18T04:00:00Z')); });
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => { server.summary = null; server.asked = 0; });

function Here() {
  const { pathname } = useLocation();
  return <p>Now at {pathname}</p>;
}
function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/settings/points-rewards']}>
        <Routes>
          <Route path="/settings/points-rewards" element={<PointsRewardsSettingsPage />} />
          <Route path="*" element={<Here />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const card = (n: number) => screen.findByRole('link', { name: `To deliver: ${n}. Open Rewards to deliver` });

describe('Settings — Points & rewards: the “To deliver” card (AC-PTS-129)', () => {
  it('reads “To deliver 5, Oldest 17 days ago” and opens Rewards to deliver', async () => {
    server.summary = { toDeliver: 5, oldestRedeemedDate: '2026-12-01', forLeavers: 0 };
    open();
    const link = await card(5);
    expect(link.textContent).toBe('To deliver5Oldest 17 days ago');
    fireEvent.click(link);
    expect(screen.getByText('Now at /hr/rewards')).toBeInTheDocument();
  });

  it('says “1 for leavers” in amber, ahead of how old the oldest is', async () => {
    server.summary = { toDeliver: 5, oldestRedeemedDate: '2026-12-01', forLeavers: 1 };
    open();
    const link = await card(5);
    const leavers = screen.getByText('1 for leavers');
    expect(link).toContainElement(leavers);
    expect(link.textContent).not.toContain('Oldest');
    expect((leavers.parentElement as HTMLElement).style.color).toBe('rgb(180, 83, 9)');
  });

  it('reads “0, Nothing waiting” with nothing to deliver — still opening Rewards to deliver', async () => {
    server.summary = { toDeliver: 0, oldestRedeemedDate: null, forLeavers: 0 };
    open();
    expect((await card(0)).textContent).toBe('To deliver0Nothing waiting');
  });

  it('has no “Redemption tracking — Coming soon” card any more, and a “Staff points ›” link opens Staff points', async () => {
    server.summary = { toDeliver: 0, oldestRedeemedDate: null, forLeavers: 0 };
    open();
    await card(0);
    expect(screen.queryByText('Redemption tracking')).toBeNull();
    expect(screen.queryByText('Coming soon')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Grant points ›' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Staff points ›' }));
    expect(screen.getByText('Now at /hr/points')).toBeInTheDocument();
  });

  it('says “Couldn’t load.” with Retry — not a link — when the figures can’t be read, and asks again on Retry', async () => {
    open();
    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.getByText(/Couldn’t load\./)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open Rewards to deliver/ })).toBeNull();
    const before = server.asked;
    server.summary = { toDeliver: 2, oldestRedeemedDate: '2026-12-17', forLeavers: 0 };
    fireEvent.click(retry);
    expect((await card(2)).textContent).toBe('To deliver2Oldest yesterday');
    await waitFor(() => expect(server.asked).toBe(before + 1));
  });
});
