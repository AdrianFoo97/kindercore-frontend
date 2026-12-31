import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { callsTo, fakeApi } from '../fixtures/fakeApi';

// Analysis → Annual Bonus → "Published to staff" (ADR 0090; pay-pools.md BR-POOL-42 to 50, AC-POOL-33 to 39; the
// designer's spec, 2026-12-31): the annual bonus is published month by month on its own — its own list, pop-up, take back
// and history, through the shared PublishMonthsPanel with kind="bonus". User, 2026-12-31: "this should be seperated,
// publishing profit sharing and publishing annual bonus". The panel and page run for real; only the server is faked, at
// the network, and who holds which function.

const perm = vi.hoisted(() => ({ views: new Set<string>() }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => true, hasView: (v: string) => perm.views.has(v), loading: false, failed: false }),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PublishMonthsPanel } = await import('../../pages/profitSharing/PublishMonthsPanel.js');
const { default: AnnualBonusPage } = await import('../../pages/AnnualBonusPage.js');

const YEAR = 2025;
const BONUS_GET = `GET /api/annual-bonus/publications?year=${YEAR}`;
const POOL_GET = `GET /api/profit-sharing/publications?year=${YEAR}`;
const AT = '2025-06-03T02:00:00Z';

/** A month as the server sends it for the annual bonus (ADR 0090): its contribution now, and what's published. */
const bonusMonth = (monthIdx: number, over: Record<string, unknown> = {}) => ({
  monthIdx, finished: monthIdx < 11, liveAmount: 0, liveHit: false, suggestedIfHit: { amount: 0 }, published: null, ...over,
});
const published = (over: Record<string, unknown>) => ({
  amount: 920, hit: true, publishedAt: AT, byName: 'Aisyah', reason: null, suggested: { hit: true, amount: 920 }, overridden: false, ...over,
});
/** 2025's bonus: April ready (RM 920.00, hit), May published as suggested, June published missed (now RM 950.00, hit), December not finished. */
const bonusOverview = () => {
  const months = Array.from({ length: 12 }, (_, i) => bonusMonth(i));
  months[3] = bonusMonth(3, { liveAmount: 920, liveHit: true, suggestedIfHit: { amount: 920 } });
  months[4] = bonusMonth(4, { liveAmount: 920, liveHit: true, suggestedIfHit: { amount: 920 }, published: published({}) });
  months[5] = bonusMonth(5, {
    liveAmount: 950, liveHit: true, suggestedIfHit: { amount: 950 },
    published: published({ amount: 0, hit: false, suggested: { hit: false, amount: 0 } }),
  });
  return {
    year: YEAR, months, history: [
      { month: 4, action: 'PUBLISHED', amount: 920, hit: true, reason: 'Two teachers left mid-month.', byName: 'Aisyah', at: AT, suggested: { hit: true, amount: 950 }, overridden: true, copied: false },
      { month: 4, action: 'UNPUBLISHED', amount: null, hit: null, reason: 'Operating costs were entered twice', byName: 'Aisyah', at: '2025-06-02T02:00:00Z', suggested: null, overridden: false, copied: false },
    ],
  };
};
/** The team pool's months, after the split: no annual bonus published with them. */
const poolOverview = () => ({
  year: YEAR,
  months: Array.from({ length: 12 }, (_, i) => ({
    monthIdx: i, finished: i < 11, livePool: 1500, liveBonus: 300, liveHit: true, suggestedIfHit: { pool: 1500, bonus: 300 },
    published: i === 4 ? { poolAmount: 1500, annualBonusAmount: null, hit: true, publishedAt: AT, byName: 'Aisyah', reason: null, suggested: { hit: true, pool: 1500 }, overridden: false } : null,
  })),
  history: [],
});

let qc: QueryClient;
function show(ui: React.ReactElement) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  // What staff screens and the notice board have cached: a bonus publish must make them fetch again.
  qc.setQueryData(['teacher-pay-pools', 't-tina', YEAR, 0], { cached: true });
  qc.setQueryData(['staff-notices'], { cached: true });
  return render(<MemoryRouter><QueryClientProvider client={qc}>{ui}</QueryClientProvider></MemoryRouter>);
}
const staleNow = (key: unknown[]) => qc.getQueryCache().findAll({ queryKey: key }).every(q => q.state.isInvalidated);
const rowOf = async (monthName: string) => (await screen.findByText(monthName, { selector: 'li > span' })).closest('li') as HTMLElement;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
/** The body sent, with a reason that was left out read as none. */
const sent = (body: unknown) => ({ reason: null, ...(body as object) });

