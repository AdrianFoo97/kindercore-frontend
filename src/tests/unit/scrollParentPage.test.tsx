import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useScrolledPast } from '../../hooks/useScrolledPast.js';

// Safari on a phone (the user, 2027-01-01): below 768 px the page itself scrolls, not a box inside the layout. Whatever
// watched or moved "the box that scrolls" must work with the page too: the staff top bar picks up its background once the
// page slides under it (useScrolledPast), and the back-to-top actions move the page. jsdom lays nothing out and doesn't
// scroll the window, so the page's scrolling is played by hand, as in scrollMemoryPageScrolls.test.tsx: one number read as
// window.scrollY and the scrolling element's scrollTop, and the scroll event a browser fires at the document.

let pageTop = 0;
const root = document.documentElement;
const saved = {
  scrollY: Object.getOwnPropertyDescriptor(window, 'scrollY'),
  scrollingElement: Object.getOwnPropertyDescriptor(document, 'scrollingElement'),
};
beforeAll(() => {
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => pageTop });
  // A browser in standards mode scrolls the page through <html>.
  Object.defineProperty(document, 'scrollingElement', { configurable: true, get: () => root });
  Object.defineProperty(root, 'scrollTop', { configurable: true, get: () => pageTop, set: (v: number) => { pageTop = Math.max(0, v); } });
});
afterAll(() => {
  if (saved.scrollY) Object.defineProperty(window, 'scrollY', saved.scrollY); else delete (window as unknown as Record<string, unknown>).scrollY;
  if (saved.scrollingElement) Object.defineProperty(document, 'scrollingElement', saved.scrollingElement);
  else delete (document as unknown as Record<string, unknown>).scrollingElement;
  delete (root as unknown as Record<string, unknown>).scrollTop;
});
beforeEach(() => { pageTop = 0; });
afterEach(cleanup);

/** The person scrolls the page to `top`: the browser moves the page and fires scroll at the document. */
const scrollPageTo = (top: number) => act(() => { pageTop = top; fireEvent.scroll(document); });

/** A top bar that picks up its background once the page has slid under it, on a page with no scrolling box of its own. */
function TopBar() {
  const { ref, scrolled } = useScrolledPast(4);
  return <header ref={ref}>{scrolled ? 'Top bar with its background' : 'Top bar, clear'}</header>;
}

describe('On a phone, where the page itself scrolls, what watched the scrolling box watches the page (the user, 2027-01-01)', () => {
  it('gives the top bar its background once the page is scrolled under it, and clears it back at the top', () => {
    render(<main><TopBar /><div style={{ height: 3000 }} /></main>);
    expect(screen.getByText('Top bar, clear')).toBeTruthy();
    scrollPageTo(120);
    expect(screen.getByText('Top bar with its background')).toBeTruthy();
    scrollPageTo(0);
    expect(screen.getByText('Top bar, clear')).toBeTruthy();
  });
});
