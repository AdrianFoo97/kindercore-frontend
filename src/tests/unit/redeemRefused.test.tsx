import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// Staff app → a redeem that didn't go through (FB-118; points-rewards.md BR-PTS-203, 204; AC-PTS-223, 242 to 245, 247 — the
// screen's half): the price on the screen is what's sent; every refusal says why, where the person is; when nobody can know
// whether it went through it never says nothing was spent; and the question stays up until the page behind it is right, for
// 5 seconds at most. The ordinary redeem is in rewardsRedeem.test.tsx. Only the points requests and the pop-up message are
// faked; the fake server checks a redeem in the real one's order.

interface Item { id: string; cost: number; label: string; stock: string; active: boolean }
const api = vi.hoisted(() => ({
  balance: 200,
  catalog: [] as Item[],
  /** While set, the balance / the catalogue doesn't answer until it's let go. */
  hold: { points: null as Promise<void> | null, catalog: null as Promise<void> | null },
  redeem: vi.fn(async (_teacherId: string, _rewardId: string, _cost: number, _requestId?: string): Promise<unknown> => undefined),
  toast: vi.fn((_message: string, _type?: string) => {}),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRewardCatalog: async () => { if (api.hold.catalog) await api.hold.catalog; return structuredClone(api.catalog); },
  fetchTeacherPoints: async () => {
    if (api.hold.points) await api.hold.points;
    return { balance: { current: api.balance, earnedThisMonth: 0, lifetimeEarned: 200 }, pointsLastSeenAt: null, name: 'Amelia' };
  },
  fetchMyRewards: async () => [],
  redeemReward: api.redeem,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: TeacherRewardsPage } = await import('../../pages/TeacherRewardsPage.js');
const { default: RewardsAllPage } = await import('../../pages/rewards/RewardsAllPage.js');
const { default: TeacherRewardDetailsPage } = await import('../../pages/TeacherRewardDetailsPage.js');

const reward = (id: string, label: string, cost: number) => ({
  id, icon: 'gift', label, sub: null, cost, stock: 'in', category: 'treats', active: true, createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
});
const PEN = reward('r-pen', 'Pen', 100);
const TEA = reward('r-tea', 'Tea', 150);
const tea = (over: Partial<Item>) => { api.catalog = [PEN, { ...TEA, ...over }]; };

const refuse = (message: string, status = 409) => { throw new ApiError(`${message} Nothing was spent.`, status); };
async function serverRedeems(_teacherId: string, rewardId: string, cost: number, _requestId?: string) {
  const r = api.catalog.find(x => x.id === rewardId);
  if (!r) return refuse('It was taken off the list.', 404);
  if (r.stock === 'out') return refuse('It has just sold out.');
  if (r.cost !== cost) return refuse(`The price changed to ${r.cost} pts.`);
  if (api.balance < cost) return refuse('Your balance has changed.');
  api.balance -= cost;
  return { id: 'm-1' };
}
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
/** The server's answer waits until it's let go; with `failure`, what comes then is that error instead. */
function answerWaits(failure?: Error) {
  let goOn: () => void = () => {};
  api.redeem.mockImplementationOnce((...args) => new Promise((done, fail) => {
    goOn = () => { (failure ? Promise.reject(failure) : serverRedeems(...args)).then(done, fail); };
  }));
  return async () => { goOn(); await settle(); };
}
/** The balance or the catalogue stops answering until it's let go. */
function holdBack(what: 'points' | 'catalog') {
  let letGo: () => void = () => {};
  api.hold[what] = new Promise(done => { letGo = done; });
  return async () => { api.hold[what] = null; letGo(); await settle(); };
}

function Here() {
  const navigate = useNavigate();
  return <><p data-testid="here">{useLocation().pathname}</p><a href="#back" onClick={e => { e.preventDefault(); navigate(-1); }}>Browser back</a></>;
}
const here = () => screen.getByTestId('here').textContent;
const goBack = async () => { fireEvent.click(screen.getByText('Browser back')); await settle(); };
let client: QueryClient;
const HUB = '/teachers/t-1/rewards';
const CATALOGUE = `${HUB}/catalog`;
function open(...history: string[]) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // What the person has looked at before: their history and redeemed rewards.
  for (const key of ['points-tx', 'points-redemptions']) client.setQueryData([key, 't-1'], []);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
        <Routes>
          <Route path="/teachers/:id/rewards" element={<TeacherRewardsPage />} />
          <Route path="/teachers/:id/rewards/catalog" element={<RewardsAllPage />} />
          <Route path="/teachers/:id/rewards/catalog/:rewardId" element={<TeacherRewardDetailsPage />} />
        </Routes>
        <Here />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** The two places to redeem Tea from, the page behind each, and the name of its Redeem button. */
const CARD = { name: 'a card', back: HUB, go: () => open(HUB, CATALOGUE), button: 'Redeem Tea' };
const PAGE = { name: 'the reward’s page', back: CATALOGUE, go: () => open(CATALOGUE, `${CATALOGUE}/r-tea`), button: 'Redeem' };
const redeemButton = (from: typeof CARD) => screen.findByRole('button', { name: from.button });
const question = () => screen.queryByRole('alertdialog');
/** The open question's sentence and buttons. */
const asks = () => [within(question()!).getByRole('heading').nextElementSibling!.textContent, ...within(question()!).getAllByRole('button').map(b => b.textContent)];
const ASKED = ['150 pts will come off your balance, leaving 50.', 'Cancel', 'Redeeming…'];
/** Opens the question for Tea and waits until it has today's figures. */
async function ask(from: typeof CARD) {
  from.go();
  const button = await redeemButton(from);
  act(() => button.focus());
  fireEvent.click(button);
  await settle();
  expect(asks()[0]).toBe(ASKED[0]);
}
const confirm = () => fireEvent.click(within(question()!).getByRole('button', { name: 'Redeem' }));
const alerts = () => screen.queryAllByRole('alert').map(a => a.textContent);
const toasts = () => api.toast.mock.calls.map(c => [c[0], c[1]]);
/** The card of a reward, as text: its name, price and what it says. */
const cardText = (label: string) => screen.getByRole('button', { name: `Redeem ${label}` }).closest('li')!.textContent;
const cardOrder = () => screen.getAllByRole('button', { name: /^Redeem / }).map(b => b.getAttribute('aria-label') ?? b.textContent);

const CANT_KNOW = 'We couldn’t confirm this. Check Pending rewards on Rewards before you try again.';
const SOLD_OUT = 'It has just sold out. Nothing was spent.';

beforeEach(() => {
  api.balance = 200; api.catalog = [PEN, TEA]; api.hold = { points: null, catalog: null };
  api.redeem.mockReset(); api.redeem.mockImplementation(serverRedeems);
  api.toast.mockClear();
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId: 't-1' }));
});
// Unmount after every test, so a test that stops early (a timeout) never leaves its page behind for the next ones —
// in the full run (2026-12-26) one timeout left a second page on screen and the nine tests after it failed.
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('A redeem refused because the price changed (AC-PTS-223, 245)', () => {
  it('says the new price, dearer or cheaper, on the card and on the reward’s page, spends nothing and shows the new price; the next try sends that one', async () => {
    for (const from of [CARD, PAGE]) for (const cost of [160, 80]) {
      api.redeem.mockClear(); api.balance = 200; api.catalog = [PEN, TEA];
      const at = `${from.name}, ${cost}`;
      await ask(from);
      tea({ cost });
      confirm();
      await settle();
      expect(question(), at).toBeNull();
      expect(alerts(), at).toEqual([`The price changed to ${cost} pts. Nothing was spent.`]);
      expect([api.balance, toasts()], at).toEqual([200, []]);
      const button = await redeemButton(from);
      // Also when the new price moved its card up the list.
      expect(document.activeElement, at).toBe(button);
      if (from === CARD) {
        expect(cardText('Tea'), at).toContain(`${cost} pts`);
        expect(cardOrder(), at).toEqual(cost < 100 ? ['Redeem Tea', 'Redeem Pen'] : ['Redeem Pen', 'Redeem Tea']);
      } else {
        expect(screen.getByText(`You have 200 pts — ${200 - cost} after this.`), at).toBeTruthy();
      }
      fireEvent.click(button);
      expect(alerts(), at).toEqual([]);
      confirm();
      await settle();
      expect(api.redeem.mock.calls.map(c => c.slice(0, 3)), at).toEqual([['t-1', 'r-tea', 150], ['t-1', 'r-tea', cost]]);
      // A refusal doesn't use the id up: the next try sends the same one, with the new price (ADR 0047).
      expect(api.redeem.mock.calls[1][3], at).toBe(api.redeem.mock.calls[0][3]);
      cleanup(); api.toast.mockClear();
    }
  }, 20_000); // four refusals in a row, each with a reload (~5 s alone)

  it('says the price changed, not that the balance did, when the new price is also more than they have', async () => {
    await ask(CARD);
    tea({ cost: 300 });
    confirm();
    await settle();
    expect(cardText('Tea')).toContain('100 more happiness points needed');
    expect(alerts()).toEqual(['The price changed to 300 pts. Nothing was spent.']);
  });
});

