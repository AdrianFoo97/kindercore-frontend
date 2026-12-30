import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// Staff app → redeeming a reward (points-rewards.md BR-PTS-13, 201 to 203; AC-PTS-212 to 222): from a card in the Rewards
// catalogue, where the person stays on the catalogue, and from the reward's own page, which opens the redeemed reward. The
// question that comes first follows the live price, stock and balance while it's open. Only the points requests and the
// pop-up message are faked; the fake server takes the points off and keeps the redemption, as the real one does. What a redeem
// that didn't go through says, and when, is in redeemRefused.test.tsx.

const api = vi.hoisted(() => ({
  balance: 200,
  catalog: [] as { id: string; cost: number; label: string; stock: string; active: boolean }[],
  mine: [] as unknown[],
  redeem: vi.fn(async (_teacherId: string, _rewardId: string, _cost: number, _requestId?: string): Promise<unknown> => undefined),
  toast: vi.fn((_message: string, _type?: string, _link?: string, _action?: { label: string; onClick: () => void }) => {}),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRewardCatalog: async () => structuredClone(api.catalog),
  fetchTeacherPoints: async () => ({
    balance: { current: api.balance, earnedThisMonth: 0, lifetimeEarned: 200 }, pointsLastSeenAt: null, name: 'Amelia',
  }),
  fetchMyRewards: async () => structuredClone(api.mine),
  redeemReward: api.redeem,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: TeacherRewardsPage } = await import('../../pages/TeacherRewardsPage.js');
const { default: RewardsAllPage } = await import('../../pages/rewards/RewardsAllPage.js');
const { default: TeacherRewardDetailsPage } = await import('../../pages/TeacherRewardDetailsPage.js');
const { default: TeacherRedeemedRewardPage } = await import('../../pages/TeacherRedeemedRewardPage.js');

const reward = (id: string, label: string, cost: number, stock: 'in' | 'limited' | 'out' = 'in') => ({
  id, icon: 'gift', label, sub: null, cost, stock, category: 'treats', active: true,
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
});
const TEA = reward('r-tea', 'Tea', 150);
const PEN = reward('r-pen', 'Pen', 100);
const signedInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));

/** The server's redeem: refuses what it must, else takes the points off and keeps the redemption. */
async function serverRedeems(_teacherId: string, rewardId: string) {
  const r = api.catalog.find(x => x.id === rewardId)!;
  if (r.stock === 'out') throw new ApiError('It has just sold out. Nothing was spent.', 409);
  if (api.balance < r.cost) throw new ApiError('Your balance has changed. Nothing was spent.', 409);
  api.balance -= r.cost;
  const n = api.mine.length + 1;
  const made = {
    id: `m-${n}`, teacherId: 't-1', rewardId, label: r.label, icon: 'gift', pointsSpent: r.cost, status: 'redeemed', voucherCode: null,
    redemptionCode: `RC-${n}`, instructions: null, redeemedDate: '2026-12-20', createdAt: '2026-12-20T02:00:00Z', updatedAt: '2026-12-20T02:00:00Z',
  };
  api.mine = [...api.mine, made];
  return made;
}
/** Lets everything already on its way arrive and be drawn. */
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
/** Makes the server take its time: it redeems only when told to go on. */
function serverWaits() {
  let goOn: () => void = () => {};
  api.redeem.mockImplementationOnce((teacherId, rewardId) => new Promise((done, fail) => { goOn = () => { serverRedeems(teacherId, rewardId).then(done, fail); }; }));
  return async () => { goOn(); await settle(); };
}

function Here() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return <><p data-testid="here">{`${pathname}${search} by ${useNavigationType()}`}</p><a href="#back" onClick={e => { e.preventDefault(); navigate(-1); }}>Browser back</a></>;
}
const here = () => screen.getByTestId('here').textContent;
const goBack = () => fireEvent.click(screen.getByText('Browser back'));
let client: QueryClient;
/** Opens the last of `history`; the screens opened before it come first. */
function open(...history: string[]) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
        <Routes>
          <Route path="/teachers/:id/rewards" element={<TeacherRewardsPage />} />
          <Route path="/teachers/:id/rewards/catalog" element={<RewardsAllPage />} />
          <Route path="/teachers/:id/rewards/catalog/:rewardId" element={<TeacherRewardDetailsPage />} />
          <Route path="/teachers/:id/rewards/my/:redemptionId" element={<TeacherRedeemedRewardPage />} />
        </Routes>
        <Here />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const HUB = '/teachers/t-1/rewards';
