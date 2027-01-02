import type { CSSProperties } from 'react';

/**
 * The root of a page outside the signed-in shell (the viewport is viewport-fit=cover, index.html): it starts below the
 * iPhone's status bar, its own background filling that strip, and stays one screen tall. `topPx` = the page's own top padding.
 */
export function safeTopPage(topPx = 0): CSSProperties {
  return { boxSizing: 'border-box', paddingTop: `calc(${topPx}px + env(safe-area-inset-top))` };
}

/** One screen tall, less the status bar: for a box inside a `safeTopPage` root. */
export const SCREEN_BELOW_STATUS_BAR = 'calc(100vh - env(safe-area-inset-top))';
