import { useEffect, type MouseEvent } from 'react';

/** While there are unsaved changes, closing or reloading the tab asks first (the browser's own prompt). */
export function useWarnOnUnload(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
}

/** A plain click on a link (not Ctrl / Cmd / Shift / Alt / middle — those open a new tab or window as usual). */
export const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