const CATALOGUE = `${HUB}/catalog`;
const TEA_PAGE = `${CATALOGUE}/r-tea`;
/** A card's Redeem, once it shows. */
const cardRedeem = (label: string) => screen.findByRole('button', { name: `Redeem ${label}` });
/** Both places to redeem Tea from, each giving its Redeem button. */
const openCatalogue = async () => { open(HUB, CATALOGUE); return cardRedeem('Tea'); };
const openTeaPage = async () => { open(CATALOGUE, TEA_PAGE); return screen.findByRole('button', { name: 'Redeem' }); };

/** What a card says above its Redeem. */
const cardSays = (label: string) => [...screen.getByRole('button', { name: `Redeem ${label}` }).parentElement!.children].slice(0, -1).map(el => el.textContent!.trim());
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') === null && !(b as HTMLButtonElement).disabled;
/** What a screen reader reads with a button. */
const readWith = (b: HTMLElement) => document.getElementById(b.getAttribute('aria-describedby') ?? '')?.textContent ?? null;
/** Presses a button as a person does: it takes the focus, then the click. */
const press = (b: HTMLElement) => { act(() => b.focus()); fireEvent.click(b); };
const question = () => screen.getByRole('alertdialog');
const noQuestion = () => expect(screen.queryByRole('alertdialog')).toBeNull();
/** The question's title and the words under it. */
const asks = () => { const h = within(question()).getByRole('heading'); return [h.textContent, h.nextElementSibling!.textContent]; };
const confirmButton = () => within(question()).getByRole('button', { name: /^Redeem/ }) as HTMLButtonElement;
const cancel = () => fireEvent.click(within(question()).getByRole('button', { name: 'Cancel' }));
/** The screen learns what the server has now, as it does when someone comes back to it. */
const learn = async () => { await act(async () => { await client.invalidateQueries(); }); await settle(); };

beforeEach(() => {
  api.balance = 200; api.catalog = [PEN, TEA]; api.mine = [];
  api.redeem.mockReset(); api.redeem.mockImplementation(serverRedeems);
  api.toast.mockClear();
  sessionStorage.clear();
  signedInAs('t-1');
});

