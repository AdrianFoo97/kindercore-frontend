import { useEffect } from 'react';

/** How many open pop-ups hold the page still right now (a pop-up can open over another). */
let holders = 0;

/**
 * Holds the page still while a pop-up is open (the user, 2027-01-01: on a phone the page itself scrolls). Locks with
 * overflow: hidden on <html>, which keeps the page exactly where it was, so closing the pop-up never sends it to the top.
 * The lock stays while any pop-up is still open and goes with the last one. While it holds, <html> carries
 * data-popup-open, which hides the Safari edge strips (main.tsx) so Safari takes its colour from the dimmed pop-up.
 */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    if (holders === 0) { root.style.overflow = 'hidden'; root.setAttribute('data-popup-open', ''); }
    holders += 1;
    return () => {
      holders -= 1;
      if (holders === 0) { root.style.overflow = ''; root.removeAttribute('data-popup-open'); }
    };
  }, [active]);
}
