/** The nearest ancestor that scrolls (overflow-y auto / scroll) — pages scroll inside the layout's box, not the window. */
export function scrollParent(node: HTMLElement | null): HTMLElement | null {
  let el = node?.parentElement ?? null;
  while (el && getComputedStyle(el).overflowY !== 'auto' && getComputedStyle(el).overflowY !== 'scroll') el = el.parentElement;
  return el;
}
