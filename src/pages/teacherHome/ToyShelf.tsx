import type { CSSProperties } from 'react';
import { STAFF } from '../../components/common/staffTheme.js';
import { HERO_PAD, PHOTO_GAP, RING } from './heroLayout.js';

// Staff Home → the toys on the identity card's cover (user-approved mock-up, 2026-12-30; on the fade cover 2026-12-31): a
// block house, a wooden rainbow arch and a ball resting on a soft contact shadow, drawn with CSS shapes, to the right of
// the photo. They stand on the cover (CardCover) and don't fade with it. No floor strip, no line. The arch's middle is
// left open, so the cover shows through it at whatever colour it has faded to there. Decoration only: hidden from screen
// readers, and nothing moves. On a High Performer's gold card only the shadow turns gold; every toy keeps its colour.

const MINT = '#A7E8CF';
const SUNBEAM = '#FFCE5C';
const BALL = '#c4b5fd';
/** The toys' baseline, above the cover's foot. On a High Performer's card they sit 8 px lower, so the High performer pill
 *  in the top corner has clear space above the roof and the arch. */
const FLOOR = 16;
const GOLD_DROP = 8;
/** Where the toys start: just right of the photo. */
const X0 = HERO_PAD + RING + PHOTO_GAP;
/** The arch: its bands from the outside in (each 12 deep), and the open middle's radius. */
const ARCH_WIDTH = 104;
const ARCH_BANDS = [STAFF.violet, SUNBEAM, MINT] as const;
const BAND = 12;
const HOLLOW = ARCH_WIDTH / 2 - BAND * ARCH_BANDS.length;
/** The rainbow as rings round the arch's foot, the middle transparent (half a px soft, so its edges don't look jagged). */
const ARCH_FILL = `radial-gradient(circle at 50% 100%, transparent ${HOLLOW - 0.5}px, `
  + [...ARCH_BANDS].reverse().map((colour, i) => `${colour} ${HOLLOW + BAND * i}px ${HOLLOW + BAND * (i + 1) - 0.5}px`).join(', ')
  + `, transparent ${ARCH_WIDTH / 2}px)`;

const SHADOW = { violet: 'rgba(76,29,149,0.12)', gold: 'rgba(161,98,7,0.14)' } as const;

export default function ToyShelf({ gold = false }: { gold?: boolean }) {
  const floor = gold ? FLOOR - GOLD_DROP : FLOOR;
  const standing = (left: number, bottom = floor): CSSProperties => ({ position: 'absolute', left, bottom });
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {/* A soft contact shadow under the toys, so they don't float. */}
      <span style={{
        position: 'absolute', left: X0 - 10, bottom: floor - 6, width: 202, height: 12,
        background: `radial-gradient(closest-side, ${gold ? SHADOW.gold : SHADOW.violet}, transparent)`,
      }} />
      {/* The block house: a mint cube with a door, under a violet roof. */}
      <span style={{ ...standing(X0), width: 34, height: 34, borderRadius: 6, background: MINT }} />
      <span style={{
        ...standing(X0 - 3, floor + 34), width: 0, height: 0,
        borderLeft: '20px solid transparent', borderRight: '20px solid transparent', borderBottom: `24px solid ${STAFF.violet}`,
      }} />
      <span style={{ ...standing(X0 + 12), width: 10, height: 14, borderRadius: '5px 5px 0 0', background: '#ffffff' }} />
      <span style={{ ...standing(X0 + 48), width: ARCH_WIDTH, height: ARCH_WIDTH / 2, background: ARCH_FILL }} />
      <span style={{
        ...standing(X0 + 162), width: 20, height: 20, borderRadius: '50%', background: BALL,
        boxShadow: 'inset -4px -4px 0 rgba(46,16,101,0.10)',
      }} />
    </div>
  );
}
