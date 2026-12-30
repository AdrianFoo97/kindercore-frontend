import type { CSSProperties } from 'react';
import { STAFF } from './staffTheme.js';

/** The light catching the glass: a sheen at the leading edge, a fainter one at the trailing edge. One recipe for the
 *  tab bar, the collapsed top bar and the circles (Designer, 2026-12-31). */
export const GLASS_SHEEN = 'linear-gradient(105deg, rgba(255,255,255,.50) 0%, rgba(255,255,255,0) 30%, rgba(255,255,255,0) 70%, rgba(255,255,255,.22) 100%)';
/** The glass's lit top edge. */
export const GLASS_RIM_TOP = 'inset 0 1px 0 rgba(255,255,255,.95)';
/** The glass's fainter lower edge. */
export const GLASS_RIM_BOTTOM = 'inset 0 -1px 0 rgba(255,255,255,.40)';
/** The glass's outline. */
export const GLASS_BORDER = '1px solid rgba(255,255,255,.75)';

/**
 * The staff top bar's round glass buttons — back, bell, ⋯ and the "!" — in the Liquid Glass style (user, 2026-12-30).
 * One copy, so the four always match. Inline, so TeacherTopBar's TOPBAR_CSS overrides it with !important: no blur while
 * the bar is collapsed (never glass on glass), solid under Reduce Transparency and Increase Contrast.
 */
export const GLASS_CIRCLE: CSSProperties = {
  border: GLASS_BORDER,
  background: `${GLASS_SHEEN}, linear-gradient(180deg, rgba(255,255,255,.58), rgba(255,255,255,.32))`,
  backdropFilter: 'blur(10px) saturate(190%) brightness(1.06)',
  WebkitBackdropFilter: 'blur(10px) saturate(190%) brightness(1.06)',
  boxShadow: `${GLASS_RIM_TOP}, ${GLASS_RIM_BOTTOM}, 0 2px 10px rgba(46,16,101,.12)`,
  // Plum holds 6:1 over whatever passes behind the glass (Designer, 2026-12-31).
  color: STAFF.plum,
};
