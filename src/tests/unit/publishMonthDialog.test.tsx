import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PublicationMonth, PublicationOverview } from '../../api/profitSharePublish.js';

// Analysis → Profit Sharing → Publish a month (PublishMonthDialog, PublishMonthsPanel; ADR 0069; pay-pools.md BR-POOL-34 to
// 41, AC-POOL-26 to 31): Finance sees the suggestion, picks Hit or Missed and may change the amounts — with a reason
// whenever anything differs. Missed is RM 0 in both, locked. User, 2026-12-29: "there should show a suggested amount, but
// user can enter their own amount, and select target hit or miss to put into the pool". The dialog and panel run for real;
// only the server's answers (and the access read) are faked.

const api = vi.hoisted(() => ({ publish: vi.fn(), overview: null as unknown }));
vi.mock('../../api/profitSharePublish.js', async orig => ({
  ...(await orig<typeof import('../../api/profitSharePublish.js')>()),
  publishMonth: api.publish,
  fetchPublications: async () => api.overview,
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => true, hasView: (v: string) => v === 'ANALYSIS_PROFIT_PUBLISH', loading: false, failed: false }),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PublishMonthDialog } = await import('../../pages/profitSharing/PublishMonthDialog.js');
const { default: PublishMonthsPanel } = await import('../../pages/profitSharing/PublishMonthsPanel.js');
const { ApiError } = await import('../../api/client.js');

const YEAR = 2025;
const month = (over: Partial<PublicationMonth> = {}): PublicationMonth => ({
  monthIdx: 3, finished: true, livePool: 1500, liveBonus: 300, liveHit: true, suggestedIfHit: { pool: 1500, bonus: 300 }, published: null, ...over,
});
const MISSED_MONTH = month({ liveHit: false, livePool: 0, liveBonus: 0, suggestedIfHit: { pool: 1800, bonus: 360 } });

const wrap = (ui: React.ReactElement) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>{ui}</QueryClientProvider>,
);
const refetch = vi.fn();
function open(m: PublicationMonth) {
  return wrap(<PublishMonthDialog year={YEAR} month={m} onRefetch={refetch} onPublished={() => {}} onClose={() => {}} />);
}
const dialog = () => screen.getByRole('dialog', { name: /^Publish April 2025$/ });
const target = (name: 'Hit target' | 'Missed target') => within(dialog()).getByRole('radio', { name });
const poolBox = () => screen.getByLabelText('Team pool') as HTMLInputElement;
const bonusBox = () => screen.getByLabelText('Annual-bonus contribution') as HTMLInputElement;
const reasonBox = () => screen.queryByLabelText('Reason for the change') as HTMLTextAreaElement | null;
const publishButton = () => within(dialog()).getByRole('button', { name: /^Publish/ }) as HTMLButtonElement;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

beforeEach(() => {
  api.publish.mockReset();
  api.publish.mockResolvedValue({ year: YEAR, months: [], history: [] } satisfies PublicationOverview);
  refetch.mockReset();
});

