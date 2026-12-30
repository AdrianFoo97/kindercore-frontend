import type { CSSProperties } from 'react';
import { STAFF, STAFF_CARD } from '../../../components/common/staffTheme.js';

// The look of a How-To Guide read on a phone in the staff app (UI-CONVENTIONS §5 "How-To Guide page — reading one guide"),
// in the staff app's v4 look (staffTheme).

export const READER = {
  font: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  /** Titles, step titles, section names. */
  text: STAFF.plum,
  /** Step text, the purpose. */
  body: STAFF.ink,
  muted: STAFF.dusk,
  accent: STAFF.violet,
  /** Small accent text (Purpose, Watch video, a step's linked guide). */
  accentDeep: STAFF.violetText,
  soft: STAFF.lilac,
  hairline: STAFF.hairline,
  chevron: STAFF.chevron,
  starOn: '#d97706',
  /** The steps card: white, radius 24, no border. */
  card: STAFF_CARD,
};

/**
 * Motion: chevrons turn 180° (200 ms); an opened step's body or a section's card fades in (150 ms) — never a height
 * animation. Reduced motion: no turn, no fade (the icon still flips by the rotation's end state, at once).
 */
export const READER_CSS = `
  .guide-detail > :last-child { margin-bottom: 0 !important; }
  .guide-chevron { transition: transform 200ms ease; }
  .guide-fade { animation: guide-fade 150ms ease; }
  @keyframes guide-fade { from { opacity: 0 } to { opacity: 1 } }
  @media (prefers-reduced-motion: reduce) {
    .guide-chevron { transition: none; }
    .guide-fade { animation: none; }
  }
  @media (hover: hover) {
    .sop-more-menu-item:hover { background: #f8fafc !important; }
    .sop-more-menu-item-danger:hover { background: #fef2f2 !important; }
  }
`;
