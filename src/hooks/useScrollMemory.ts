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
 */
export function useScrollMemory(scrollRef: RefObject<HTMLElement | null>): void {
  const { key, pathname } = useLocation();
  const navType = useNavigationType();
  const remembered = useRef(new Map<string, number>());
  const currentKey = useRef(key);
  const lastPath = useRef(pathname);

  // Set before the browser can fire a scroll event for the new page, so a scroll is never filed under the old entry. A
  // replaced entry (e.g. the board saving its place before opening a notice) keeps the scroll it had under its new key.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (navType === 'REPLACE' && el && !remembered.current.has(key)) remembered.current.set(key, el.scrollTop);
    currentKey.current = key;
  }, [key, navType, scrollRef]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const note = () => { remembered.current.set(currentKey.current, el.scrollTop); };
    el.addEventListener('scroll', note, { passive: true });
    return () => el.removeEventListener('scroll', note);
  }, [scrollRef]);

  useEffect(() => {
    const el = scrollRef.current;
    const pathChanged = lastPath.current !== pathname;
    lastPath.current = pathname;
    if (!el) return;
    // Read once by the very next move, whatever it is, so a flag whose Back never came can't surprise a later one.
    const toTop = navType === 'POP' && nextBackToTop;
    nextBackToTop = false;
    const target = navType === 'POP' && !toTop ? remembered.current.get(key) : undefined;
    if (toTop) {
      el.scrollTo({ top: 0, left: 0 });
      return;
    }
    if (target === undefined) {
      if (pathChanged) el.scrollTo({ top: 0, left: 0 });
      return;
    }
    // The page may still be filling in (cached data draws at once, the rest a moment later): keep trying until it's tall
    // enough, the time is up, or the person scrolls, drags the scrollbar, touches it or uses a key themselves.
    const until = performance.now() + RESTORE_FOR_MS;
    let frame = 0;
    let stopped = false;
    const stop = () => { stopped = true; };
    el.addEventListener('wheel', stop, { passive: true });
    el.addEventListener('touchstart', stop, { passive: true });
    el.addEventListener('pointerdown', stop);
    window.addEventListener('keydown', stop);
    const tryRestore = () => {
      if (stopped) return;
      el.scrollTo({ top: target, left: 0 });
      if (Math.abs(el.scrollTop - target) <= 1 || performance.now() > until) return;
      frame = requestAnimationFrame(tryRestore);
    };
    tryRestore();
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('wheel', stop);
      el.removeEventListener('touchstart', stop);
      el.removeEventListener('pointerdown', stop);
      window.removeEventListener('keydown', stop);
    };
  }, [key, pathname, navType, scrollRef]);
}