describe('Publishing a month — the dialog', () => {
  it('prefills a month that hit with its target and amounts, as the suggestion — no reason — and publishes them with the suggestion it showed', async () => {
    open(month());
    expect(target('Hit target')).toHaveAttribute('aria-checked', 'true');
    expect([poolBox().value, bonusBox().value]).toEqual(['1500.00', '300.00']);
    expect(within(dialog()).getByText('Suggested: Hit')).toBeInTheDocument();
    expect(within(dialog()).getByText('Suggested RM 1,500.00')).toBeInTheDocument();
    expect(within(dialog()).getByText('Suggested RM 300.00')).toBeInTheDocument();
    expect(reasonBox()).toBeNull();
    expect(publishButton().disabled).toBe(false);
    fireEvent.click(publishButton());
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith(YEAR, 3, { hit: true, pool: 1500, bonus: 300, reason: null, seen: { hit: true, pool: 1500, bonus: 300 } }));
  });

  it('asks for a reason once the pool is changed — Publish off until one is given — and “Use RM …” puts the suggestion back', async () => {
    open(month());
    type(poolBox(), '1400');
    expect(reasonBox()).not.toBeNull();
    expect(publishButton().disabled).toBe(true);
    expect(within(dialog()).getAllByText('Give a reason for the change.').length).toBeGreaterThan(0);
    type(reasonBox()!, '  Late invoice counted in April  ');
    expect(publishButton().disabled).toBe(false);
    fireEvent.click(publishButton());
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith(YEAR, 3, {
      hit: true, pool: 1400, bonus: 300, reason: 'Late invoice counted in April', seen: { hit: true, pool: 1500, bonus: 300 },
    }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Use RM 1,500.00' }));
    expect(poolBox().value).toBe('1500.00');
    expect(reasonBox()).toBeNull();
  });

  it('locks both amounts at RM 0.00 on Missed — a reason needed against a Hit suggestion — and brings the typed amounts back on Hit', async () => {
    open(month());
    type(poolBox(), '1400');
    fireEvent.click(target('Missed target'));
    expect([poolBox().value, bonusBox().value]).toEqual(['0.00', '0.00']);
    expect(poolBox()).toHaveAttribute('readonly');
    expect(bonusBox()).toHaveAttribute('readonly');
    expect(reasonBox()).not.toBeNull();
    expect(within(dialog()).getByRole('button', { name: 'Use Hit' })).toBeInTheDocument();
    type(reasonBox()!, 'Owner decided to hold it');
    fireEvent.click(publishButton());
    await waitFor(() => expect(api.publish).toHaveBeenLastCalledWith(YEAR, 3, expect.objectContaining({ hit: false, pool: 0, bonus: 0, reason: 'Owner decided to hold it' })));
    fireEvent.click(target('Hit target'));
    expect([poolBox().value, bonusBox().value]).toEqual(['1400', '300.00']);
    expect(poolBox()).not.toHaveAttribute('readonly');
  });

  it('opens a missed month on Missed at RM 0.00 with no reason, and on Hit prefills the amounts Hit would put in — which then need a reason', async () => {
    open(MISSED_MONTH);
    expect(target('Missed target')).toHaveAttribute('aria-checked', 'true');
    expect([poolBox().value, bonusBox().value]).toEqual(['0.00', '0.00']);
    expect(reasonBox()).toBeNull();
    expect(publishButton().disabled).toBe(false);
    fireEvent.click(target('Hit target'));
    expect([poolBox().value, bonusBox().value]).toEqual(['1800.00', '360.00']);
    expect(reasonBox()).not.toBeNull();
    expect(publishButton().disabled).toBe(true);
  });

  it('keeps an amount over RM 1,000,000.00 as typed, says so, and keeps Publish off', async () => {
    open(month());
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
    api.publish.mockRejectedValueOnce(new ApiError('The figures changed while you were publishing. Check the new suggestion.', 409, 'SUGGESTION_CHANGED'));
    refetch.mockResolvedValue(month({ livePool: 1600, liveBonus: 320, suggestedIfHit: { pool: 1600, bonus: 320 } }));
    open(month());
    type(poolBox(), '1400');
    type(reasonBox()!, 'Late invoice');
    fireEvent.click(publishButton());
    expect(await within(dialog()).findByText('The figures changed while you were publishing. Check the new suggestion.')).toBeInTheDocument();
    expect([poolBox().value, bonusBox().value]).toEqual(['1600.00', '320.00']);
    expect(within(dialog()).getByText('Suggested RM 1,600.00')).toBeInTheDocument();
    // Changing it again: the reason typed before is still there, and the next publish is against the new suggestion.
    type(poolBox(), '1400');
    expect(reasonBox()!.value).toBe('Late invoice');
    fireEvent.click(publishButton());
    await waitFor(() => expect(api.publish).toHaveBeenLastCalledWith(YEAR, 3, {
      hit: true, pool: 1400, bonus: 320, reason: 'Late invoice', seen: { hit: true, pool: 1600, bonus: 320 },
    }));
  });
});

describe('Publishing a month — the published row', () => {
  it('says “Changed from the suggestion: “…”” under a month published differently, and nothing under one published as suggested', async () => {
    const at = '2026-01-05T00:00:00Z';
    const months = Array.from({ length: 12 }, (_, i) => month({ monthIdx: i, finished: i < 6 }));
    months[3] = month({ published: {
      poolAmount: 1400, annualBonusAmount: 300, hit: true, publishedAt: at, byName: 'Fiona', reason: 'Late invoice counted in April',
      suggested: { hit: true, pool: 1500, bonus: 300 }, overridden: true,
    } });
    months[4] = month({ monthIdx: 4, published: {
      poolAmount: 1500, annualBonusAmount: 300, hit: true, publishedAt: at, byName: 'Fiona', reason: null,
      suggested: { hit: true, pool: 1500, bonus: 300 }, overridden: false,
    } });
    api.overview = { year: YEAR, months, history: [] };
    wrap(<PublishMonthsPanel year={YEAR} />);
    expect(await screen.findByText('Changed from the suggestion: “Late invoice counted in April”')).toBeInTheDocument();
    expect(screen.getAllByText(/Changed from the suggestion/)).toHaveLength(1);
    expect(screen.getByTitle('Late invoice counted in April')).toBeInTheDocument();
  });
});
