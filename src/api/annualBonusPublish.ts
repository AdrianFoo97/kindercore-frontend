import { apiFetch } from './client.js';
import type { PublishChoice, PublishOverview } from './profitSharePublish.js';

// Analysis → Annual Bonus → publishing a month's annual bonus, on its own since ADR 0090. The server sends each month as
// a `PublishMonth` already, so nothing is mapped.

/** Who may publish the annual bonus — the Finance Manager's, never the Principal's. */
export const BONUS_PUBLISH_FUNCTION = 'ANALYSIS_BONUS_PUBLISH';

export const bonusPublicationsKey = (year: number) => ['annual-bonus-publications', year];

export function fetchBonusPublications(year: number) {
  return apiFetch<PublishOverview>(`/api/annual-bonus/publications?year=${year}`);
}

export function publishBonusMonth(year: number, monthIdx: number, c: PublishChoice) {
  return apiFetch<PublishOverview>(`/api/annual-bonus/publications/${year}/${monthIdx}/publish`, { method: 'POST', body: JSON.stringify(c) });
}

export function unpublishBonusMonth(year: number, monthIdx: number, reason: string) {
  return apiFetch<PublishOverview>(`/api/annual-bonus/publications/${year}/${monthIdx}/unpublish`, { method: 'POST', body: JSON.stringify({ reason }) });
}
