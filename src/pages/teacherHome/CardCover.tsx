import StaffCoverColour from '../../components/common/StaffCoverColour.js';
import ToyShelf from './ToyShelf.js';

// Staff Home → the identity card's cover (2026-12-31): a clear violet colour — gold on a High Performer's card — fading into
// the card (no line, no shadow), the toys standing on it unfaded. The photo reaches up into it. Decoration only.

/** The cover's height: the toys stand on its foot and the photo reaches up into it. */
export const COVER_HEIGHT = 108;
/** The colour runs on past the cover, behind the photo and greeting (which paint over it), and has faded out before the
 *  progress below. */
export const COLOUR_HEIGHT = 156;

export default function CardCover({ gold = false }: { gold?: boolean }) {
  return (
    <div aria-hidden style={{ position: 'relative', height: COVER_HEIGHT }}>
      <StaffCoverColour height={COLOUR_HEIGHT} gold={gold} />
      <ToyShelf gold={gold} />
    </div>
  );
}
