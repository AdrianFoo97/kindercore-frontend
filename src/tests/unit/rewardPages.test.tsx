import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { faBan } from '@fortawesome/free-solid-svg-icons';

// Staff app → Rewards, rebuilt (points-rewards.md BR-PTS-13, 33, 34, 40, 61 to 76; ADR 0037; UI-CONVENTIONS §5): the Rewards
// page (balance with How to earn, In progress, then All rewards · Past rewards · Point history kept in the address as
// ?view=), a reward's page (only the owner redeems — anyone else sees Redeem off with the reason in the view-only band),
// the catalogue's groups on All rewards, a redeemed reward's page (the code to copy, the note that fits its status), who
// counts as the owner, and no reward goal anywhere (AC-PTS-74). Only the points requests are faked (no server here); the
// pages render for real. jsdom has no IntersectionObserver: the file fakes it, and `reachEnd()` plays scrolling to the
// end of a long list.

const api = vi.hoisted(() => ({
  balance: 500,
  /** A goal as the server sent one before it was removed (BR-PTS-76) — null today; set only to show it's ignored. */
  staleGoal: null as null | { rewardId: string; setAt: string },
  catalog: [] as unknown[],
  mine: [] as unknown[],
  /** The points history (Point history). */
  tx: [] as unknown[],
  /** How many times the points history was asked for. */
  txCalls: 0,
  /** The reward list request fails (In progress and Past rewards share it). */
  mineFails: false,
  /** Whose points these are, as the server names them — null when it sends no name. */
  name: 'Amelia' as string | null,
  redeem: vi.fn(async (_teacherId: string, _rewardId: string): Promise<{ id: string }> => ({ id: 'm-new' })),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRewardCatalog: async () => api.catalog,
  fetchTeacherPoints: async () => ({
    balance: { current: api.balance, earnedThisMonth: 0, lifetimeEarned: api.balance }, pointsLastSeenAt: null, name: api.name,
    ...(api.staleGoal ? { goal: api.staleGoal } : {}),
  }),
  fetchTransactions: async () => { api.txCalls += 1; return api.tx; },
  fetchMyRewards: async () => { if (api.mineFails) throw new Error('offline'); return api.mine; },
  redeemReward: api.redeem,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: TeacherRewardsPage } = await import('../../pages/TeacherRewardsPage.js');
const { default: TeacherRewardDetailsPage } = await import('../../pages/TeacherRewardDetailsPage.js');
const { default: RewardCatalogRedirect } = await import('../../pages/rewards/RewardCatalogRedirect.js');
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
/** Opens the last of `history` (the screens opened before it come first), with Back and the address shown. */
const openAfter = (history: string[]) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      <Routes>
        <Route path="/teachers/:id/rewards" element={<TeacherRewardsPage />} />
        <Route path="/teachers/:id/rewards/catalog" element={<RewardCatalogRedirect />} />
        <Route path="/teachers/:id/rewards/catalog/:rewardId" element={<TeacherRewardDetailsPage />} />
        <Route path="/teachers/:id/rewards/my/:redemptionId" element={<TeacherRedeemedRewardPage />} />
        <Route path="*" element={<p>Another screen</p>} />
      </Routes>
      <Here />
      <BrowserBack />
    </MemoryRouter>
  </QueryClientProvider>,
);
const open = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/teachers/:id/rewards" element={<TeacherRewardsPage />} />
        <Route path="/teachers/:id/rewards/catalog" element={<RewardCatalogRedirect />} />
        <Route path="/teachers/:id/rewards/catalog/:rewardId" element={<TeacherRewardDetailsPage />} />
        <Route path="/teachers/:id/rewards/my/:redemptionId" element={<TeacherRedeemedRewardPage />} />
        <Route path="*" element={<p>Another screen</p>} />
      </Routes>
    </MemoryRouter>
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
  api.txCalls = 0; api.mineFails = false; watchers.length = 0;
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

describe('The rewards catalogue (Rewards → All rewards)', () => {
  /** Each group's heading, then its rewards' names in order. */
  const groups = () => within(screen.getByRole('tabpanel')).getAllByRole('region').map(s => [
    s.querySelector('h2')?.textContent,
    ...within(s).getAllByRole('link').map(l => l.querySelector('span span')?.textContent),
  ]);

  it('lists what the balance covers now — a cost equal to the balance included — then what to save up for, cheapest first in each', async () => {
    api.catalog = [
      reward('r-650', 'Spa day', 650), reward('r-500', 'Hamper', 500), reward('r-100', 'Coffee voucher', 100), reward('r-900', 'Headphones', 900),
    ];
    open('/teachers/t-1/rewards');
    await screen.findByRole('link', { name: /Coffee voucher/ });
    expect(groups()).toEqual([
      ['You can redeem · 2', 'Coffee voucher', 'Hamper'],
      ['Save up for · 2', 'Spa day', 'Headphones'],
    ]);
  });

  it('puts sold-out rewards in their own last group, never under “You can redeem” even when the balance covers them', async () => {
    api.catalog = [reward('r-mug', 'Mug', 50, 'out'), reward('r-100', 'Coffee voucher', 100), reward('r-900', 'Headphones', 900)];
    open('/teachers/t-1/rewards');
    await screen.findByRole('link', { name: /Coffee voucher/ });
    expect(groups()).toEqual([
      ['You can redeem · 1', 'Coffee voucher'],
      ['Save up for · 1', 'Headphones'],
      ['Sold out · 1', 'Mug'],
    ]);
  });

  it('keeps the “more to go” line on a low-stock reward to save up for, with “Only a few left” beside it', async () => {
    api.catalog = [reward('r-900', 'Headphones', 900, 'limited')];
    open('/teachers/t-1/rewards');
    const row = await screen.findByRole('link', { name: /Headphones/ });
    expect(row.textContent).toContain('400 more to go');
    expect(row.textContent).toContain('Only a few left');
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

describe('There is no reward goal (BR-PTS-76, AC-PTS-74)', () => {
  // The owner, a manager looking, and the owner opening the Settings preview of their own points.
  const VIEWERS = [['the owner', 't-1', ''], ['someone looking', 't-boss', ''], ['the Settings preview', 't-1', '?preview=1']] as const;
  /** No "Saving for", no progress towards a goal, and no word "goal" anywhere on the screen. */
  const expectNoGoal = (who: string) => {
    expect(screen.queryByText(/saving for/i), who).toBeNull();
    expect(screen.queryByRole('progressbar'), who).toBeNull();
    expect(document.body.textContent, who).not.toMatch(/goal/i);
  };

  it('shows no “Saving for” card or goal progress on Rewards — for the owner, someone looking or the Settings preview — even if an older server still sends a goal', async () => {
    api.catalog = [reward('r-1', 'Coffee voucher', 100)];
    api.staleGoal = { rewardId: 'r-1', setAt: '2026-12-01' };
    for (const [who, teacherId, query] of VIEWERS) {
      signedInAs(teacherId);
      const page = open(`/teachers/t-1/rewards${query}`);
      await screen.findByRole('region', { name: 'Points balance' });
      await screen.findByRole('link', { name: /Coffee voucher/ });
      expectNoGoal(who);
      page.unmount();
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
    open('/teachers/t-1/rewards');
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
  /** A row on Rewards: its name, the line under it and its status pill. */
  async function rowOf(label: string) {
    const link = await screen.findByRole('link', { name: new RegExp(label) });
    const name = within(link).getByText(label);
    return { link, name, line2: name.nextElementSibling as HTMLElement };
  }

  it('lists a cancelled reward greyed out, with the day it was cancelled and the points that came back, under a red “Cancelled” pill', async () => {
    api.mine = [cancelled(), redeemed({ id: 'm-2', label: 'Movie ticket', status: 'pending', redeemedDate: `${Y}-12-01` })];
    open('/teachers/t-1/rewards?view=past');
    const row = await rowOf('Coffee voucher');
    expect(row.name.style.color).toBe(rgb('#64748b'));
    expect(row.line2.textContent).toBe('5 Dec · 100 pts back');
    const pill = within(row.link).getByText('Cancelled');
    expect(pill.style.color).toBe(rgb('#b91c1c'));
    expect(pill.style.background).toBe(rgb('#fef2f2'));
    // A live one (In progress, above the views) keeps its dark name and the day it was redeemed.
    const live = await rowOf('Movie ticket');
    expect(live.name.style.color).toBe(rgb('#0f172a'));
    expect(live.line2.textContent).toBe('1 Dec · 100 pts');
  });

  it('counts the day it was cancelled in Malaysia — 5:30 pm UTC on 4 December is 5 December — on the list and on its page', async () => {
    api.mine = [cancelled({ cancelledAt: `${Y}-12-04T17:30:00Z` })];
    const list = open('/teachers/t-1/rewards?view=past');
    expect((await rowOf('Coffee voucher')).line2.textContent).toBe('5 Dec · 100 pts back');
    list.unmount();
    open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByText('Cancelled on 5 Dec.')).toBeTruthy();
  });

  it('uses the day it was redeemed on the list, and says only “Cancelled.” on its page, when no cancel time was kept', async () => {
    api.mine = [cancelled({ cancelledAt: null, redeemedDate: `${Y}-12-03` })];
    const list = open('/teachers/t-1/rewards?view=past');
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
    open('/teachers/t-1/rewards?view=history');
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

// ── The Rewards page: balance · In progress · All rewards | Past rewards | Point history (BR-PTS-61 to 75) ──────────
// Dates are built in the current year, so `fmtDay` drops the year ("5 Dec").
const YEAR = new Date().getFullYear();
/** A redemption of t-1's in the given state, redeemed on `day` of December this year. */
const mineAt = (id: string, label: string, status: string, day: number, over: Record<string, unknown> = {}) => redeemed({
  id, label, status, redeemedDate: `${YEAR}-12-${String(day).padStart(2, '0')}`, voucherCode: null, instructions: null, ...over,
});
/** The names in a list, in order (each row's first line). */
const namesIn = (el: HTMLElement) => within(el).queryAllByRole('link').map(l => l.querySelector('span span')?.textContent);
const inProgress = () => screen.queryByRole('region', { name: /^In progress/ });
const tabs = () => screen.getAllByRole('tab').map(t => [t.textContent, t.getAttribute('aria-selected')]);
const chosen = () => screen.getAllByRole('tab').find(t => t.getAttribute('aria-selected') === 'true')?.textContent;
const panel = () => screen.getByRole('tabpanel');
const pick = (view: 'All rewards' | 'Past rewards' | 'Point history') => fireEvent.click(screen.getByRole('tab', { name: view }));
/** A CSS colour as the browser reports it. */
const rgbOf = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

describe('Rewards — the page’s layout (BR-PTS-61 to 64, 71; AC-PTS-56 to 59, 62, 63)', () => {
  it('opens on All rewards with, top to bottom, the balance card, In progress and the switch “All rewards · Past rewards · Point history” (AC-PTS-56)', async () => {
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3)];
    api.catalog = [reward('r-h', 'Hamper', 100)];
    open('/teachers/t-1/rewards');
    const section = await screen.findByRole('region', { name: 'In progress · 1' });
    const order = [screen.getByRole('region', { name: 'Points balance' }), section, screen.getByRole('tablist', { name: 'Rewards view' }), panel()];
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING, `part ${i} comes after part ${i - 1}`).toBeTruthy();
    }
    expect(tabs()).toEqual([['All rewards', 'true'], ['Past rewards', 'false'], ['Point history', 'false']]);
    expect(panel().getAttribute('aria-label')).toBe('All rewards');
    expect(await within(panel()).findByRole('link', { name: /Hamper/ })).toBeTruthy();
  });

  it('lists only Requested and Being arranged rewards in In progress, newest redeemed first; Past rewards only Received and Cancelled; All rewards only the catalogue (AC-PTS-57)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.mine = [
      mineAt('m-a', 'Coffee voucher', 'redeemed', 3),
      mineAt('m-b', 'Movie ticket', 'pending', 5),
      mineAt('m-c', 'Lunch voucher', 'delivered', 1, { deliveredAt: `${YEAR}-12-06T02:00:00Z` }),
      mineAt('m-d', 'Spa day', 'cancelled', 2, { cancelledAt: `${YEAR}-12-07T02:00:00Z` }),
    ];
    open('/teachers/t-1/rewards');
    const section = await screen.findByRole('region', { name: 'In progress · 2' });
    expect(namesIn(section)).toEqual(['Movie ticket', 'Coffee voucher']);
    await within(panel()).findByRole('link', { name: /Hamper/ });
    expect(namesIn(panel())).toEqual(['Hamper']);
    pick('Past rewards');
    await waitFor(() => expect(namesIn(panel())).toEqual(['Spa day', 'Lunch voucher']));
    expect(namesIn(inProgress()!)).toEqual(['Movie ticket', 'Coffee voucher']);
  });

  it('keeps In progress above the switch on Past rewards and on Point history (AC-PTS-58)', async () => {
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3), mineAt('m-b', 'Movie ticket', 'pending', 5)];
    open('/teachers/t-1/rewards');
    await screen.findByRole('region', { name: 'In progress · 2' });
    for (const view of ['Past rewards', 'Point history'] as const) {
      pick(view);
      await waitFor(() => expect(chosen(), view).toBe(view));
      expect(namesIn(inProgress()!), view).toEqual(['Movie ticket', 'Coffee voucher']);
      expect(inProgress()!.compareDocumentPosition(screen.getByRole('tablist')) & Node.DOCUMENT_POSITION_FOLLOWING, view).toBeTruthy();
    }
  });

  it('shows no In progress section, heading or empty card when nothing is Requested or Being arranged — none at all, or only Received and Cancelled ones — so the switch sits right under the balance card (AC-PTS-59)', async () => {
    for (const [what, mine] of [
      ['no rewards', []],
      ['only past ones', [mineAt('m-c', 'Lunch voucher', 'delivered', 1), mineAt('m-d', 'Spa day', 'cancelled', 2)]],
    ] as const) {
      api.mine = [...mine];
      const page = open('/teachers/t-1/rewards');
      await screen.findByRole('tablist', { name: 'Rewards view' });
      expect(inProgress(), what).toBeNull();
      expect(screen.queryByText(/In progress/), what).toBeNull();
      const balance = screen.getByRole('region', { name: 'Points balance' });
      expect(balance.nextElementSibling?.querySelector('[role="tablist"]'), what).toBeTruthy();
      page.unmount();
    }
  });

  it('has “How to earn” on the balance card and no “Redeem rewards” or “See rewards” button; a reward on All rewards opens its page, and Back returns to Rewards on All rewards (AC-PTS-62)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards']);
    const balance = await screen.findByRole('region', { name: 'Points balance' });
    expect(within(balance).getByRole('link', { name: /How to earn/ }).getAttribute('href')).toBe('/teachers/t-1/rewards/earn');
    expect(screen.queryByRole('link', { name: /Redeem rewards|See rewards/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Redeem/ })).toBeNull();
    fireEvent.click(await within(panel()).findByRole('link', { name: /Hamper/ }));
    expect(await screen.findByRole('button', { name: 'Redeem' })).toBeTruthy();
    expect(here()).toBe('/teachers/t-1/rewards/catalog/r-h by PUSH');
    fireEvent.click(screen.getByText('Browser back'));
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards by POP'));
    expect(chosen()).toBe('All rewards');
  });

  it('comes back to Rewards on Past rewards after opening a received reward from it (AC-PTS-63)', async () => {
    api.mine = [mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards?view=past']);
    fireEvent.click(await within(panel()).findByRole('link', { name: /Lunch voucher/ }));
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards/my/m-c by PUSH'));
    fireEvent.click(screen.getByText('Browser back'));
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards?view=past by POP'));
    expect(chosen()).toBe('Past rewards');
  });
});

describe('Rewards — Past rewards (BR-PTS-63, 66, 75; AC-PTS-60, 65, 73)', () => {
  /** A row on the open list: the link and the line under its name. */
  const rowOn = async (label: string) => {
    const link = await within(panel()).findByRole('link', { name: new RegExp(label) });
    return { link, line2: within(link).getByText(label).nextElementSibling as HTMLElement };
  };

  it('moves a reward HR has delivered out of In progress and onto Past rewards as “Received”, with the day it was delivered — not the day it was redeemed (AC-PTS-60)', async () => {
    api.mine = [mineAt('m-b', 'Movie ticket', 'pending', 1)];
    const before = open('/teachers/t-1/rewards?view=past');
    expect(namesIn(await screen.findByRole('region', { name: 'In progress · 1' }))).toEqual(['Movie ticket']);
    expect(await within(panel()).findByText('No past rewards yet.')).toBeTruthy();
    before.unmount();

    api.mine = [mineAt('m-b', 'Movie ticket', 'delivered', 1, { deliveredAt: `${YEAR}-12-10T03:00:00Z` })];
    open('/teachers/t-1/rewards?view=past');
    const row = await rowOn('Movie ticket');
    expect(within(row.link).getByText('Received')).toBeTruthy();
    expect(row.line2.textContent).toBe('10 Dec · 100 pts');
    expect(inProgress()).toBeNull();
  });

  it('lists past rewards newest first by the day they ended — received on 10 December before received on 3 December even though it was redeemed earlier, with a cancel on 5 December between them (AC-PTS-65)', async () => {
    api.mine = [
      mineAt('m-early', 'Early one', 'delivered', 2, { deliveredAt: `${YEAR}-12-03T02:00:00Z` }),
      mineAt('m-mid', 'Middle one', 'cancelled', 4, { cancelledAt: `${YEAR}-12-05T02:00:00Z` }),
      mineAt('m-late', 'Late one', 'delivered', 1, { deliveredAt: `${YEAR}-12-10T02:00:00Z` }),
    ];
    open('/teachers/t-1/rewards?view=past');
    await within(panel()).findByRole('link', { name: /Late one/ });
    expect(namesIn(panel())).toEqual(['Late one', 'Middle one', 'Early one']);
    expect((await rowOn('Late one')).line2.textContent).toBe('10 Dec · 100 pts');
    expect((await rowOn('Middle one')).line2.textContent).toBe('5 Dec · 100 pts back');
  });

  it('still lists a reward cancelled and one received three years ago (AC-PTS-73)', async () => {
    const old = YEAR - 3;
    api.mine = [
      redeemed({ id: 'm-old-c', label: 'Old cancel', status: 'cancelled', redeemedDate: `${old}-03-01`, cancelledAt: `${old}-03-02T02:00:00Z`, voucherCode: null }),
      redeemed({ id: 'm-old-d', label: 'Old gift', status: 'delivered', redeemedDate: `${old}-02-01`, deliveredAt: `${old}-02-02T02:00:00Z` }),
    ];
    open('/teachers/t-1/rewards?view=past');
    await within(panel()).findByRole('link', { name: /Old cancel/ });
    expect(namesIn(panel())).toEqual(['Old cancel', 'Old gift']);
    expect((await rowOn('Old gift')).line2.textContent).toBe(`2 Feb ${old} · 100 pts`);
  });
});

describe('Rewards — Point history (BR-PTS-67)', () => {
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
    open('/teachers/t-1/rewards?view=history');
    await within(panel()).findByText('Row 0');
    const rows = within(panel()).getAllByRole('listitem');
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

  it('asks for the points history only when Point history is opened', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    open('/teachers/t-1/rewards');
    await within(panel()).findByRole('link', { name: /Hamper/ });
    pick('Past rewards');
    await within(panel()).findByText('No past rewards yet.');
    expect(api.txCalls).toBe(0);
    pick('Point history');
    await within(panel()).findByText('No points yet.');
    expect(api.txCalls).toBe(1);
  });
});

