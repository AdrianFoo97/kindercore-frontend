import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { useScrollLock } from '../../hooks/useScrollLock.js';

// Safari on a phone (the user, 2027-01-01): the page itself scrolls now, so while a pop-up is open the page behind it must
// stay still, and when it closes the page is where it was. The lock is overflow: hidden on <html> (UI-CONVENTIONS §6 —
// not the position: fixed trick on <body>, which sends the page to the top), counted, so with one pop-up open over
// another, closing the top one keeps the page locked. jsdom lays nothing out, so whether the page can scroll is read from
// <html>'s overflow.

const root = document.documentElement;

/** A pop-up that can be opened and closed, locking the page while it's open, as the app's pop-ups do. */
function PopUp({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  useScrollLock(open);
  return (
    <>
      <button type="button" onClick={() => setOpen(o => !o)}>{open ? `Close ${name}` : `Open ${name}`}</button>
      {open && <div role="dialog" aria-label={name} />}
    </>
  );
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

afterEach(() => { cleanup(); root.style.overflow = ''; root.removeAttribute('data-popup-open'); });

describe('The page behind a pop-up stays still (the user, 2027-01-01)', () => {
  it('locks the page while a pop-up is open, keeps it locked while a second one is still open, and unlocks it when the last one closes', () => {
    render(<><PopUp name="Filter" /><PopUp name="Confirm" /></>);
    expect(root.style.overflow, 'no pop-up: the page scrolls').toBe('');
    press('Open Filter');
    expect(root.style.overflow, 'Filter open').toBe('hidden');
    press('Open Confirm');
    press('Close Confirm');
    expect(root.style.overflow, 'Confirm closed, Filter still open').toBe('hidden');
    press('Close Filter');
    expect(root.style.overflow, 'both closed').toBe('');
  });

  it('leaves the page exactly where it was when a pop-up opens and closes — never sent back to the top', () => {
    // How far the page is scrolled, played by hand (jsdom doesn't scroll the window): 1200 down when the pop-up opens.
    let pageTop = 1200;
    const moved: unknown[] = [];
    const saved = { scrollY: Object.getOwnPropertyDescriptor(window, 'scrollY'), scrollTo: window.scrollTo };
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => pageTop });
    window.scrollTo = ((...args: unknown[]) => { moved.push(args); const a = args[0] as ScrollToOptions | number; pageTop = typeof a === 'object' ? a.top ?? pageTop : (args[1] as number); }) as typeof window.scrollTo;
    try {
      render(<PopUp name="Filter" />);
      press('Open Filter');
      expect(window.scrollY, 'while open').toBe(1200);
      expect(document.body.style.position, 'the page is not pinned in place (that trick sends it to the top on close)').not.toBe('fixed');
      press('Close Filter');
      expect(window.scrollY, 'after closing').toBe(1200);
      expect(moved, 'the page was never moved').toEqual([]);
    } finally {
      window.scrollTo = saved.scrollTo;
      if (saved.scrollY) Object.defineProperty(window, 'scrollY', saved.scrollY); else delete (window as unknown as Record<string, unknown>).scrollY;
    }
  });
  it('marks the page as having a pop-up open while one is, keeps the mark while a second one is still open, and clears it when the last one closes', () => {
    // The mark hides the Safari edge strips, so Safari colours the status bar and the toolbar from the dimmed pop-up
    // instead of the pale violet (safariEdgeTint.test.tsx checks that side).
    render(<><PopUp name="Filter" /><PopUp name="Confirm" /></>);
    expect(root.hasAttribute('data-popup-open'), 'no pop-up').toBe(false);
    press('Open Filter');
    expect(root.hasAttribute('data-popup-open'), 'Filter open').toBe(true);
    press('Open Confirm');
    press('Close Confirm');
    expect(root.hasAttribute('data-popup-open'), 'Confirm closed, Filter still open').toBe(true);
    press('Close Filter');
    expect(root.hasAttribute('data-popup-open'), 'both closed').toBe(false);
  });
});
