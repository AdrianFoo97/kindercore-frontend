import type { CommissionTier, GrowCardBase, GrowCardKey, GrowMyPay } from '../../api/growMyPay.js';

// The staff side of Settings → Grow my pay: the words and numbers each "Ways your earnings can grow" card shows. Pure.

/** A card's description and note: what HR saved, else the default. An empty note means no note line. */
export function growCardText(g: GrowMyPay, key: GrowCardKey): { description: string; note: string | undefined } {
  const card: GrowCardBase = g.cards[key];
  const note = card.note ?? g.defaults[key].note;
  return { description: card.description ?? g.defaults[key].description, note: note.trim() ? note : undefined };
}

/** "15% – 30% of monthly fees", or "15% of monthly fees" with one rate; null with no tiers. */
export function commissionRangeText(tiers: CommissionTier[]): string | null {
  if (tiers.length === 0) return null;
  const rates = tiers.map(t => t.ratePct);
  const low = Math.min(...rates);
  const high = Math.max(...rates);
  return `${low === high ? `${low}%` : `${low}% – ${high}%`} of monthly fees`;
}

/** Each tier's label, in the order HR set: its enrolment count, the last one with "+" ("1", "2", "3", "4+"). */
export const commissionTierLabels = (tiers: CommissionTier[]): string[] =>
  tiers.map((t, i) => `${t.enrolments}${i === tiers.length - 1 ? '+' : ''}`);
