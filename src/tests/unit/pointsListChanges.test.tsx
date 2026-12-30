import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';

// Settings → Earning rules and Rewards, redesigned (FB-119; points-rewards.md §6.16, BR-PTS-207 to 212, 215, 216; AC-PTS-226 to
// 229, 232, 237 to 239): what each row says about its use, switching it on or off and changing its stock without opening it, the
// question before deleting it, and the order. A change shows at once, is sent alone, and goes back if it can't be saved; rows
// never move under the pointer. The requests are faked — `server` is what the server has now; the pages, the ⋯ menu and the
// delete question render for real. Today is 21 December 2026.

type Item = { id: string; label: string; active: boolean; [field: string]: unknown };
const server = vi.hoisted(() => ({ rules: [] as unknown[], rewards: [] as unknown[] }));
const api = vi.hoisted(() => ({
  fetchRules: vi.fn(), fetchRewards: vi.fn(), updateRule: vi.fn(), updateReward: vi.fn(), deleteRule: vi.fn(), deleteReward: vi.fn(),
  toast: vi.fn((_message: string, _type?: string) => {}),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchAllEarningRules: api.fetchRules, fetchAllRewards: api.fetchRewards, updateRule: api.updateRule, updateReward: api.updateReward,
  deleteRule: api.deleteRule, deleteReward: api.deleteReward,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: EarningRulesPage } = await import('../../pages/settings/points/EarningRulesPage.js');
const { default: RewardsSettingsPage } = await import('../../pages/settings/points/RewardsSettingsPage.js');

const DAY = '2026-12-01T02:00:00Z';
const USED = { last12Months: 5, total: 5, lastOn: '2026-12-17' };
const NEVER = { last12Months: 0, total: 0, lastOn: null };
const rule = (id: string, label: string, over: Record<string, unknown> = {}): Item =>
  ({ id, label, icon: 'star', description: null, amount: 50, coreValues: [], active: true, usage: USED, createdAt: DAY, updatedAt: DAY, ...over });
const reward = (id: string, label: string, over: Record<string, unknown> = {}): Item => ({
  id, label, icon: 'gift', sub: null, cost: 100, rmValue: '15.00', stock: 'in', category: 'other', active: true, usage: USED, waiting: 0, createdAt: DAY,
  updatedAt: DAY, ...over,
});
const RULES = '/settings/earning-rules';
const REWARDS = '/settings/rewards';

let client: QueryClient;
function Here() {
  const navigate = useNavigate();
  return <><p data-testid="here">{useLocation().pathname}</p><button onClick={() => navigate('/elsewhere')}>Leave</button></>;
}
function open(path: string) {
  return render(
    <QueryClientProvider client={client}><DeleteDialogProvider><MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={RULES} element={<EarningRulesPage />} />
        <Route path={REWARDS} element={<RewardsSettingsPage />} />
        <Route path="*" element={<p>Another screen</p>} />
      </Routes>
      <Here />
    </MemoryRouter></DeleteDialogProvider></QueryClientProvider>,
  );
}
const openRules = (...rules: Item[]) => { server.rules = rules; return open(RULES); };
const openRewards = (...rewards: Item[]) => { server.rewards = rewards; return open(REWARDS); };
const where = () => screen.getByTestId('here').textContent;
const toggle = (label: string) => screen.getByRole('switch', { name: label });
const isOn = (label: string) => toggle(label).getAttribute('aria-checked');
const row = (label: string) => screen.getByRole('link', { name: label }).closest('tr, li') as HTMLElement;
const rowText = (label: string) => row(label).textContent!.replace(/\s+/g, ' ').trim();
/** The names on the page, top to bottom. */
const order = () => screen.getAllByRole('switch').map(s => s.getAttribute('aria-label'));
const openMenu = (label: string) => fireEvent.click(screen.getByRole('button', { name: `Actions for ${label}` }));
const item = (name: string) => screen.getByRole('menuitem', { name });
const choose = (label: string, name: string) => { openMenu(label); fireEvent.click(item(name)); };
const toasts = () => api.toast.mock.calls;
/** Lets everything already on its way arrive and be drawn, so "nothing changed" is checked after it could have. */
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
/** A request that answers, or fails, only when the test says so. */
function held<T>() {
  let finish!: (v: T) => void, fail!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { finish = a; fail = b; });
  promise.catch(() => {});
  return { promise, finish: (v: T) => act(async () => { finish(v); await new Promise(r => setTimeout(r, 30)); }), fail: (e: unknown) => act(async () => { fail(e); await new Promise(r => setTimeout(r, 30)); }) };
}

const JSDOM_WIDTH = window.innerWidth;
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T02:00:00Z'));
  window.innerWidth = 1280;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const save = (list: 'rules' | 'rewards') => async (id: string, patch: object) => {
    server[list] = (server[list] as Item[]).map(i => (i.id === id ? { ...i, ...patch } : i));
    return (server[list] as Item[]).find(i => i.id === id);
  };
  api.fetchRules.mockImplementation(async () => server.rules);
  api.fetchRewards.mockImplementation(async () => server.rewards);
  api.updateRule.mockImplementation(save('rules'));
  api.updateReward.mockImplementation(save('rewards'));
  api.deleteRule.mockImplementation(async (id: string) => { server.rules = (server.rules as Item[]).filter(i => i.id !== id); });
  api.deleteReward.mockImplementation(async (id: string) => { server.rewards = (server.rewards as Item[]).filter(i => i.id !== id); });
});
afterEach(() => { vi.useRealTimers(); window.innerWidth = JSDOM_WIDTH; });

