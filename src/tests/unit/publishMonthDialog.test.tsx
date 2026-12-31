import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { callsTo, fakeApi, type FakeRoute } from '../fixtures/fakeApi';

// Analysis → Profit Sharing → Publish a month's team pool (PublishMonthsPanel kind="pool" and its PublishMonthDialog;
// ADR 0069, 0090; pay-pools.md BR-POOL-34 to 41, 52, AC-POOL-26 to 32): Finance sees the suggestion, picks Hit or Missed
// and may change the team pool — with a reason whenever anything differs. Missed is RM 0, locked. Since the split
// (2026-12-31) the pop-up holds Target and Team pool only: the annual bonus is published on its own page. User, 2026-12-29:
// "there should show a suggested amount, but user can enter their own amount, and select target hit or miss to put into
// the pool". The panel and dialog run for real; only the server is faked, at the network, and the access read.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => true, hasView: (v: string) => v === 'ANALYSIS_PROFIT_PUBLISH', loading: false, failed: false }),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PublishMonthsPanel } = await import('../../pages/profitSharing/PublishMonthsPanel.js');

const YEAR = 2025;
const GET = `GET /api/profit-sharing/publications?year=${YEAR}`;
const PUBLISH = `/api/profit-sharing/publications/${YEAR}/3/publish`;
const AT = '2026-01-05T00:00:00Z';

/** A month as the server sends it for the team pool. April (3) by default: finished, RM 1,500.00, hit. */
const month = (over: Record<string, unknown> = {}) => ({
  monthIdx: 3, finished: true, livePool: 1500, liveBonus: 300, liveHit: true, suggestedIfHit: { pool: 1500, bonus: 300 }, published: null, ...over,
});
const MISSED_MONTH = { liveHit: false, livePool: 0, liveBonus: 0, suggestedIfHit: { pool: 1800, bonus: 360 } };
/** The year's months, with April (and any other given) as given; the rest finished and not published. */
const overview = (byMonth: Record<number, Record<string, unknown>> = {}, history: unknown[] = []) => ({
  year: YEAR, months: Array.from({ length: 12 }, (_, i) => month({ monthIdx: i, finished: i < 11, ...byMonth[i] })), history,
});

function show(routes: Record<string, FakeRoute>) {
  const calls = fakeApi(routes);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <PublishMonthsPanel kind="pool" year={YEAR} />
    </QueryClientProvider>,
  );
  return calls;
}
const rowOf = async (monthName: string) => (await screen.findByText(monthName, { selector: 'li > span' })).closest('li') as HTMLElement;
/** Opens April's pop-up from its row. */
async function openApril(routes: Record<string, FakeRoute>) {
  const calls = show(routes);
  fireEvent.click(within(await rowOf('April')).getByRole('button', { name: 'Publish' }));
  return calls;
}
const dialog = () => screen.getByRole('dialog', { name: `Publish team pool for April ${YEAR}` });
const target = (name: 'Hit target' | 'Missed target') => within(dialog()).getByRole('radio', { name });
const poolBox = () => within(dialog()).getByLabelText('Team pool') as HTMLInputElement;
const reasonBox = () => within(dialog()).queryByLabelText('Reason for the change') as HTMLTextAreaElement | null;
const publishButton = () => within(dialog()).getByRole('button', { name: /^Publish/ }) as HTMLButtonElement;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
/** The publish bodies sent, with a reason that was left out read as none. */
const published = (calls: ReturnType<typeof fakeApi>) => callsTo(calls, 'POST', PUBLISH).map(c => ({ reason: null, ...(c.body as object) }));
const ok: FakeRoute = () => ({ body: overview() });