beforeEach(() => { perm.views = new Set(['ANALYSIS_BONUS_PUBLISH']); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('Annual bonus — the months on Analysis → Annual Bonus (BR-POOL-43; AC-POOL-33)', () => {
  it('lists each month’s annual bonus from its own publications — “Published · RM 920.00 bonus”, a missed one “· target missed”, “Not published” with Publish, “Month not finished” with none — never the team pool', async () => {
    const calls = fakeApi({ [BONUS_GET]: () => ({ body: bonusOverview() }) });
    show(<PublishMonthsPanel kind="bonus" year={YEAR} />);
    expect(await screen.findByRole('heading', { name: `Published to staff · ${YEAR}` })).toBeInTheDocument();
    expect(callsTo(calls, 'GET', `/api/annual-bonus/publications?year=${YEAR}`)).toHaveLength(1);
    expect(callsTo(calls, 'GET', `/api/profit-sharing/publications?year=${YEAR}`)).toHaveLength(0);

    const may = await rowOf('May');
    expect(within(may).getByText('Published · RM 920.00 bonus')).toBeInTheDocument();
    expect(within(may).getByRole('button', { name: 'Take back' })).toBeInTheDocument();
    const june = await rowOf('June');
    expect(within(june).getByText('Published · RM 0.00 bonus · target missed')).toBeInTheDocument();
    // The figures moved since June was published: what it would be now.
    expect(within(june).getByText(/The figures have changed since — it would be RM 950\.00 bonus now\./)).toBeInTheDocument();
    const april = await rowOf('April');
    expect(within(april).getByText('Not published')).toBeInTheDocument();
    expect(within(april).getByText('RM 920.00 bonus')).toBeInTheDocument();
    expect(within(april).getByRole('button', { name: 'Publish' })).toBeInTheDocument();
    const december = await rowOf('December');
    expect(within(december).getByText('Month not finished')).toBeInTheDocument();
    expect(within(december).queryByRole('button')).toBeNull();
    expect(screen.getByRole('heading', { name: `Published to staff · ${YEAR}` }).closest('section')!.textContent).not.toMatch(/pool/i);
  });

  it('shows Publish and Take back only to holders of “Publish the annual bonus” — someone who only publishes profit sharing sees the months, no buttons, and the reverse on Profit Sharing (AC-POOL-37)', async () => {
    perm.views = new Set(['ANALYSIS_PROFIT_PUBLISH']);
    fakeApi({ [BONUS_GET]: () => ({ body: bonusOverview() }), [POOL_GET]: () => ({ body: poolOverview() }) });
    const { unmount } = show(<PublishMonthsPanel kind="bonus" year={YEAR} />);
    expect(within(await rowOf('May')).getByText('Published · RM 920.00 bonus')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Take back' })).toBeNull();
    unmount();

    perm.views = new Set(['ANALYSIS_BONUS_PUBLISH']);
    show(<PublishMonthsPanel kind="pool" year={YEAR} />);
    expect(within(await rowOf('May')).getByText(/^Published · RM 1,500\.00 pool/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Take back' })).toBeNull();
  });

  it('keeps the history of the bonus’s publishes and take-backs, newest first — what was published, what was suggested, the reason, who and when', async () => {
    fakeApi({ [BONUS_GET]: () => ({ body: bonusOverview() }) });
    show(<PublishMonthsPanel kind="bonus" year={YEAR} />);
    fireEvent.click(await screen.findByText('History'));
    const items = screen.getByText('History').closest('details')!.querySelectorAll('li');
    expect([...items].map(li => li.textContent)).toEqual([
      'May — published RM 920.00 bonus · target hit · suggested RM 950.00 bonus: “Two teachers left mid-month.” · Aisyah, 3 Jun 2025',
      'May — taken back: “Operating costs were entered twice” · Aisyah, 2 Jun 2025',
    ]);
  });
});

describe('Annual bonus — publishing a month (BR-POOL-45, 46, 48; AC-POOL-33, 35, 36)', () => {
  it('publishes April from “Publish annual bonus for April 2025” — Target and Annual bonus only, as suggested, no reason — then refreshes staff’s Pay and the notice board', async () => {
    const calls = fakeApi({
      [BONUS_GET]: () => ({ body: bonusOverview() }),
      [`POST /api/annual-bonus/publications/${YEAR}/3/publish`]: () => ({ body: bonusOverview() }),
    });
    show(<PublishMonthsPanel kind="bonus" year={YEAR} />);
    fireEvent.click(within(await rowOf('April')).getByRole('button', { name: 'Publish' }));
    const dialog = screen.getByRole('dialog', { name: `Publish annual bonus for April ${YEAR}` });
    expect(within(dialog).getByRole('radio', { name: 'Hit target' })).toHaveAttribute('aria-checked', 'true');
    expect((within(dialog).getByLabelText('Annual bonus') as HTMLInputElement).value).toBe('920.00');
    expect(within(dialog).queryByLabelText('Team pool')).toBeNull();
    expect(within(dialog).getByText('Suggested: Hit')).toBeInTheDocument();
    expect(within(dialog).getByText('Suggested RM 920.00')).toBeInTheDocument();
    expect(within(dialog).getByText('Staff see it on Pay and get a notification.')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Reason for the change')).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: /^Publish/ }));
    await waitFor(() => expect(callsTo(calls, 'POST', `/api/annual-bonus/publications/${YEAR}/3/publish`)).toHaveLength(1));
    const [{ body }] = callsTo(calls, 'POST', `/api/annual-bonus/publications/${YEAR}/3/publish`);
    expect(sent(body)).toEqual({ hit: true, amount: 920, reason: null, seen: { hit: true, amount: 920 } });
    expect(callsTo(calls, 'POST', `/api/profit-sharing/publications/${YEAR}/3/publish`)).toHaveLength(0);
    await waitFor(() => expect(staleNow(['teacher-pay-pools'])).toBe(true));
    expect(staleNow(['staff-notices'])).toBe(true);
  });

  it('asks for a reason once the amount differs from the suggestion, locks it at RM 0.00 on Missed, and brings the typed amount back on Hit', async () => {
    const calls = fakeApi({
      [BONUS_GET]: () => ({ body: bonusOverview() }),
      [`POST /api/annual-bonus/publications/${YEAR}/3/publish`]: () => ({ body: bonusOverview() }),
    });
    show(<PublishMonthsPanel kind="bonus" year={YEAR} />);
    fireEvent.click(within(await rowOf('April')).getByRole('button', { name: 'Publish' }));
    const dialog = screen.getByRole('dialog', { name: `Publish annual bonus for April ${YEAR}` });
    const amount = within(dialog).getByLabelText('Annual bonus') as HTMLInputElement;
    const publishButton = () => within(dialog).getByRole('button', { name: /^Publish/ }) as HTMLButtonElement;
    type(amount, '800');
    expect(within(dialog).getByLabelText('Reason for the change')).toBeInTheDocument();
    expect(publishButton().disabled).toBe(true);
    expect(within(dialog).getByRole('button', { name: 'Use RM 920.00' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Missed target' }));
    expect(amount.value).toBe('0.00');
    expect(amount).toHaveAttribute('readonly');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Hit target' }));
    expect(amount.value).toBe('800');

    type(within(dialog).getByLabelText('Reason for the change'), '  Owner agreed a smaller bonus  ');
    expect(publishButton().disabled).toBe(false);
    fireEvent.click(publishButton());
    await waitFor(() => expect(callsTo(calls, 'POST', `/api/annual-bonus/publications/${YEAR}/3/publish`)).toHaveLength(1));
    expect(sent(callsTo(calls, 'POST', `/api/annual-bonus/publications/${YEAR}/3/publish`)[0].body)).toEqual({
      hit: true, amount: 800, reason: 'Owner agreed a smaller bonus', seen: { hit: true, amount: 920 },
    });
  });
});

describe('Annual bonus — taking a month back (BR-POOL-49; AC-POOL-39)', () => {
  it('takes May’s bonus back only with a reason — “Take back May 2025 annual bonus?” — and refreshes staff’s Pay and the notice board', async () => {
    const calls = fakeApi({
      [BONUS_GET]: () => ({ body: bonusOverview() }),
      [`POST /api/annual-bonus/publications/${YEAR}/4/unpublish`]: () => ({ body: bonusOverview() }),
    });
    show(<PublishMonthsPanel kind="bonus" year={YEAR} />);
    fireEvent.click(within(await rowOf('May')).getByRole('button', { name: 'Take back' }));
    const confirm = screen.getByRole('alertdialog', { name: `Take back May ${YEAR} annual bonus?` });
    expect(within(confirm).getByText('Staff stop seeing this month’s annual bonus until it’s published again.')).toBeInTheDocument();
    const takeBack = within(confirm).getByRole('button', { name: 'Take back' }) as HTMLButtonElement;
    expect(takeBack.disabled).toBe(true);
    type(within(confirm).getByLabelText('Reason'), 'Bonus figure to check');
    expect(takeBack.disabled).toBe(false);
    fireEvent.click(takeBack);
    await waitFor(() => expect(callsTo(calls, 'POST', `/api/annual-bonus/publications/${YEAR}/4/unpublish`)).toHaveLength(1));
    expect(callsTo(calls, 'POST', `/api/annual-bonus/publications/${YEAR}/4/unpublish`)[0].body).toEqual({ reason: 'Bonus figure to check' });
    expect(callsTo(calls, 'POST', `/api/profit-sharing/publications/${YEAR}/4/unpublish`)).toHaveLength(0);
    await waitFor(() => expect(staleNow(['teacher-pay-pools'])).toBe(true));
    expect(staleNow(['staff-notices'])).toBe(true);
  });
});

describe('Analysis → Annual Bonus — the page', () => {
  it('shows “Published to staff · ⟨this year⟩” on the Annual Bonus page, read from the bonus’s own publications', async () => {
    const thisYear = new Date().getFullYear();
    const calls = fakeApi({ [`GET /api/annual-bonus/publications?year=${thisYear}`]: () => ({ body: { ...bonusOverview(), year: thisYear } }) });
    show(<AnnualBonusPage />);
    expect(await screen.findByRole('heading', { name: `Published to staff · ${thisYear}` })).toBeInTheDocument();
    expect(callsTo(calls, 'GET', `/api/annual-bonus/publications?year=${thisYear}`)).toHaveLength(1);
    expect(callsTo(calls, 'GET', `/api/profit-sharing/publications?year=${thisYear}`)).toHaveLength(0);
  });
});
