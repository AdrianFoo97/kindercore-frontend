/**
 * The nearest ancestor that scrolls (overflow-y auto / scroll). On a computer pages scroll inside the layout's box; on a phone
 * the page itself scrolls (the user, 2027-01-01, so Safari's bars can shrink), so with no scrolling box this is the page's own
 * scroller (<html>). Setting its scrollTop or calling scrollTo works the same either way.
 */
export function scrollParent(node: HTMLElement | null): HTMLElement | null {
  if (!node) return null;
  let el = node.parentElement;
  while (el && getComputedStyle(el).overflowY !== 'auto' && getComputedStyle(el).overflowY !== 'scroll') el = el.parentElement;
  return el ?? (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** Where a scroller's scroll events arrive: a box fires its own; the page's scroll fires at the document, never at <html>. */
export function scrollEvents(scroller: HTMLElement): EventTarget {
  return scroller === document.scrollingElement || scroller === document.documentElement ? document : scroller;
}
