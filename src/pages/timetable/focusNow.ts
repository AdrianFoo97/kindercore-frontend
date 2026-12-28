import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';

// Staff app → Timetable opens at now (user, 2026-12-01: "focus on the current time", "it should be at the center"), on the
// time grid and the List alike.

/**
 * `key`: this opening / tab tap; `done`: the key already used; `scrolledOnce`: the page has scrolled before (later ones are
 * smooth) — both held by the page, so a day rebuilt for another view or layout doesn't forget; `active`: still showing what
 * was tapped into.
 */
export type FocusNow = { key: string; done: MutableRefObject<string | null>; scrolledOnce: MutableRefObject<boolean>; active: boolean };

/**
 * Brings now to the middle of the screen — or, late in the day with little timetable left below it, as far as the day goes
 * (user: no empty space): once per opening of the page or tap of the tab (`focus.key`; `focus.done` is held by the page, so
 * changing the view, class, person or day never scrolls), and only when now is inside the day shown (`at` = where now is —
 * the grid's now line, the List's row — else null). Runs a frame later, after the layout has reset the scroll for a new
 * page, so it isn't undone. Instant on first opening, smooth after (instant under reduced motion). Returns the ref for the
 * invisible anchor the caller draws at `at` — scrollIntoView finds the layout's scroll box; never window.scrollTo.
 */
export function useFocusNow({ key, done, scrolledOnce, active }: FocusNow, at: number | null): RefObject<HTMLDivElement> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (done.current === key) return;
    if (!active) { done.current = key; return; } // the view, class, person or day changed since the tap — never scroll
    // Now outside the day shown: nothing to show — and this opening is used up, so it never scrolls later on its own.
    if (at === null) { done.current = key; return; }
    // The tap counts as used only once the scroll has happened — a re-run in between (e.g. the minute ticks) tries again.
    const frame = requestAnimationFrame(() => {
      if (done.current === key || !ref.current) return;
      done.current = key;
      const smooth = scrolledOnce.current && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      scrolledOnce.current = true;
      ref.current.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    });
    return () => cancelAnimationFrame(frame);
  }, [key, at, done, scrolledOnce, active]);
  return ref;
}
