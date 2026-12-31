import { useEffect, useState } from 'react';

/** From this width a staff form sits in two columns, so the whole form and its button fit a 13-inch laptop. */
const WIDE_QUERY = '(min-width: 1200px)';

const matchesWide = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE_QUERY).matches;

/** True on a screen 1200 px wide or more; follows the window as it's resized. */
export function useIsWide(): boolean {
  const [wide, setWide] = useState(matchesWide);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(WIDE_QUERY);
    const onChange = () => setWide(query.matches);
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return wide;
}
