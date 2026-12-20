import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { faBan } from '@fortawesome/free-solid-svg-icons';
// The app's real route list as text (Vite's ?raw import), to check ROUTES below against.
import APP from '../../App.tsx?raw';

// Staff app → Rewards, rebuilt (points-rewards.md BR-PTS-13, 33, 34, 40, 61 to 76, 132 to 137; ADR 0037; UI-CONVENTIONS §5):
// Rewards is a hub — the balance card with four rows (All rewards · Past rewards · Point history · How to earn), then
// In progress — and each list is a screen of its own (rewards/catalog, rewards/past, rewards/history). Old links to the
// former tabs (?view=past|history) are sent on to those screens. Also: a reward's page (only the owner redeems — anyone
// else sees Redeem off with the reason in the view-only band), the catalogue (one list, cheapest first), a redeemed
// reward's page (the code to copy, the note that fits its status), who counts as the owner, and no reward goal anywhere
// (AC-PTS-74). Only the points requests are faked (no server here); the pages render for real. jsdom has no
// IntersectionObserver: the file fakes it, and `reachEnd()` plays scrolling to the end of a long list.

const api = vi.hoisted(() => ({
  balance: 500,
  /** A goal as the server sent one before it was removed (BR-PTS-76) — null today; set only to show it's ignored. */
  staleGoal: null as null | { rewardId: string; setAt: string },
  catalog: [] as unknown[],
  mine: [] as unknown[],
  /** The points history (Point history). */
  tx: [] as unknown[],
  /** How many times each request was made — Rewards asks for no list, an old link for nothing before it moves on. */
  calls: { points: 0, mine: 0, tx: 0, catalog: 0 },
  /** Whose points each request asked for (the staff id in the address). */
  askedFor: [] as string[],
  /** Requests that fail: the balance, the reward list (In progress and Past rewards share it), the history, the catalogue. */
  fails: { points: false, mine: false, tx: false, catalog: false },
  /** The balance request never answers — it stays loading. */
  pointsHang: false,
  /** Whose points these are, as the server names them — null when it sends no name. */
  name: 'Amelia' as string | null,
  redeem: vi.fn(async (_teacherId: string, _rewardId: string): Promise<{ id: string }> => ({ id: 'm-new' })),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRewardCatalog: async () => { api.calls.catalog += 1; if (api.fails.catalog) throw new Error('offline'); return api.catalog; },
  fetchTeacherPoints: async (teacherId: string) => {
    api.calls.points += 1; api.askedFor.push(teacherId);
    if (api.pointsHang) return new Promise(() => {});
    if (api.fails.points) throw new Error('offline');
    return {
      balance: { current: api.balance, earnedThisMonth: 0, lifetimeEarned: api.balance }, pointsLastSeenAt: null, name: api.name,
      ...(api.staleGoal ? { goal: api.staleGoal } : {}),
    };
  },
  fetchTransactions: async (teacherId: string) => {
    api.calls.tx += 1; api.askedFor.push(teacherId);
    if (api.fails.tx) throw new Error('offline');
    return api.tx;
  },
  fetchMyRewards: async (teacherId: string) => {
    api.calls.mine += 1; api.askedFor.push(teacherId);
    if (api.fails.mine) throw new Error('offline');
    return api.mine;
  },
  redeemReward: api.redeem,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: TeacherRewardsPage } = await import('../../pages/TeacherRewardsPage.js');
const { default: RewardsAllPage } = await import('../../pages/rewards/RewardsAllPage.js');
const { default: RewardsPastPage } = await import('../../pages/rewards/RewardsPastPage.js');
const { default: PointHistoryPage } = await import('../../pages/rewards/PointHistoryPage.js');
const { default: TeacherRewardDetailsPage } = await import('../../pages/TeacherRewardDetailsPage.js');
const { default: TeacherRedeemedRewardPage } = await import('../../pages/TeacherRedeemedRewardPage.js');
const { useRewardsViewer, VIEW_ONLY_BAND_ID, cancelledDay, deliveredDay, endedAt, isInProgress } = await import('../../pages/rewards/rewardsUi.js');
const { STAFF_REWARD_STATUS } = await import('../../constants/pointsMeta.js');

const reward = (id: string, label: string, cost: number, stock: 'in' | 'limited' | 'out' = 'in') => ({
  id, icon: 'gift', label, sub: null, cost, stock, category: 'treats', active: true,
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
});
const redeemed = (over: Record<string, unknown> = {}) => ({
  id: 'm-1', teacherId: 't-1', rewardId: 'r-1', label: 'Coffee voucher', icon: 'gift', pointsSpent: 100, status: 'delivered',
  voucherCode: 'KC-LUNCH-9F4M', redemptionCode: 'RC-1', instructions: 'Show it at the staff lounge.', redeemedDate: '2026-12-01',
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z', ...over,
});

/** Signs in as someone whose staff record is `teacherId` — the points on screen are always t-1's (Amelia's). */
const signedInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));

/** Where the app is now and how it got there (POP = back through history, PUSH = a new step, REPLACE = in place). */
function Here() {
  const { pathname, search } = useLocation();
  return <p data-testid="here">{`${pathname}${search} by ${useNavigationType()}`}</p>;
}
/** The browser's Back, as a link outside the page (the top bar's chevron goes back through history the same way). */
function BrowserBack() {
  const navigate = useNavigate();
  return <a href="#back" onClick={e => { e.preventDefault(); navigate(-1); }}>Browser back</a>;
}
const here = () => screen.getByTestId('here').textContent;
const goBack = () => fireEvent.click(screen.getByText('Browser back'));
/** A copy of App.tsx's Rewards routes (the whole app needs a session); “has each Rewards screen at its own address” checks App.tsx. */
const ROUTES = (
  <Routes>
    <Route path="/teachers/:id/rewards" element={<TeacherRewardsPage />} />
    <Route path="/teachers/:id/rewards/catalog" element={<RewardsAllPage />} />
    <Route path="/teachers/:id/rewards/past" element={<RewardsPastPage />} />
    <Route path="/teachers/:id/rewards/history" element={<PointHistoryPage />} />
    <Route path="/teachers/:id/rewards/catalog/:rewardId" element={<TeacherRewardDetailsPage />} />
    <Route path="/teachers/:id/rewards/my/:redemptionId" element={<TeacherRedeemedRewardPage />} />
    <Route path="*" element={<p>Another screen</p>} />
  </Routes>
);
/** Opens the last of `history` (the screens opened before it come first), with Back and the address shown. */
const openAfter = (history: string[]) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      {ROUTES}
      <Here />
      <BrowserBack />
    </MemoryRouter>
  </QueryClientProvider>,
);
const open = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>{ROUTES}</MemoryRouter>
  </QueryClientProvider>,
);
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
/** What a screen reader reads as the button's description: the text of every element its aria-describedby names. */
const description = (el: HTMLElement) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
  .map(id => document.getElementById(id)?.textContent ?? '').join(' ');

/** Every IntersectionObserver a list's load-more sentinel made, and whether it's still watching. */
const watchers: { cb: IntersectionObserverCallback; el?: Element; live: boolean }[] = [];
class FakeIntersectionObserver {
  private w: (typeof watchers)[number];
  constructor(cb: IntersectionObserverCallback) { this.w = { cb, live: true }; watchers.push(this.w); }
  observe(el: Element) { this.w.el = el; }
  unobserve() {}
  disconnect() { this.w.live = false; }
  takeRecords() { return []; }
}
/** Scrolls to the end of the list on screen: its one sentinel comes into view. */
function reachEnd() {
  const live = watchers.filter(w => w.live && w.el?.isConnected);
  expect(live, 'one sentinel at the end of the list').toHaveLength(1);
  act(() => { live[0].cb([{ isIntersecting: true, target: live[0].el } as unknown as IntersectionObserverEntry], {} as IntersectionObserver); });
}
const sentinels = () => watchers.filter(w => w.live && w.el?.isConnected).length;
beforeAll(() => { vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver); });
afterAll(() => { vi.unstubAllGlobals(); });

