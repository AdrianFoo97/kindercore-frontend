import {
  PROFIT_PUBLISH_FUNCTION, fetchPublications, publicationsKey, publishMonth, unpublishMonth,
  type PublishChoice, type PublishOverview,
} from '../../api/profitSharePublish.js';
import { BONUS_PUBLISH_FUNCTION, bonusPublicationsKey, fetchBonusPublications, publishBonusMonth, unpublishBonusMonth } from '../../api/annualBonusPublish.js';

// The two kinds a month is published as (ADR 0090; designer's spec 2026-12-31): the team pool on Analysis → Profit Sharing
// and the annual bonus on Analysis → Annual Bonus. One panel and one pop-up serve both; this says what differs.

export type PublishKindId = 'pool' | 'bonus';

export interface PublishKind {
  /** Who may publish and take back. */
  publishFunction: string;
  queryKey: (year: number) => unknown[];
  fetch: (year: number) => Promise<PublishOverview>;
  publish: (year: number, monthIdx: number, c: PublishChoice) => Promise<PublishOverview>;
  unpublish: (year: number, monthIdx: number, reason: string) => Promise<PublishOverview>;
  /** The amount's label in the pop-up: "Team pool" / "Annual bonus". */
  label: string;
  /** In titles: "Publish team pool for May 2026", "Take back May 2026 annual bonus?". */
  name: string;
  /** After an amount: "RM 1,500.00 pool". */
  noun: string;
  /** The ids of the pop-up's and the take-back's fields. */
  idPrefix: string;
}

export const PUBLISH_KINDS: Record<PublishKindId, PublishKind> = {
  pool: {
    publishFunction: PROFIT_PUBLISH_FUNCTION, queryKey: publicationsKey, fetch: fetchPublications, publish: publishMonth, unpublish: unpublishMonth,
    label: 'Team pool', name: 'team pool', noun: 'pool', idPrefix: 'ps',
  },
  bonus: {
    publishFunction: BONUS_PUBLISH_FUNCTION, queryKey: bonusPublicationsKey, fetch: fetchBonusPublications,
    publish: publishBonusMonth, unpublish: unpublishBonusMonth,
    label: 'Annual bonus', name: 'annual bonus', noun: 'bonus', idPrefix: 'ab',
  },
};