describe('A redeem refused because the reward was taken off the list (AC-PTS-242)', () => {
  const GONE = [['Couldn’t redeem Tea. It was taken off the list. Nothing was spent.', 'error']];

  it('says so as a message when its card is gone, with the focus on the page’s heading, also when it was the only reward', async () => {
    for (const left of [[PEN], []]) {
      api.catalog = [...left, TEA];
      await ask(CARD);
      api.catalog = left;
      confirm();
      await settle();
      expect(toasts()).toEqual(GONE);
      expect([question(), alerts(), screen.queryByText('Tea')]).toEqual([null, [], null]);
      expect(!!screen.queryByText('No rewards to redeem yet.')).toBe(left.length === 0);
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Rewards catalogue' }));
      expect(api.balance).toBe(200);
      cleanup(); api.toast.mockClear();
    }
  });

  it('says so on the reward’s own page too: the question stays over “Reward not found” until the message shows', async () => {
    await ask(PAGE);
    api.catalog = [PEN];
    const letGo = holdBack('points');
    confirm();
    await settle();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Reward not found');
    expect([asks(), toasts()]).toEqual([ASKED, []]);
    await letGo();
    expect([question(), toasts()]).toEqual([null, GONE]);
  });
});

describe('A redeem nobody can be sure of (AC-PTS-243)', () => {
  it('says “We couldn’t confirm this…” when no answer comes or the server fails, never that nothing was spent, at once, and fetches the history and redeemed rewards again', async () => {
    const failures = [new ApiError('Unable to connect to server.', 0), new ApiError('Something went wrong', 500), new ApiError('Bad gateway', 502), new TypeError('Failed to fetch')];
    for (const from of [CARD, PAGE]) for (const failure of failures) {
      const at = `${from.name}: ${failure.message}`;
      await ask(from);
      api.redeem.mockImplementationOnce(async () => { throw failure; });
      // The connection is gone: the page behind can't be brought up to date either, and isn't waited for.
      for (const what of ['points', 'catalog'] as const) holdBack(what);
      confirm();
      await settle();
      expect([question(), alerts(), toasts()], at).toEqual([null, [CANT_KNOW], []]);
      expect(document.body.textContent, at).not.toContain('Nothing was spent');
      for (const key of ['points-tx', 'points-redemptions']) expect(client.getQueryState([key, 't-1'])?.isInvalidated, `${at}: ${key}`).toBe(true);
      cleanup(); api.hold = { points: null, catalog: null };
    }
  });
});