beforeEach(() => {
  api.balance = 500; api.staleGoal = null; api.catalog = []; api.mine = []; api.tx = []; api.name = 'Amelia';
  api.calls = { points: 0, mine: 0, tx: 0, catalog: 0 }; api.askedFor = [];
  api.fails = { points: false, mine: false, tx: false, catalog: false }; api.pointsHang = false; watchers.length = 0;
  api.redeem.mockReset(); api.redeem.mockImplementation(async () => ({ id: 'm-new' }));
  signedInAs('t-1');
});
afterEach(() => { vi.useRealTimers(); });

describe('A reward’s page — someone looking at another person’s rewards', () => {
  it('keeps Redeem reachable but switched off, explained by the view-only band, and pressing it does nothing', async () => {
    signedInAs('t-boss');
    api.catalog = [reward('r-1', 'Coffee voucher', 100)];
    open('/teachers/t-1/rewards/catalog/r-1');
    const band = await screen.findByRole('note');
    expect(band.id).toBe(VIEW_ONLY_BAND_ID);
    expect(band.textContent).toBe('Viewing Amelia’s rewards. Only Amelia can redeem.');
    const redeem = button('Redeem');
    expect(redeem.disabled, 'stays focusable').toBe(false);
    expect(redeem.getAttribute('aria-disabled')).toBe('true');
    expect(description(redeem)).toBe(band.textContent);
    fireEvent.click(redeem);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.redeem).not.toHaveBeenCalled();
    expect(screen.getByText('Amelia has 500 pts')).toBeTruthy();
  });
});

describe('A reward’s page — the owner', () => {
  it('says under Redeem how many more points are needed, and keeps Redeem switched off', async () => {
    api.catalog = [reward('r-big', 'Spa day', 650)];
    open('/teachers/t-1/rewards/catalog/r-big');
    const redeem = await screen.findByRole('button', { name: 'Redeem' });
    expect(redeem.getAttribute('aria-disabled')).toBe('true');
    expect(description(redeem)).toBe('You need 150 more points.');
    fireEvent.click(redeem);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('says “You need 1 more point.” when the reward costs one point more than the balance', async () => {
    api.catalog = [reward('r-501', 'Hamper', 501)];
    open('/teachers/t-1/rewards/catalog/r-501');
    const redeem = await screen.findByRole('button', { name: 'Redeem' });
    expect(redeem.getAttribute('aria-disabled')).toBe('true');
    expect(description(redeem)).toBe('You need 1 more point.');
  });

  it('says under Redeem that a reward is sold out, even when the balance covers it', async () => {
    api.catalog = [reward('r-gone', 'Mug', 50, 'out')];
    open('/teachers/t-1/rewards/catalog/r-gone');
    const redeem = await screen.findByRole('button', { name: 'Redeem' });
    expect(redeem.getAttribute('aria-disabled')).toBe('true');
    expect(description(redeem)).toBe('Sold out — check again later.');
  });

  it('lets them redeem a reward costing exactly their balance, with no reason under Redeem', async () => {
    api.catalog = [reward('r-all', 'Hamper', 500)];
    open('/teachers/t-1/rewards/catalog/r-all');
    const redeem = await screen.findByRole('button', { name: 'Redeem' });
    expect(redeem.getAttribute('aria-disabled')).toBeNull();
    expect(redeem.getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByText('You have 500 pts — 0 after this.')).toBeTruthy();
    fireEvent.click(redeem);
    expect(within(screen.getByRole('alertdialog')).getByText('500 pts will come off your balance, leaving 0.')).toBeTruthy();
  });

  it('shows the server’s reason when a redeem is refused, and closes the confirmation', async () => {
    api.catalog = [reward('r-1', 'Coffee voucher', 100)];
    api.redeem.mockImplementation(async () => { throw new Error('Reward is out of stock'); });
    open('/teachers/t-1/rewards/catalog/r-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Redeem' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Redeem' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Reward is out of stock');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByText('Another screen')).toBeNull();
  });

  it('sends one redeem request when Redeem in the confirmation is pressed twice quickly', async () => {
    api.catalog = [reward('r-1', 'Coffee voucher', 100)];
    let finish: (v: { id: string }) => void = () => {};
    api.redeem.mockImplementation(() => new Promise(done => { finish = done; }));
    open('/teachers/t-1/rewards/catalog/r-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Redeem' }));
    const confirm = within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Redeem' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(api.redeem).toHaveBeenCalledTimes(1);
    await act(async () => { finish({ id: 'm-new' }); });
  });
});

describe('The rewards catalogue (the All rewards screen; BR-PTS-65)', () => {
  /** Every list on All rewards: its heading, then each reward's name with the lines under it (each its own line). */
  const lists = () => screen.getAllByRole('region').map(s => [
    s.querySelector('h2')?.textContent,
    ...within(s).getAllByRole('link').map(l => {
      const name = l.querySelector('span span')!; // the first span after the icon tile
      return [name.textContent, ...[...name.parentElement!.children].slice(1).map(line => line.textContent!.trim())];
    }),
  ]);

  it('shows every reward in one list, “Rewards · 5”, cheapest first and A to Z on the same cost — a sold-out one in its price place, with no groups or progress bar (AC-PTS-61)', async () => {
    api.balance = 200;
    api.catalog = [
      reward('r-book', 'Book', 300), reward('r-lunch', 'Lunch', 201, 'limited'), reward('r-mug', 'Mug', 100, 'out'),
      reward('r-apron', 'Apron', 300), reward('r-tea', 'Tea', 150),
    ];
    open('/teachers/t-1/rewards/catalog');
    await screen.findByRole('link', { name: /Tea/ });
    expect(lists()).toEqual([[
      'Rewards · 5',
      ['Mug', 'Sold out'],
      ['Tea'],
      ['Lunch', '1 more point needed', 'Only a few left'],
      ['Apron', '100 more points needed'],
      ['Book', '100 more points needed'],
    ]]);
    const panel = screen.getByRole('region', { name: 'Rewards · 5' });
    expect(panel.textContent).not.toMatch(/You can redeem|Can redeem|Save up for|Sold out ·|more to go|saving for|goal/i);
    // No bar filling part of the way, drawn or announced.
    expect(within(panel).queryByRole('progressbar')).toBeNull();
    expect([...panel.querySelectorAll<HTMLElement>('*')].filter(el => el.style?.width?.endsWith('%'))).toEqual([]);

    // Book's own page: Redeem on screen but off, with the points still needed.
    fireEvent.click(screen.getByRole('link', { name: /Book/ }));
    const redeem = await screen.findByRole('button', { name: 'Redeem' });
    expect(redeem.getAttribute('aria-disabled')).toBe('true');
    expect(description(redeem)).toBe('You need 100 more points.');
  });

  it('says how many more points each reward needs — “1 more point needed” for one — and nothing under a reward costing exactly the balance', async () => {
    api.catalog = [reward('r-2000', 'Headphones', 2000), reward('r-650', 'Spa day', 650), reward('r-501', 'Card', 501), reward('r-500', 'Hamper', 500)];
    open('/teachers/t-1/rewards/catalog');
    await screen.findByRole('link', { name: /Hamper/ });
    expect(lists()).toEqual([[
      'Rewards · 4',
      ['Hamper'],
      ['Card', '1 more point needed'],
      ['Spa day', '150 more points needed'],
      ['Headphones', '1,500 more points needed'],
    ]]);
  });

  it('puts “Only a few left” on its own line — under the points still needed, or alone when the balance covers the reward', async () => {
    api.catalog = [reward('r-900', 'Headphones', 900, 'limited'), reward('r-100', 'Pen', 100, 'limited')];
    open('/teachers/t-1/rewards/catalog');
    await screen.findByRole('link', { name: /Headphones/ });
    expect(lists()).toEqual([[
      'Rewards · 2',
      ['Pen', 'Only a few left'],
      ['Headphones', '400 more points needed', 'Only a few left'],
    ]]);
  });

  it('shows only “Sold out” on a sold-out reward the balance doesn’t cover, never the points still needed', async () => {
    api.catalog = [reward('r-tv', 'TV', 900, 'out'), reward('r-100', 'Coffee voucher', 100), reward('r-hp', 'Headphones', 900)];
    open('/teachers/t-1/rewards/catalog');
    await screen.findByRole('link', { name: /TV/ });
    expect(lists()).toEqual([[
      'Rewards · 3',
      ['Coffee voucher'],
      ['Headphones', '400 more points needed'],
      ['TV', 'Sold out'],
    ]]);
  });

  it('puts the balance beside the list’s heading — “You have 500 pts” to the owner, “Amelia has 500 pts” to someone looking, “They have 500 pts” before a name comes', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    for (const [who, teacherId, name, words] of [
      ['the owner', 't-1', 'Amelia', 'You have 500 pts'],
      ['someone looking', 't-boss', 'Amelia', 'Amelia has 500 pts'],
      ['someone looking, no name sent', 't-boss', null, 'They have 500 pts'],
    ] as const) {
      signedInAs(teacherId);
      api.name = name;
      const page = open('/teachers/t-1/rewards/catalog');
      const aside = await screen.findByText(words);
      // In the heading row, beside "Rewards · 1".
      expect(aside.parentElement!.querySelector('h2')?.textContent, who).toBe('Rewards · 1');
      page.unmount();
    }
  });
});

