import type { CSSProperties } from 'react';
import { STAFF } from './staffTheme.js';

/** The light catching the glass: a sheen at the leading edge, a fainter one at the trailing edge. One recipe for the
 *  tab bar and the circles (Designer, 2026-12-31). */
export const GLASS_SHEEN = 'linear-gradient(105deg, rgba(255,255,255,.50) 0%, rgba(255,255,255,0) 30%, rgba(255,255,255,0) 70%, rgba(255,255,255,.22) 100%)';
/** The glass's lit top edge. */
export const GLASS_RIM_TOP = 'inset 0 1px 0 rgba(255,255,255,.95)';
/** The glass's fainter lower edge. */
export const GLASS_RIM_BOTTOM = 'inset 0 -1px 0 rgba(255,255,255,.40)';
/** The glass's outline. */
export const GLASS_BORDER = '1px solid rgba(255,255,255,.75)';

/**
 * The staff top bar's round glass buttons — back, bell, ⋯ and the "!" — in the Liquid Glass style (user, 2026-12-30).
 * One copy, so the four always match. No blur: iOS 26 Safari crops blurred fixed elements at the top (user, 2027-01-02);
 * nothing passes behind them anyway (the page wash at rest, the solid bar once scrolled). Inline, so TeacherTopBar's
 * TOPBAR_CSS overrides it with !important: solid under Reduce Transparency and Increase Contrast.
 */
export const GLASS_CIRCLE: CSSProperties = {
  border: GLASS_BORDER,
  // A touch whiter than the old blurred glass, which brightened what was behind it (Designer, 2027-01-02).
  background: `${GLASS_SHEEN}, linear-gradient(180deg, rgba(255,255,255,.72), rgba(255,255,255,.48))`,
  boxShadow: `${GLASS_RIM_TOP}, ${GLASS_RIM_BOTTOM}, 0 2px 10px rgba(46,16,101,.12)`,
  // Plum holds 6:1 over whatever passes behind the glass (Designer, 2026-12-31).
  color: STAFF.plum,
};
