import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';

// Settings → Earning rules and Settings → Rewards, the two lists (points-rewards.md §6.11, BR-PTS-138 to 141, 143, 145,
// BR-PTS-26 c, g; AC-PTS-96, 155 to 157, 161): each page has only its own things, live or not; each reward's RM value, or
// an amber "Not set"; the note about rewards with none; a table on a desktop, rows on a phone; adding, opening and deleting;
// and who may open them. Switching in a row, the stock choices, how often each is used and the order are in
// pointsListChanges.test.tsx. The requests are faked (no server here); the pages, the Settings frame, the ⋯ menu and the
// delete question render for real.

const api = vi.hoisted(() => ({
  rules: [] as unknown[], rewards: [] as unknown[], fetchRules: vi.fn(), fetchRewards: vi.fn(),
  otherLists: vi.fn(), deleteRule: vi.fn(), deleteReward: vi.fn(), toast: vi.fn((_message: string, _type?: string) => {}),
}));
const me = vi.hoisted(() => ({ isAdmin: true, modules: [] as string[], views: [] as string[] }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchAllEarningRules: api.fetchRules, fetchAllRewards: api.fetchRewards,
  // The staff lists (live only) and HR's delivery figures: these pages must not read them.
  fetchEarningRules: api.otherLists, fetchRewardCatalog: api.otherLists, fetchRedemptionSummary: api.otherLists,
  deleteRule: api.deleteRule, deleteReward: api.deleteReward,
}));
vi.mock('../../api/admin.js', () => ({ fetchTestRunner: async () => null }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({
    isAdmin: me.isAdmin, hasAnyModule: me.isAdmin || me.modules.length > 0, loading: false,
    hasModule: (m: string) => me.isAdmin || me.modules.includes(m), hasView: (v: string) => me.isAdmin || me.views.includes(v),
  }),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: EarningRulesPage } = await import('../../pages/settings/points/EarningRulesPage.js');
const { default: RewardsSettingsPage } = await import('../../pages/settings/points/RewardsSettingsPage.js');
const { default: PointsRewardsRedirect } = await import('../../pages/settings/points/PointsRewardsRedirect.js');
const { default: SettingsLayout } = await import('../../pages/settings/SettingsLayout.js');

const DAY = '2026-12-01T02:00:00Z';
type Rule = { id: string; label: string; amount?: number; coreValues?: { id: string; name: string }[]; active?: boolean; description?: string | null; staffCanRequest?: boolean; requestLimit?: number | null; staffCanRequestSelf?: boolean; selfRequestLimit?: number | null; receiveLimit?: number | null; labelZh?: string | null };
type Reward = { id: string; label: string; rmValue: string | null; active?: boolean; cost?: number; stock?: 'in' | 'limited' | 'out' };
const USED = { last12Months: 0, total: 0, lastOn: null };
const rule = (r: Rule) => ({ icon: 'star', description: null, amount: 50, coreValues: [], active: true, usage: USED, createdAt: DAY, updatedAt: DAY, ...r });
const reward = (r: Reward) => ({ icon: 'gift', sub: null, cost: 100, stock: 'in', category: 'other', active: true, usage: USED, waiting: 0, createdAt: DAY, updatedAt: DAY, ...r });
/** AC-PTS-96: a weekend getaway worth RM 800, and seven rewards with no value — one of them inactive. */
const EIGHT: Reward[] = [
  { id: 'r-getaway', label: 'Weekend getaway', rmValue: '800.00', cost: 4000 },
  ...['Coffee voucher', 'Movie ticket', 'Lunch voucher', 'Book voucher', 'Spa voucher', 'Extra leave day'].map((label, i) => ({ id: `r-${i}`, label, rmValue: null })),
  { id: 'r-retired', label: 'Retired mug', rmValue: null, active: false },
];
const AMBER = 'rgb(180, 83, 9)';
const RULES = '/settings/earning-rules';
const REWARDS = '/settings/rewards';

function Here() {
  const { pathname } = useLocation();
  return <p data-testid="here">{pathname}</p>;
}
let client: QueryClient;
/** `framed`: inside the Settings frame, which shows the sidebar and turns away anyone who may not open the page. */
function open(path: string, framed = false) {
  const pages = (
    <>
      <Route path={RULES} element={<EarningRulesPage />} />
      <Route path={REWARDS} element={<RewardsSettingsPage />} />
      <Route path="/settings/points-rewards/*" element={<PointsRewardsRedirect />} />
    </>
  );
  return render(
    <QueryClientProvider client={client}>
      <DeleteDialogProvider>
        <MemoryRouter initialEntries={[path]}>
          {/* The app's scrolling content area, which the Settings sidebar pins itself to. */}
          <div style={{ overflowY: 'auto', height: 600 }}>
            <Routes>
              {framed ? <Route element={<SettingsLayout />}>{pages}</Route> : pages}
              <Route path="*" element={<p>Another screen</p>} />
            </Routes>
          </div>
          <Here />
        </MemoryRouter>
      </DeleteDialogProvider>
    </QueryClientProvider>,
  );
}
const openRules = (...rules: Rule[]) => { api.rules = rules.map(rule); return open(RULES); };
const openRewards = (...rewards: Reward[]) => { api.rewards = rewards.map(reward); return open(REWARDS); };
const where = () => screen.getByTestId('here').textContent;
/** The table row (desktop) or list row (phone) of one item, found by its name. */
const rowOf = async (label: string) => (await screen.findByRole('link', { name: label })).closest('tr, li') as HTMLElement;
const cells = (row: HTMLElement) => within(row).getAllByRole('cell').map(c => c.textContent);
/** On a phone: what a row says under its name. */
const under = async (label: string) => (await rowOf(label)).lastElementChild!.textContent!.replace(/\s+/g, ' ').trim();
const note = () => screen.queryByRole('note');
/** Whether one item's switch is on. */
const isOn = (label: string) => screen.getByRole('switch', { name: label }).getAttribute('aria-checked');
const choose = (label: string, item: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${label}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
const JSDOM_WIDTH = window.innerWidth;
const DESKTOP = 1280; // the table shows from 1200 px
beforeEach(() => {
  vi.clearAllMocks();
  window.innerWidth = DESKTOP;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  Object.assign(me, { isAdmin: true, modules: [], views: [] });
  api.rules = []; api.rewards = [];
  api.fetchRules.mockImplementation(async () => api.rules);
  api.fetchRewards.mockImplementation(async () => api.rewards);
  api.deleteRule.mockImplementation(async (id: string) => { api.rules = api.rules.filter(r => (r as Rule).id !== id); });
  api.deleteReward.mockImplementation(async (id: string) => { api.rewards = api.rewards.filter(r => (r as Reward).id !== id); });
});
afterEach(() => { window.innerWidth = JSDOM_WIDTH; });

describe('Settings — Earning rules and Rewards are two pages', () => {
  it('shows only earning rules on one page and only rewards on the other, switched-off ones included (AC-PTS-155)', async () => {
    api.rewards = [reward({ id: 'w-1', label: 'Coffee voucher', rmValue: null }), reward({ id: 'w-off', label: 'Retired mug', rmValue: '5.00', active: false })];
    api.rules = [rule({ id: 'r-1', label: 'First aid course' }), rule({ id: 'r-off', label: 'Old activity', active: false })];
    const first = open(RULES);
    await rowOf('Old activity');
    expect([isOn('Old activity'), isOn('First aid course')]).toEqual(['false', 'true']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Earning rules');
    expect(document.body.textContent).not.toMatch(/Coffee voucher|reward|RM value/i);
    expect(api.fetchRewards).not.toHaveBeenCalled();
    first.unmount();
    api.fetchRules.mockClear();

    open(REWARDS);
    await rowOf('Retired mug');
    expect([isOn('Retired mug'), isOn('Coffee voucher')]).toEqual(['false', 'true']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Rewards');
    expect(note()!.textContent).toContain('Coffee voucher has no RM value.');
    expect(document.body.textContent).not.toMatch(/First aid course|rule/i);
    expect(api.fetchRules).not.toHaveBeenCalled();
  });

  it('has no “To deliver” card, “Staff points” link or “Preview teacher view” on either page, and asks for none of their figures (AC-PTS-156, 161)', async () => {
    api.rules = [rule({ id: 'r-1', label: 'First aid course' })];
    api.rewards = [reward({ id: 'w-1', label: 'Coffee voucher', rmValue: '15.00' })];
    for (const [path, name] of [[RULES, 'First aid course'], [REWARDS, 'Coffee voucher']]) {
      const page = open(path);
      await rowOf(name);
      expect(document.body.textContent, path).not.toMatch(/to deliver|staff (happiness )?points|preview|grant (happiness )?points/i);
      // Every link on the page stays within it.
      expect(screen.getAllByRole('link').map(l => l.getAttribute('href')).filter(h => !h!.startsWith(path)), path).toEqual([]);
      page.unmount();
    }
    expect(api.otherLists).not.toHaveBeenCalled();
  });

  it('opens both pages, side by side in the Settings menu, for whole-school HR and an admin (AC-PTS-155, 157)', async () => {
    for (const who of [{ isAdmin: true }, { isAdmin: false, modules: ['HR'], views: ['HR_SEE_ALL_STAFF'] }]) {
      Object.assign(me, who);
      for (const [path, title] of [[RULES, 'Earning rules'], [REWARDS, 'Rewards']]) {
        const page = open(path, true);
        expect(await screen.findByRole('heading', { name: title, level: 1 })).toBeInTheDocument();
        const menu = within(screen.getByRole('navigation', { name: 'Settings' }));
        expect(menu.getByRole('link', { name: title })).toHaveAttribute('aria-current', 'page');
        const links = menu.getAllByRole('link').map(l => l.textContent);
        expect(links[links.indexOf('Earning rules') + 1]).toBe('Rewards');
        expect(links).not.toContain('Points & rewards');
        page.unmount();
      }
    }
  });

  it('turns away someone with HR but not the whole school from both pages and the old address, and asks the server for nothing (AC-PTS-157)', async () => {
    Object.assign(me, { isAdmin: false, modules: ['HR'], views: [] });
    for (const path of [RULES, REWARDS, '/settings/points-rewards', '/settings/points-rewards/add/reward']) {
      const page = open(path, true);
      expect(where(), path).toBe('/no-access');
      page.unmount();
    }
    expect(api.fetchRules).not.toHaveBeenCalled();
    expect(api.fetchRewards).not.toHaveBeenCalled();
  });
});

describe('Settings — the Earning rules list', () => {
  it('shows each rule’s name, description, core values and points — with a thousands comma, and “No core value” for one with none', async () => {
    openRules(
      { id: 'r-1', label: 'Bring a friend', description: 'When they join', amount: 1500, coreValues: [{ id: 'cv-2', name: 'Kindness' }] },
      { id: 'r-2', label: 'Old activity', amount: 5 },
    );
    expect(cells(await rowOf('Bring a friend')).slice(0, 3)).toEqual(['Bring a friendWhen they join', 'Kindness', '1,500 pts']);
    expect(cells(await rowOf('Old activity')).slice(0, 3)).toEqual(['Old activity', 'No core value', '5 pts']);
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Rule', 'Core values', 'Points', 'Given in 12 months', 'On', 'Actions']);
  });

  it('on a phone, puts the points and how often it was given on one line under the rule, its core values below, with no table', async () => {
    window.innerWidth = 390;
    openRules({ id: 'r-1', label: 'Bring a friend', description: 'When they join', amount: 500, coreValues: [{ id: 'cv-2', name: 'Kindness' }] });
    expect(await under('Bring a friend')).toBe('When they join500 pts · Never given Core values: Kindness');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('marks a rule staff can nominate under — a colleague, themselves or both — and how often, under its name in the table and last on a phone row, and nothing on one they can’t (ADR 0045, 0049, 0055; AC-PTS-255)', async () => {
    const page = openRules(
      { id: 'r-1', label: 'Love children', staffCanRequest: true }, { id: 'r-2', label: 'On time', staffCanRequest: false }, { id: 'r-3', label: 'Older rule' },
      { id: 'r-4', label: 'Help a colleague', staffCanRequest: true, requestLimit: 10 }, { id: 'r-5', label: 'Kind words', staffCanRequest: true, requestLimit: null },
      { id: 'r-6', label: 'Tidy classroom', staffCanRequest: true, requestLimit: 1 }, { id: 'r-7', label: 'Off rule', staffCanRequest: false, requestLimit: 10 },
      { id: 'r-8', label: 'Training', staffCanRequestSelf: true, selfRequestLimit: 2 },
      { id: 'r-9', label: 'Both ways', staffCanRequest: true, requestLimit: 3, staffCanRequestSelf: true, selfRequestLimit: 1 },
    );
    // A rule from an older server, with no limit sent, is once a month.
    expect(cells(await rowOf('Love children'))[0]).toBe('Love childrenNominate a colleague (once a month)');
    expect(cells(await rowOf('Help a colleague'))[0]).toBe('Help a colleagueNominate a colleague (10 a month)');
    expect(cells(await rowOf('Kind words'))[0]).toBe('Kind wordsNominate a colleague (no limit)');
    expect(cells(await rowOf('Tidy classroom'))[0]).toBe('Tidy classroomNominate a colleague (once a month)');
    expect(cells(await rowOf('Training'))[0]).toBe('TrainingNominate themselves (2 a month)');
    expect(cells(await rowOf('Both ways'))[0]).toBe('Both waysNominate a colleague (3 a month) · Themselves (once a month)');
    expect(cells(await rowOf('Off rule'))[0]).toBe('Off rule');
    expect(cells(await rowOf('On time'))[0]).toBe('On time');
    expect(cells(await rowOf('Older rule'))[0]).toBe('Older rule');
    page.unmount();
    window.innerWidth = 390;
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    openRules({ id: 'r-1', label: 'Love children', staffCanRequest: true, coreValues: [{ id: 'cv-2', name: 'Kindness' }] }, { id: 'r-2', label: 'On time' });
    expect(await under('Love children')).toBe('50 pts · Never given Core values: KindnessNominate a colleague (once a month)');
    expect(await under('On time')).not.toContain('Nominate');
  });

  it('puts a rule’s limit per person first on its line — “Up to 3 a month per person”, “Once a month per person” — before its nominations, and nothing for no limit (ADR 0071; BR-PTS-286)', async () => {
    openRules(
      { id: 'r-1', label: 'Helped a colleague', receiveLimit: 3, staffCanRequest: true, requestLimit: 3, staffCanRequestSelf: true, selfRequestLimit: 1 },
      { id: 'r-2', label: 'Star of the month', receiveLimit: 1 },
      { id: 'r-3', label: 'Kind words', receiveLimit: null, staffCanRequest: true, requestLimit: null },
      { id: 'r-4', label: 'Training', receiveLimit: 2, staffCanRequestSelf: true, selfRequestLimit: 2 },
      { id: 'r-5', label: 'On time', receiveLimit: null },
    );
    expect(cells(await rowOf('Helped a colleague'))[0]).toBe('Helped a colleagueUp to 3 a month per person · Nominate a colleague (3 a month) · Themselves (once a month)');
    expect(cells(await rowOf('Star of the month'))[0]).toBe('Star of the monthOnce a month per person');
    expect(cells(await rowOf('Kind words'))[0]).toBe('Kind wordsNominate a colleague (no limit)');
    expect(cells(await rowOf('Training'))[0]).toBe('TrainingUp to 2 a month per person · Nominate themselves (2 a month)');
    expect(cells(await rowOf('On time'))[0]).toBe('On time');
  });
  it('shows a rule’s Chinese name under its English name, marked as Chinese — and nothing for a rule without one (FB-165)', async () => {
    openRules({ id: 'r-1', label: 'Love children', labelZh: '关爱孩子', description: 'Every day' }, { id: 'r-2', label: 'On time' });
    const row = await rowOf('Love children');
    const zh = within(row).getByText('关爱孩子');
    expect(zh).toHaveAttribute('lang', 'zh');
    expect(within(row).getByRole('link', { name: 'Love children' }).compareDocumentPosition(zh) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cells(row)[0]).toBe('Love children关爱孩子Every day');
    expect((await rowOf('On time')).querySelector('[lang="zh"]')).toBeNull();
  });
});

describe('Settings — the Rewards list and its RM values', () => {
  it('shows “RM 800.00” for a reward worth RM 800, and “Not set” with an amber flag for each of the seven with none — the inactive one included (AC-PTS-96)', async () => {
    openRewards(...EIGHT);
    expect(cells(await rowOf('Weekend getaway')).slice(0, 4)).toEqual(['Weekend getaway', 'In stock', '4,000 pts', 'RM 800.00']);
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Reward', 'Stock', 'Cost', 'RM value', 'Redeemed in 12 months', 'On', 'Actions']);
    const notSet = screen.getAllByText('Not set');
    expect(notSet).toHaveLength(7);
    for (const flag of notSet) {
      expect(flag.style.color).toBe(AMBER);
      expect(flag.querySelector('svg'), 'the flag, so it isn’t colour alone').not.toBeNull();
      expect(flag.closest('a')!.getAttribute('title')).toBe('No RM value yet. Edit the reward to add one.');
    }
    expect(within(await rowOf('Retired mug')).getByText('Not set')).toBeInTheDocument();
  });

  it('opens that reward’s form from its “Not set”, which says which reward it is for (AC-PTS-156)', async () => {
    openRewards(...EIGHT);
    await rowOf('Movie ticket');
    fireEvent.click(screen.getByRole('link', { name: 'Not set — add an RM value for Movie ticket' }));
    expect(where()).toBe('/settings/rewards/r-1/edit');
  });

  it('shows RM 1,200 with a thousands comma and two decimals, and RM 0.00 as a value, not as missing', async () => {
    openRewards({ id: 'r-big', label: 'Tablet', rmValue: '1200.00' }, { id: 'r-free', label: 'Thank-you card', rmValue: '0.00' });
    expect(cells(await rowOf('Tablet'))[3]).toBe('RM 1,200.00');
    expect(cells(await rowOf('Thank-you card'))[3]).toBe('RM 0.00');
    expect(note()).toBeNull();
  });

  it('says above the list how many rewards have no RM value — 7 of 8 — and the note goes once the last value is set (AC-PTS-96)', async () => {
    openRewards(...EIGHT);
    await waitFor(() => expect(note()).not.toBeNull());
    expect(note()!.textContent).toBe('7 rewards have no RM value. Their redemptions are recorded without one. Set values');
    expect(within(note()!).getByRole('link', { name: 'Set values' }).getAttribute('href')).toBe('/settings/rewards/rm-values');
    // HR sets the last values; the list is read again after a save.
    api.rewards = EIGHT.map(r => reward({ ...r, rmValue: r.rmValue ?? '10.00' }));
    await client.invalidateQueries({ queryKey: ['points-rewards'] });
    await waitFor(() => expect(note()).toBeNull());
    expect(screen.queryByText('Not set')).toBeNull();
  });

  it('names the only reward without an RM value, with a “Set value” link to its form (AC-PTS-96, 156)', async () => {
    openRewards({ id: 'r-getaway', label: 'Weekend getaway', rmValue: '800.00' }, { id: 'r-coffee', label: 'Coffee voucher', rmValue: null });
    await waitFor(() => expect(note()).not.toBeNull());
    expect(note()!.textContent).toBe('Coffee voucher has no RM value. Its redemptions are recorded without one. Set value');
    fireEvent.click(within(note()!).getByRole('link', { name: 'Set value' }));
    expect(where()).toBe('/settings/rewards/r-coffee/edit');
  });

  it('on a phone, puts the cost, the value or an amber “No RM value”, and only low or no stock on one line under the reward', async () => {
    window.innerWidth = 390;
    openRewards(
      { id: 'r-1', label: 'Weekend getaway', rmValue: '800.00', cost: 4000 },
      { id: 'r-2', label: 'Coffee voucher', rmValue: '15.00', stock: 'limited' },
      { id: 'r-3', label: 'Retired mug', rmValue: null, stock: 'out', active: false },
    );
    expect(await under('Weekend getaway')).toBe('4,000 pts · RM 800.00 · Never redeemed');
    expect(await under('Coffee voucher')).toBe('100 pts · RM 15.00 · Never redeemed · Limited');
    const none = within(await rowOf('Retired mug')).getByText('No RM value');
    expect(none.style.color).toBe(AMBER);
    expect(await under('Retired mug')).toBe('100 pts · No RM value · Never redeemed · Out of stock');
    expect(screen.queryByRole('table')).toBeNull();
    expect(note()!.textContent).toContain('Retired mug has no RM value.');
  });
});

describe('Settings — nothing to list yet, or it couldn’t be loaded', () => {
  it('says so when there are no earning rules or no rewards yet, with a way to add the first', async () => {
    for (const [path, many, add] of [[RULES, 'earning rules', 'Add rule'], [REWARDS, 'rewards', 'Add reward']]) {
      const page = open(path);
      const line = await screen.findByText(`No ${many} yet.`);
      expect(note()).toBeNull();
      fireEvent.click(within(line).getByRole('link', { name: add }));
      expect(where()).toBe(`${path}/new`);
      page.unmount();
    }
  });

  it('says a list couldn’t load — never that it’s empty — and Retry loads it', async () => {
    api.rules = [rule({ id: 'x', label: 'Found again' })];
    api.rewards = [reward({ id: 'x', label: 'Found again', rmValue: '1.00' })];
    for (const [path, many, fetcher] of [[RULES, 'earning rules', api.fetchRules], [REWARDS, 'rewards', api.fetchRewards]] as const) {
      fetcher.mockImplementationOnce(async () => { throw new Error('offline'); });
      const page = open(path);
      // While it loads: busy, not empty.
      expect(document.querySelector('[aria-busy]')).not.toBeNull();
      expect(screen.queryByText(/ yet\./)).toBeNull();
      expect((await screen.findByRole('alert')).textContent).toBe(`Couldn’t load the ${many}.`);
      expect(screen.queryByText(/ yet\./)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await rowOf('Found again')).toBeTruthy();
      page.unmount();
    }
  });
});

describe('Settings — opening and deleting a rule or a reward from its list', () => {
  it('opens the item’s form from its name, anywhere on its row, or Edit in its ⋯ menu — on a desktop and a phone — while opening the menu alone stays on the list', async () => {
    for (const width of [DESKTOP, 390]) {
      window.innerWidth = width;
      for (const how of ['name', 'row', 'menu']) {
        const page = openRules({ id: 'r-1', label: 'First aid course' });
        const row = await rowOf('First aid course');
        if (how === 'name') fireEvent.click(within(row).getByRole('link', { name: 'First aid course' }));
        if (how === 'row') fireEvent.click(row);
        if (how === 'menu') {
          fireEvent.click(screen.getByRole('button', { name: 'Actions for First aid course' }));
          expect(where(), 'the menu alone').toBe(RULES);
          fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
        }
        expect(where(), `${how} at ${width}`).toBe(`${RULES}/r-1/edit`);
        page.unmount();
      }
    }
  });

  it('asks before deleting a rule or a reward, says what is kept, deletes only that one and stays on its page (BR-PTS-143)', async () => {
    for (const [path, thing, kept, remove, done] of [
      [RULES, 'earning rule', 'Nobody has been given happiness points for this.', api.deleteRule, 'Rule deleted'],
      [REWARDS, 'reward', 'Nobody has redeemed this.', api.deleteReward, 'Reward deleted'],
    ] as const) {
      api.toast.mockClear();
      api.rules = [rule({ id: 'x-1', label: 'The first' }), rule({ id: 'x-2', label: 'The second' })];
      api.rewards = [reward({ id: 'x-1', label: 'The first', rmValue: '1.00' }), reward({ id: 'x-2', label: 'The second', rmValue: '1.00' })];
      const page = open(path);
      await rowOf('The first');
      choose('The first', 'Delete…');
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('heading').textContent).toBe(`Delete ${thing} The first?`);
      expect(within(dialog).getByText(kept)).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(remove).not.toHaveBeenCalled();

      choose('The first', 'Delete…');
      fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(screen.queryByRole('link', { name: 'The first' })).toBeNull());
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(remove.mock.calls).toEqual([['x-1']]);
      expect(api.toast.mock.calls).toEqual([[done]]);
      expect(screen.getByRole('link', { name: 'The second' })).toBeInTheDocument();
      expect(where()).toBe(path);
      page.unmount();
    }
  });

  it('keeps the question open when deleting fails, says so, and it can be tried again', async () => {
    for (const [path, remove, failed] of [
      [RULES, api.deleteRule, 'Couldn’t delete the rule.'], [REWARDS, api.deleteReward, 'Couldn’t delete the reward.'],
    ] as const) {
      api.toast.mockClear();
      api.rules = [rule({ id: 'x-1', label: 'The first' })];
      api.rewards = [reward({ id: 'x-1', label: 'The first', rmValue: '1.00' })];
      remove.mockImplementationOnce(async () => { throw new Error('offline'); });
      const page = open(path);
      await rowOf('The first');
      choose('The first', 'Delete…');
      await screen.findByRole('dialog');
      const press = () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
      press();
      await waitFor(() => expect(api.toast.mock.calls).toEqual([[failed, 'error']]));
      await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })).toBeEnabled());
      expect(screen.getByRole('link', { name: 'The first' })).toBeInTheDocument();
      press();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(remove).toHaveBeenCalledTimes(2);
      page.unmount();
    }
  });
});
