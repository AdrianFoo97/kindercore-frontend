import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { SR_ONLY } from '../../utils/srOnly.js';

// My Pay's cards that are one link (UI-CONVENTIONS "My Pay hub — the two cards are the links"): the whole card is the
// target, and a small › sits top-right, like the pool cards (the user, 2026-12-24: no extra "See …" line). The words
// ("See breakdown") are for screen readers only. The card must be `position: relative` with room on the right
// (CARD_CUE_ROOM). The card's states (pressed, hover, focus) are main.tsx's `.card-link`.

/** The class a card-link `Link` takes; add `is-gold` for the top tier's gold card. */
export const CARD_LINK = 'card-link';
/** Right padding a card gives the chevron. */
export const CARD_CUE_ROOM = 36;

export default function CardCue({ children }: { children: string }) {
  return (
    <>
      <span style={SR_ONLY}>{children}</span>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ position: 'absolute', top: 22, right: 16, fontSize: 13, color: '#64748b' }} />
    </>
  );
}
