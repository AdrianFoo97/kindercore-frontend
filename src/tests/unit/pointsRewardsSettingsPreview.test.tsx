import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → Points & rewards: the page lists every rule and reward from the whole-school HR "manage" lists — retired
// ones too — and "Preview teacher view" opens a staff member's Rewards as a preview (?preview=1), so the person
// previewing can't redeem or set a goal on someone else's points (points-rewards.md BR-PTS-33, 34; ADR 0037).
// The requests are faked (no server here); the page renders for real.

const api = vi.hoisted(() => ({ staffRulesRead: 0, staffRewardsRead: 0 }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchAllEarningRules: async () => [{
    id: 'rule-off', icon: 'star', label: 'Retired rule', description: null, amount: 5, category: 'other', active: false,
    createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
  }],
  fetchAllRewards: async () => [{
    id: 'r-off', icon: 'gift', label: 'Retired prize', sub: null, cost: 10, stock: 'in', category: 'other', active: false,
    createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
  }],
  // The staff lists (live only) — Settings must not read these.
  fetchEarningRules: async () => { api.staffRulesRead++; return []; },
  fetchRewardCatalog: async () => { api.staffRewardsRead++; return []; },
}));
vi.mock('../../api/planner.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-9', name: 'Amelia' }],
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PointsRewardsSettingsPage } = await import('../../pages/settings/PointsRewardsSettingsPage.js');

function Here() {
  const { pathname, search } = useLocation();
  return <p>Now at {pathname}{search}</p>;
}

describe('Settings — Points & rewards', () => {
  it('lists retired rules and rewards from the manage lists, and “Preview teacher view” opens a staff member’s Rewards as a preview', async () => {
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
    expect((await screen.findAllByText('Retired rule')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Retired prize')).length).toBeGreaterThan(0);
    expect(api).toEqual({ staffRulesRead: 0, staffRewardsRead: 0 });
    fireEvent.click(await screen.findByRole('link', { name: /Preview teacher view/ }));
    expect(screen.getByText('Now at /teachers/t-9/rewards?preview=1')).toBeTruthy();
  });
});