beforeEach(() => { vi.unstubAllGlobals(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('Publishing a month — the dialog', () => {
  it('prefills a month that hit with its target and team pool, as the suggestion — no annual bonus, no reason — and publishes them with the suggestion it showed', async () => {
    const calls = await openApril({ [GET]: () => ({ body: overview() }), [`POST ${PUBLISH}`]: ok });
    expect(target('Hit target')).toHaveAttribute('aria-checked', 'true');
    expect(poolBox().value).toBe('1500.00');
    expect(within(dialog()).queryByLabelText('Annual-bonus contribution')).toBeNull();
    expect(within(dialog()).queryByLabelText('Annual bonus')).toBeNull();
    expect(within(dialog()).getByText('Suggested: Hit')).toBeInTheDocument();
    expect(within(dialog()).getByText('Suggested RM 1,500.00')).toBeInTheDocument();
    expect(within(dialog()).queryByText('Suggested RM 300.00')).toBeNull();
    expect(reasonBox()).toBeNull();
    expect(publishButton().disabled).toBe(false);
    fireEvent.click(publishButton());
    await waitFor(() => expect(published(calls)).toEqual([{ hit: true, pool: 1500, reason: null, seen: { hit: true, pool: 1500 } }]));
  });

  it('asks for a reason once the pool is changed — Publish off until one is given — and “Use RM …” puts the suggestion back', async () => {
    const calls = await openApril({ [GET]: () => ({ body: overview() }), [`POST ${PUBLISH}`]: ok });
    type(poolBox(), '1400');
    expect(reasonBox()).not.toBeNull();
    expect(publishButton().disabled).toBe(true);
    expect(within(dialog()).getAllByText('Give a reason for the change.').length).toBeGreaterThan(0);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Use RM 1,500.00' }));
    expect(poolBox().value).toBe('1500.00');
    expect(reasonBox()).toBeNull();
    type(poolBox(), '1400');
    type(reasonBox()!, '  Late invoice counted in April  ');
    expect(publishButton().disabled).toBe(false);
    fireEvent.click(publishButton());
    await waitFor(() => expect(published(calls)).toEqual([{ hit: true, pool: 1400, reason: 'Late invoice counted in April', seen: { hit: true, pool: 1500 } }]));
  });

  it('locks the team pool at RM 0.00 on Missed — a reason needed against a Hit suggestion — and brings the typed amount back on Hit', async () => {
    const calls = await openApril({ [GET]: () => ({ body: overview() }), [`POST ${PUBLISH}`]: ok });
    type(poolBox(), '1400');
    fireEvent.click(target('Missed target'));
    expect(poolBox().value).toBe('0.00');
    expect(poolBox()).toHaveAttribute('readonly');
    expect(reasonBox()).not.toBeNull();
    expect(within(dialog()).getByRole('button', { name: 'Use Hit' })).toBeInTheDocument();
    fireEvent.click(target('Hit target'));
    expect(poolBox().value).toBe('1400');
    expect(poolBox()).not.toHaveAttribute('readonly');
    fireEvent.click(target('Missed target'));
    type(reasonBox()!, 'Owner decided to hold it');
    fireEvent.click(publishButton());
    await waitFor(() => expect(published(calls)).toEqual([{ hit: false, pool: 0, reason: 'Owner decided to hold it', seen: { hit: true, pool: 1500 } }]));
  });

  it('opens a missed month on Missed at RM 0.00 with no reason, and on Hit prefills the amounts Hit would put in — which then need a reason', async () => {
    await openApril({ [GET]: () => ({ body: overview({ 3: MISSED_MONTH }) }) });
    expect(target('Missed target')).toHaveAttribute('aria-checked', 'true');
    expect(poolBox().value).toBe('0.00');
    expect(reasonBox()).toBeNull();
    expect(publishButton().disabled).toBe(false);
    fireEvent.click(target('Hit target'));
    expect(poolBox().value).toBe('1800.00');
    expect(reasonBox()).not.toBeNull();
    expect(publishButton().disabled).toBe(true);
  });

  it('keeps an amount over RM 1,000,000.00 as typed, says so, and keeps Publish off', async () => {
    await openApril({ [GET]: () => ({ body: overview() }) });
    type(poolBox(), '1000000.01');
    type(reasonBox()!, 'Typo check');
    expect(poolBox().value).toBe('1000000.01');
    expect(poolBox()).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog()).getAllByText('Up to RM 1,000,000.00.').length).toBeGreaterThan(0);
    expect(publishButton().disabled).toBe(true);
    type(poolBox(), '1000000');
    expect(publishButton().disabled).toBe(false);
  });

  it('starts again from the new suggestion when the figures moved meanwhile (SUGGESTION_CHANGED) — saying so, and keeping the reason typed', async () => {
    const calls = await openApril({
      // The second read is after the refusal: April's figures have moved to RM 1,600.00.
      [GET]: (_body, n) => ({ body: n === 1 ? overview() : overview({ 3: { livePool: 1600, liveBonus: 320, suggestedIfHit: { pool: 1600, bonus: 320 } } }) }),
      [`POST ${PUBLISH}`]: (_body, n) => n === 1
        ? { status: 409, body: { code: 'SUGGESTION_CHANGED', message: 'The figures changed while you were publishing. Check the new suggestion.' } }
        : { body: overview() },
    });
    type(poolBox(), '1400');
    type(reasonBox()!, 'Late invoice');
    fireEvent.click(publishButton());
    expect(await within(dialog()).findByText('The figures changed while you were publishing. Check the new suggestion.')).toBeInTheDocument();
    expect(poolBox().value).toBe('1600.00');
    expect(within(dialog()).getByText('Suggested RM 1,600.00')).toBeInTheDocument();
    // Changing it again: the reason typed before is still there, and the next publish is against the new suggestion.
    type(poolBox(), '1400');
    expect(reasonBox()!.value).toBe('Late invoice');
    fireEvent.click(publishButton());
    await waitFor(() => expect(published(calls)[1]).toEqual({ hit: true, pool: 1400, reason: 'Late invoice', seen: { hit: true, pool: 1600 } }));
  });
});

describe('Publishing a month — the rows, take back and history', () => {
  const poolPublished = (over: Record<string, unknown> = {}) => ({
    poolAmount: 1500, annualBonusAmount: null, hit: true, publishedAt: AT, byName: 'Fiona', reason: null, suggested: { hit: true, pool: 1500 }, overridden: false, ...over,
  });

  it('says “Changed from the suggestion: “…”” under a month published differently, and nothing under one published as suggested', async () => {
    show({ [GET]: () => ({ body: overview({
      3: { published: poolPublished({ poolAmount: 1400, reason: 'Late invoice counted in April', overridden: true }) },
      4: { published: poolPublished() },
    }) }) });
    expect(await screen.findByText('Changed from the suggestion: “Late invoice counted in April”')).toBeInTheDocument();
    expect(screen.getAllByText(/Changed from the suggestion/)).toHaveLength(1);
    expect(screen.getByTitle('Late invoice counted in April')).toBeInTheDocument();
  });

  it('shows each month’s team pool only — “Published · RM 1,500.00 pool”, “RM 1,500.00 pool” to publish, and what it would be now — never an annual bonus (BR-POOL-52)', async () => {
    show({ [GET]: () => ({ body: overview({
      4: { published: poolPublished() },
      5: { livePool: 1600, published: poolPublished() },
    }) }) });
    expect(within(await rowOf('May')).getByText('Published · RM 1,500.00 pool')).toBeInTheDocument();
    expect(within(await rowOf('June')).getByText(/The figures have changed since — it would be RM 1,600\.00 pool now\./)).toBeInTheDocument();
    expect(within(await rowOf('April')).getByText('RM 1,500.00 pool')).toBeInTheDocument();
    const months = screen.getByRole('heading', { name: `Published to staff · ${YEAR}` }).closest('section')!.querySelector('ol')!;
    expect(months.textContent).not.toMatch(/bonus/i);
  });

  it('takes a month’s team pool back only with a reason — “Take back May 2025 team pool?” — saying staff stop seeing the team pool, not the annual bonus', async () => {
    const calls = show({
      [GET]: () => ({ body: overview({ 4: { published: poolPublished() } }) }),
      [`POST /api/profit-sharing/publications/${YEAR}/4/unpublish`]: ok,
    });
    fireEvent.click(within(await rowOf('May')).getByRole('button', { name: 'Take back' }));
    const confirm = screen.getByRole('alertdialog', { name: `Take back May ${YEAR} team pool?` });
    expect(within(confirm).getByText('Staff stop seeing this month’s team pool until it’s published again.')).toBeInTheDocument();
    const takeBack = within(confirm).getByRole('button', { name: 'Take back' }) as HTMLButtonElement;
    expect(takeBack.disabled).toBe(true);
    type(within(confirm).getByLabelText('Reason'), 'Pool figure to check');
    fireEvent.click(takeBack);
    await waitFor(() => expect(callsTo(calls, 'POST', `/api/profit-sharing/publications/${YEAR}/4/unpublish`).map(c => c.body)).toEqual([{ reason: 'Pool figure to check' }]));
  });

  it('keeps “· RM y bonus” on history rows from before the split, and shows the team pool only on rows after it', async () => {
    show({ [GET]: () => ({ body: overview({}, [
      { month: 8, action: 'PUBLISHED', poolAmount: 1500, annualBonusAmount: null, hit: true, reason: null, byName: 'Fiona', at: '2026-01-05T02:00:00Z', suggested: { hit: true, pool: 1500 }, overridden: false },
      { month: 4, action: 'PUBLISHED', poolAmount: 2424, annualBonusAmount: 1212, hit: true, reason: null, byName: 'Fiona', at: '2025-12-23T02:00:00Z', suggested: { hit: true, pool: 2424, bonus: 1212 }, overridden: false },
    ]) }) });
    fireEvent.click(await screen.findByText('History'));
    const items = screen.getByText('History').closest('details')!.querySelectorAll('li');
    expect([...items].map(li => li.textContent)).toEqual([
      'September — published RM 1,500.00 pool · target hit · Fiona, 5 Jan 2026',
      'May — published RM 2,424.00 pool · RM 1,212.00 bonus · target hit · Fiona, 23 Dec 2025',
    ]);
  });
});
