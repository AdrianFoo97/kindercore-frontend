import { apiFetch } from './client.js';

// Publishing a month for staff, one kind at a time (ADR 0069, 0090): the team pool (Analysis → Profit Sharing, this file's
// routes) and the annual bonus (Analysis → Annual Bonus, annualBonusPublish.ts). Both pages work on one shape,
// `PublishMonth` — the annual bonus's month as its server sends it; the team pool's is mapped into it by `poolMonth()`.

/** A month's outcome — a suggestion, or what Finance chose: hit or missed, and the amount it puts in (RM). */
export interface PublishFigures { hit: boolean; amount: number }

/** One month of one kind: its amount now, whether it can be published, and what (if anything) staff have been shown. */
export interface PublishMonth {
  monthIdx: number;
  /** The month has ended — its figures are actuals, so it can be published. */
  finished: boolean;
  liveHit: boolean;
  /** The month's amount now (RM). */
  liveAmount: number;
  /** What the server suggests if Finance picks "Hit target" (a missed month's own suggestion is RM 0). */
  suggestedIfHit: { amount: number };
  published: {
    amount: number; hit: boolean; publishedAt: string; byName: string;
    /** Why it differs from the suggestion — null when it doesn't. */
    reason: string | null;
    /** The suggestion when it was published (ADR 0069). */
    suggested: PublishFigures;
    /** The published target or amount differs from that suggestion. */
    overridden: boolean;
  } | null;
}

/** A publish or take-back, newest first. */
export interface PublishHistoryRow {
  month: number;
  action: 'PUBLISHED' | 'UNPUBLISHED';
  amount: number | null;
  /** Null on a take-back, and on publishes from before targets could be chosen. */
  hit: boolean | null;
  /** Publish: why it differs from the suggestion. Take back: why it was taken back. */
  reason: string | null;
  byName: string;
  at: string;
  /** The suggestion at publishing — null on a take-back. */
  suggested: PublishFigures | null;
  overridden: boolean;
  /** A team pool published before the split published the bonus with it (ADR 0090): what it published, and suggested. */
  jointBonus?: { amount: number; suggested: number } | null;
}

export interface PublishOverview { year: number; months: PublishMonth[]; history: PublishHistoryRow[] }

/** What a publish sends: the chosen figures, why they differ from the suggestion (if they do), and the suggestion shown. */
export interface PublishChoice extends PublishFigures { reason: string | null; seen: PublishFigures }

/** The server refuses a publish whose `seen` suggestion is no longer its own (the figures moved meanwhile). */
export const SUGGESTION_CHANGED = 'SUGGESTION_CHANGED';

// ── The team pool, as Analysis → Profit Sharing's routes send it ──

/** A month's team pool as the server sends it. */
export interface PublicationMonth {
  monthIdx: number;
  finished: boolean;
  /** The month's team pool now (RM). */
  livePool: number;
  liveHit: boolean;
  suggestedIfHit: { pool: number };
  published: {
    poolAmount: number; hit: boolean; publishedAt: string; byName: string; reason: string | null;
    suggested: { hit: boolean; pool: number }; overridden: boolean;
  } | null;
}

interface PoolHistoryRow {
  month: number; action: 'PUBLISHED' | 'UNPUBLISHED'; poolAmount: number | null;
  /** Set only on a row from before the split (ADR 0090). */
  annualBonusAmount: number | null;
  hit: boolean | null; reason: string | null; byName: string; at: string;
  /** `bonus` only on a row from before the split. */
  suggested: { hit: boolean; pool: number; bonus?: number } | null;
  overridden: boolean;
}

interface PoolOverview { year: number; months: PublicationMonth[]; history: PoolHistoryRow[] }

/** A team-pool month as one month of the pool alone — never its annual bonus, published on its own since ADR 0090. */
export function poolMonth(m: PublicationMonth): PublishMonth {
  const p = m.published;
  return {
    monthIdx: m.monthIdx, finished: m.finished, liveHit: m.liveHit, liveAmount: m.livePool, suggestedIfHit: { amount: m.suggestedIfHit.pool },
    published: p ? {
      amount: p.poolAmount, hit: p.hit, publishedAt: p.publishedAt, byName: p.byName, reason: p.reason,
      suggested: { hit: p.suggested.hit, amount: p.suggested.pool }, overridden: p.overridden,
    } : null,
  };
}

function poolHistoryRow(h: PoolHistoryRow): PublishHistoryRow {
  return {
    month: h.month, action: h.action, amount: h.poolAmount, hit: h.hit, reason: h.reason, byName: h.byName, at: h.at,
    suggested: h.suggested && { hit: h.suggested.hit, amount: h.suggested.pool }, overridden: h.overridden,
    jointBonus: h.annualBonusAmount === null ? null : { amount: h.annualBonusAmount, suggested: h.suggested?.bonus ?? h.annualBonusAmount },
  };
}

const poolOverview = (o: PoolOverview): PublishOverview => ({ year: o.year, months: o.months.map(poolMonth), history: o.history.map(poolHistoryRow) });

/** Who may publish the team pool — the Finance Manager's access function. */
export const PROFIT_PUBLISH_FUNCTION = 'ANALYSIS_PROFIT_PUBLISH';

export const publicationsKey = (year: number) => ['profit-share-publications', year];

export async function fetchPublications(year: number): Promise<PublishOverview> {
  return poolOverview(await apiFetch<PoolOverview>(`/api/profit-sharing/publications?year=${year}`));
}

/** Publishes the chosen target and team pool, with the suggestion the dialog showed as `seen` (ADR 0069). */
export async function publishMonth(year: number, monthIdx: number, c: PublishChoice): Promise<PublishOverview> {
  const body = { hit: c.hit, pool: c.amount, reason: c.reason, seen: { hit: c.seen.hit, pool: c.seen.amount } };
  return poolOverview(await apiFetch<PoolOverview>(`/api/profit-sharing/publications/${year}/${monthIdx}/publish`, { method: 'POST', body: JSON.stringify(body) }));
}

export async function unpublishMonth(year: number, monthIdx: number, reason: string): Promise<PublishOverview> {
  return poolOverview(await apiFetch<PoolOverview>(`/api/profit-sharing/publications/${year}/${monthIdx}/unpublish`, { method: 'POST', body: JSON.stringify({ reason }) }));
}
