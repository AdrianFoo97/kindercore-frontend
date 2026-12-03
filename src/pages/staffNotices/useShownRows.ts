import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { scrollParent } from '../../utils/scrollParent.js';
import { BOARD_STEP } from './noticeDisplay.js';

/**
 * How many rows a staff list shows (BR-NB-63..68): one step at first, a step more each time its end is reached. The count
 * lives in the address (`?shown=`, replace) so Back from a row brings the same rows; the scroll position rides in that
 * entry's history state, put back once the rows are drawn. The tab, Home and bells link to the bare address, so entering
 * afresh starts at one step, at the top. `anchor` is any element inside the list (to find the box that scrolls).
 */
export function useShownRows(ready: boolean, step = BOARD_STEP) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const navType = useNavigationType();
  const anchor = useRef<HTMLDivElement>(null);
  const raw = Number(params.get('shown'));
  const count = Number.isInteger(raw) && raw > step ? raw : step;

  const setCount = useCallback((n: number) => {
    const next = new URLSearchParams(params);
    if (n > step) next.set('shown', String(n)); else next.delete('shown');
    setParams(next, { replace: true, state: location.state });
  }, [params, setParams, location.state, step]);
  const showMore = useCallback(() => setCount(count + step), [setCount, count, step]);

  /** Before opening a row: keep this entry's scroll position, so Back returns to the same place. */
  const openKeepingPlace = useCallback((to: string) => {
    const scrollTop = scrollParent(anchor.current)?.scrollTop ?? 0;
    navigate(`${location.pathname}${location.search}`, { replace: true, state: { scrollTop } });
    navigate(to);
  }, [navigate, location.pathname, location.search]);

  // Back (POP) with a saved place: put it back once the rows are drawn. In a frame, because the layout resets the scroll
  // on every page change after this page's effects run. A fresh visit (PUSH) starts at the top.
  const restored = useRef(false);
  useEffect(() => {
    if (!ready || restored.current) return;
    restored.current = true;
    const saved = (location.state as { scrollTop?: number } | null)?.scrollTop;
    if (navType !== 'POP' || typeof saved !== 'number') return;
    requestAnimationFrame(() => { const box = scrollParent(anchor.current); if (box) box.scrollTop = saved; });
  }, [ready, navType, location.state]);

  return { count, setCount, showMore, openKeepingPlace, anchor };
}