describe('A redeemed reward’s page', () => {
  it('shows no voucher code section to someone looking at another person’s reward, as the server sends them none', async () => {
    signedInAs('t-boss');
    api.mine = [redeemed({ voucherCode: null })];
    open('/teachers/t-1/rewards/my/m-1');
    expect((await screen.findByRole('note')).textContent).toBe('Viewing Amelia’s reward.');
    expect(screen.queryByText('Voucher code')).toBeNull();
    expect(screen.queryByRole('button', { name: /Copy/ })).toBeNull();
  });

  it('shows “Copied” for 1.5 seconds after Copy, then “Copy” again', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    api.mine = [redeemed()];
    open('/teachers/t-1/rewards/my/m-1');
    const copy = await screen.findByRole('button', { name: 'Copy' });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await act(async () => { fireEvent.click(copy); });
    expect(writeText).toHaveBeenCalledWith('KC-LUNCH-9F4M');
    expect(copy.textContent?.trim()).toBe('Copied');
    act(() => { vi.advanceTimersByTime(1499); });
    expect(copy.textContent?.trim()).toBe('Copied');
    act(() => { vi.advanceTimersByTime(1); });
    expect(copy.textContent?.trim()).toBe('Copy');
  });

  it('says how to copy the code by hand when copying fails', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('denied'); } }, configurable: true });
    api.mine = [redeemed()];
    open('/teachers/t-1/rewards/my/m-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Copy' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t copy — press and hold the code to copy it.');
  });

  it('heads HR’s note “What happens next” before the reward arrives and “How to use it” once received', async () => {
    api.mine = [redeemed({ status: 'pending', instructions: 'HR will hand it to you on Monday.' })];
    const first = open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByRole('heading', { name: 'What happens next' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'How to use it' })).toBeNull();
    first.unmount();

    api.mine = [redeemed({ status: 'delivered' })];
    open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByRole('heading', { name: 'How to use it' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'What happens next' })).toBeNull();
  });
});

describe('Who counts as the owner of the points on screen', () => {
  /** Shows what useRewardsViewer gives for t-1's points, and two links it builds. */
  function Viewer() {
    const { isOwner, preview, link } = useRewardsViewer('t-1');
    return <p>{`owner=${isOwner} preview=${preview} ${link('/a')} ${link('/b?view=past')}`}</p>;
  }
  const viewerAt = (path: string) => render(
    <MemoryRouter initialEntries={[path]}><Routes><Route path="*" element={<Viewer />} /></Routes></MemoryRouter>,
  ).container.textContent;

  it('is the person themselves, and their links are left as they are', () => {
    expect(viewerAt('/teachers/t-1/rewards')).toBe('owner=true preview=false /a /b?view=past');
  });

  it('is nobody else — another staff member, or nobody signed in', () => {
    signedInAs('t-boss');
    expect(viewerAt('/teachers/t-1/rewards')).toBe('owner=false preview=false /a /b?view=past');
    localStorage.removeItem('user');
    expect(viewerAt('/teachers/t-1/rewards')).toBe('owner=false preview=false /a /b?view=past');
  });

  it('in the Settings preview (?preview=1) is not the owner even on their own points, and every link stays a preview — added after any query already there', () => {
    expect(viewerAt('/teachers/t-1/rewards?preview=1')).toBe('owner=false preview=true /a?preview=1 /b?view=past&preview=1');
  });

  it('opened from the Settings preview, a reward’s page reads “Preview of …” and its controls are off', async () => {
    api.catalog = [reward('r-1', 'Coffee voucher', 100)];
    open('/teachers/t-1/rewards/catalog/r-1?preview=1');
    expect((await screen.findByRole('note')).textContent).toBe('Preview of Amelia’s rewards. Only Amelia can redeem.');
    await waitFor(() => expect(button('Redeem').getAttribute('aria-disabled')).toBe('true'));
  });
});

// ── The Rewards hub and its three screens (BR-PTS-63 to 75, 132 to 137) ────────────────────────────────────────────────
// Dates are built in the current year, so `fmtDay` drops the year ("5 Dec").
const YEAR = new Date().getFullYear();
/** A redemption of t-1's in the given state, redeemed on `day` of December this year. */
const mineAt = (id: string, label: string, status: string, day: number, over: Record<string, unknown> = {}) => redeemed({
  id, label, status, redeemedDate: `${YEAR}-12-${String(day).padStart(2, '0')}`, voucherCode: null, instructions: null, ...over,
});
/** A row of t-1's points history, given on `day` of December this year. */
const txAt = (id: string, label: string, delta: number, day: number, kind = 'earned') => {
  const date = `${YEAR}-12-${String(day).padStart(2, '0')}`;
  return { id, teacherId: 't-1', kind, label, delta, balanceAfter: 500, date, createdAt: `${date}T02:00:00Z` };
};
/** The names in a list, in order (each row's first line). */
const namesIn = (el: HTMLElement) => within(el).queryAllByRole('link').map(l => l.querySelector('span span')?.textContent);
const inProgress = () => screen.queryByRole('region', { name: /^In progress/ });
/** The balance card on Rewards. */
const balanceCard = () => screen.getByRole('region', { name: 'Points' });
const balanceShows = (pts: string) => waitFor(() => expect(balanceCard().textContent).toContain(`${pts} pts`));
/** The balance card's rows, as [label, where it goes]. */
const hubRows = () => within(screen.getByRole('navigation', { name: 'Rewards pages' })).getAllByRole('link')
  .map(l => [l.textContent, l.getAttribute('href')]);
/** The four rows the card should have, in the designer's order, for t-1 (with `query` added, e.g. ?preview=1). */
const SPOKES = (query = '') => [
  ['All rewards', `/teachers/t-1/rewards/catalog${query}`],
  ['Past rewards', `/teachers/t-1/rewards/past${query}`],
  ['Point history', `/teachers/t-1/rewards/history${query}`],
  ['How to earn', `/teachers/t-1/rewards/earn${query}`],
];
const tapRow = (label: string) => fireEvent.click(within(screen.getByRole('navigation', { name: 'Rewards pages' })).getByRole('link', { name: label }));
/** The screen's own title. */
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
/** Lets every request already answered land on screen. */
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
/** A CSS colour as the browser reports it. */
const rgbOf = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

