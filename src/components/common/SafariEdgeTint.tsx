/**
 * An invisible strip fixed to the top or bottom edge that tells iOS 26 Safari which colour to paint behind the clock and
 * round its toolbar. Safari ignores theme-color and samples the frontmost fixed element touching that edge, but only one
 * taller than 10px; with none (our glass layers are see-through) it shows the page scrolling through there.
 * - 12px tall: above WebKit's 10px cut-off.
 * - In front of everything, so it is the element Safari judges.
 * - Its paint is clipped to its (empty) text, so nothing shows and it never covers the bars or pop-ups; Safari still
 *   reads the computed background colour. Taps pass through.
 * Callers key it on its colour, so a new element is sampled when the colour changes.
 */
const STRIP = 12;
const FRONTMOST = 2147483647;

export function SafariEdgeTint({ edge, colour, collapsed }: {
  edge: 'top' | 'bottom'; colour: string;
  /** The top bar has collapsed into its solid / glass state: Reduce Transparency and Increase Contrast repaint it (TOPBAR_CSS). */
  collapsed?: boolean;
}) {
  return (
    <div aria-hidden data-safari-tint={edge} data-collapsed={collapsed || undefined} style={{
      position: 'fixed', left: 0, right: 0, [edge]: 0, height: STRIP, zIndex: FRONTMOST,
      pointerEvents: 'none', backgroundColor: colour, backgroundClip: 'text', WebkitBackgroundClip: 'text',
    }} />
  );
}
