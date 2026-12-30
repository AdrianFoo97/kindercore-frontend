import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import APP from '../../App.tsx?raw';

// Settings → Earning rules and Settings → Rewards: getting in and out of their forms (points-rewards.md §6.11, BR-PTS-142,
// 143; AC-PTS-158, 159). Old Points & rewards addresses open the page they became; a saved or cancelled form goes back to
// where the person came from, or to its own list; a form never shows another form's typing or an old copy of an item; and
// an item is only called deleted when an up-to-date list says so. The real pages on a copy of the app's routes (checked
// against App.tsx); only the points requests are faked.

type Item = { id: string; label: string; [field: string]: unknown };
const api = vi.hoisted(() => ({
  rules: [] as Item[], rewards: [] as Item[],
  fetchRules: vi.fn(), fetchRewards: vi.fn(), createRule: vi.fn(), createReward: vi.fn(), updateRule: vi.fn(), updateReward: vi.fn(),
  toast: vi.fn((_message: string, _type?: string) => {}),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchAllEarningRules: api.fetchRules, fetchAllRewards: api.fetchRewards,
  createRule: api.createRule, createReward: api.createReward, updateRule: api.updateRule, updateReward: api.updateReward,
}));
const KINDNESS = { id: 'cv-2', name: 'Kindness' };
vi.mock('../../api/settings.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({ company_core_values: [{ id: 'cv-1', name: 'Integrity' }, KINDNESS] }),
}));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => ({ isAdmin: true, modules: [], views: [] }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: EarningRulesPage } = await import('../../pages/settings/points/EarningRulesPage.js');
const { default: RewardsSettingsPage } = await import('../../pages/settings/points/RewardsSettingsPage.js');
const { default: PointsItemPage } = await import('../../pages/settings/points/PointsItemPage.js');
const { default: PointsRewardsRedirect } = await import('../../pages/settings/points/PointsRewardsRedirect.js');

const DAY = '2026-12-01T02:00:00Z';
const rule = (id: string, label: string, amount = 50): Item => ({
  id, icon: 'star', label, description: 'Given when it is approved', amount, coreValues: [KINDNESS], active: true, createdAt: DAY, updatedAt: DAY,
});
const reward = (id: string, label: string, cost = 80): Item => ({
  id, icon: 'gift', label, sub: 'Any drink', cost, rmValue: '15.00', stock: 'limited', category: 'other', active: true, createdAt: DAY, updatedAt: DAY,
});

/** Where the app is now, and ways to leave a page that aren't on the page: the browser's Back, and a menu link. */
function Frame() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <p data-testid="here">{pathname}</p>
      <button onClick={() => navigate(-1)}>Browser back</button>
      <button onClick={() => navigate('/settings/company')}>Menu: Company</button>
      <button onClick={() => navigate('/settings/rewards/new')}>Jump to Add reward</button>
      <button onClick={() => navigate('/settings/earning-rules/r-2/edit')}>Jump to the second rule</button>
    </>
  );
}
let client: QueryClient;
/** The app after opening these addresses one after another (one address: opened directly, nothing behind it). */
function open(...history: string[]) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
        <Routes>
          <Route path="/settings/earning-rules" element={<EarningRulesPage />} />
          <Route path="/settings/earning-rules/new" element={<PointsItemPage kind="rule" />} />
          <Route path="/settings/earning-rules/:id/edit" element={<PointsItemPage kind="rule" />} />
          <Route path="/settings/rewards" element={<RewardsSettingsPage />} />
          <Route path="/settings/rewards/new" element={<PointsItemPage kind="reward" />} />
          <Route path="/settings/rewards/:id/edit" element={<PointsItemPage kind="reward" />} />
          <Route path="/settings/points-rewards/*" element={<PointsRewardsRedirect />} />
          <Route path="*" element={<p>Another screen</p>} />
        </Routes>
        <Frame />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const where = () => screen.getByTestId('here').textContent;
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const picked = (name: string) => (screen.getByRole('combobox', { name }) as HTMLSelectElement).value;
const heading = (name: string) => screen.findByRole('heading', { name, level: 1 });
/** A request that answers only when the test says so. */
function held<T>() {
  let finish: (v: T) => void = () => {};
  const promise = new Promise<T>(done => { finish = done; });
  return { promise, finish: (v: T) => act(async () => { finish(v); await promise; }) };
}
/** Lets everything already on its way arrive and be drawn, so "nothing moved" is checked after it could have. */
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 50)); });

beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.rules = [rule('r-1', 'First aid course'), rule('r-2', 'Open day helper', 200)];
  api.rewards = [reward('w-1', 'Coffee voucher'), reward('w-2', 'Movie ticket', 300)];
  api.fetchRules.mockImplementation(async () => api.rules);
  api.fetchRewards.mockImplementation(async () => api.rewards);
  api.createRule.mockImplementation(async (d: Item) => { api.rules = [...api.rules, { ...rule('r-new', ''), ...d }]; return { id: 'r-new' }; });
  api.createReward.mockImplementation(async (d: Item) => { api.rewards = [...api.rewards, { ...reward('w-new', ''), ...d }]; return { id: 'w-new' }; });
  api.updateRule.mockImplementation(async (id: string, d: object) => { api.rules = api.rules.map(r => (r.id === id ? { ...r, ...d } : r)); });
  api.updateReward.mockImplementation(async (id: string, d: object) => { api.rewards = api.rewards.map(r => (r.id === id ? { ...r, ...d } : r)); });
});

describe('Settings — old Points & rewards addresses', () => {
  it('opens Earning rules at the old page’s address (AC-PTS-158)', async () => {
    open('/settings/points-rewards');
    expect(await heading('Earning rules')).toBeInTheDocument();
    expect(where()).toBe('/settings/earning-rules');
  });

  it('opens the same form at the old addresses for adding a rule or a reward (AC-PTS-158)', async () => {
    for (const [old, now, title] of [
      ['add/rule', '/settings/earning-rules/new', 'Add earning rule'], ['add/reward', '/settings/rewards/new', 'Add reward'],
    ]) {
      const page = open(`/settings/points-rewards/${old}`);
      expect(await heading(title)).toBeInTheDocument();
      expect(where()).toBe(now);
      page.unmount();
    }
  });

  it('opens the form of the same rule or reward at its old address, with its details filled in (AC-PTS-158)', async () => {
    const first = open('/settings/points-rewards/edit/rule/r-2');
    expect(await heading('Edit earning rule')).toBeInTheDocument();
    expect(where()).toBe('/settings/earning-rules/r-2/edit');
    expect([box('Activity').value, box('Description').value, box('Happiness points granted').value, picked('Core values (optional)')])
      .toEqual(['Open day helper', 'Given when it is approved', '200', 'Kindness']);
    first.unmount();

    open('/settings/points-rewards/edit/reward/w-2');
    expect(await heading('Edit reward')).toBeInTheDocument();
    expect(where()).toBe('/settings/rewards/w-2/edit');
    expect([box('Reward name').value, box('Description').value, box('Cost (happiness points)').value, box('RM value').value, picked('Stock')])
      .toEqual(['Movie ticket', 'Any drink', '300', '15.00', 'limited']);
  });

  it('opens a list, never an empty page, at an old address that isn’t complete', async () => {
    const first = open('/settings/points-rewards/edit/reward');
    expect(await heading('Rewards')).toBeInTheDocument();
    first.unmount();
    open('/settings/points-rewards/something-else');
    expect(await heading('Earning rules')).toBeInTheDocument();
  });

  it('ends on the right list after Save or Cancel when a form was opened directly at its old address', async () => {
    for (const [old, list] of [['edit/rule/r-1', '/settings/earning-rules'], ['edit/reward/w-1', '/settings/rewards']]) {
      for (const button of ['Save', 'Cancel']) {
        const page = open(`/settings/points-rewards/${old}`);
        await screen.findByRole('button', { name: button });
        press(button);
        await waitFor(() => expect(where(), `${old} → ${button}`).toBe(list));
        page.unmount();
      }
    }
  });

  it('has the same addresses in the app itself as in these tests, and no other old Points & rewards page', () => {
    for (const [path, element] of [
      ['/settings/earning-rules', '<ErrorBoundary><EarningRulesPage /></ErrorBoundary>'],
      ['/settings/earning-rules/new', '<ErrorBoundary><PointsItemPage kind="rule" /></ErrorBoundary>'],
      ['/settings/earning-rules/:id/edit', '<ErrorBoundary><PointsItemPage kind="rule" /></ErrorBoundary>'],
      ['/settings/rewards', '<ErrorBoundary><RewardsSettingsPage /></ErrorBoundary>'],
      ['/settings/rewards/new', '<ErrorBoundary><PointsItemPage kind="reward" /></ErrorBoundary>'],
      ['/settings/rewards/:id/edit', '<ErrorBoundary><PointsItemPage kind="reward" /></ErrorBoundary>'],
      ['/settings/points-rewards/*', '<PointsRewardsRedirect />'],
    ]) expect(APP, path).toContain(`<Route path="${path}" element={${element}} />`);
    expect(APP.match(/path="\/settings\/points-rewards/g)).toHaveLength(1);
  });
});

describe('Settings — leaving a rule’s or a reward’s form', () => {
  it('puts a new reward in the Rewards list, and a new rule in the Earning rules list, once it’s saved (AC-PTS-159)', async () => {
    const first = open('/settings/rewards');
    fireEvent.click(await screen.findByRole('link', { name: 'Add reward' }));
    type(box('Reward name'), 'Book voucher');
    type(box('Cost (happiness points)'), '150');
    type(box('RM value'), '20');
    press('Add reward');
    // A save then a list load: allow for a busy machine (1 s timed out in the batch run).
    expect(await screen.findByRole('link', { name: 'Book voucher' }, { timeout: 5000 })).toBeInTheDocument();
    expect(where()).toBe('/settings/rewards');
    expect(api.toast).toHaveBeenLastCalledWith('Reward added');
    first.unmount();

    open('/settings/earning-rules');
    fireEvent.click(await screen.findByRole('link', { name: 'Add rule' }));
    type(box('Activity'), 'Bring a friend');
    type(box('Happiness points granted'), '50');
    press('Add rule');
    // A save then a list load: allow for a busy machine (1 s timed out in the batch run).
    expect(await screen.findByRole('link', { name: 'Bring a friend' }, { timeout: 5000 })).toBeInTheDocument();
    expect(where()).toBe('/settings/earning-rules');
    expect(api.toast).toHaveBeenLastCalledWith('Rule added');
  });

  it('goes to the form’s own list on Cancel, a phone’s Back or the link above the title when it was opened straight from its address (AC-PTS-159)', () => {
    const width = window.innerWidth;
    try {
      for (const [path, list, back] of [
        ['/settings/earning-rules/new', '/settings/earning-rules', 'Earning rules'], ['/settings/rewards/new', '/settings/rewards', 'Rewards'],
      ]) {
        window.innerWidth = 390;
        for (const button of ['Cancel', back]) {
          const page = open(path);
          press(button);
          expect(where(), `${path} → ${button}`).toBe(list);
          page.unmount();
        }
        window.innerWidth = width;
        const desk = open(path);
        fireEvent.click(screen.getByRole('link', { name: back }));
        expect(where(), `${path} → the link above the title`).toBe(list);
        desk.unmount();
      }
    } finally { window.innerWidth = width; }
  });

  it('goes back to the page the person came from, not always the list', () => {
    open('/home', '/hr/points', '/settings/earning-rules/new');
    press('Cancel');
    expect(where()).toBe('/hr/points');
  });

  it('doesn’t move the person again when a slow save finishes after they left — by Cancel, the browser’s Back or the menu', async () => {
    for (const [button, landed] of [
      ['Cancel', '/settings/rewards'], ['Browser back', '/settings/rewards'], ['Menu: Company', '/settings/company'],
    ]) {
      const save = held<{ id: string }>();
      api.createReward.mockImplementationOnce(() => save.promise);
      api.toast.mockClear();
      const page = open('/home', '/settings/rewards', '/settings/rewards/new');
      type(box('Reward name'), 'Book voucher');
      type(box('Cost (happiness points)'), '150');
      type(box('RM value'), '20');
      press('Add reward');
      expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
      press(button);
      expect(where(), button).toBe(landed);
      await save.finish({ id: 'w-new' });
      // Still told it was saved, where they are now.
      await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Reward added'));
      await settle();
      expect(where(), button).toBe(landed);
      page.unmount();
    }
  });

  it('carries nothing typed in Add rule over to Add reward', async () => {
    open('/settings/earning-rules/new');
    type(box('Activity'), 'Bring a friend');
    type(box('Description'), 'For a new colleague');
    type(box('Happiness points granted'), '999');
    press('Jump to Add reward');
    expect(await heading('Add reward')).toBeInTheDocument();
    expect([box('Reward name').value, box('Description').value, box('Cost (happiness points)').value, box('RM value').value]).toEqual(['', '', '', '']);
  });

  it('carries nothing typed for one rule over to another rule’s form', async () => {
    open('/settings/earning-rules/r-1/edit');
    await heading('Edit earning rule');
    type(box('Activity'), 'Changed but not saved');
    press('Jump to the second rule');
    await waitFor(() => expect(box('Activity').value).toBe('Open day helper'));
  });
});

describe('Settings — the form always has the item as it is now', () => {
  it('shows the new values when a rule is opened again right after saving it, however slow the list is to refresh', async () => {
    open('/settings/earning-rules');
    fireEvent.click(await screen.findByRole('link', { name: 'First aid course' }));
    const points = await screen.findByRole('textbox', { name: 'Happiness points granted' });
    await waitFor(() => expect(client.isFetching()).toBe(0));
    type(points, '75');
    const refresh = held<Item[]>();
    api.fetchRules.mockImplementationOnce(() => refresh.promise);
    press('Save');
    await waitFor(() => expect(api.updateRule).toHaveBeenCalledWith('r-1', { amount: 75 }));
    await settle();
    // The list hasn't come back yet, so the form is still here, saying so.
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(where()).toBe('/settings/earning-rules/r-1/edit');
    await refresh.finish(api.rules);
    await waitFor(() => expect(where()).toBe('/settings/earning-rules'));
    fireEvent.click(await screen.findByRole('link', { name: 'First aid course' }));
    expect((await screen.findByRole('textbox', { name: 'Happiness points granted' }) as HTMLInputElement).value).toBe('75');
  });

  it('keeps what’s being typed when the list refreshes behind the form — even if the item is gone from it', async () => {
    open('/settings/rewards/w-1/edit');
    await heading('Edit reward');
    type(box('Reward name'), 'Coffee and cake');
    api.rewards = [];
    await act(async () => { await client.invalidateQueries({ queryKey: ['points-rewards'] }); });
    await settle();
    expect(client.getQueryData(['points-rewards', 'all'])).toEqual([]);
    expect(box('Reward name').value).toBe('Coffee and cake');
  });

  it('shows no form until the item is in — never an empty one that could save over it', async () => {
    const list = held<Item[]>();
    api.fetchRules.mockImplementationOnce(() => list.promise);
    open('/settings/earning-rules/r-1/edit');
    expect(document.querySelector('[aria-busy]')).not.toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText(/was deleted/)).toBeNull();
    await list.finish(api.rules);
    expect((await screen.findByRole('textbox', { name: 'Activity' }) as HTMLInputElement).value).toBe('First aid course');
  });

  it('says it couldn’t load the item — not that it was deleted — when an older list can’t be refreshed, and Retry opens it', async () => {
    for (const [key, older, fetcher, path, text, title] of [
      ['points-rules', [api.rules[0]], api.fetchRules, '/settings/earning-rules/r-2/edit', 'Couldn’t load this earning rule.', 'Edit earning rule'],
      ['points-rewards', [api.rewards[0]], api.fetchRewards, '/settings/rewards/w-2/edit', 'Couldn’t load this reward.', 'Edit reward'],
    ] as const) {
      client.setQueryData([key, 'all'], older, { updatedAt: 1 }); // kept from before the second item was added
      fetcher.mockImplementationOnce(async () => { throw new Error('offline'); });
      const page = open(path);
      expect((await screen.findByRole('alert')).textContent).toBe(text);
      expect(screen.queryByText(/was deleted/)).toBeNull();
      press('Retry');
      expect(await heading(title)).toBeInTheDocument();
      page.unmount();
    }
  });

  it('says it couldn’t load the item, with Retry, when nothing could be loaded at all', async () => {
    api.fetchRewards.mockImplementationOnce(async () => { throw new Error('offline'); });
    open('/settings/rewards/w-1/edit');
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load this reward.');
    press('Retry');
    expect(await heading('Edit reward')).toBeInTheDocument();
  });

  it('says the item was deleted once an up-to-date list no longer has it, with a link to its list', async () => {
    const list = held<Item[]>();
    client.setQueryData(['points-rewards', 'all'], [api.rewards[0]], { updatedAt: 1 });
    api.fetchRewards.mockImplementationOnce(() => list.promise);
    open('/settings/rewards/w-gone/edit');
    expect(screen.queryByText(/was deleted/), 'not from an older list alone').toBeNull();
    await list.finish(api.rewards);
    const line = await screen.findByText(/This reward was deleted\./);
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(within(line).getByRole('link', { name: 'Back to Rewards' }));
    expect(where()).toBe('/settings/rewards');
  });
});