describe('There is no reward goal (BR-PTS-76, AC-PTS-74)', () => {
  // The owner, a manager looking, and the owner opening the Settings preview of their own points.
  const VIEWERS = [['the owner', 't-1', ''], ['someone looking', 't-boss', ''], ['the Settings preview', 't-1', '?preview=1']] as const;
  /** No "Saving for", no progress towards a goal, and no word "goal" anywhere on the screen. */
  const expectNoGoal = (who: string) => {
    expect(screen.queryByText(/saving for/i), who).toBeNull();
    expect(screen.queryByRole('progressbar'), who).toBeNull();
    expect(document.body.textContent, who).not.toMatch(/goal/i);
  };

  it('shows no “Saving for” card or goal progress on Rewards or All rewards — for the owner, someone looking or the Settings preview — even if an older server still sends a goal', async () => {
    api.catalog = [reward('r-1', 'Coffee voucher', 100)];
    api.staleGoal = { rewardId: 'r-1', setAt: '2026-12-01' };
    for (const [who, teacherId, query] of VIEWERS) {
      signedInAs(teacherId);
      const hub = open(`/teachers/t-1/rewards${query}`);
      await balanceShows('500');
      expectNoGoal(`${who} on Rewards`);
      hub.unmount();
      const all = open(`/teachers/t-1/rewards/catalog${query}`);
      await screen.findByRole('link', { name: /Coffee voucher/ });
      expectNoGoal(`${who} on All rewards`);
      all.unmount();
    }
  });

  it('has only Redeem on a reward’s page — no “Set as goal” or goal to clear — for the owner, someone looking or the Settings preview', async () => {
    api.catalog = [reward('r-1', 'Coffee voucher', 100)];
    api.staleGoal = { rewardId: 'r-1', setAt: '2026-12-01' };
    for (const [who, teacherId, query] of VIEWERS) {
      signedInAs(teacherId);
      const page = open(`/teachers/t-1/rewards/catalog/r-1${query}`);
      await screen.findByRole('button', { name: 'Redeem' });
      expect(screen.getAllByRole('button').map(b => b.textContent?.trim()), who).toEqual(['Redeem']);
      expectNoGoal(who);
      page.unmount();
    }
  });

  it('marks no reward as a goal in the catalogue', async () => {
    api.catalog = [reward('r-1', 'Coffee voucher', 100), reward('r-900', 'Headphones', 900)];
    api.staleGoal = { rewardId: 'r-900', setAt: '2026-12-01' };
    open('/teachers/t-1/rewards/catalog');
    await screen.findByRole('link', { name: /Headphones/ });
    expectNoGoal('the owner');
  });
});

describe('A cancelled reward (BR-PTS-25, 66, 70; AC-PTS-64, 81, 82)', () => {
  // This year, so the days read "5 Dec" whatever year the tests run in.
  const Y = new Date().getFullYear();
  const cancelled = (over: Record<string, unknown> = {}) => redeemed({
    status: 'cancelled', pointsSpent: 100, redeemedDate: `${Y}-12-01`, cancelledAt: `${Y}-12-05T02:00:00Z`,
    cancelReason: 'The café has closed for renovation.', cancelledByName: 'Hope HR', voucherCode: null, instructions: null, ...over,
  });
  /** A CSS colour as the browser reports it. */
  const rgb = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    return `rgb(${r}, ${g}, ${b})`;
  };
  /** A row on a list: its name, the line under it and its status pill. */
  async function rowOf(label: string) {
    const link = await screen.findByRole('link', { name: new RegExp(label) });
    const name = within(link).getByText(label);
    return { link, name, line2: name.nextElementSibling as HTMLElement };
  }

  it('lists a cancelled reward greyed out, with the day it was cancelled and the points that came back, under a red “Cancelled” pill', async () => {
    api.mine = [cancelled(), redeemed({ id: 'm-2', label: 'Movie ticket', status: 'pending', redeemedDate: `${Y}-12-01` })];
    const past = open('/teachers/t-1/rewards/past');
    const row = await rowOf('Coffee voucher');
    expect(row.name.style.color).toBe(rgb('#64748b'));
    expect(row.line2.textContent).toBe('5 Dec · 100 pts back');
    const pill = within(row.link).getByText('Cancelled');
    expect(pill.style.color).toBe(rgb('#b91c1c'));
    expect(pill.style.background).toBe(rgb('#fef2f2'));
    past.unmount();
    // A live one (In progress, on Rewards) keeps its dark name and the day it was redeemed.
    open('/teachers/t-1/rewards');
    const live = await rowOf('Movie ticket');
    expect(live.name.style.color).toBe(rgb('#0f172a'));
    expect(live.line2.textContent).toBe('1 Dec · 100 pts');
  });

  it('counts the day it was cancelled in Malaysia — 5:30 pm UTC on 4 December is 5 December — on the list and on its page', async () => {
    api.mine = [cancelled({ cancelledAt: `${Y}-12-04T17:30:00Z` })];
    const list = open('/teachers/t-1/rewards/past');
    expect((await rowOf('Coffee voucher')).line2.textContent).toBe('5 Dec · 100 pts back');
    list.unmount();
    open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByText('Cancelled on 5 Dec.')).toBeTruthy();
  });

  it('uses the day it was redeemed on the list, and says only “Cancelled.” on its page, when no cancel time was kept', async () => {
    api.mine = [cancelled({ cancelledAt: null, redeemedDate: `${Y}-12-03` })];
    const list = open('/teachers/t-1/rewards/past');
    expect((await rowOf('Coffee voucher')).line2.textContent).toBe('3 Dec · 100 pts back');
    list.unmount();
    open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByText('Cancelled.')).toBeTruthy();
    expect(screen.queryByText(/Cancelled on/)).toBeNull();
  });

  it('shows its owner when it was cancelled, HR’s reason and that the points went back to “your” balance — never who cancelled it', async () => {
    api.mine = [cancelled()];
    open('/teachers/t-1/rewards/my/m-1');
    const band = (await screen.findByText('Cancelled on 5 Dec.')).parentElement!;
    expect(band.textContent).toBe('Cancelled on 5 Dec. The café has closed for renovation.');
    expect(screen.getByText('100 pts went back to your balance.')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Hope HR');
    expect(document.body.textContent).not.toMatch(/RM\s?\d/);
  });

  it('tells someone looking at another person’s reward that the points went back to that person’s balance, by name — “their” when no name came', async () => {
    signedInAs('t-boss');
    api.mine = [cancelled()];
    const named = open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByText('100 pts went back to Amelia’s balance.')).toBeTruthy();
    named.unmount();

    api.name = null;
    open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByText('100 pts went back to their balance.')).toBeTruthy();
  });

  it('shows no voucher code, Copy, “What happens next” or “How to use it” on a cancelled reward — even if the data still has a code and a note', async () => {
    api.mine = [cancelled({ voucherCode: 'KC-LUNCH-9F4M', instructions: 'Show it at the staff lounge.' })];
    open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByText('Cancelled on 5 Dec.')).toBeTruthy();
    expect(screen.queryByText('Voucher code')).toBeNull();
    expect(screen.queryByText('KC-LUNCH-9F4M')).toBeNull();
    expect(screen.queryByRole('button', { name: /Copy/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'What happens next' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'How to use it' })).toBeNull();
    expect(screen.queryByText('Show it at the staff lounge.')).toBeNull();
  });

  it('shows the points that came back in Point history as “Redemption cancelled”, +100 in the neutral colour #334155 — only points earned are green', async () => {
    api.tx = [
      { id: 'x3', teacherId: 't-1', kind: 'refunded', label: 'Coffee voucher', delta: 100, balanceAfter: 500, date: `${Y}-12-05`, createdAt: `${Y}-12-05T02:00:00Z` },
      { id: 'x2', teacherId: 't-1', kind: 'redeemed', label: 'Coffee voucher', delta: -100, balanceAfter: 400, date: `${Y}-12-01`, createdAt: `${Y}-12-01T02:00:00Z` },
      { id: 'x1', teacherId: 't-1', kind: 'earned', label: 'Great parent feedback', delta: 500, balanceAfter: 500, date: `${Y}-11-28`, createdAt: `${Y}-11-28T02:00:00Z` },
    ];
    open('/teachers/t-1/rewards/history');
    const refund = (await screen.findByText('Redemption cancelled: Coffee voucher')).closest('li')!;
    const amount = within(refund).getByText('+100');
    expect(amount.style.color).toBe(rgb('#334155'));
    const earned = screen.getByText('Great parent feedback').closest('li')!;
    expect(within(earned).getByText('+500').style.color).toBe(rgb('#047857'));
  });

  it('is a red “Cancelled” pill with the ban icon', () => {
    expect(STAFF_REWARD_STATUS.cancelled).toEqual({ label: 'Cancelled', color: '#b91c1c', bg: '#fef2f2', icon: faBan });
  });

  it('takes the Malaysian day of the cancel — 3:59:59 pm UTC is still that day, 4 pm is the next — else the day it was redeemed', () => {
    expect(cancelledDay({ cancelledAt: '2026-12-04T15:59:59Z', redeemedDate: '2026-12-01' })).toBe('2026-12-04');
    expect(cancelledDay({ cancelledAt: '2026-12-04T16:00:00Z', redeemedDate: '2026-12-01' })).toBe('2026-12-05');
    expect(cancelledDay({ cancelledAt: '2026-12-31T16:00:00Z', redeemedDate: '2026-12-01' })).toBe('2027-01-01');
    expect(cancelledDay({ cancelledAt: null, redeemedDate: '2026-12-01' })).toBe('2026-12-01');
  });

  it('says a reward that isn’t in the list “may have been removed”, not cancelled — a cancelled one still opens', async () => {
    api.mine = [];
    open('/teachers/t-1/rewards/my/m-gone');
    expect(await screen.findByText('This reward may have been removed.')).toBeTruthy();
  });
});