describe('Earning rules and Rewards — the switch in a row', () => {
  it('switches a reward off at once: no question, only that is sent, it takes no more presses until saved, and then says how many still need delivering (AC-PTS-228, 229)', async () => {
    const save = held<Item>();
    api.updateReward.mockImplementationOnce(() => save.promise);
    openRewards(reward('w-1', 'Coffee voucher', { waiting: 1 }), reward('w-2', 'Movie ticket'));
    await screen.findByRole('switch', { name: 'Coffee voucher' });
    client.setQueryData(['points-rewards'], []); // the catalogue staff see, read earlier
    expect(rowText('Coffee voucher')).not.toContain('delivering');
    fireEvent.click(toggle('Coffee voucher'));
    await settle();
    expect([isOn('Coffee voucher'), toggle('Coffee voucher').getAttribute('aria-disabled')]).toEqual(['false', 'true']);
    fireEvent.click(toggle('Coffee voucher'));
    expect(api.updateReward.mock.calls).toEqual([['w-1', { active: false }]]);
    expect(screen.queryByRole('dialog')).toBeNull();
    server.rewards = [reward('w-1', 'Coffee voucher', { active: false, waiting: 2 }), reward('w-2', 'Movie ticket')];
    await save.finish((server.rewards as Item[])[0]);
    expect([isOn('Coffee voucher'), toggle('Coffee voucher').getAttribute('aria-disabled'), isOn('Movie ticket')]).toEqual(['false', null, 'true']);
    expect(within(row('Coffee voucher')).getByText('2 already redeemed still need delivering.').closest('[role="status"]')).not.toBeNull();
    // Nothing to say when all is well, and the row wasn't opened.
    expect(toasts()).toEqual([]);
    expect(where()).toBe(REWARDS);
    // The list staff see is read afresh.
    expect(client.getQueryState(['points-rewards'])!.isInvalidated).toBe(true);
    // Back on: nothing is said about deliveries any more.
    fireEvent.click(toggle('Coffee voucher'));
    await waitFor(() => expect(api.updateReward).toHaveBeenLastCalledWith('w-1', { active: true }));
    await settle();
    expect(rowText('Coffee voucher')).not.toContain('delivering');
  });

  it('says it for one: “1 already redeemed still needs delivering.”', async () => {
    openRewards(reward('w-1', 'Coffee voucher', { active: false, waiting: 1 }), reward('w-2', 'Retired mug', { active: false }));
    await screen.findByText('1 already redeemed still needs delivering.');
    expect(rowText('Retired mug')).not.toContain('delivering');
  });

  it('keeps the switch where it was put when a refresh that started before answers with the old list', async () => {
    const [older, save] = [held<Item[]>(), held<Item>()];
    const before = [rule('r-1', 'First aid course'), rule('r-2', 'Open day helper')];
    openRules(...before);
    await screen.findByRole('switch', { name: 'First aid course' });
    await settle();
    api.fetchRules.mockImplementationOnce(() => older.promise);
    act(() => { void client.invalidateQueries({ queryKey: ['points-rules'] }); });
    api.updateRule.mockImplementationOnce(() => save.promise);
    fireEvent.click(toggle('First aid course'));
    await settle();
    await older.finish(before);
    expect(isOn('First aid course'), 'after the older list came').toBe('false');
    server.rules = [{ ...before[0], active: false }, before[1]];
    await save.finish((server.rules as Item[])[0]);
    expect(isOn('First aid course'), 'once saved').toBe('false');
  });

  it('puts the switch back and says so when it can’t be saved — switching off and on', async () => {
    for (const [path, active, update, fetcher, message] of [
      [REWARDS, true, api.updateReward, api.fetchRewards, 'Couldn’t switch off The first.'], [RULES, false, api.updateRule, api.fetchRules, 'Couldn’t switch on The first.'],
    ] as const) {
      api.toast.mockClear();
      server.rewards = [reward('x', 'The first', { active }), reward('y', 'The second')];
      server.rules = [rule('x', 'The first', { active }), rule('y', 'The second')];
      const save = held<Item>();
      update.mockImplementationOnce(() => save.promise);
      const page = open(path);
      fireEvent.click(await screen.findByRole('switch', { name: 'The first' }));
      await settle();
      expect(isOn('The first'), path).toBe(String(!active));
      fetcher.mockImplementation(() => new Promise(() => {})); // the list doesn't answer either: the page puts it back itself
      await save.fail(new ApiError('Something went wrong', 500));
      expect(isOn('The first'), path).toBe(String(active));
      expect(toasts(), path).toEqual([[message, 'error']]);
      expect(toggle('The first').getAttribute('aria-disabled'), path).toBeNull();
      page.unmount();
    }
  });

  it('says an item was deleted, and takes it off the list, when someone deleted it meanwhile', async () => {
    for (const [path, update, message] of [
      [REWARDS, api.updateReward, 'This reward was deleted.'], [RULES, api.updateRule, 'This rule was deleted.'],
    ] as const) {
      api.toast.mockClear();
      server.rewards = [reward('x', 'The first'), reward('y', 'The second')];
      server.rules = [rule('x', 'The first'), rule('y', 'The second')];
      const page = open(path);
      await screen.findByRole('switch', { name: 'The first' });
      server.rewards = [reward('y', 'The second')];
      server.rules = [rule('y', 'The second')];
      update.mockImplementationOnce(async () => { throw new ApiError('Not found', 404); });
      fireEvent.click(toggle('The first'));
      await waitFor(() => expect(screen.queryByRole('switch', { name: 'The first' })).toBeNull());
      expect(toasts(), path).toEqual([[message, 'error']]);
      page.unmount();
    }
  });

  it('waits for the last of two changes before reading the list again, so the first can’t undo the second on screen', async () => {
    const [first, second] = [held<Item>(), held<Item>()];
    openRules(rule('r-1', 'First aid course'), rule('r-2', 'Open day helper'));
    await screen.findByRole('switch', { name: 'First aid course' });
    api.updateRule.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
    fireEvent.click(toggle('First aid course'));
    fireEvent.click(toggle('Open day helper'));
    await settle();
    const reads = api.fetchRules.mock.calls.length;
    server.rules = [rule('r-1', 'First aid course', { active: false }), rule('r-2', 'Open day helper')];
    await first.finish((server.rules as Item[])[0]);
    expect([isOn('First aid course'), isOn('Open day helper')]).toEqual(['false', 'false']);
    expect(api.fetchRules).toHaveBeenCalledTimes(reads);
    server.rules = (server.rules as Item[]).map(r => ({ ...r, active: false }));
    await second.finish((server.rules as Item[])[1]);
    expect(api.fetchRules.mock.calls.length).toBeGreaterThan(reads);
    expect([isOn('First aid course'), isOn('Open day helper')]).toEqual(['false', 'false']);
  });
});

