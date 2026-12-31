import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useScrollMemory } from '../../hooks/useScrollMemory.js';

// Going Back returns to where a page was left (the user, 2026-12-31: "when i click a button on the home page to another
// page, e.g. my training, when i go back, it should show where i left, instead of start from the top" — everywhere, the
// staff app and admin). The app's pages scroll inside the layout's box (ProtectedLayout in App.tsx), which uses
// useScrollMemory: a new page starts at the top; Back or Forward returns to that history entry's place, trying for up to
// 1.5 s while the page fills in and stopping once the person scrolls or touches; a change of only the query or hash
// leaves the scroll alone. jsdom lays nothing out, so the box's scrolling is played by hand: scrollTop is a number kept
// per element, capped by how tall the content is (`contentHeight`, changed to play content arriving), and the person
// scrolling sets it and fires a scroll event.

const BOX_HEIGHT = 600;
/** How tall the page's content is now: the box can't scroll further than this minus its own height. */
let contentHeight = 5000;
const scrolled = new WeakMap<Element, number>();
const savedScrollTop = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
const savedScrollTo = HTMLElement.prototype.scrollTo;
const capped = (v: number) => Math.max(0, Math.min(v, contentHeight - BOX_HEIGHT));
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true, get() { return scrolled.get(this) ?? 0; }, set(v: number) { scrolled.set(this, capped(v)); },
  });
  // A browser's scrollTo moves the box (as far as the content allows); jsdom's does nothing.
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, o?: ScrollToOptions | number) {
    if (typeof o === 'object' && typeof o.top === 'number') this.scrollTop = o.top;
  } as typeof HTMLElement.prototype.scrollTo;
});
afterAll(() => {
  HTMLElement.prototype.scrollTo = savedScrollTo;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollTop;
  if (savedScrollTop) Object.defineProperty(Element.prototype, 'scrollTop', savedScrollTop);
});
beforeEach(() => { contentHeight = 5000; });

/** The layout: the box that scrolls, with the app's scroll memory, and the pages inside it. */
function Layout() {
  const box = useRef<HTMLDivElement>(null);
  useScrollMemory(box);
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  return (
    <div ref={box} data-testid="box" style={{ overflowY: 'auto', height: BOX_HEIGHT }}>
      <p data-testid="at">{pathname + search + hash}</p>
      <Routes>
        <Route path="/home" element={<div>HOME</div>} />
        <Route path="/training" element={<div>MY TRAINING</div>} />
      </Routes>
      <nav>
        <Link to="/home">Home</Link>
        <Link to="/training">My training</Link>
        <Link to="/home?tab=week">Home this week</Link>
        <Link to="/home#news">Home news</Link>
        <button type="button" onClick={() => navigate(-1)}>Back</button>
        <button type="button" onClick={() => navigate(1)}>Forward</button>
      </nav>
    </div>
  );
}
function open(at = '/home') {
  render(<MemoryRouter initialEntries={[at]}><Layout /></MemoryRouter>);
  return screen.getByTestId('box');
}
/** The person scrolls the page to `top`. */
function scrollTo(box: HTMLElement, top: number) {
  box.scrollTop = top;
  fireEvent.scroll(box);
}
const go = async (name: string, page: string) => {
  fireEvent.click(screen.getByRole(name === 'Back' || name === 'Forward' ? 'button' : 'link', { name }));
  expect(await screen.findByText(page)).toBeTruthy();
};
const wait = (ms: number) => act(() => new Promise(r => setTimeout(r, ms)));

describe('Going Back returns to where the page was left (the user, 2026-12-31)', () => {
  it('opens a new page at the top, however far down the last one was', async () => {
    const box = open();
    scrollTo(box, 1500);
    await go('My training', 'MY TRAINING');
    expect(box.scrollTop).toBe(0);
  });

  it('returns Back to where Home was left — and Forward to where My training was', async () => {
    const box = open();
    scrollTo(box, 1500);
    await go('My training', 'MY TRAINING');
    scrollTo(box, 300);
    await go('Back', 'HOME');
    await waitFor(() => expect(box.scrollTop).toBe(1500));
    await go('Forward', 'MY TRAINING');
    await waitFor(() => expect(box.scrollTop).toBe(300));
  });

  it('starts at the top when the page is opened again as a new visit — not Back — even one seen before', async () => {
    const box = open();
    scrollTo(box, 1500);
    await go('My training', 'MY TRAINING');
    await go('Home', 'HOME');
    expect(box.scrollTop).toBe(0);
  });

  it('leaves the scroll alone when only the query or the hash changes', async () => {
    const box = open();
    scrollTo(box, 1500);
    fireEvent.click(screen.getByRole('link', { name: 'Home this week' }));
    await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/home?tab=week'));
    expect(box.scrollTop).toBe(1500);
    fireEvent.click(screen.getByRole('link', { name: 'Home news' }));
    await waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/home#news'));
    expect(box.scrollTop).toBe(1500);
  });

  it('keeps trying while the page fills in, and lands on the spot once the content is tall enough', async () => {
    const box = open();
    scrollTo(box, 1500);
    await go('My training', 'MY TRAINING');
    // Back to Home with only its cached top drawn: it can't reach 1500 yet.
    contentHeight = 1000;
    await go('Back', 'HOME');
    await wait(100);
    expect(box.scrollTop).toBe(400);
    contentHeight = 5000; // the rest of the page arrives
    await waitFor(() => expect(box.scrollTop).toBe(1500));
  });

  /** Back to a Home that's still filling in; the person `interrupt`s and scrolls to 200; then the rest arrives. */
  async function interruptedBack(interrupt: (box: HTMLElement) => void) {
    const box = open();
    scrollTo(box, 1500);
    await go('My training', 'MY TRAINING');
    contentHeight = 1000;
    await go('Back', 'HOME');
    await wait(100);
    interrupt(box);
    scrollTo(box, 200);
    contentHeight = 5000;
    await wait(300);
    return box.scrollTop;
  }

  it('stops trying once the person touches the page — never pulling it away from them', async () => {
    expect(await interruptedBack(box => fireEvent.touchStart(box))).toBe(200);
  });

  it('stops trying once the person scrolls with the wheel — never pulling the page away from them', async () => {
    expect(await interruptedBack(box => fireEvent.wheel(box))).toBe(200);
  });

  it('stops trying once the person presses on the page or grabs its scrollbar with a mouse or pen — never pulling it away from them', async () => {
    expect(await interruptedBack(box => fireEvent.pointerDown(box))).toBe(200);
  });

  it('stops trying once the person presses a key anywhere — the arrow keys, Page Down or Space — never pulling the page away from them', async () => {
    expect(await interruptedBack(() => fireEvent.keyDown(window, { key: 'PageDown' }))).toBe(200);
  });

  it('gives up after 1.5 seconds — content that arrives later doesn’t move the page', async () => {
    const box = open();
    scrollTo(box, 1500);
    await go('My training', 'MY TRAINING');
    contentHeight = 1000;
    await go('Back', 'HOME');
    await wait(1800);
    contentHeight = 5000;
    await wait(300);
    expect(box.scrollTop).toBe(400);
  }, 10_000);
});