describe('Rewards — the hub (BR-PTS-63, 64, 71, 132 to 134; AC-PTS-56, 57, 59, 62, 148, 151)', () => {
  it('shows the balance card with the rows “All rewards”, “Past rewards”, “Point history” and “How to earn”, then In progress — no switch, and no catalogue, past reward or history row on the page (AC-PTS-56, 148)', async () => {
    api.balance = 200;
    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3), mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    api.tx = [txAt('x1', 'Great parent feedback', 200, 1)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards']);
    const section = await screen.findByRole('region', { name: 'In progress · 1' });
    await balanceShows('200');
    expect(title()).toBe('Rewards');
    // The rows sit inside the balance card, in the designer's order, each opening its own screen.
    expect(balanceCard().contains(screen.getByRole('navigation', { name: 'Rewards pages' }))).toBe(true);
    expect(hubRows()).toEqual(SPOKES());
    // In progress follows the card, and nothing follows In progress.
    expect(balanceCard().compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(namesIn(section)).toEqual(['Coffee voucher']);
    expect(section.nextElementSibling).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(screen.queryByText(/Hamper|Lunch voucher|Great parent feedback/)).toBeNull();
    // The hub asks for no list it doesn't show.
    expect(api.calls.catalog).toBe(0);
    expect(api.calls.tx).toBe(0);
  });

  it('lists only Requested and Being arranged rewards in In progress, newest redeemed first; the Past rewards screen only Received and Cancelled; the All rewards screen only the catalogue (AC-PTS-57)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.mine = [
      mineAt('m-a', 'Coffee voucher', 'redeemed', 3),
      mineAt('m-b', 'Movie ticket', 'pending', 5),
      mineAt('m-c', 'Lunch voucher', 'delivered', 1, { deliveredAt: `${YEAR}-12-06T02:00:00Z` }),
      mineAt('m-d', 'Spa day', 'cancelled', 2, { cancelledAt: `${YEAR}-12-07T02:00:00Z` }),
    ];
    const hub = open('/teachers/t-1/rewards');
    expect(namesIn(await screen.findByRole('region', { name: 'In progress · 2' }))).toEqual(['Movie ticket', 'Coffee voucher']);
    hub.unmount();
    const past = open('/teachers/t-1/rewards/past');
    await screen.findByRole('link', { name: /Spa day/ });
    expect(namesIn(document.body)).toEqual(['Spa day', 'Lunch voucher']);
    past.unmount();
    open('/teachers/t-1/rewards/catalog');
    await screen.findByRole('link', { name: /Hamper/ });
    expect(namesIn(document.body)).toEqual(['Hamper']);
  });

  it('shows no In progress and no balance card on the All rewards, Past rewards or Point history screen — only on Rewards (BR-PTS-64)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3)];
    for (const [path, loaded] of [['catalog', 'Hamper'], ['past', 'No past rewards yet.'], ['history', 'No points yet.']] as const) {
      const page = open(`/teachers/t-1/rewards/${path}`);
      await screen.findByText(loaded);
      expect(inProgress(), path).toBeNull();
      expect(screen.queryByText(/In progress|Coffee voucher/), path).toBeNull();
      expect(screen.queryByRole('region', { name: 'Points' }), path).toBeNull();
      expect(screen.queryByRole('navigation', { name: 'Rewards pages' }), path).toBeNull();
      page.unmount();
    }
  });

  it('shows no In progress section, heading or empty card when nothing is Requested or Being arranged — none at all, or only Received and Cancelled ones — so nothing follows the balance card (AC-PTS-59)', async () => {
    for (const [what, mine] of [
      ['no rewards', []],
      ['only past ones', [mineAt('m-c', 'Lunch voucher', 'delivered', 1), mineAt('m-d', 'Spa day', 'cancelled', 2)]],
    ] as const) {
      api.mine = [...mine];
      const page = open('/teachers/t-1/rewards');
      await balanceShows('500');
      await settle();
      expect(inProgress(), what).toBeNull();
      expect(screen.queryByText(/In progress/), what).toBeNull();
      expect(balanceCard().nextElementSibling, what).toBeNull();
      page.unmount();
    }
  });

  it('has no “Redeem rewards” or “See rewards” button on Rewards; a reward on the All rewards screen opens its page, and Back returns to the All rewards screen (AC-PTS-62, 150)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards']);
    await balanceShows('500');
    expect(screen.queryByRole('link', { name: /Redeem rewards|See rewards/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Redeem/ })).toBeNull();
    tapRow('All rewards');
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/catalog by PUSH'));
    fireEvent.click(await screen.findByRole('link', { name: /Hamper/ }));
    expect(await screen.findByRole('button', { name: 'Redeem' })).toBeTruthy();
    expect(here()).toBe('/teachers/t-1/rewards/catalog/r-h by PUSH');
    goBack();
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/catalog by POP'));
    expect(title()).toBe('All rewards');
    expect(await screen.findByRole('link', { name: /Hamper/ })).toBeTruthy();
  });

  it('comes back to the Past rewards screen after opening a received reward from it (AC-PTS-63, 150)', async () => {
    api.mine = [mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards', '/teachers/t-1/rewards/past']);
    fireEvent.click(await screen.findByRole('link', { name: /Lunch voucher/ }));
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/my/m-c by PUSH'));
    goBack();
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/past by POP'));
    expect(title()).toBe('Past rewards');
  });

  it('comes back to Rewards after opening a reward under In progress (AC-PTS-150)', async () => {
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards']);
    fireEvent.click(within(await screen.findByRole('region', { name: 'In progress · 1' })).getByRole('link', { name: /Coffee voucher/ }));
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/my/m-a by PUSH'));
    goBack();
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards by POP'));
    expect(title()).toBe('Rewards');
  });

  it('opens each list from its row as a screen of its own — All rewards, Past rewards, Point history — with Back to Rewards, then Back again to Home (AC-PTS-149)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.mine = [mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    api.tx = [txAt('x1', 'Great parent feedback', 50, 1)];
    for (const [row, path, shows] of [
      ['All rewards', 'catalog', 'Hamper'], ['Past rewards', 'past', 'Lunch voucher'], ['Point history', 'history', 'Great parent feedback'],
    ] as const) {
      const page = openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards']);
      await screen.findByRole('navigation', { name: 'Rewards pages' });
      tapRow(row);
      await waitFor(() => expect(here(), row).toBe(`/teachers/t-1/rewards/${path} by PUSH`));
      expect(title(), row).toBe(row);
      expect(await screen.findByText(shows), row).toBeTruthy();
      goBack();
      await waitFor(() => expect(here(), row).toBe('/teachers/t-1/rewards by POP'));
      expect(title(), row).toBe('Rewards');
      goBack();
      await waitFor(() => expect(here(), row).toBe('/teachers/t-1/home by POP'));
      page.unmount();
    }
  });

  it('shows someone new all four rows and no In progress; “Past rewards” opens “No past rewards yet.” and “Point history” opens “No points yet.” with a How to earn link (AC-PTS-151)', async () => {
    api.balance = 0;
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards']);
    await balanceShows('0');
    await settle();
    expect(hubRows()).toEqual(SPOKES());
    expect(inProgress()).toBeNull();
    tapRow('Past rewards');
    expect(await screen.findByText('No past rewards yet.')).toBeTruthy();
    goBack();
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards by POP'));
    tapRow('Point history');
    const empty = await screen.findByText('No points yet.');
    expect(empty.nextElementSibling?.textContent).toBe('Points you earn show here. How to earn ›');
    expect(within(empty.nextElementSibling as HTMLElement).getByRole('link', { name: 'How to earn ›' }).getAttribute('href'))
      .toBe('/teachers/t-1/rewards/earn');
  });

  it('draws the four rows at once — while the balance is still loading, and when it fails, with “Couldn’t load the points.” and Retry in the balance’s place (BR-PTS-134)', async () => {
    api.pointsHang = true;
    const loading = open('/teachers/t-1/rewards');
    expect(hubRows()).toEqual(SPOKES());
    expect(balanceCard().textContent).not.toContain('pts');
    loading.unmount();

    api.pointsHang = false;
    api.fails.points = true;
    open('/teachers/t-1/rewards');
    const failed = await within(balanceCard()).findByRole('alert');
    expect(failed.textContent).toBe('Couldn’t load the points.Retry');
    expect(hubRows()).toEqual(SPOKES());
    api.fails.points = false;
    fireEvent.click(within(failed).getByRole('button', { name: 'Retry' }));
    await balanceShows('500');
    expect(hubRows()).toEqual(SPOKES());
  });

  it('keeps the balance’s place 66 px high while loading, when it fails and once it lands, so the rows under it don’t move', async () => {
    /** The block the figure (or its loading / failed state) sits in. */
    const figureBlock = () => balanceCard().firstElementChild!.firstElementChild as HTMLElement;
    api.pointsHang = true;
    const loading = open('/teachers/t-1/rewards');
    expect(figureBlock().style.minHeight, 'loading').toBe('66px');
    loading.unmount();

    api.pointsHang = false;
    api.fails.points = true;
    const failed = open('/teachers/t-1/rewards');
    await within(balanceCard()).findByRole('alert');
    expect(figureBlock().style.minHeight, 'failed').toBe('66px');
    failed.unmount();

    api.fails.points = false;
    open('/teachers/t-1/rewards');
    await balanceShows('500');
    expect(figureBlock().style.minHeight, 'loaded').toBe('66px');
  });
});