describe('Redeem on a catalogue card (BR-PTS-201, 202)', () => {
  it('is on when the owner has the points; a tap on the card opens the reward’s page, a tap on Redeem asks instead (AC-PTS-212)', async () => {
    const redeem = await openCatalogue();
    expect(isOn(redeem)).toBe(true);
    expect(cardSays('Tea')).toEqual([]);
    const link = screen.getByRole('link', { name: 'Tea' });
    // Neither sits inside the other, so a tap is always one or the other.
    expect([link.contains(redeem), redeem.contains(link)]).toEqual([false, false]);
    press(redeem);
    expect(asks()[0]).toBe('Redeem Tea?');
    expect(here()).toBe(`${CATALOGUE} by POP`);
    cancel();
    fireEvent.click(link);
    await waitFor(() => expect(here()).toBe(`${TEA_PAGE} by PUSH`));
  });

  it('is off with “1 more point needed” or “100 more points needed” when the points are short, and pressing it does nothing (AC-PTS-213)', async () => {
    api.catalog = [reward('r-a', 'Mug', 201), reward('r-b', 'Book', 300)];
    open(CATALOGUE);
    for (const [label, says] of [['Mug', '1 more happiness point needed'], ['Book', '100 more happiness points needed']]) {
      const redeem = await cardRedeem(label);
      expect([isOn(redeem), cardSays(label), readWith(redeem)], label).toEqual([false, [says], says]);
      press(redeem);
      noQuestion();
    }
    expect(api.redeem).not.toHaveBeenCalled();
  });

  it('is on with exactly the reward’s cost, and redeeming leaves 0 (AC-PTS-214)', async () => {
    api.balance = 150;
    press(await openCatalogue());
    expect(asks()[1]).toBe('150 pts will come off your balance, leaving 0.');
    fireEvent.click(confirmButton());
    expect(await screen.findByText('You have 0 pts')).toBeTruthy();
  });

  it('says only “Sold out” on a sold-out reward and stays off, whatever the balance (AC-PTS-215)', async () => {
    api.catalog = [reward('r-a', 'Mug', 100, 'out'), reward('r-b', 'TV', 900, 'out')];
    open(CATALOGUE);
    for (const label of ['Mug', 'TV']) {
      const redeem = await cardRedeem(label);
      expect([isOn(redeem), cardSays(label), readWith(redeem)], label).toEqual([false, ['Sold out'], 'Sold out']);
      press(redeem);
      noQuestion();
    }
  });

  it('is on for a reward low in stock, which says “Only a few left”; with too few points it is off and the card says both (AC-PTS-216)', async () => {
    api.catalog = [reward('r-a', 'Mug', 100, 'limited'), reward('r-b', 'Book', 300, 'limited')];
    open(CATALOGUE);
    expect([isOn(await cardRedeem('Mug')), cardSays('Mug')]).toEqual([true, ['Only a few left']]);
    expect([isOn(await cardRedeem('Book')), cardSays('Book')]).toEqual([false, ['100 more happiness points needed', 'Only a few left']]);
  });

  it('is on every card but off for someone looking and in the Settings preview, explained by the view-only band; pressing it does nothing (AC-PTS-217)', async () => {
    for (const [teacherId, query, band] of [
      ['t-boss', '', 'Viewing Amelia’s rewards. Only Amelia can redeem.'],
      ['t-1', '?preview=1', 'Preview of Amelia’s rewards. Only Amelia can redeem.'],
    ]) {
      signedInAs(teacherId);
      const page = open(`${CATALOGUE}${query}`);
      for (const label of ['Pen', 'Tea']) {
        const redeem = await cardRedeem(label);
        expect([isOn(redeem), readWith(redeem)], label).toEqual([false, band]);
        press(redeem);
        noQuestion();
      }
      page.unmount();
    }
    expect(api.redeem).not.toHaveBeenCalled();
  });
});

