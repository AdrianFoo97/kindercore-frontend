/**
 * A thin solid strip fixed to the top or bottom edge, in the colour already there, so it can't be seen. iOS 26 Safari
 * ignores theme-color and colours its status-bar area and the strip behind its toolbar from a solid fixed element at
 * that edge; with none (our glass layers are see-through and take no taps) it shows the page scrolling through there.
 * It sits under the glass layers (their z-index is higher), so it never covers them.
 */
const STRIP = 6;

export function SafariEdgeTint({ edge, colour, collapsed }: {
  edge: 'top' | 'bottom'; colour: string;
  /** The top bar has collapsed into its solid / glass state: Reduce Transparency and Increase Contrast repaint it (TOPBAR_CSS). */
  collapsed?: boolean;
}) {
  return (
    <div aria-hidden data-safari-tint={edge} data-collapsed={collapsed || undefined} style={{
      position: 'fixed', left: 0, right: 0, [edge]: 0, height: STRIP, zIndex: edge === 'top' ? 2 : 48,
      background: colour,
    }} />
  );
}