describe('Rewards — the Past rewards screen (BR-PTS-63, 66, 75; AC-PTS-60, 65, 73)', () => {
  /** A row on the list: the link and the line under its name. */
  const rowOn = async (label: string) => {
    const link = await screen.findByRole('link', { name: new RegExp(label) });
    return { link, line2: within(link).getByText(label).nextElementSibling as HTMLElement };
  };

  it('moves a reward HR has delivered out of In progress and onto Past rewards as “Received”, with the day it was delivered — not the day it was redeemed (AC-PTS-60)', async () => {
    api.mine = [mineAt('m-b', 'Movie ticket', 'pending', 1)];
    const hubBefore = open('/teachers/t-1/rewards');
    expect(namesIn(await screen.findByRole('region', { name: 'In progress · 1' }))).toEqual(['Movie ticket']);
    hubBefore.unmount();
    const pastBefore = open('/teachers/t-1/rewards/past');
    expect(await screen.findByText('No past rewards yet.')).toBeTruthy();
    pastBefore.unmount();

    api.mine = [mineAt('m-b', 'Movie ticket', 'delivered', 1, { deliveredAt: `${YEAR}-12-10T03:00:00Z` })];
    const past = open('/teachers/t-1/rewards/past');
    const row = await rowOn('Movie ticket');
    expect(within(row.link).getByText('Received')).toBeTruthy();
    expect(row.line2.textContent).toBe('10 Dec · 100 pts');
    past.unmount();
    open('/teachers/t-1/rewards');
    await balanceShows('500');
    await settle();
    expect(inProgress()).toBeNull();
  });

  it('lists past rewards newest first by the day they ended — received on 10 December before received on 3 December even though it was redeemed earlier, with a cancel on 5 December between them (AC-PTS-65)', async () => {
    api.mine = [
      mineAt('m-early', 'Early one', 'delivered', 2, { deliveredAt: `${YEAR}-12-03T02:00:00Z` }),
      mineAt('m-mid', 'Middle one', 'cancelled', 4, { cancelledAt: `${YEAR}-12-05T02:00:00Z` }),
      mineAt('m-late', 'Late one', 'delivered', 1, { deliveredAt: `${YEAR}-12-10T02:00:00Z` }),
    ];
    open('/teachers/t-1/rewards/past');
    await screen.findByRole('link', { name: /Late one/ });
    expect(namesIn(document.body)).toEqual(['Late one', 'Middle one', 'Early one']);
    expect((await rowOn('Late one')).line2.textContent).toBe('10 Dec · 100 pts');
    expect((await rowOn('Middle one')).line2.textContent).toBe('5 Dec · 100 pts back');
  });

  it('still lists a reward cancelled and one received three years ago (AC-PTS-73)', async () => {
    const old = YEAR - 3;
    api.mine = [
      redeemed({ id: 'm-old-c', label: 'Old cancel', status: 'cancelled', redeemedDate: `${old}-03-01`, cancelledAt: `${old}-03-02T02:00:00Z`, voucherCode: null }),
      redeemed({ id: 'm-old-d', label: 'Old gift', status: 'delivered', redeemedDate: `${old}-02-01`, deliveredAt: `${old}-02-02T02:00:00Z` }),
    ];
    open('/teachers/t-1/rewards/past');
    await screen.findByRole('link', { name: /Old cancel/ });
    expect(namesIn(document.body)).toEqual(['Old cancel', 'Old gift']);
    expect((await rowOn('Old gift')).line2.textContent).toBe(`2 Feb ${old} · 100 pts`);
  });
});

describe('Rewards — the Point history screen (BR-PTS-67)', () => {
  it('shows every row newest first — a grant by its reason, then “Deduction”, “Redeemed”, “Redemption cancelled” and “Points lapsed” — each with its day and + or − points, only a grant in green (AC-PTS-66)', async () => {
    const kinds = ['earned', 'deducted', 'redeemed', 'refunded', 'lapsed', 'earned'] as const;
    const WORD: Record<string, string> = { deducted: 'Deduction', redeemed: 'Redeemed', refunded: 'Redemption cancelled', lapsed: 'Points lapsed' };
    // 12 rows, newest first (as the server sends them): the 12th of December down to the 1st.
    api.tx = Array.from({ length: 12 }, (_, i) => {
      const kind = kinds[i % kinds.length];
      const delta = (kind === 'earned' || kind === 'refunded' ? 1 : -1) * (10 + i);
      const date = `${YEAR}-12-${String(12 - i).padStart(2, '0')}`;
      return { id: `x${i}`, teacherId: 't-1', kind, label: `Row ${i}`, delta, balanceAfter: 500, date, createdAt: `${date}T02:00:00Z` };
    });
    open('/teachers/t-1/rewards/history');
    await screen.findByText('Row 0');
    const rows = screen.getAllByRole('listitem');
    const sent = api.tx as { kind: string; label: string; delta: number; date: string }[];
    expect(rows.map(li => li.textContent)).toEqual(sent.map(t => {
      const title = WORD[t.kind] ? `${WORD[t.kind]}: ${t.label}` : t.label;
      return `${title}${Number(t.date.slice(8))} Dec${t.delta > 0 ? '+' : '−'}${Math.abs(t.delta)}`;
    }));
    rows.forEach((li, i) => {
      const amount = li.lastElementChild as HTMLElement;
      expect(amount.style.color, `row ${i} (${sent[i].kind})`).toBe(rgbOf(sent[i].kind === 'earned' ? '#047857' : '#334155'));
    });
  });

  it('asks for the points history only on the Point history screen — not on Rewards, All rewards or Past rewards', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    for (const [path, loaded] of [['', null], ['/catalog', 'Hamper'], ['/past', 'No past rewards yet.']] as const) {
      const page = open(`/teachers/t-1/rewards${path}`);
      if (loaded) await screen.findByText(loaded); else await balanceShows('500');
      await settle();
      page.unmount();
    }
    expect(api.calls.tx).toBe(0);
    open('/teachers/t-1/rewards/history');
    await screen.findByText('No points yet.');
    expect(api.calls.tx).toBe(1);
  });
});