describe('The question before redeeming (BR-PTS-203)', () => {
  it('says what comes off and what is left, in the same words on a card and on the reward’s page; Cancel spends nothing (AC-PTS-218)', async () => {
    for (const where of [openCatalogue, openTeaPage]) {
      press(await where());
      expect(asks()).toEqual(['Redeem Tea?', '150 pts will come off your balance, leaving 50.']);
      cancel();
      noQuestion();
      await settle();
      cleanup();
    }
    expect(api.redeem).not.toHaveBeenCalled();
  });

  it('follows the price, the balance and the stock while it is open, and turns Redeem off with the reason when the reward can’t be had any more (AC-PTS-222)', async () => {
    press(await openCatalogue());
    const after = async (change: () => void) => { change(); await learn(); return [asks()[1], confirmButton().disabled]; };
    const tea = (over: object) => () => { api.catalog = [PEN, { ...TEA, ...over }]; };
    expect(await after(tea({ cost: 180 })), 'dearer').toEqual(['180 pts will come off your balance, leaving 20.', false]);
    expect(await after(tea({ cost: 300 })), 'too dear').toEqual(['You need 100 more happiness points.', true]);
    expect(await after(tea({ stock: 'out' })), 'sold out').toEqual(['Sold out — check again later.', true]);
    expect(await after(tea({})), 'back as it was').toEqual(['150 pts will come off your balance, leaving 50.', false]);
    expect(await after(() => { api.balance = 160; }), 'points taken off').toEqual(['150 pts will come off your balance, leaving 10.', false]);
    expect(await after(() => { api.balance = 149; }), 'too few now').toEqual(['You need 1 more happiness point.', true]);
    api.balance = 200;
    expect(await after(tea({ active: false })), 'switched off').toEqual(['This reward was taken off the list.', true]);
    expect(await after(() => { api.catalog = [PEN]; }), 'gone').toEqual(['This reward was taken off the list.', true]);
    // Neither a press nor Return gets through, and the question keeps its name.
    fireEvent.click(confirmButton());
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(api.redeem).not.toHaveBeenCalled();
    expect(asks()[0]).toBe('Redeem Tea?');
  });

  it('follows them on the reward’s own page too', async () => {
    press(await openTeaPage());
    api.catalog = [PEN, { ...TEA, cost: 180 }];
    await learn();
    expect(asks()[1]).toBe('180 pts will come off your balance, leaving 20.');
    api.balance = 100;
    await learn();
    expect([asks()[1], confirmButton().disabled]).toEqual(['You need 80 more happiness points.', true]);
  });

  it('asks the server for the balance and the catalogue again as it opens, so an old screen never offers an old price', async () => {
    const redeem = await openCatalogue();
    api.catalog = [PEN, { ...TEA, cost: 180 }];
    api.balance = 190;
    press(redeem);
    await waitFor(() => expect(asks()[1]).toBe('180 pts will come off your balance, leaving 10.'));
  });

  it('sends one request for two confirms in the same moment, so the points come off once (AC-PTS-220)', async () => {
    for (const where of [openCatalogue, openTeaPage]) {
      api.balance = 400; api.mine = []; api.redeem.mockClear();
      press(await where());
      const confirm = confirmButton();
      // Both land before the page has drawn anything again.
      await act(async () => { confirm.click(); confirm.click(); });
      await settle();
      expect(api.redeem.mock.calls).toEqual([['t-1', 'r-tea', 150, expect.stringMatching(/^[0-9a-f-]{36}$/)]]);
      expect([api.balance, api.mine.length]).toEqual([250, 1]);
      cleanup();
    }
  });

  it('can’t be cancelled or confirmed again while it is being sent, and still says what comes off', async () => {
    const goOn = serverWaits();
    press(await openCatalogue());
    fireEvent.click(confirmButton());
    expect(within(question()).getAllByRole('button').map(b => [b.textContent, (b as HTMLButtonElement).disabled])).toEqual([['Cancel', true], ['Redeeming…', true]]);
    for (const key of ['Escape', 'Enter']) fireEvent.keyDown(document.body, { key });
    expect(asks()[1]).toBe('150 pts will come off your balance, leaving 50.');
    await goOn();
    noQuestion();
    expect(api.redeem).toHaveBeenCalledTimes(1);
  });

  it('gives the focus back to the card’s Redeem that asked — after Cancel, after a refusal and after redeeming', async () => {
    const redeem = await openCatalogue();
    press(redeem);
    expect(document.activeElement).toBe(confirmButton());
    cancel();
    expect(document.activeElement, 'after Cancel').toBe(redeem);
    api.redeem.mockImplementationOnce(async () => { throw new ApiError('It has just sold out. Nothing was spent.', 409); });
    press(redeem);
    fireEvent.click(confirmButton());
    await screen.findByRole('alert');
    expect(document.activeElement, 'after a refusal').toBe(redeem);
    press(redeem);
    fireEvent.click(confirmButton());
    await screen.findByText('You have 50 pts');
    expect(document.activeElement, 'after redeeming').toBe(redeem);
  });

  it('gives the focus back to Redeem on the reward’s own page after Cancel and after a refusal', async () => {
    const redeem = await openTeaPage();
    press(redeem);
    cancel();
    expect(document.activeElement, 'after Cancel').toBe(redeem);
    api.redeem.mockImplementationOnce(async () => { throw new ApiError('It has just sold out. Nothing was spent.', 409); });
    press(redeem);
    fireEvent.click(confirmButton());
    expect((await screen.findByRole('alert')).textContent).toBe('It has just sold out. Nothing was spent.');
    expect(document.activeElement, 'after a refusal').toBe(redeem);
  });
});

describe('A reward taken off the list while its question is open', () => {
  it('moves the focus to the catalogue’s heading when the question closes, as the card that asked is gone', async () => {
    press(await openCatalogue());
    api.catalog = [PEN];
    await learn();
    expect(screen.queryByRole('button', { name: 'Redeem Tea' })).toBeNull();
    expect(asks()[1]).toBe('This reward was taken off the list.');
    cancel();
    noQuestion();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Rewards catalogue' }));
  });

  it('says “Reward not found” on the reward’s own page, with no question left to confirm', async () => {
    press(await openTeaPage());
    api.catalog = [PEN];
    await learn();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Reward not found');
    noQuestion();
    expect(api.redeem).not.toHaveBeenCalled();
  });
});