describe('Rewards — changing the stock from the ⋯ menu', () => {
  it('marks a reward out of stock: only that is sent, the list shows it and says “Stock updated”; the one it has already is off with the reason (AC-PTS-232)', async () => {
    openRewards(reward('w-1', 'Coffee voucher'));
    await screen.findByRole('switch', { name: 'Coffee voucher' });
    openMenu('Coffee voucher');
    expect(screen.getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Edit', 'Mark as in stock', 'Mark as limited', 'Mark as out of stock', 'Delete…']);
    expect([item('Mark as in stock').getAttribute('aria-disabled'), item('Mark as in stock').title]).toEqual(['true', 'Already in stock.']);
    fireEvent.click(item('Mark as in stock'));
    expect(api.updateReward).not.toHaveBeenCalled();
    fireEvent.click(item('Mark as out of stock'));
    await waitFor(() => expect(toasts()).toEqual([['Stock updated']]));
    expect(api.updateReward.mock.calls).toEqual([['w-1', { stock: 'out' }]]);
    expect(within(row('Coffee voucher')).getByText('Out of stock')).toBeInTheDocument();
  });

  it('puts the stock back and says so when it can’t be saved', async () => {
    const save = held<Item>();
    api.updateReward.mockImplementationOnce(() => save.promise);
    openRewards(reward('w-1', 'Coffee voucher'));
    await screen.findByRole('switch', { name: 'Coffee voucher' });
    choose('Coffee voucher', 'Mark as limited');
    expect(await within(row('Coffee voucher')).findByText('Limited')).toBeInTheDocument();
    api.fetchRewards.mockImplementation(() => new Promise(() => {}));
    await save.fail(new ApiError('Something went wrong', 500));
    expect(within(row('Coffee voucher')).getByText('In stock')).toBeInTheDocument();
    expect(toasts()).toEqual([['Couldn’t update the stock.', 'error']]);
  });

  it('turns the stock choices off with “Saving…” while that row’s switch is being saved — not another row’s', async () => {
    const save = held<Item>();
    api.updateReward.mockImplementationOnce(() => save.promise);
    openRewards(reward('w-1', 'Coffee voucher'), reward('w-2', 'Movie ticket'));
    fireEvent.click(await screen.findByRole('switch', { name: 'Coffee voucher' }));
    await settle();
    const stock = () => ['Mark as in stock', 'Mark as limited', 'Mark as out of stock'].map(n => [item(n).getAttribute('aria-disabled'), item(n).title]);
    openMenu('Coffee voucher');
    expect(stock()).toEqual([['true', 'Saving…'], ['true', 'Saving…'], ['true', 'Saving…']]);
    fireEvent.click(item('Mark as limited'));
    fireEvent.keyDown(document, { key: 'Escape' });
    openMenu('Movie ticket');
    expect(stock().slice(1)).toEqual([[null, ''], [null, '']]);
    fireEvent.keyDown(document, { key: 'Escape' });
    await save.finish(reward('w-1', 'Coffee voucher', { active: false }));
    expect(api.updateReward).toHaveBeenCalledTimes(1);
    openMenu('Coffee voucher');
    expect(stock()[1]).toEqual([null, '']);
  });
});

describe('Earning rules and Rewards — how often each is used (BR-PTS-208)', () => {
  const USAGES = [
    ['Often', { last12Months: 1200, total: 3000, lastOn: '2026-12-17' }, '1,200 timesLast 17 Dec', ' 1,200 times · last 17 Dec'],
    ['Once', { last12Months: 1, total: 1, lastOn: '2026-01-02' }, '1 timeLast 2 Jan', ' 1 time · last 2 Jan'],
    ['Long ago', { last12Months: 0, total: 4, lastOn: '2025-03-03' }, 'Last ⟨verb⟩ 3 Mar 2025', 'Last ⟨verb⟩ 3 Mar 2025'],
    ['Unused', NEVER, 'Never ⟨verb⟩', 'Never ⟨verb⟩'],
  ] as const;

  it('says how many times in the last 12 months and the last day, the last day alone when that’s longer ago, or that it never was (AC-PTS-226, 227)', async () => {
    for (const [path, make, verb, price] of [[RULES, rule, 'given', '50 pts'], [REWARDS, reward, 'redeemed', '100 pts · RM 15.00']] as const) {
      const items = USAGES.map(([label, usage], i) => make(`x-${i}`, label, { usage }));
      server.rules = items; server.rewards = items;
      for (const width of [1280, 390]) {
        window.innerWidth = width;
        const page = open(path);
        await screen.findByRole('switch', { name: 'Often' });
        for (const [label, , cell, facts] of USAGES) {
          if (width === 1280) {
            const cells = within(row(label)).getAllByRole('cell').map(c => c.textContent);
            expect(cells[cells.length - 3], `${path} ${label}`).toBe(cell.replace('⟨verb⟩', verb));
          } else {
            const said = facts.startsWith(' ') ? `${verb[0].toUpperCase()}${verb.slice(1)}${facts}` : facts.replace('⟨verb⟩', verb);
            expect(rowText(label), `${path} ${label}`).toBe(`${label}${price} · ${said}${path === RULES ? ' No core value' : ''}`);
          }
        }
        page.unmount();
      }
    }
  });

  it('still shows the lists when an older server sends no counts: “—” in the table, nothing about use in the rows', async () => {
    const bare = { usage: undefined, waiting: undefined, coreValues: undefined };
    server.rules = [rule('x', 'The first', bare), rule('y', 'Switched off', { ...bare, active: false })];
    server.rewards = [reward('x', 'The first', bare), reward('y', 'Switched off', { ...bare, active: false })];
    for (const [path, price] of [[RULES, '50 pts No core value'], [REWARDS, '100 pts · RM 15.00']]) {
      window.innerWidth = 1280;
      const table = open(path);
      await screen.findByRole('switch', { name: 'The first' });
      for (const label of ['The first', 'Switched off']) expect(within(row(label)).getAllByRole('cell').map(c => c.textContent), path).toContain('—');
      table.unmount();
      window.innerWidth = 390;
      const rows = open(path);
      await screen.findByRole('switch', { name: 'The first' });
      expect(rowText('The first'), path).toBe(`The first${price}`);
      expect(rowText('Switched off'), path).toBe(`Switched off${price}`);
      rows.unmount();
    }
  });
});

describe('Earning rules and Rewards — everything switched off', () => {
  it('says what that means for staff under the list, never above it, so no row moves when the last switch goes off', async () => {
    for (const [path, text] of [[RULES, 'Every rule is off, so staff see no ways to earn.'], [REWARDS, 'Every reward is off, so the staff catalogue is empty.']]) {
      server.rules = [rule('x', 'The last one'), rule('y', 'Off already', { active: false })];
      server.rewards = [reward('x', 'The last one'), reward('y', 'Off already', { active: false })];
      const page = open(path);
      await screen.findByRole('switch', { name: 'The last one' });
      expect(screen.queryByRole('note'), path).toBeNull();
      const above = row('The last one').closest('table')!.parentElement!;
      const before = above.previousElementSibling;
      fireEvent.click(toggle('The last one'));
      const note = await screen.findByText(text);
      expect(note.closest('[role="status"]'), path).not.toBeNull();
      expect(above.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING, `${path}: after the list`).toBeTruthy();
      expect(above.previousElementSibling, `${path}: nothing new above`).toBe(before);
      fireEvent.click(toggle('The last one'));
      await waitFor(() => expect(screen.queryByText(text), path).toBeNull());
      await settle();
      page.unmount();
    }
  });
});

describe('Earning rules and Rewards — asking before deleting', () => {
  const twoRewards = () => [reward('x', 'The first'), reward('y', 'The second')];

  it('checks the newest numbers first: that row’s ⋯ waits, and Delete… on the others is off with “Checking The first…”; then the question has them', async () => {
    openRewards(...twoRewards());
    await screen.findByRole('switch', { name: 'The first' });
    await settle();
    const check = held<Item[]>();
    api.fetchRewards.mockImplementationOnce(() => check.promise);
    const reads = api.fetchRewards.mock.calls.length;
    choose('The first', 'Delete…');
    const busy = screen.getByRole('button', { name: 'Checking The first…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(busy);
    expect(screen.queryByRole('menu')).toBeNull();
    openMenu('The second');
    expect([item('Delete…').getAttribute('aria-disabled'), item('Delete…').title]).toEqual(['true', 'Checking The first…']);
    fireEvent.click(item('Delete…'));
    expect(api.fetchRewards).toHaveBeenCalledTimes(reads + 1);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    await check.finish([reward('x', 'The first', { usage: { last12Months: 6, total: 9, lastOn: '2026-12-21' }, waiting: 3 }), reward('y', 'The second')]);
    expect(within(screen.getByRole('dialog')).getByText(/^Redeemed 9 times\. .*3 still need delivering/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions for The first', hidden: true })).not.toHaveAttribute('aria-disabled');
  });

  it('says just “Checking…” on the other rows when the one being checked drops off the list meanwhile', async () => {
    openRewards(...twoRewards());
    await screen.findByRole('switch', { name: 'The first' });
    await settle();
    const check = held<Item[]>();
    api.fetchRewards.mockImplementationOnce(() => check.promise);
    choose('The first', 'Delete…');
    server.rewards = [reward('y', 'The second')];
    await act(async () => { await client.invalidateQueries({ queryKey: ['points-rewards'] }); });
    await waitFor(() => expect(screen.queryByRole('switch', { name: 'The first' })).toBeNull());
    openMenu('The second');
    expect(item('Delete…').title).toBe('Checking…');
    await check.finish(server.rewards as Item[]);
    expect(toasts()).toEqual([['This reward was deleted.', 'error']]);
  });

  it('asks nothing and says so when the numbers can’t be checked', async () => {
    for (const [path, fetcher, message] of [
      [RULES, api.fetchRules, 'Couldn’t check the rule. Try again.'], [REWARDS, api.fetchRewards, 'Couldn’t check the reward. Try again.'],
    ] as const) {
      api.toast.mockClear();
      server.rules = [rule('x', 'The first')]; server.rewards = [reward('x', 'The first')];
      const page = open(path);
      await screen.findByRole('switch', { name: 'The first' });
      await settle();
      fetcher.mockImplementationOnce(async () => { throw new Error('offline'); });
      choose('The first', 'Delete…');
      await waitFor(() => expect(toasts()).toEqual([[message, 'error']]));
      await settle();
      expect(screen.queryByRole('dialog'), path).toBeNull();
      // It can be tried again.
      choose('The first', 'Delete…');
      expect(await screen.findByRole('dialog'), path).toBeInTheDocument();
      page.unmount();
    }
  });

  it('asks nothing, says it was deleted and takes it off the list when someone else deleted it first', async () => {
    openRules(rule('x', 'The first'), rule('y', 'The second'));
    await screen.findByRole('switch', { name: 'The first' });
    await settle();
    server.rules = [rule('y', 'The second')];
    choose('The first', 'Delete…');
    await waitFor(() => expect(screen.queryByRole('switch', { name: 'The first' })).toBeNull());
    expect(toasts()).toEqual([['This rule was deleted.', 'error']]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks nothing once the person has left the list', async () => {
    openRewards(...twoRewards());
    await screen.findByRole('switch', { name: 'The first' });
    const check = held<Item[]>();
    await settle();
    api.fetchRewards.mockImplementationOnce(() => check.promise);
    choose('The first', 'Delete…');
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
    await check.finish(twoRewards());
    expect(screen.getByText('Another screen')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toasts()).toEqual([]);
  });

  it('says in the question how often it was used, what stays, what still needs delivering and — while it’s on — that it can be switched off instead (AC-PTS-237, 238)', async () => {
    const INSTEAD = ' To stop using it but keep its record here, switch it off instead.';
    const used = (total: number) => ({ last12Months: 0, total, lastOn: '2025-03-03' });
    for (const [path, over, question] of [
      [RULES, { usage: NEVER }, 'Nobody has been given happiness points for this.'],
      [RULES, { usage: used(12) }, `Given 12 times. Those happiness points stay, with this name.${INSTEAD}`],
      [RULES, { usage: used(1), active: false }, 'Given 1 time. Those happiness points stay, with this name.'],
      [REWARDS, { usage: NEVER }, 'Nobody has redeemed this.'],
      [REWARDS, { usage: used(5), waiting: 2 }, `Redeemed 5 times. Those keep their name, cost and value; 2 still need delivering.${INSTEAD}`],
      [REWARDS, { usage: used(1), waiting: 1, active: false }, 'Redeemed 1 time. Those keep their name, cost and value; 1 still needs delivering.'],
      [REWARDS, { usage: used(5), active: false }, 'Redeemed 5 times. Those keep their name, cost and value.'],
    ] as const) {
      server.rules = [rule('x', 'The first', over)]; server.rewards = [reward('x', 'The first', over)];
      const page = open(path);
      await screen.findByRole('switch', { name: 'The first' });
      choose('The first', 'Delete…');
      expect(within(await screen.findByRole('dialog')).getByText(question), question).toBeInTheDocument();
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
      page.unmount();
    }
    expect(api.deleteRule).not.toHaveBeenCalled();
    expect(api.deleteReward).not.toHaveBeenCalled();
  });
});

describe('Earning rules and Rewards — the order (BR-PTS-216, AC-PTS-239)', () => {
  it('lists rules by most points then A to Z, and rewards cheapest first then A to Z, with the ones that are off last', async () => {
    const rules = openRules(
      rule('a', 'Off and big', { amount: 200, active: false }), rule('b', 'Teamwork', { amount: 50 }), rule('c', 'Attendance', { amount: 50 }), rule('d', 'Mission', { amount: 500 }),
    );
    await screen.findByRole('switch', { name: 'Mission' });
    expect(order()).toEqual(['Mission', 'Attendance', 'Teamwork', 'Off and big']);
    rules.unmount();
    openRewards(
      reward('a', 'Off and cheap', { cost: 5, active: false }), reward('b', 'Tea', { cost: 50 }), reward('c', 'Getaway', { cost: 4000 }), reward('d', 'Coffee', { cost: 50 }),
    );
    await screen.findByRole('switch', { name: 'Getaway' });
    expect(order()).toEqual(['Coffee', 'Tea', 'Getaway', 'Off and cheap']);
  });

  it('keeps every row where it is after a switch, also once the list is read again — and gives it its new place the next time the list is opened', async () => {
    const page = openRules(rule('a', 'Mission', { amount: 500 }), rule('b', 'Attendance', { amount: 50 }), rule('c', 'Old activity', { amount: 900, active: false }));
    fireEvent.click(await screen.findByRole('switch', { name: 'Mission' }));
    await waitFor(() => expect(toggle('Mission').getAttribute('aria-disabled')).toBeNull());
    // Someone else adds one meanwhile: it goes last.
    server.rules = [rule('n', 'Added elsewhere', { amount: 1000 }), ...server.rules];
    await act(async () => { await client.invalidateQueries({ queryKey: ['points-rules'] }); });
    await settle();
    expect([isOn('Mission'), order()]).toEqual(['false', ['Mission', 'Attendance', 'Old activity', 'Added elsewhere']]);
    page.unmount();
    open(RULES);
    await screen.findByRole('switch', { name: 'Mission' });
    await settle();
    expect(order()).toEqual(['Added elsewhere', 'Attendance', 'Old activity', 'Mission']);
  });

  it('goes by the up-to-date list, not an older copy shown while it loads', async () => {
    client.setQueryData(['points-rules', 'all'], [rule('a', 'Mission', { amount: 500 }), rule('b', 'Attendance', { amount: 50 })], { updatedAt: 1 });
    openRules(rule('a', 'Mission', { amount: 500, active: false }), rule('b', 'Attendance', { amount: 50 }));
    expect(order()).toEqual(['Mission', 'Attendance']);
    await waitFor(() => expect(order()).toEqual(['Attendance', 'Mission']));
  });
});

describe('Earning rules and Rewards — a table or rows', () => {
  it('is a table from 1200 px wide, and rows on anything narrower: a phone, a tablet and a small laptop — with the switch and the ⋯ on every one', async () => {
    server.rules = [rule('x', 'The first')]; server.rewards = [reward('x', 'The first')];
    for (const path of [RULES, REWARDS]) {
      for (const [width, table] of [[390, false], [800, false], [1024, false], [1199, false], [1200, true], [1600, true]] as const) {
        window.innerWidth = width;
        const page = open(path);
        await screen.findByRole('switch', { name: 'The first' });
        expect(screen.queryByRole('table') !== null, `${path} at ${width}`).toBe(table);
        expect(screen.getByRole('button', { name: 'Actions for The first' })).toBeInTheDocument();
        page.unmount();
      }
    }
  });

  it('names a rule’s core values: the first two and “+1 more” in the table, with all of them on hover, and every one in the rows; “No core value” for none (AC-PTS-171, 172)', async () => {
    const three = ['Integrity', 'Kindness', 'Love'].map((name, i) => ({ id: `cv-${i}`, name }));
    const rules = [rule('x', 'Three', { coreValues: three }), rule('y', 'Two', { coreValues: three.slice(0, 2) }), rule('z', 'None')];
    const table = openRules(...rules);
    await screen.findByRole('switch', { name: 'Three' });
    const cell = (label: string) => within(row(label)).getAllByRole('cell')[1];
    expect(within(cell('Three')).getByText('Integrity · Kindness +1 more').parentElement!.title).toBe('Integrity · Kindness · Love');
    expect([cell('Two').textContent, cell('None').textContent]).toEqual(['Integrity\u00A0· Kindness', 'No core value']);
    table.unmount();
    window.innerWidth = 390;
    openRules(...rules);
    await screen.findByRole('switch', { name: 'Three' });
    expect(rowText('Three')).toContain('Core values: Integrity · Kindness · Love');
    expect(rowText('None')).toContain('No core value');
  });
});