describe('Rewards — long lists, 20 at a time (AC-PTS-92)', () => {
  it('shows the newest 20 of 45 history rows, the next 20 when the end is reached, then the last 5 — and then nothing more to load', async () => {
    api.tx = Array.from({ length: 45 }, (_, i) => ({
      id: `x${i}`, teacherId: 't-1', kind: 'earned', label: `Grant ${i + 1}`, delta: 1, balanceAfter: 45 - i, date: `${YEAR}-12-01`, createdAt: `${YEAR}-12-01T02:00:00Z`,
    }));
    open('/teachers/t-1/rewards/history');
    await screen.findByText('Grant 1');
    const shown = () => screen.getAllByRole('listitem').map(li => li.querySelector('span span')?.textContent);
    const upTo = (n: number) => Array.from({ length: n }, (_, i) => `Grant ${i + 1}`);
    expect(shown()).toEqual(upTo(20));
    reachEnd();
    await waitFor(() => expect(shown()).toEqual(upTo(40)));
    reachEnd();
    await waitFor(() => expect(shown()).toEqual(upTo(45)));
    expect(sentinels()).toBe(0);
  });

  it('shows 45 past rewards the same way — 20, then 40, then all 45', async () => {
    api.mine = Array.from({ length: 45 }, (_, i) => mineAt(`m-${i}`, `Gift ${i + 1}`, 'delivered', 1, {
      deliveredAt: new Date(Date.UTC(YEAR, 11, 31, 2) - i * 3_600_000).toISOString(),
    }));
    open('/teachers/t-1/rewards/past');
    await screen.findByRole('link', { name: /Gift 1 / });
    const upTo = (n: number) => Array.from({ length: n }, (_, i) => `Gift ${i + 1}`);
    expect(namesIn(document.body)).toEqual(upTo(20));
    reachEnd();
    await waitFor(() => expect(namesIn(document.body)).toEqual(upTo(40)));
    reachEnd();
    await waitFor(() => expect(namesIn(document.body)).toEqual(upTo(45)));
    expect(sentinels()).toBe(0);
  });
});

describe('Rewards — notification links and old addresses (BR-PTS-135, 136; AC-PTS-91, 152)', () => {
  it('has each Rewards screen at its own address in the app, behind no module — and no route left for the old redirect', () => {
    for (const [path, page] of [
      ['rewards', 'TeacherRewardsPage'], ['rewards/catalog', 'RewardsAllPage'], ['rewards/past', 'RewardsPastPage'],
      ['rewards/history', 'PointHistoryPage'], ['rewards/earn', 'TeacherEarnPointsPage'],
      ['rewards/catalog/:rewardId', 'TeacherRewardDetailsPage'], ['rewards/my/:redemptionId', 'TeacherRedeemedRewardPage'],
    ]) {
      expect(APP, path).toContain(`<Route path="/teachers/:id/${path}" element={<ErrorBoundary><${page} /></ErrorBoundary>} />`);
    }
    expect(APP).not.toContain('RewardCatalogRedirect');
  });

  it('opens the Point history screen from a points notification (rewards/history), and Back returns to where the notification was opened (AC-PTS-152)', async () => {
    api.tx = [txAt('x1', 'Great parent feedback', 50, 1)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/history']);
    expect(await screen.findByText('Great parent feedback')).toBeTruthy();
    expect(title()).toBe('Point history');
    goBack();
    await waitFor(() => expect(here()).toBe('/teachers/t-1/home by POP'));
  });

  it('sends an old notification link to Rewards’ Point history tab (?view=history) on to the Point history screen in its place — asking for nothing on Rewards first — and Back returns to where it was opened (AC-PTS-152)', async () => {
    api.tx = [txAt('x1', 'Great parent feedback', 50, 1)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards?view=history']);
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/history by REPLACE'));
    expect(await screen.findByText('Great parent feedback')).toBeTruthy();
    expect(title()).toBe('Point history');
    // Only the history: Rewards' balance and reward list were never asked for (the owner's history needs neither).
    expect(api.calls).toEqual({ points: 0, mine: 0, tx: 1, catalog: 0 });
    goBack();
    await waitFor(() => expect(here()).toBe('/teachers/t-1/home by POP'));
  });

  it('sends an old link to the Past rewards tab (?view=past) on to the Past rewards screen in its place, asking for nothing on Rewards first (AC-PTS-152)', async () => {
    api.mine = [mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards?view=past']);
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/past by REPLACE'));
    expect(await screen.findByRole('link', { name: /Lunch voucher/ })).toBeTruthy();
    expect(title()).toBe('Past rewards');
    expect(api.calls).toEqual({ points: 0, mine: 1, tx: 0, catalog: 0 });
  });

  it('keeps the Settings preview when an old link is sent on, and drops the rest of the old address', async () => {
    const history = openAfter(['/teachers/t-1/rewards?view=history&preview=1']);
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/history?preview=1 by REPLACE'));
    await waitFor(() => expect(screen.getByRole('note').textContent).toBe('Preview of Amelia’s point history.'));
    history.unmount();
    openAfter(['/teachers/t-1/rewards?from=bell&view=past&preview=1']);
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/past?preview=1 by REPLACE'));
    await waitFor(() => expect(screen.getByRole('note').textContent).toBe('Preview of Amelia’s past rewards.'));
  });

  it('stays on Rewards for a link naming no tab, the old All rewards tab, or a tab it doesn’t know', async () => {
    for (const query of ['', '?view=all', '?view=wallet', '?view=History']) {
      const page = openAfter([`/teachers/t-1/rewards${query}`]);
      await balanceShows('500');
      expect(here(), query).toBe(`/teachers/t-1/rewards${query} by POP`);
      expect(title(), query).toBe('Rewards');
      page.unmount();
    }
  });

  it('opens the All rewards screen at the old Redeem rewards address — also from the Settings preview, which stays a preview on the screen and every reward it opens (AC-PTS-91, 152)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    const old = openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/catalog']);
    expect(await screen.findByRole('link', { name: /Hamper/ })).toBeTruthy();
    expect(title()).toBe('All rewards');
    expect(here()).toBe('/teachers/t-1/rewards/catalog by POP');
    expect(screen.queryByRole('button', { name: /Redeem/ })).toBeNull();
    goBack();
    await waitFor(() => expect(here()).toBe('/teachers/t-1/home by POP'));
    old.unmount();

    openAfter(['/teachers/t-1/rewards/catalog?preview=1']);
    await waitFor(() => expect(screen.getByRole('note').textContent).toBe('Preview of Amelia’s rewards. Only Amelia can redeem.'));
    expect((await screen.findByRole('link', { name: /Hamper/ })).getAttribute('href')).toBe('/teachers/t-1/rewards/catalog/r-h?preview=1');
  });

  it('keeps ?preview=1 on every row of Rewards in the Settings preview — the four rows and In progress — and on every reward the Past rewards screen opens (BR-PTS-137)', async () => {
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3), mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    const hub = open('/teachers/t-1/rewards?preview=1');
    const section = await screen.findByRole('region', { name: 'In progress · 1' });
    expect(hubRows()).toEqual(SPOKES('?preview=1'));
    expect(within(section).getByRole('link', { name: /Coffee voucher/ }).getAttribute('href')).toBe('/teachers/t-1/rewards/my/m-a?preview=1');
    hub.unmount();
    open('/teachers/t-1/rewards/past?preview=1');
    expect((await screen.findByRole('link', { name: /Lunch voucher/ })).getAttribute('href')).toBe('/teachers/t-1/rewards/my/m-c?preview=1');
  });
});

