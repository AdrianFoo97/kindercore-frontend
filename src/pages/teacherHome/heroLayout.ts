import type { CSSProperties } from 'react';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { GOLD } from '../teacherPay/benefits/benefitsTheme.js';

// Staff Home → the identity card's layout, shared by the card (IdentityHero) and its loading stand-in (HeroLoading), so
// the stand-in is the card's height and nothing below jumps when the card arrives.

/** The progress ring round the photo. */
export const RING = 92;
export const RING_STROKE = 5;
/** The ring's radius, to the middle of its stroke. */
export const RING_R = (RING - RING_STROKE) / 2;
/** How far the photo reaches up into the toy shelf. */
const OVERLAP = 36;

/** The card itself — white on the wash, no hairline or shadow (§3); a High Performer's keeps its gold edge and glow (meaning). */
export const heroFrame = (gold: boolean): CSSProperties => ({
  position: 'relative', overflow: 'hidden', width: '100%', boxSizing: 'border-box', color: 'inherit', marginBottom: 28,
  background: gold ? GOLD.wash : STAFF.card, border: gold ? `1px solid ${GOLD.border}` : undefined, borderRadius: STAFF_RADIUS.hero,
  boxShadow: gold ? GOLD.glow : undefined,
});
/** The photo and the greeting, the photo reaching up into the shelf. */
export const HERO_WHO: CSSProperties = { position: 'relative', display: 'flex', alignItems: 'flex-end', gap: 16, padding: '0 20px', marginTop: -OVERLAP };
/** The rank and progress under them. */
export const HERO_BODY: CSSProperties = { padding: '12px 20px 16px' };
