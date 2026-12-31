import { useCallback, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BOARD_STEP } from './noticeDisplay.js';

/**
 * How many rows a staff list shows (BR-NB-63..68): one step at first, a step more each time its end is reached. The count
 * lives in the address (`?shown=`, replace) so Back from a row brings the same rows; the place on the page is the app's
 * scroll memory's (useScrollMemory), which puts each history entry back where it was left. The tab, Home and bells link
 * to the bare address, so entering afresh starts at one step, at the top. `anchor` is any element inside the list (to
 * find the box that scrolls).
 */
export function useShownRows(step = BOARD_STEP) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const anchor = useRef<HTMLDivElement>(null);
  const raw = Number(params.get('shown'));
  const count = Number.isInteger(raw) && raw > step ? raw : step;

  const setCount = useCallback((n: number) => {
    const next = new URLSearchParams(params);
    if (n > step) next.set('shown', String(n)); else next.delete('shown');
    setParams(next, { replace: true, state: location.state });
  }, [params, setParams, location.state, step]);
  const showMore = useCallback(() => setCount(count + step), [setCount, count, step]);

  /** Opens a row. This entry keeps its `?shown=` and the scroll memory keeps its place, so Back returns to the same rows. */
  const openKeepingPlace = useCallback((to: string) => navigate(to), [navigate]);

  return { count, setCount, showMore, openKeepingPlace, anchor };
}
