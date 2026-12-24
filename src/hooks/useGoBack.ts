import { useLocation, useNavigate } from 'react-router-dom';

/** React Router gives the first entry of a tab's history this key (fresh load, deep link, refresh). */
export const FIRST_ENTRY_KEY = 'default';

/**
 * A redirect from an old address (`<Navigate replace state={FIRST_ENTRY_STATE}>`) passes this on: its target gets a
 * fresh key, not 'default', though nothing in-app may be behind it (a bookmark of the old address).
 */
export const FIRST_ENTRY_STATE = { firstEntry: true } as const;

/** True when there is an in-app screen behind this one to go back to. */
export function hasInAppHistory(locationKey: string, locationState?: unknown): boolean {
  const redirectedIn = (locationState as { firstEntry?: unknown } | null | undefined)?.firstEntry === true;
  return locationKey !== FIRST_ENTRY_KEY && !redirectedIn;
}

/**
 * A back button that returns to wherever the person actually came from
 * (real history), not a fixed screen — most pages are reachable from more
 * than one place. `fallback` is only used when the page was opened directly
 * and there is nothing in-app to go back to.
 */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate();
  const { key, state } = useLocation();
  return () => {
    if (hasInAppHistory(key, state)) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}
