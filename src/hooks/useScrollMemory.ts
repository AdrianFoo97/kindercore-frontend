import { RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/** How long Back keeps trying to reach the remembered spot while the page's content is still arriving. */
const RESTORE_FOR_MS = 1500;

/** Set by a page whose own Back must start at the top (the board's "Show all notices", BR-NB-65); read once by the next Back. */
let nextBackToTop = false;

/** The next Back or Forward lands at the top of its page instead of where it was left. Call just before `navigate(-1)`. */
export function scrollNextBackToTop(): void {
  nextBackToTop = true;
}

/**
 * Scroll memory for the app's scrolling area (the user, 2026-12-31: "when i go back, it should show where i left, instead
 * of start from the top"). Each history entry remembers how far it was scrolled; Back or Forward returns there. Opening a
 * new page starts at the top; a change of only the query or hash leaves the scroll alone. Kept for this tab only, in memory.
 *
 * With `pageScrolls` (a phone, where the page itself scrolls so Safari's bars can shrink, the user 2027-01-01) it remembers
 * and moves the window instead of the box, and turns off the browser's own restore so the two never fight.
 */
export function useScrollMemory(scrollRef: RefObject<HTMLElement | null>, { pageScrolls = false }: { pageScrolls?: boolean } = {}): void {
  const { key, pathname } = useLocation();
  const navType = useNavigationType();
  const remembered = useRef(new Map<string, number>());
  const currentKey = useRef(key);
  const lastPath = useRef(pathname);

  // What scrolls: the window on a phone, else the layout's box. Restores are instant, never smooth.
  const scroller = (): Scroller | null => {
    if (pageScrolls) return windowScroller;
    const el = scrollRef.current;
    return el ? boxScroller(el) : null;
  };

  useEffect(() => {
    if (!pageScrolls || !('scrollRestoration' in history)) return;
    const before = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    return () => { history.scrollRestoration = before; };
  }, [pageScrolls]);

  // Set before the browser can fire a scroll event for the new page, so a scroll is never filed under the old entry. A
  // replaced entry (e.g. the board saving its place before opening a notice) keeps the scroll it had under its new key.
  useLayoutEffect(() => {
    const sc = scroller();
    if (navType === 'REPLACE' && sc && !remembered.current.has(key)) remembered.current.set(key, sc.top());
    currentKey.current = key;
  }, [key, navType, scrollRef, pageScrolls]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sc = scroller();
    if (!sc) return;
    const note = () => { remembered.current.set(currentKey.current, sc.top()); };
    sc.events.addEventListener('scroll', note, { passive: true });
    return () => sc.events.removeEventListener('scroll', note);
  }, [scrollRef, pageScrolls]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sc = scroller();
    const pathChanged = lastPath.current !== pathname;
    lastPath.current = pathname;
    if (!sc) return;
    // Read once by the very next move, whatever it is, so a flag whose Back never came can't surprise a later one.
    const toTop = navType === 'POP' && nextBackToTop;
    nextBackToTop = false;
    const target = navType === 'POP' && !toTop ? remembered.current.get(key) : undefined;
    if (toTop) {
      sc.to(0);
      return;
    }
    if (target === undefined) {
      if (pathChanged) sc.to(0);
      return;
    }
    // The page may still be filling in (cached data draws at once, the rest a moment later): keep trying until it's tall
    // enough, the time is up, or the person scrolls, drags the scrollbar, touches it or uses a key themselves.
    const until = performance.now() + RESTORE_FOR_MS;
    let frame = 0;
    let stopped = false;
    const stop = () => { stopped = true; };
    const t = sc.touch;
    t.addEventListener('wheel', stop, { passive: true });
    t.addEventListener('touchstart', stop, { passive: true });
    t.addEventListener('pointerdown', stop);
    window.addEventListener('keydown', stop);
    const tryRestore = () => {
      if (stopped) return;
      sc.to(target);
      if (Math.abs(sc.top() - target) <= 1 || performance.now() > until) return;
      frame = requestAnimationFrame(tryRestore);
    };
    tryRestore();
    return () => {
      cancelAnimationFrame(frame);
      t.removeEventListener('wheel', stop);
      t.removeEventListener('touchstart', stop);
      t.removeEventListener('pointerdown', stop);
      window.removeEventListener('keydown', stop);
    };
  }, [key, pathname, navType, scrollRef, pageScrolls]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** How far it's scrolled, how to move it, where its scroll events arrive and where the person's touches land. */
type Scroller = { top: () => number; to: (top: number) => void; events: EventTarget; touch: EventTarget };

const windowScroller: Scroller = {
  top: () => window.scrollY,
  to: top => window.scrollTo({ top, left: 0, behavior: 'instant' as ScrollBehavior }),
  // A browser fires the page's scroll at the document.
  events: document,
  touch: window,
};

function boxScroller(el: HTMLElement): Scroller {
  return { top: () => el.scrollTop, to: top => el.scrollTo({ top, left: 0 }), events: el, touch: el };
}
