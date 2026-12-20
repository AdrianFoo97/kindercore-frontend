import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff app → Rewards: how a person leaves a reward's page and a redeemed reward's page. The top bar's Back chevron is
// the way out — there is no "Back to catalog", "Redeem for …" or "Done" button any more (the designer's rebuild,
// UI-CONVENTIONS §5); the catalogue is the All rewards screen (BR-PTS-71, 132), so a reward that is gone offers "Back to
// rewards", which falls back to that screen (BR-PTS-133). Rewards opens from a Home tile and from the bell, so leaving goes back through real history to
// wherever the person came from, never pushes a fresh copy of a screen (points-rewards.md BR-PTS-29, AC-PTS-16).
// Only the points requests are faked (no server here); the pages and the real top bar render for real.

const api = vi.hoisted(() => ({
  catalog: [] as unknown[],
  mine: [] as unknown[],
  redeemed: [] as string[],
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRewardCatalog: async () => api.catalog,
  fetchTeacherPoints: async () => ({
    balance: { current: 500, earnedThisMonth: 0, lifetimeEarned: 500 }, pointsLastSeenAt: null, name: 'Amelia',
  }),
  redeemReward: async (_teacherId: string, rewardId: string) => { api.redeemed.push(rewardId); return { id: 'm-1' }; },
  fetchMyRewards: async () => api.mine,
}));
// The top bar's bell and More menu load their own data; they play no part in going back.
vi.mock('../../components/common/NotificationBell.js', () => ({ default: () => null }));
vi.mock('../../components/common/StaffMoreMenu.js', () => ({ default: () => null }));
vi.mock('../../pages/manage/useManagerAreas.js', () => ({ useManagerAreas: () => ({ groups: [], loading: false }), MANAGER_HOME: '/manage' }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: TeacherRewardDetailsPage } = await import('../../pages/TeacherRewardDetailsPage.js');
const { default: TeacherRedeemedRewardPage } = await import('../../pages/TeacherRedeemedRewardPage.js');
const { default: TeacherTopBar } = await import('../../components/common/TeacherTopBar.js');

const COFFEE = {
  id: 'r-1', icon: 'gift', label: 'Coffee voucher', sub: null, cost: 100, stock: 'in', category: 'treats', active: true,
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
};
const MY_COFFEE = {
  id: 'm-1', teacherId: 't-1', rewardId: 'r-1', label: 'Coffee voucher', icon: 'gift', pointsSpent: 100, status: 'pending',
  voucherCode: null, redemptionCode: 'RC-1', instructions: null, redeemedDate: '2026-12-01', createdAt: '2026-12-01T02:00:00Z',
  updatedAt: '2026-12-01T02:00:00Z',
};

/** Where the app is now, and how it got there: POP = went back through history, PUSH = a new screen, REPLACE = swapped. */
function Here() {
  const { pathname, search } = useLocation();
  return <output>Now at {pathname}{search} by {useNavigationType()}</output>;
}

/** The app's history, last entry showing: the screens the person opened before this one, then this one. */
const openAfter = (history: string[]) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      <TeacherTopBar />
      <Routes>
        <Route path="/teachers/:id/rewards/catalog/:rewardId" element={<TeacherRewardDetailsPage />} />
        <Route path="/teachers/:id/rewards/my/:redemptionId" element={<TeacherRedeemedRewardPage />} />
        <Route path="*" element={<p>Another screen</p>} />
      </Routes>
      <Here />
    </MemoryRouter>
  </QueryClientProvider>,
);
/** Opened straight from a link or after a refresh: nothing in the app to go back to. */
const openDirectly = (path: string) => openAfter([path]);
const where = () => screen.getByRole('status').textContent;

beforeEach(() => {
  api.catalog = [COFFEE]; api.mine = [MY_COFFEE]; api.redeemed = [];
  // Signed in as the owner of these points.
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'amelia@kindertech.test', name: 'Amelia', role: 'USER', teacherId: 't-1' }));
});

