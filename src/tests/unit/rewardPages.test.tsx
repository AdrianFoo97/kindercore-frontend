import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { faBan } from '@fortawesome/free-solid-svg-icons';

// Staff app → Rewards, rebuilt (points-rewards.md BR-PTS-13, 33, 34, 40, 76; ADR 0037; UI-CONVENTIONS §5): a reward's page
// (only the owner redeems — anyone else sees Redeem off with the reason in the view-only band), the catalogue's groups,
// a redeemed reward's page (the code to copy, the note that fits its status), who counts as the owner, and no reward
// goal anywhere (AC-PTS-74). Only the points requests are faked (no server here); the pages render for real.

const api = vi.hoisted(() => ({
  balance: 500,
  /** A goal as the server sent one before it was removed (BR-PTS-76) — null today; set only to show it's ignored. */
  staleGoal: null as null | { rewardId: string; setAt: string },
  catalog: [] as unknown[],
  mine: [] as unknown[],
  /** The points history (Activity). */
  tx: [] as unknown[],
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
  fetchTransactions: async () => api.tx,
  fetchMyRewards: async () => api.mine,
  redeemReward: api.redeem,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: TeacherRewardsPage } = await import('../../pages/TeacherRewardsPage.js');
const { default: TeacherRewardDetailsPage } = await import('../../pages/TeacherRewardDetailsPage.js');
const { default: TeacherRedeemCatalogPage } = await import('../../pages/TeacherRedeemCatalogPage.js');
const { default: TeacherRedeemedRewardPage } = await import('../../pages/TeacherRedeemedRewardPage.js');
const { useRewardsViewer, VIEW_ONLY_BAND_ID, cancelledDay } = await import('../../pages/rewards/rewardsUi.js');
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

const open = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/teachers/:id/rewards" element={<TeacherRewardsPage />} />
        <Route path="/teachers/:id/rewards/catalog" element={<TeacherRedeemCatalogPage />} />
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

beforeEach(() => {
  api.balance = 500; api.staleGoal = null; api.catalog = []; api.mine = []; api.tx = []; api.name = 'Amelia';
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

describe('The rewards catalogue', () => {
  /** Each group's heading, then its rewards' names in order. */
  const groups = () => screen.getAllByRole('region').map(s => [
    s.querySelector('h2')?.textContent,
    ...within(s).getAllByRole('link').map(l => l.querySelector('span span')?.textContent),
  ]);

  it('lists what the balance covers now — a cost equal to the balance included — then what to save up for, cheapest first in each', async () => {
    api.catalog = [
      reward('r-650', 'Spa day', 650), reward('r-500', 'Hamper', 500), reward('r-100', 'Coffee voucher', 100), reward('r-900', 'Headphones', 900),
    ];
    open('/teachers/t-1/rewards/catalog');
    await screen.findByText('500 pts to spend');
    expect(groups()).toEqual([
      ['You can redeem · 2', 'Coffee voucher', 'Hamper'],
      ['Save up for · 2', 'Spa day', 'Headphones'],
    ]);
  });

  it('puts sold-out rewards in their own last group, never under “You can redeem” even when the balance covers them', async () => {
    api.catalog = [reward('r-mug', 'Mug', 50, 'out'), reward('r-100', 'Coffee voucher', 100), reward('r-900', 'Headphones', 900)];
    open('/teachers/t-1/rewards/catalog');
    await screen.findByText('500 pts to spend');
    expect(groups()).toEqual([
      ['You can redeem · 1', 'Coffee voucher'],
      ['Save up for · 1', 'Headphones'],
      ['Sold out · 1', 'Mug'],
    ]);
  });

  it('keeps the “more to go” line on a low-stock reward to save up for, with “Only a few left” beside it', async () => {
    api.catalog = [reward('r-900', 'Headphones', 900, 'limited')];
    open('/teachers/t-1/rewards/catalog');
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
    return <p>{`owner=${isOwner} preview=${preview} ${link('/a')} ${link('/b?from=rewards')}`}</p>;
  }
  const viewerAt = (path: string) => render(
    <MemoryRouter initialEntries={[path]}><Routes><Route path="*" element={<Viewer />} /></Routes></MemoryRouter>,
  ).container.textContent;

  it('is the person themselves, and their links are left as they are', () => {
    expect(viewerAt('/teachers/t-1/rewards')).toBe('owner=true preview=false /a /b?from=rewards');
  });

  it('is nobody else — another staff member, or nobody signed in', () => {
    signedInAs('t-boss');
    expect(viewerAt('/teachers/t-1/rewards')).toBe('owner=false preview=false /a /b?from=rewards');
    localStorage.removeItem('user');
    expect(viewerAt('/teachers/t-1/rewards')).toBe('owner=false preview=false /a /b?from=rewards');
  });

  it('in the Settings preview (?preview=1) is not the owner even on their own points, and every link stays a preview — added after any query already there', () => {
    expect(viewerAt('/teachers/t-1/rewards?preview=1')).toBe('owner=false preview=true /a?preview=1 /b?from=rewards&preview=1');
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
      await screen.findByText('No rewards yet.');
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
  /** A row on Rewards: its name, the line under it and its status pill. */
  async function rowOf(label: string) {
    const link = await screen.findByRole('link', { name: new RegExp(label) });
    const name = within(link).getByText(label);
    return { link, name, line2: name.nextElementSibling as HTMLElement };
  }

  it('lists a cancelled reward greyed out, with the day it was cancelled and the points that came back, under a red “Cancelled” pill', async () => {
    api.mine = [cancelled(), redeemed({ id: 'm-2', label: 'Movie ticket', status: 'pending', redeemedDate: `${Y}-12-01` })];
    open('/teachers/t-1/rewards');
    const row = await rowOf('Coffee voucher');
    expect(row.name.style.color).toBe(rgb('#64748b'));
    expect(row.line2.textContent).toBe('5 Dec · 100 pts back');
    const pill = within(row.link).getByText('Cancelled');
    expect(pill.style.color).toBe(rgb('#b91c1c'));
    expect(pill.style.background).toBe(rgb('#fef2f2'));
    // A live one keeps its dark name and the day it was redeemed.
    const live = await rowOf('Movie ticket');
    expect(live.name.style.color).toBe(rgb('#0f172a'));
    expect(live.line2.textContent).toBe('1 Dec · 100 pts');
  });

  it('counts the day it was cancelled in Malaysia — 5:30 pm UTC on 4 December is 5 December — on the list and on its page', async () => {
    api.mine = [cancelled({ cancelledAt: `${Y}-12-04T17:30:00Z` })];
    const list = open('/teachers/t-1/rewards');
    expect((await rowOf('Coffee voucher')).line2.textContent).toBe('5 Dec · 100 pts back');
    list.unmount();
    open('/teachers/t-1/rewards/my/m-1');
    expect(await screen.findByText('Cancelled on 5 Dec.')).toBeTruthy();
  });

  it('uses the day it was redeemed on the list, and says only “Cancelled.” on its page, when no cancel time was kept', async () => {
    api.mine = [cancelled({ cancelledAt: null, redeemedDate: `${Y}-12-03` })];
    const list = open('/teachers/t-1/rewards');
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

  it('shows the points that came back in Activity as “Redemption cancelled”, +100 in the neutral colour — only points earned are green', async () => {
    api.tx = [
      { id: 'x3', teacherId: 't-1', kind: 'refunded', label: 'Coffee voucher', delta: 100, balanceAfter: 500, date: `${Y}-12-05`, createdAt: `${Y}-12-05T02:00:00Z` },
      { id: 'x2', teacherId: 't-1', kind: 'redeemed', label: 'Coffee voucher', delta: -100, balanceAfter: 400, date: `${Y}-12-01`, createdAt: `${Y}-12-01T02:00:00Z` },
      { id: 'x1', teacherId: 't-1', kind: 'earned', label: 'Great parent feedback', delta: 500, balanceAfter: 500, date: `${Y}-11-28`, createdAt: `${Y}-11-28T02:00:00Z` },
    ];
    open('/teachers/t-1/rewards');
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