describe('Rewards — long lists, 20 at a time (AC-PTS-92)', () => {
  it('shows the newest 20 of 45 history rows, the next 20 when the end is reached, then the last 5 — and then nothing more to load', async () => {
    api.tx = Array.from({ length: 45 }, (_, i) => ({
      id: `x${i}`, teacherId: 't-1', kind: 'earned', label: `Grant ${i + 1}`, delta: 1, balanceAfter: 45 - i, date: `${YEAR}-12-01`, createdAt: `${YEAR}-12-01T02:00:00Z`,
    }));
    open('/teachers/t-1/rewards?view=history');
    await within(panel()).findByText('Grant 1');
    const shown = () => within(panel()).getAllByRole('listitem').map(li => li.querySelector('span span')?.textContent);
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
    open('/teachers/t-1/rewards?view=past');
    await within(panel()).findByRole('link', { name: /Gift 1 / });
    const upTo = (n: number) => Array.from({ length: n }, (_, i) => `Gift ${i + 1}`);
    expect(namesIn(panel())).toEqual(upTo(20));
    reachEnd();
    await waitFor(() => expect(namesIn(panel())).toEqual(upTo(40)));
    reachEnd();
    await waitFor(() => expect(namesIn(panel())).toEqual(upTo(45)));
    expect(sentinels()).toBe(0);
  });
});

