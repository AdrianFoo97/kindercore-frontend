import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { useScrollMemory } from '../../hooks/useScrollMemory.js';

// Safari on a phone (the user, 2027-01-01): below 768 px the page itself scrolls (the document), not the layout's inner
// box, so Safari's bars can shrink and its own pull-to-refresh works. Going Back must still return to where a page was
// left (the user, 2026-12-31) — now with the window scrolling: the layout passes `{ pageScrolls: true }` to
// useScrollMemory. jsdom lays nothing out and doesn't scroll the window, so the page's scrolling is played by hand, as in
// scrollMemory.test.tsx for the box: one number for how far the page is scrolled, read the ways a browser offers it
// (window.scrollY, pageYOffset, the scrolling element's scrollTop), moved by window.scrollTo as far as the content allows,
// and the person scrolling sets it and fires the scroll event a browser fires at the document.

const WINDOW_HEIGHT = 600;
let contentHeight = 5000;
let pageTop = 0;
const capped = (v: number) => Math.max(0, Math.min(v, contentHeight - WINDOW_HEIGHT));
const root = document.documentElement;
const saved = {
  scrollTo: window.scrollTo,
  elementScrollTo: HTMLElement.prototype.scrollTo,
  scrollY: Object.getOwnPropertyDescriptor(window, 'scrollY'),
  pageYOffset: Object.getOwnPropertyDescriptor(window, 'pageYOffset'),
  scrollingElement: Object.getOwnPropertyDescriptor(document, 'scrollingElement'),
};
beforeAll(() => {
  const top = { configurable: true, get: () => pageTop };
  Object.defineProperty(window, 'scrollY', top);
  Object.defineProperty(window, 'pageYOffset', top);
  // A browser in standards mode scrolls the page through <html>.
  Object.defineProperty(document, 'scrollingElement', { configurable: true, get: () => root });
  Object.defineProperty(root, 'scrollTop', { configurable: true, get: () => pageTop, set: (v: number) => { pageTop = capped(v); } });
  const move = (a?: ScrollToOptions | number, b?: number) => {
    if (typeof a === 'object' && typeof a.top === 'number') pageTop = capped(a.top);
    else if (typeof b === 'number') pageTop = capped(b);
  };
  window.scrollTo = move as typeof window.scrollTo;
  root.scrollTo = move as typeof root.scrollTo;
  // jsdom has no element scrollTo; in a browser, asking a box that doesn't scroll to scroll does nothing.
  HTMLElement.prototype.scrollTo = function () {} as typeof HTMLElement.prototype.scrollTo;
});
afterAll(() => {
  window.scrollTo = saved.scrollTo;
  HTMLElement.prototype.scrollTo = saved.elementScrollTo;
  for (const [key, d] of [['scrollY', saved.scrollY], ['pageYOffset', saved.pageYOffset]] as const) {
    if (d) Object.defineProperty(window, key, d); else delete (window as unknown as Record<string, unknown>)[key];
  }
  if (saved.scrollingElement) Object.defineProperty(document, 'scrollingElement', saved.scrollingElement);
  else delete (document as unknown as Record<string, unknown>).scrollingElement;
  delete (root as unknown as Record<string, unknown>).scrollTop;
  delete (root as unknown as Record<string, unknown>).scrollTo;
});
beforeEach(() => { contentHeight = 5000; pageTop = 0; });

/** The phone layout: no box of its own scrolls — the page does — with the app's scroll memory told so. */
function Layout() {
  const box = useRef<HTMLDivElement>(null);
  useScrollMemory(box, { pageScrolls: true });
  const navigate = useNavigate();
  return (
    <div ref={box}>
      <Routes>
        <Route path="/home" element={<div>HOME</div>} />
        <Route path="/training" element={<div>MY TRAINING</div>} />
      </Routes>
      <nav>
        <Link to="/training">My training</Link>
        <button type="button" onClick={() => navigate(-1)}>Back</button>
      </nav>
    </div>
  );
}
const open = () => render(<MemoryRouter initialEntries={['/home']}><Layout /></MemoryRouter>);
/** The person scrolls the page to `top`: the browser moves the page and fires scroll at the document. */
function scrollPageTo(top: number) {
  pageTop = capped(top);
  fireEvent.scroll(document);
}
const go = async (name: string, page: string) => {
  fireEvent.click(screen.getByRole(name === 'Back' ? 'button' : 'link', { name }));
  expect(await screen.findByText(page)).toBeTruthy();
};

describe('On a phone, where the page itself scrolls, going Back returns to where the page was left (the user, 2027-01-01)', () => {
  it('on a phone, going Back returns to where Home was left, with the page itself scrolling', async () => {
    open();
    scrollPageTo(1500);
    await go('My training', 'MY TRAINING');
    expect(window.scrollY, 'a new page opens at the top').toBe(0);
    scrollPageTo(300);
    await go('Back', 'HOME');
    await waitFor(() => expect(window.scrollY).toBe(1500));
  });
});
