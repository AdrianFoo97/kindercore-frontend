import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → Points & rewards: each reward's RM value in the Reward catalog (points-rewards.md BR-PTS-26 c, g; AC-PTS-96).
// A Value column ("RM 1,200.00"); a reward with none shows "Not set" with an amber flag, never dimmed even on an inactive
// row; on a phone the value goes on a line under the name instead of a column. While any reward has no value, an amber
// note at the top says how many — or names the one — with a link to set them; it goes once the last is set.
// The requests are faked (no server here); the page renders for real.

type Reward = { id: string; label: string; rmValue: string | null; active?: boolean; cost?: number };
const api = vi.hoisted(() => ({ rewards: [] as unknown[], mobile: false }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchAllEarningRules: async () => [],
  fetchAllRewards: async () => api.rewards,
}));
vi.mock('../../api/planner.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-9', name: 'Amelia' }],
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: api.mobile, isTablet: api.mobile, width: api.mobile ? 390 : 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PointsRewardsSettingsPage } = await import('../../pages/settings/PointsRewardsSettingsPage.js');

const item = ({ id, label, rmValue, active = true, cost = 100 }: Reward) => ({
  id, icon: 'gift', label, sub: null, cost, rmValue, stock: 'in', category: 'other', active,
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
});
/** AC-PTS-96: a weekend getaway worth RM 800, and seven rewards with no value — one of them inactive. */
const EIGHT: Reward[] = [
  { id: 'r-getaway', label: 'Weekend getaway', rmValue: '800.00', cost: 4000 },
  ...['Coffee voucher', 'Movie ticket', 'Lunch voucher', 'Book voucher', 'Spa voucher', 'Extra leave day'].map((label, i) => ({ id: `r-${i}`, label, rmValue: null })),
  { id: 'r-retired', label: 'Retired mug', rmValue: null, active: false },
];
const AMBER = 'rgb(180, 83, 9)';