describe('After redeeming (BR-PTS-203)', () => {
  it('stays on the catalogue from a card: “Reward redeemed”, the balance and every card worked out again, and the reward counted on Rewards’ Pending rewards (AC-PTS-219)', async () => {
    // From Rewards, which has already loaded their (empty) list.
    open(HUB);
    await screen.findByText('Nothing ready to use.');
    fireEvent.click(screen.getByRole('link', { name: 'Browse rewards' }));
    press(await cardRedeem('Tea'));
    fireEvent.click(confirmButton());
    expect(await screen.findByText('You have 50 pts')).toBeTruthy();
    expect(here()).toBe(`${CATALOGUE} by PUSH`);
    noQuestion();
    expect(api.toast.mock.calls.map(c => c[0])).toEqual(['Reward redeemed']);
    for (const [label, says] of [['Tea', '100 more happiness points needed'], ['Pen', '50 more happiness points needed']]) {
      expect([isOn(await cardRedeem(label)), cardSays(label)], label).toEqual([false, [says]]);
    }
    goBack();
    expect(await screen.findByRole('link', { name: 'Pending rewards, 1 waiting' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('region', { name: 'Happiness points' }).textContent).toContain('50 pts'));
  });

  it('offers “View” on the message from a card, which opens the redeemed reward; Back returns to the catalogue', async () => {
    press(await openCatalogue());
    fireEvent.click(confirmButton());
    await screen.findByText('You have 50 pts');
    const view = api.toast.mock.calls[0][3]!;
    expect(view.label).toBe('View');
    act(() => view.onClick());
    expect(await screen.findByText('Reference RC-1')).toBeTruthy();
    expect(here()).toBe(`${HUB}/my/m-1 by PUSH`);
    goBack();
    await waitFor(() => expect(here()).toBe(`${CATALOGUE} by POP`));
  });

  it('opens the redeemed reward from the reward’s own page, with no “View” on the message', async () => {
    press(await openTeaPage());
    fireEvent.click(confirmButton());
    expect(await screen.findByText('Reference RC-1')).toBeTruthy();
    expect(here()).toBe(`${HUB}/my/m-1 by REPLACE`);
    expect(api.toast.mock.calls.map(c => [c[0], c[3]])).toEqual([['Reward redeemed', undefined]]);
  });

  it('doesn’t pull back someone who left the reward’s own page while it was being sent: the message offers “View”, which opens it as a new step', async () => {
    const goOn = serverWaits();
    press(await openTeaPage());
    fireEvent.click(confirmButton());
    goBack();
    await waitFor(() => expect(here()).toBe(`${CATALOGUE} by POP`));
    await goOn();
    expect(here()).toBe(`${CATALOGUE} by POP`);
    expect(await screen.findByText('You have 50 pts')).toBeTruthy();
    expect(api.toast.mock.calls.map(c => [c[0], c[3]?.label])).toEqual([['Reward redeemed', 'View']]);
    act(() => api.toast.mock.calls[0][3]!.onClick());
    expect(await screen.findByText('Reference RC-1')).toBeTruthy();
    expect(here()).toBe(`${HUB}/my/m-1 by PUSH`);
    // The page they were on is still behind it.
    goBack();
    await waitFor(() => expect(here()).toBe(`${CATALOGUE} by POP`));
  });

  it('says why on that reward’s card alone when the server refuses, spends nothing, and brings the balance and the cards up to date (AC-PTS-221)', async () => {
    // Sold out between the question and the confirm.
    press(await openCatalogue());
    await settle();
    api.catalog = [PEN, { ...TEA, stock: 'out' }];
    fireEvent.click(confirmButton());
    expect((await screen.findByRole('alert')).textContent).toBe('It has just sold out. Nothing was spent.');
    noQuestion();
    await waitFor(() => expect(cardSays('Tea')).toEqual(['Sold out', 'It has just sold out. Nothing was spent.']));
    expect(cardSays('Pen')).toEqual([]);
    expect([api.balance, api.mine.length, api.toast.mock.calls.length]).toEqual([200, 0, 0]);

    // Asking about another one clears it; then the points are taken off before that one is confirmed.
    press(await cardRedeem('Pen'));
    expect(screen.queryByRole('alert')).toBeNull();
    await settle();
    api.balance = 40;
    fireEvent.click(confirmButton());
    await settle();
    await waitFor(() => expect(cardSays('Pen')).toEqual(['60 more happiness points needed', 'Your balance has changed. Nothing was spent.']));
    expect(screen.getByText('You have 40 pts')).toBeTruthy();
    expect(cardSays('Tea')).toEqual(['Sold out']);
    expect(isOn(await cardRedeem('Pen'))).toBe(false);
  });

  it('brings the reward’s own page up to date after a refusal: the balance, and Redeem off with the reason (AC-PTS-221)', async () => {
    press(await openTeaPage());
    await settle();
    api.balance = 120;
    fireEvent.click(confirmButton());
    expect((await screen.findByRole('alert')).textContent).toBe('Your balance has changed. Nothing was spent.');
    expect(await screen.findByText('You need 30 more happiness points.')).toBeTruthy();
    expect(screen.getByText('You have 120 pts.')).toBeTruthy();
    expect(isOn(screen.getByRole('button', { name: 'Redeem' }))).toBe(false);
    expect(here()).toBe(`${TEA_PAGE} by POP`);
  });
});

describe('Redeem sent twice counts once (AC-PTS-249; ADR 0047)', () => {
  /** The redeem is saved, but its answer is lost. */
  const savedButLost = () => api.redeem.mockImplementationOnce(async (teacherId, rewardId) => {
    await serverRedeems(teacherId, rewardId);
    throw new ApiError('Something went wrong', 500);
  });
  /** The server finds the earlier redemption by its id and gives it back, as it is now. */
  const givesTheEarlierBack = (status = 'redeemed') => api.redeem.mockImplementationOnce(async () => ({ ...(api.mine[0] as object), status, repeated: true }));
  const ids = () => api.redeem.mock.calls.map(c => c[3]);

  it('sends the same request again after a redeem nobody could confirm, so the points come off once — and says the earlier one went through, with View to open it', async () => {
    api.balance = 400;
    savedButLost();
    press(await openCatalogue());
    await settle();
    fireEvent.click(confirmButton());
    expect((await screen.findByRole('alert')).textContent).toBe('We couldn’t confirm this. Check Pending rewards on Rewards before you try again.');
    givesTheEarlierBack();
    press(await cardRedeem('Tea'));
    await settle();
    fireEvent.click(confirmButton());
    const line = await screen.findByText('Your earlier redeem went through. Nothing more was spent.');
    expect(line.getAttribute('role')).toBe('status');
    expect(screen.queryByRole('alert')).toBeNull();
    const [first, again] = ids();
    expect(again).toBe(first);
    expect([api.balance, api.mine.length]).toEqual([250, 1]);
    // No "Reward redeemed" for a send that redeemed nothing.
    expect(api.toast).not.toHaveBeenCalled();
    fireEvent.click(within(line).getByRole('button', { name: 'View' }));
    await waitFor(() => expect(here()).toMatch(/^\/teachers\/t-1\/rewards\/my\/m-1 by PUSH/));
  });

  it('says the earlier redeem went through and was later cancelled, and redeems nothing again', async () => {
    api.balance = 400;
    savedButLost();
    press(await openCatalogue());
    await settle();
    fireEvent.click(confirmButton());
    await screen.findByRole('alert');
    givesTheEarlierBack('cancelled');
    press(await cardRedeem('Tea'));
    await settle();
    fireEvent.click(confirmButton());
    expect(await screen.findByText('Your earlier redeem went through and was later cancelled. Nothing more was spent.')).toBeTruthy();
    expect(api.mine.length).toBe(1);
  });

  it('says nothing was spent when the id was someone else’s, and the next confirm sends a new one', async () => {
    api.redeem.mockImplementationOnce(async () => { throw new ApiError('That request id was already used.', 409, 'REQUEST_ID_USED'); });
    press(await openTeaPage());
    await settle();
    fireEvent.click(confirmButton());
    expect((await screen.findByRole('alert')).textContent).toBe('That didn’t go through, and nothing was spent.');
    press(screen.getByRole('button', { name: 'Redeem' }));
    await settle();
    fireEvent.click(confirmButton());
    await settle();
    const [used, fresh] = ids();
    expect(fresh).not.toBe(used);
    expect(api.mine.length).toBe(1);
  });
});