describe('Rewards — nothing yet, and failures (BR-PTS-69; AC-PTS-67)', () => {
  /** An empty screen's card: its title and the line under it. */
  const emptyCard = async (title: string) => {
    const p = await screen.findByText(title);
    return [p.textContent, p.nextElementSibling?.textContent ?? null];
  };

  it('shows someone new the catalogue on All rewards, “No past rewards yet.” and “No points yet.”, each with its line (AC-PTS-67)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    const all = open('/teachers/t-1/rewards/catalog');
    expect(await screen.findByRole('link', { name: /Hamper/ })).toBeTruthy();
    all.unmount();
    const past = open('/teachers/t-1/rewards/past');
    expect(await emptyCard('No past rewards yet.')).toEqual(['No past rewards yet.', 'Rewards you’ve received show here.']);
    past.unmount();
    open('/teachers/t-1/rewards/history');
    expect(await emptyCard('No points yet.')).toEqual(['No points yet.', 'Points you earn show here. How to earn ›']);
  });

  it('says “No rewards to redeem yet.” on All rewards when the catalogue has no live reward (AC-PTS-67)', async () => {
    api.catalog = [{ ...reward('r-off', 'Retired prize', 10), active: false }];
    open('/teachers/t-1/rewards/catalog');
    expect(await screen.findByText('No rewards to redeem yet.')).toBeTruthy();
  });

  it('names the person in the empty screens to someone looking at their rewards', async () => {
    signedInAs('t-boss');
    const past = open('/teachers/t-1/rewards/past');
    expect(await emptyCard('Amelia has no past rewards yet.')).toEqual(['Amelia has no past rewards yet.', 'Rewards Amelia has received show here.']);
    past.unmount();
    open('/teachers/t-1/rewards/history');
    expect(await emptyCard('Amelia has no points yet.')).toEqual(['Amelia has no points yet.', 'Points Amelia earns show here. How to earn ›']);
  });

  it('shows a failed reward list once, with Retry — on Rewards in In progress’ place, with the four rows still drawn; on the Past rewards screen in the list’s place', async () => {
    api.fails.mine = true;
    const hub = open('/teachers/t-1/rewards');
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load rewards in progress.Retry');
    expect(hubRows()).toEqual(SPOKES());
    hub.unmount();
    open('/teachers/t-1/rewards/past');
    await waitFor(() => expect(screen.getAllByRole('alert').map(a => a.textContent)).toEqual(['Couldn’t load past rewards.Retry']));
  });

  it('says “Couldn’t load the point history.” on Point history and “Couldn’t load the rewards.” on All rewards, each with a Retry that loads it', async () => {
    api.fails.tx = true;
    const history = open('/teachers/t-1/rewards/history');
    const txAlert = await screen.findByRole('alert');
    expect(txAlert.textContent).toBe('Couldn’t load the point history.Retry');
    api.fails.tx = false;
    fireEvent.click(within(txAlert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No points yet.')).toBeTruthy();
    history.unmount();

    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.fails.catalog = true;
    open('/teachers/t-1/rewards/catalog');
    const catalogAlert = await screen.findByRole('alert');
    expect(catalogAlert.textContent).toBe('Couldn’t load the rewards.Retry');
    api.fails.catalog = false;
    fireEvent.click(within(catalogAlert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('link', { name: /Hamper/ })).toBeTruthy();
  });
});

describe('Someone else’s Rewards (BR-PTS-70, 137; AC-PTS-69, 153, 154)', () => {
  const LOOKERS = [
    ['a manager', 't-boss', '', 'Viewing'],
    ['the Settings preview', 't-1', '?preview=1', 'Preview of'],
  ] as const;

  it('shows a manager and the Settings preview the same Rewards under the view-only band — the person’s In progress and the same four rows (AC-PTS-69, 153)', async () => {
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3), mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    for (const [who, teacherId, query, verb] of LOOKERS) {
      signedInAs(teacherId);
      const page = open(`/teachers/t-1/rewards${query}`);
      await waitFor(() => expect(screen.getByRole('note').textContent, who).toBe(`${verb} Amelia’s rewards. Only Amelia can redeem.`)); // the name lands with the points
      expect(namesIn(await screen.findByRole('region', { name: 'In progress · 1' })), who).toEqual(['Coffee voucher']);
      expect(hubRows(), who).toEqual(SPOKES(query));
      page.unmount();
    }
  });

  it('shows a manager and the Settings preview the person’s own All rewards, Past rewards and Point history under the view-only band — never the viewer’s (AC-PTS-153)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.mine = [mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    api.tx = [txAt('x1', 'Great parent feedback', 50, 1)];
    for (const [who, teacherId, query, verb] of LOOKERS) {
      signedInAs(teacherId);
      api.askedFor = [];
      const all = open(`/teachers/t-1/rewards/catalog${query}`);
      await waitFor(() => expect(screen.getByRole('note').textContent, who).toBe(`${verb} Amelia’s rewards. Only Amelia can redeem.`));
      expect(await screen.findByText('Amelia has 500 pts'), who).toBeTruthy();
      expect(screen.getByRole('link', { name: /Hamper/ }).getAttribute('href'), who).toBe(`/teachers/t-1/rewards/catalog/r-h${query}`);
      all.unmount();

      const past = open(`/teachers/t-1/rewards/past${query}`);
      await waitFor(() => expect(screen.getByRole('note').textContent, who).toBe(`${verb} Amelia’s past rewards.`));
      expect((await screen.findByRole('link', { name: /Lunch voucher/ })).getAttribute('href'), who).toBe(`/teachers/t-1/rewards/my/m-c${query}`);
      past.unmount();

      const history = open(`/teachers/t-1/rewards/history${query}`);
      await waitFor(() => expect(screen.getByRole('note').textContent, who).toBe(`${verb} Amelia’s point history.`));
      expect(await screen.findByText('Great parent feedback'), who).toBeTruthy();
      history.unmount();
      // Every request was for Amelia's points (t-1) — never the viewer's own.
      expect([...new Set(api.askedFor)], who).toEqual(['t-1']);
    }
  });

  it('shows nothing of the person’s on Rewards or any of its three screens when the server refuses someone who may not view them (AC-PTS-154)', async () => {
    signedInAs('t-out');
    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3), mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    api.tx = [txAt('x1', 'Great parent feedback', 50, 1)];
    api.fails = { points: true, mine: true, tx: true, catalog: false };
    for (const [path, alerts] of [
      ['', ['Couldn’t load the points.Retry', 'Couldn’t load rewards in progress.Retry']],
      ['/catalog', ['Couldn’t load the rewards.Retry']],
      ['/past', ['Couldn’t load past rewards.Retry']],
      ['/history', ['Couldn’t load the point history.Retry']],
    ] as const) {
      const page = open(`/teachers/t-1/rewards${path}`);
      await waitFor(() => expect(screen.getAllByRole('alert').map(a => a.textContent), path).toEqual(alerts));
      expect(document.body.textContent, path).not.toMatch(/Amelia|Coffee voucher|Lunch voucher|Great parent feedback|Hamper|500/);
      page.unmount();
    }
  });
});

describe('Rewards — the rules behind the lists (BR-PTS-63, 66)', () => {
  it('counts a reward as in progress while Requested or Being arranged — never once Received or Cancelled', () => {
    expect(isInProgress({ status: 'redeemed' })).toBe(true);
    expect(isInProgress({ status: 'pending' })).toBe(true);
    expect(isInProgress({ status: 'delivered' })).toBe(false);
    expect(isInProgress({ status: 'cancelled' })).toBe(false);
  });

  it('takes the Malaysian day a reward was received — 3:59:59 pm UTC is still that day, 4 pm is the next — else the day it was redeemed', () => {
    expect(deliveredDay({ deliveredAt: '2026-12-04T15:59:59Z', redeemedDate: '2026-12-01' })).toBe('2026-12-04');
    expect(deliveredDay({ deliveredAt: '2026-12-04T16:00:00Z', redeemedDate: '2026-12-01' })).toBe('2026-12-05');
    expect(deliveredDay({ deliveredAt: '2026-12-31T16:00:00Z', redeemedDate: '2026-12-01' })).toBe('2027-01-01');
    expect(deliveredDay({ deliveredAt: null, redeemedDate: '2026-12-01' })).toBe('2026-12-01');
  });

  it('dates a past reward by when it was received, else when it was cancelled, else its last change', () => {
    const at = { deliveredAt: '2026-12-10T02:00:00Z', cancelledAt: '2026-12-05T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z' };
    expect(endedAt(at)).toBe('2026-12-10T02:00:00Z');
    expect(endedAt({ ...at, deliveredAt: null })).toBe('2026-12-05T02:00:00Z');
    expect(endedAt({ ...at, deliveredAt: null, cancelledAt: null })).toBe('2026-12-01T02:00:00Z');
  });
});
