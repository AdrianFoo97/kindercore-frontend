import { apiFetch } from './client.js';

/** Analysis → Profit Sharing: each month's pool now, and what (if anything) staff have been shown. */
export interface PublicationMonth {
  monthIdx: number;
  /** The month has ended — its figures are actuals, so it can be published. */
  finished: boolean;
  /** The month's profit-sharing pool now (RM). */
  livePool: number;
  /** The month's annual-bonus contribution now (RM). */
  liveBonus: number;
  liveHit: boolean;
  /** The amounts the server suggests if Finance picks "Hit target" (a missed month's own suggestion is RM 0 and RM 0). */
  suggestedIfHit: { pool: number; bonus: number };
  published: {
    poolAmount: number; annualBonusAmount: number; hit: boolean; publishedAt: string; byName: string;
    /** Why it differs from the suggestion — null when it doesn't. */
    reason: string | null;
    /** The suggestion when it was published (ADR 0069). */
    suggested: PublishSuggestion;
    /** The published target or amounts differ from that suggestion. */
    overridden: boolean;
  } | null;
}

/** A month's outcome — a suggestion, or what Finance chose (RM). */
export interface PublishSuggestion { hit: boolean; pool: number; bonus: number }

export interface PublicationHistoryRow {
  month: number;
  action: 'PUBLISHED' | 'UNPUBLISHED';
  poolAmount: number | null;
  annualBonusAmount: number | null;
  /** Null on a take-back, and on publishes from before targets could be chosen. */
  hit: boolean | null;
  /** Publish: why it differs from the suggestion. Take back: why it was taken back. */
  reason: string | null;
  byName: string;
  at: string;
  /** The suggestion at publishing — null on a take-back. */
  suggested: PublishSuggestion | null;
  overridden: boolean;
}

export interface PublicationOverview { year: number; months: PublicationMonth[]; history: PublicationHistoryRow[] }

/** Who may publish — the Finance Manager's access function. */
export const PROFIT_PUBLISH_FUNCTION = 'ANALYSIS_PROFIT_PUBLISH';

export const publicationsKey = (year: number) => ['profit-share-publications', year];

export function fetchPublications(year: number) {
  return apiFetch<PublicationOverview>(`/api/profit-sharing/publications?year=${year}`);
}

/** The server refuses a publish whose `seen` suggestion is no longer its own (the figures moved meanwhile). */
export const SUGGESTION_CHANGED = 'SUGGESTION_CHANGED';

/**
 * Publishes the chosen target and amounts. `seen` is the suggestion the dialog showed; `reason` is required when the
 * choice differs from it (ADR 0069).
 */
export function publishMonth(year: number, monthIdx: number, body: PublishSuggestion & { reason: string | null; seen: PublishSuggestion }) {
  return apiFetch<PublicationOverview>(`/api/profit-sharing/publications/${year}/${monthIdx}/publish`, { method: 'POST', body: JSON.stringify(body) });
}

export function unpublishMonth(year: number, monthIdx: number, reason: string) {
  return apiFetch<PublicationOverview>(`/api/profit-sharing/publications/${year}/${monthIdx}/unpublish`, { method: 'POST', body: JSON.stringify({ reason }) });
}