describe('Staff Rewards — leaving a reward’s page', () => {
  it('after redeeming, opens the redeemed reward in place of the reward’s page, so the top bar’s Back skips the page already used', async () => {
    openAfter(['/teachers/t-1/rewards', '/teachers/t-1/rewards/catalog/r-1']);
    fireEvent.click(await screen.findByRole('button', { name: 'Redeem' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Redeem' }));
    // The redeemed reward's page opens in place of the reward's page …
    expect(await screen.findByText('Reference RC-1')).toBeTruthy();
    expect(where()).toBe('Now at /teachers/t-1/rewards/my/m-1 by REPLACE');
    expect(api.redeemed).toEqual(['r-1']);
    // … so Back lands on Rewards, not on the reward's page again.
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(where()).toBe('Now at /teachers/t-1/rewards by POP');
  });

  it('has no “Back to catalog”, “Redeem for …” or “Done” button — the top bar’s Back returns to where the reward was opened from', async () => {
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/catalog/r-1']);
    await screen.findByRole('heading', { name: 'Coffee voucher' });
    for (const gone of [/^Back to/, /^Redeem for/, /^Done$/]) expect(screen.queryByRole('button', { name: gone }), String(gone)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(where()).toBe('Now at /teachers/t-1/home by POP');
  });

  it('on a reward that is gone, “Back to rewards” — never “Back to catalog” — goes back through history, or to the All rewards screen in place of it when opened directly (AC-PTS-91, 150)', async () => {
    api.catalog = [];
    const first = openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/catalog/r-gone']);
    await screen.findByRole('heading', { name: 'Reward not found' });
    expect(screen.queryByRole('button', { name: 'Back to catalog' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to rewards' }));
    expect(where()).toBe('Now at /teachers/t-1/home by POP');
    first.unmount();

    openDirectly('/teachers/t-1/rewards/catalog/r-gone');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to rewards' }));
    expect(where()).toBe('Now at /teachers/t-1/rewards/catalog by REPLACE');
  });

  it('in the Settings preview, a gone reward’s “Back to rewards” opened directly goes to the All rewards screen still as the preview (BR-PTS-133, 137)', async () => {
    api.catalog = [];
    openDirectly('/teachers/t-1/rewards/catalog/r-gone?preview=1');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to rewards' }));
    expect(where()).toBe('Now at /teachers/t-1/rewards/catalog?preview=1 by REPLACE');
  });
});

describe('Staff Rewards — leaving a redeemed reward’s page', () => {
  it('has no Done or “Back to …” button — the top bar’s Back returns to where it was opened from (Rewards, Home or the bell)', async () => {
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/my/m-1']);
    await screen.findByText('Reference RC-1');
    for (const gone of [/^Back to/, /^Done$/]) expect(screen.queryByRole('button', { name: gone }), String(gone)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(where()).toBe('Now at /teachers/t-1/home by POP');
  });

  it('on a redeemed reward that is gone, “Back to rewards” goes back through history, or to Rewards in place of it when opened directly', async () => {
    api.mine = [];
    const first = openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/my/m-gone']);
    await screen.findByRole('heading', { name: 'Reward not found' });
    fireEvent.click(screen.getByRole('button', { name: 'Back to rewards' }));
    expect(where()).toBe('Now at /teachers/t-1/home by POP');
    first.unmount();

    openDirectly('/teachers/t-1/rewards/my/m-gone');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to rewards' }));
    expect(where()).toBe('Now at /teachers/t-1/rewards by REPLACE');
  });

  it('in the Settings preview, a gone redeemed reward’s “Back to rewards” opened directly goes to Rewards still as the preview (BR-PTS-137)', async () => {
    api.mine = [];
    openDirectly('/teachers/t-1/rewards/my/m-gone?preview=1');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to rewards' }));
    expect(where()).toBe('Now at /teachers/t-1/rewards?preview=1 by REPLACE');
  });
});