function Here() {
  const { pathname } = useLocation();
  return <p>Now at {pathname}</p>;
}
let client: QueryClient;
function open(rewards: Reward[]) {
  api.rewards = rewards.map(item);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/settings/points-rewards']}>
        <Routes>
          <Route path="/settings/points-rewards" element={<PointsRewardsSettingsPage />} />
          <Route path="*" element={<Here />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** The catalogue row for a reward, found by its name. */
const rowOf = (label: string) => screen.getByText(label, { selector: '#reward-catalog *' }).closest('.prs-row') as HTMLElement;
/** The note at the top about rewards with no RM value, or null. */
const note = () => screen.queryAllByRole('note').find(n => n.textContent?.includes('RM value')) ?? null;

beforeEach(() => { api.mobile = false; });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Settings — the reward catalogue’s RM values (AC-PTS-96)', () => {
  it('shows “RM 800.00” in the Value column for a reward worth RM 800, and “Not set” with an amber flag for each of the seven with none — the inactive one included', async () => {
    open(EIGHT);
    await screen.findByText('Weekend getaway', { selector: '#reward-catalog *' });
    const catalog = document.getElementById('reward-catalog')!;
    expect(within(catalog).getByText('Value')).toBeTruthy();
    expect(within(rowOf('Weekend getaway')).getByText('RM 800.00')).toBeTruthy();
    const notSet = within(catalog).getAllByText('Not set');
    expect(notSet).toHaveLength(7);
    for (const cell of notSet) {
      expect(cell.style.color).toBe(AMBER);
      expect(cell.querySelector('svg'), 'the flag, so it isn’t colour alone').not.toBeNull();
      expect(cell.getAttribute('title')).toBe('No RM value yet. Edit the reward to add one.');
    }
    expect(within(rowOf('Retired mug')).getByText('Not set')).toBeTruthy();
  });

  it('never dims “Not set” on an inactive reward, while a value on an inactive reward dims with its row', async () => {
    open([{ id: 'r-off', label: 'Retired mug', rmValue: null, active: false }, { id: 'r-off2', label: 'Retired pen', rmValue: '5.00', active: false }]);
    const notSet = within(await screen.findByText('Retired mug', { selector: '#reward-catalog *' }).then(() => rowOf('Retired mug'))).getByText('Not set');
    expect(notSet.parentElement!.style.opacity).toBe('1');
    expect(within(rowOf('Retired pen')).getByText('RM 5.00').parentElement!.style.opacity).toBe('0.5');
  });

  it('shows a value of RM 1,200 with a thousands comma and two decimals', async () => {
    open([{ id: 'r-big', label: 'Tablet', rmValue: '1200.00' }]);
    await screen.findByText('Tablet', { selector: '#reward-catalog *' });
    expect(within(rowOf('Tablet')).getByText('RM 1,200.00')).toBeTruthy();
  });

  it('says at the top how many rewards have no RM value — 7 of 8 — and the note goes once the last value is set', async () => {
    open(EIGHT);
    await waitFor(() => expect(note()).not.toBeNull());
    expect(note()!.textContent).toContain('7 rewards have no RM value. Their redemptions are recorded without one.');
    expect(within(note()!).getByRole('button', { name: 'Show rewards' })).toBeTruthy();
    // HR sets the last values; the list is read again after a save.
    api.rewards = EIGHT.map(r => item({ ...r, rmValue: r.rmValue ?? '10.00' }));
    await client.invalidateQueries({ queryKey: ['points-rewards'] });
    await waitFor(() => expect(note()).toBeNull());
    expect(screen.queryByText('Not set')).toBeNull();
  });

  it('names the only reward without an RM value, with a “Set value” link to its edit page', async () => {
    open([{ id: 'r-getaway', label: 'Weekend getaway', rmValue: '800.00' }, { id: 'r-coffee', label: 'Coffee voucher', rmValue: null }]);
    await waitFor(() => expect(note()).not.toBeNull());
    expect(note()!.textContent).toContain('Coffee voucher has no RM value. Its redemptions are recorded without one.');
    expect(note()!.textContent).not.toContain('rewards have');
    fireEvent.click(within(note()!).getByRole('link', { name: 'Set value' }));
    expect(screen.getByText('Now at /settings/points-rewards/edit/reward/r-coffee')).toBeTruthy();
  });

  it('“Show rewards” takes HR down to the Reward catalog and moves focus to its heading — without the smooth scroll when motion is reduced', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    open(EIGHT);
    await waitFor(() => expect(note()).not.toBeNull());
    fireEvent.click(within(note()!).getByRole('button', { name: 'Show rewards' }));
    const heading = screen.getByRole('heading', { name: 'Reward catalog' });
    expect(document.activeElement).toBe(heading);
    expect(scroll.mock.contexts[0]).toBe(heading);
    expect(scroll).toHaveBeenLastCalledWith({ behavior: 'smooth', block: 'start' });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    fireEvent.click(within(note()!).getByRole('button', { name: 'Show rewards' }));
    expect(scroll).toHaveBeenLastCalledWith({ behavior: 'auto', block: 'start' });
  });

  it('shows no note when every reward has an RM value, or when there are no rewards yet', async () => {
    const { unmount } = open([{ id: 'r-getaway', label: 'Weekend getaway', rmValue: '0.00' }]);
    await screen.findByText('Weekend getaway', { selector: '#reward-catalog *' });
    expect(note()).toBeNull();
    expect(within(rowOf('Weekend getaway')).getByText('RM 0.00')).toBeTruthy();
    unmount();
    open([]);
    await screen.findByText('No rewards yet');
    expect(note()).toBeNull();
  });

  it('on a phone, puts the value on a line under the reward’s name — “RM 800.00” or “No RM value” — instead of a Value column', async () => {
    api.mobile = true;
    open(EIGHT);
    await screen.findByText('Weekend getaway', { selector: '#reward-catalog *' });
    const catalog = document.getElementById('reward-catalog')!;
    expect(within(catalog).queryByText('Value')).toBeNull();
    expect(within(catalog).queryByText('Not set')).toBeNull();
    expect(within(rowOf('Weekend getaway')).getByText('RM 800.00')).toBeTruthy();
    const none = within(rowOf('Coffee voucher')).getByText('No RM value');
    expect(none.style.color).toBe(AMBER);
    expect(within(catalog).getAllByText('No RM value')).toHaveLength(7);
    expect(note()!.textContent).toContain('7 rewards have no RM value.');
  });
});