describe('Rewards — the switch and the address (BR-PTS-62, 68, 71; AC-PTS-91, 93)', () => {
  it('switches views in place — picking Past rewards and then Point history adds no step, so Back leaves Rewards; All rewards takes the view out of the address (AC-PTS-93)', async () => {
    openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards']);
    await screen.findByRole('tablist', { name: 'Rewards view' });
    pick('Past rewards');
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards?view=past by REPLACE'));
    pick('Point history');
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards?view=history by REPLACE'));
    expect(panel().getAttribute('aria-label')).toBe('Point history');
    pick('All rewards');
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards by REPLACE'));
    pick('Point history');
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards?view=history by REPLACE'));
    fireEvent.click(screen.getByText('Browser back'));
    await waitFor(() => expect(here()).toBe('/teachers/t-1/home by POP'));
  });

  it('opens Point history from a link with ?view=history (a points notification), and All rewards for a view it doesn’t know (AC-PTS-93)', async () => {
    const fromBell = open('/teachers/t-1/rewards?view=history');
    await screen.findByRole('tablist', { name: 'Rewards view' });
    expect(chosen()).toBe('Point history');
    expect(panel().getAttribute('aria-label')).toBe('Point history');
    fromBell.unmount();
    open('/teachers/t-1/rewards?view=wallet');
    await screen.findByRole('tablist', { name: 'Rewards view' });
    expect(chosen()).toBe('All rewards');
  });

  it('keeps ?preview=1 when switching views in the Settings preview, and every row it opens stays a preview', async () => {
    api.mine = [mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    openAfter(['/teachers/t-1/rewards?preview=1']);
    await waitFor(() => expect(screen.getByRole('note').textContent).toBe('Preview of Amelia’s rewards. Only Amelia can redeem.'));
    await screen.findByRole('tablist', { name: 'Rewards view' });
    pick('Past rewards');
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards?preview=1&view=past by REPLACE'));
    const row = await within(panel()).findByRole('link', { name: /Lunch voucher/ });
    expect(row.getAttribute('href')).toBe('/teachers/t-1/rewards/my/m-c?preview=1');
    pick('All rewards');
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards?preview=1 by REPLACE'));
  });

  it('sends the old Redeem rewards address to Rewards on All rewards in place of it — also from the Settings preview, which stays a preview (AC-PTS-91)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    const old = openAfter(['/teachers/t-1/home', '/teachers/t-1/rewards/catalog']);
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards by REPLACE'));
    expect(await within(panel()).findByRole('link', { name: /Hamper/ })).toBeTruthy();
    expect(chosen()).toBe('All rewards');
    expect(screen.queryByRole('button', { name: /Redeem/ })).toBeNull();
    fireEvent.click(screen.getByText('Browser back'));
    await waitFor(() => expect(here()).toBe('/teachers/t-1/home by POP'));
    old.unmount();

    openAfter(['/teachers/t-1/rewards/catalog?preview=1']);
    await waitFor(() => expect(here()).toBe('/teachers/t-1/rewards?preview=1 by REPLACE'));
    await waitFor(() => expect(screen.getByRole('note').textContent).toBe('Preview of Amelia’s rewards. Only Amelia can redeem.'));
  });
});

