import type { CSSProperties } from 'react';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { GOLD } from '../teacherPay/benefits/benefitsTheme.js';

// Staff Home → the identity card's layout, shared by the card (IdentityHero) and its loading stand-in (HeroLoading), so
// the stand-in is the card's height and nothing below jumps when the card arrives.

/** The card's side padding, and the gap between the photo and what's beside it (the text; the toys above it). */
export const HERO_PAD = 20;
export const PHOTO_GAP = 16;
/** The progress ring round the photo. */
export const RING = 104;
export const RING_STROKE = 5;
/** The ring's radius, to the middle of its stroke. */
export const RING_R = (RING - RING_STROKE) / 2;
/** How far the photo reaches up into the cover. */
const OVERLAP = 28;
/** The text beside the photo, line by line (px): the greeting, the name, the gap under it, a line of the rank. */
export const TEXT_LINES = { greeting: 20, name: 30, gap: 4, rank: 20 } as const;
/** The greeting, the name and a one-line rank (74). */
const TEXT_BLOCK = TEXT_LINES.greeting + TEXT_LINES.name + TEXT_LINES.gap + TEXT_LINES.rank;

/** The card itself — white on the wash, no hairline or shadow (§3); a High Performer's keeps its gold edge and glow (meaning). */
export const heroFrame = (gold: boolean): CSSProperties => ({
  position: 'relative', overflow: 'hidden', width: '100%', boxSizing: 'border-box', color: 'inherit', marginBottom: 28,
  background: gold ? GOLD.wash : STAFF.card, // Always a 1 px border (clear on the everyday card), so turning gold never makes the card taller.
  border: `1px solid ${gold ? GOLD.border : 'transparent'}`, borderRadius: STAFF_RADIUS.hero,
  boxShadow: gold ? GOLD.glow : undefined,
  // Gold arriving late eases in with the cover (the wash itself, a gradient, can't fade).
  transition: 'border-color 300ms, box-shadow 300ms',
});
/**
 * The photo and the text beside it, the photo reaching up into the cover. The text starts at a fixed spot, just under the
 * cover, so a one-line rank ends level with the photo's foot; a rank on two lines grows downward (the row with it), never
 * up into the cover, and the photo doesn't move.
 */
export const HERO_WHO: CSSProperties = {
  position: 'relative', display: 'flex', alignItems: 'flex-start', gap: PHOTO_GAP, minHeight: RING, padding: `0 ${HERO_PAD}px`, marginTop: -OVERLAP,
};
/** Beside the photo: the greeting, the name, the rank. With no greeting the name and rank start a greeting's height lower,
 *  so they still end level with the photo. */
export const HERO_TEXT = (hasGreeting: boolean): CSSProperties => ({
  flex: 1, minWidth: 0, paddingTop: RING - TEXT_BLOCK + (hasGreeting ? 0 : TEXT_LINES.greeting),
});
/** The progress under them. */
export const HERO_BODY: CSSProperties = { padding: `0 ${HERO_PAD}px 16px` };
