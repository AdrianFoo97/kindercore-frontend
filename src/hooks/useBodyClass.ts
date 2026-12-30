import { useEffect } from 'react';

/**
 * Puts `name` on <body> while `on`, and takes it off when `on` turns false or the caller unmounts. For a look that
 * must reach what's drawn outside the page's own tree too — pop-ups and menus in portals, the top bar.
 */
export function useBodyClass(name: string, on: boolean): void {
  useEffect(() => {
    if (!on) return;
    document.body.classList.add(name);
    return () => document.body.classList.remove(name);
  }, [name, on]);
}