describe('Rewards — nothing yet, and failures (BR-PTS-69; AC-PTS-67)', () => {
  /** An empty view's card: its title and the line under it. */
  const emptyCard = async (title: string) => {
    const p = await within(panel()).findByText(title);
    return [p.textContent, p.nextElementSibling?.textContent ?? null];
  };

  it('shows someone new no In progress, the catalogue on All rewards, “No past rewards yet.” and “No points yet.”, each with its line — and all three views can be picked (AC-PTS-67)', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    open('/teachers/t-1/rewards');
    expect(await within(panel()).findByRole('link', { name: /Hamper/ })).toBeTruthy();
    expect(inProgress()).toBeNull();
    pick('Past rewards');
    expect(await emptyCard('No past rewards yet.')).toEqual(['No past rewards yet.', 'Rewards you’ve received show here.']);
    pick('Point history');
    expect(await emptyCard('No points yet.')).toEqual(['No points yet.', 'Points you earn show here.']);
    for (const tab of screen.getAllByRole('tab')) expect((tab as HTMLButtonElement).disabled, tab.textContent!).toBe(false);
  });

  it('says “No rewards to redeem yet.” on All rewards when the catalogue has no live reward (AC-PTS-67)', async () => {
    api.catalog = [{ ...reward('r-off', 'Retired prize', 10), active: false }];
    open('/teachers/t-1/rewards');
    expect(await within(panel()).findByText('No rewards to redeem yet.')).toBeTruthy();
  });

  it('names the person in the empty views to someone looking at their rewards', async () => {
    signedInAs('t-boss');
    open('/teachers/t-1/rewards?view=past');
    expect(await emptyCard('Amelia has no past rewards yet.')).toEqual(['Amelia has no past rewards yet.', 'Rewards Amelia has received show here.']);
    pick('Point history');
    expect(await emptyCard('Amelia has no points yet.')).toEqual(['Amelia has no points yet.', 'Points Amelia earns show here.']);
  });

  it('shows a failed reward list once, with Retry — in In progress’ place on All rewards and Point history, in the view on Past rewards — and still draws the switch', async () => {
    api.mineFails = true;
    open('/teachers/t-1/rewards');
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load rewards in progress.Retry');
    expect(screen.getByRole('tablist', { name: 'Rewards view' })).toBeTruthy();
    pick('Past rewards');
    await waitFor(() => expect(screen.getAllByRole('alert').map(a => a.textContent)).toEqual(['Couldn’t load past rewards.Retry']));
    pick('Point history');
    await within(panel()).findByText('No points yet.');
    expect(screen.getAllByRole('alert').map(a => a.textContent)).toEqual(['Couldn’t load rewards in progress.Retry']);
  });
});

describe('Someone else’s Rewards (BR-PTS-70; AC-PTS-69)', () => {
  it('shows a manager and the Settings preview the same page under the view-only band — the person’s In progress and the switch on All rewards', async () => {
    api.catalog = [reward('r-h', 'Hamper', 100)];
    api.mine = [mineAt('m-a', 'Coffee voucher', 'redeemed', 3), mineAt('m-c', 'Lunch voucher', 'delivered', 1)];
    for (const [who, teacherId, query, band] of [
      ['a manager', 't-boss', '', 'Viewing Amelia’s rewards. Only Amelia can redeem.'],
      ['the Settings preview', 't-1', '?preview=1', 'Preview of Amelia’s rewards. Only Amelia can redeem.'],
    ] as const) {
      signedInAs(teacherId);
      const page = open(`/teachers/t-1/rewards${query}`);
      await waitFor(() => expect(screen.getByRole('note').textContent, who).toBe(band)); // the name lands with the points
      expect(namesIn(await screen.findByRole('region', { name: 'In progress · 1' })), who).toEqual(['Coffee voucher']);
      expect(chosen(), who).toBe('All rewards');
      expect(await within(panel()).findByText('Can redeem · 1'), who).toBeTruthy();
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
