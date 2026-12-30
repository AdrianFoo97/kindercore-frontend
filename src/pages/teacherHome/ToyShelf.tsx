import type { CSSProperties } from 'react';
import { STAFF } from '../../components/common/staffTheme.js';

// Staff Home → the identity card's toy shelf (user-approved mock-up, 2026-12-30): a block house, a wooden rainbow arch
// and a ball on a soft floor, drawn with CSS shapes, to the right of the photo. Decoration only: hidden from screen
// readers, and nothing moves. On a High Performer's gold card the band, floor and hollow turn gold; every toy keeps its colour.

const MINT = '#A7E8CF';
const SUNBEAM = '#FFCE5C';
/** The band, its floor and the arch's hollow (the band's own colour, so the rainbow reads as a wooden arch). */
const LOOKS = {
  violet: { band: 'linear-gradient(to bottom, #f3efff, #faf8ff)', floor: '#ebe4ff', hollow: '#f5f1ff' },
  gold: { band: 'linear-gradient(to bottom, #FEF7DC, #FFFBEB)', floor: '#FBE9B7', hollow: '#FEF8E1' },
} as const;

/** The band's height — the photo's ring overlaps its lower part. */
const SHELF_HEIGHT = 124;
const FLOOR = 16;
/** Where the toys start: just right of the photo (20 in, the 92 ring, 16 apart). */
const X0 = 128;

const standing = (left: number, bottom = FLOOR): CSSProperties => ({ position: 'absolute', left, bottom });
const archBand = (width: number, left: number, background: string): CSSProperties => ({
  position: 'absolute', bottom: 0, left, width, height: width / 2, borderRadius: '999px 999px 0 0', background,
});

export default function ToyShelf({ gold = false }: { gold?: boolean }) {
  const look = LOOKS[gold ? 'gold' : 'violet'];
  return (
    <div aria-hidden style={{ position: 'relative', height: SHELF_HEIGHT, background: look.band }}>
      <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: FLOOR, background: look.floor }} />
      {/* The block house: a mint cube with a door, under a violet roof. */}
      <span style={{ ...standing(X0), width: 34, height: 34, borderRadius: 6, background: MINT }} />
      <span style={{
        ...standing(X0 - 3, FLOOR + 34), width: 0, height: 0,
        borderLeft: '20px solid transparent', borderRight: '20px solid transparent', borderBottom: `24px solid ${STAFF.violet}`,
      }} />
      <span style={{ ...standing(X0 + 12), width: 10, height: 14, borderRadius: '5px 5px 0 0', background: '#ffffff' }} />
      <span style={{ ...standing(X0 + 48), width: 104, height: 52 }}>
        <span style={archBand(104, 0, STAFF.violet)} />
        <span style={archBand(80, 12, SUNBEAM)} />
        <span style={archBand(56, 24, MINT)} />
        <span style={archBand(32, 36, look.hollow)} />
      </span>
      <span style={{
        ...standing(X0 + 162), width: 20, height: 20, borderRadius: '50%', background: '#c4b5fd',
        boxShadow: 'inset -4px -4px 0 rgba(46,16,101,0.10)',
      }} />
    </div>
  );
}
