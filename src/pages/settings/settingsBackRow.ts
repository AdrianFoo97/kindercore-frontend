import { createContext, useContext, useLayoutEffect } from 'react';

// A settings page that draws its own back row on a phone ("‹ Earning rules") tells SettingsLayout, which then leaves out
// its "‹ Settings · Earning rules" bar: one way back per screen, never two rows of them.

/** Set by SettingsLayout: a page calls it with true while it's on screen. */
export const OwnBackRowContext = createContext<(hasOwn: boolean) => void>(() => {});

/** Call from a settings page with its own back row; `shown`: whether it draws that row at this width. */
export function useOwnBackRow(shown: boolean): void {
  const setHasOwn = useContext(OwnBackRowContext);
  useLayoutEffect(() => {
    setHasOwn(shown);
    return () => setHasOwn(false);
  }, [setHasOwn, shown]);
}