describe('A redeem that comes back after they left the page (AC-PTS-244)', () => {
  it('says why as a message naming the reward, when it’s refused and when nobody can be sure, and leaves them where they are', async () => {
    for (const from of [CARD, PAGE]) for (const refused of [true, false]) {
      await ask(from);
      const goOn = answerWaits(refused ? undefined : new ApiError('Something went wrong', 500));
      confirm();
      await goBack();
      expect(here()).toBe(from.back);
      tea({ stock: 'out' });
      await goOn();
      expect(toasts(), `${from.name}, ${refused ? 'refused' : 'unsure'}`).toEqual([[refused
        ? `Couldn’t redeem Tea. ${SOLD_OUT}`
        : 'We couldn’t confirm Tea. Check Pending rewards on Rewards before you try again.', 'error']]);
      expect([here(), question(), alerts()]).toEqual([from.back, null, []]);
      cleanup(); api.toast.mockClear(); api.catalog = [PEN, TEA];
    }
  });

  it('says it as a message too when they left after the refusal, while the page was still being brought up to date', async () => {
    await ask(PAGE);
    tea({ stock: 'out' });
    const letGo = holdBack('points');
    confirm();
    await settle();
    expect(toasts()).toEqual([]);
    await goBack();
    await letGo();
    expect([here(), toasts(), alerts()]).toEqual([CATALOGUE, [[`Couldn’t redeem Tea. ${SOLD_OUT}`, 'error']], []]);
  });
});

describe('The question after a refusal (AC-PTS-247)', () => {
  it('stays up with the sentence they agreed to while the new price arrives, and closes as the reason shows', async () => {
    for (const from of [CARD, PAGE]) {
      api.catalog = [PEN, TEA];
      await ask(from);
      tea({ cost: 80 });
      const letGo = holdBack('points');
      confirm();
      await settle();
      // The new price is in the page behind it already, never in the question: a second tap would spend it.
      expect(document.body.textContent).toContain('80 pts');
      expect([asks(), alerts()], from.name).toEqual([ASKED, []]);
      await letGo();
      expect([question(), alerts()], from.name).toEqual([null, ['The price changed to 80 pts. Nothing was spent.']]);
      cleanup();
    }
  });

  it('closes after 5 seconds when the page never gets up to date, and says why', async () => {
    await ask(CARD);
    tea({ stock: 'out' });
    holdBack('points'); holdBack('catalog');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    confirm();
    await wait(4900);
    expect([asks(), alerts()]).toEqual([ASKED, []]);
    await wait(200);
    expect([question(), alerts()]).toEqual([null, [SOLD_OUT]]);
  });

  it('leaves the reason on the card when the page is brought up to date again, until they leave', async () => {
    await ask(CARD);
    tea({ stock: 'out' });
    confirm();
    await settle();
    tea({});
    await act(async () => { await client.invalidateQueries(); });
    await settle();
    expect([cardText('Tea')!.includes('Sold out'), alerts()]).toEqual([false, [SOLD_OUT]]);
    await goBack();
    fireEvent.click(screen.getByRole('link', { name: 'Browse rewards' }));
    await redeemButton(CARD);
    expect(alerts()).toEqual([]);
  });
});
