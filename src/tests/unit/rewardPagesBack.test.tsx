import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff app → Rewards: the buttons on a reward's page ("Back to catalog" / "Back to rewards", Redeem) and on a redeemed
// reward's page (Done). Rewards opens from a Home tile and from the bell, so these go back through real history to
// wherever the person came from, never push a fresh copy of a screen (points-rewards.md BR-PTS-29, AC-PTS-16). Only the
// points requests are faked (no server here); the pages render for real.

const api = vi.hoisted(() => ({
  catalog: [] as unknown[],
  redeemed: [] as string[],
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRewardCatalog: async () => api.catalog,
  fetchTeacherPoints: async () => ({ balance: { current: 500, earnedThisMonth: 0, lifetimeEarned: 500 }, goal: null, pointsLastSeenAt: null }),
  redeemReward: async (_teacherId: string, rewardId: string) => { api.redeemed.push(rewardId); return { id: 'm-1' }; },
  fetchMyRewards: async () => [{
    id: 'm-1', teacherId: 't-1', rewardId: 'r-1', label: 'Coffee voucher', icon: 'gift', pointsSpent: 100, status: 'pending',
    voucherCode: null, redemptionCode: 'RC-1', instructions: null, redeemedDate: '2026-12-01', createdAt: '2026-12-01T02:00:00Z',
    updatedAt: '2026-12-01T02:00:00Z',
  }],
}));
const { default: TeacherRewardDetailsPage } = await import('../../pages/TeacherRewardDetailsPage.js');
const { default: TeacherRedeemedRewardPage } = await import('../../pages/TeacherRedeemedRewardPage.js');

const COFFEE = {
  id: 'r-1', icon: 'gift', label: 'Coffee voucher', sub: null, cost: 100, stock: 'in', category: 'treats', active: true,
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
};

/** Where the app is now, and how it got there: POP = went back through history, PUSH = a new screen, REPLACE = swapped. */
function Here() {
  const { pathname, search } = useLocation();
  return <p>Now at {pathname}{search} by {useNavigationType()}</p>;
}

/** The app's history, last entry showing: the screens the person opened before this one, then this one. */
const openAfter = (history: string[]) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      <Routes>
        <Route path="/teachers/:id/rewards/catalog/:rewardId" element={<TeacherRewardDetailsPage />} />
        <Route path="/teachers/:id/rewards/my/:redemptionId" element={<TeacherRedeemedRewardPage />} />
        <Route path="*" element={<Here />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
/** Opened straight from a link or after a refresh: nothing in the app to go back to. */
const openDirectly = (path: string) => openAfter([path]);

beforeEach(() => { api.catalog = [COFFEE]; api.redeemed = []; });

describe('Staff Rewards — a reward’s page', () => {
  it('“Back to catalog” returns to the screen the reward was opened from, going back rather than adding a new screen', async () => {
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/catalog/r-1']);
    fireEvent.click(await screen.findByRole('button', { name: 'Back to catalog' }));
    expect(screen.getByText('Now at /teachers/t-1/home by POP')).toBeTruthy();
  });

  it('opened directly, “Back to catalog” or “Back to rewards” goes to that screen in place of the reward, so Back doesn’t return to it', async () => {
    openDirectly('/teachers/t-1/rewards/catalog/r-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to catalog' }));
    expect(screen.getByText('Now at /teachers/t-1/rewards/catalog by REPLACE')).toBeTruthy();
  });

  it('on a reward that is gone, “Back to rewards” still goes back through history, or to Rewards when opened directly', async () => {
    api.catalog = [];
    const first = openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/catalog/r-gone?from=rewards']);
    await screen.findByText('Reward not found');
    fireEvent.click(screen.getByRole('button', { name: 'Back to rewards' }));
    expect(screen.getByText('Now at /teachers/t-1/home by POP')).toBeTruthy();
    first.unmount();

    openDirectly('/teachers/t-1/rewards/catalog/r-gone?from=rewards');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to rewards' }));
    expect(screen.getByText('Now at /teachers/t-1/rewards by REPLACE')).toBeTruthy();
  });

  it('after redeeming, opens the redeemed reward in place of the reward’s page, so Back skips the page already used', async () => {
    openAfter(['/teachers/t-1/rewards/catalog', '/teachers/t-1/rewards/catalog/r-1']);
    fireEvent.click(await screen.findByRole('button', { name: 'Redeem for 100 pts' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Redeem for 100 pts' }));
    // The redeemed reward's page opens …
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
    expect(api.redeemed).toEqual(['r-1']);
    // … and going back from it lands on the catalog, not on the reward's page again.
    expect(screen.getByText('Now at /teachers/t-1/rewards/catalog by POP')).toBeTruthy();
  });
});

describe('Staff Rewards — a redeemed reward’s page', () => {
  it('Done returns to the screen it was opened from (Rewards, Home or the bell), going back rather than adding a new screen', async () => {
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/my/m-1']);
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
    expect(screen.getByText('Now at /teachers/t-1/home by POP')).toBeTruthy();
  });

  it('opened directly, Done goes to Rewards in place of the redeemed reward', async () => {
    openDirectly('/teachers/t-1/rewards/my/m-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
    expect(screen.getByText('Now at /teachers/t-1/rewards by REPLACE')).toBeTruthy();
  });
});
