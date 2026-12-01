import { useEffect, useState } from 'react';

/** `on`, but only once it has stayed on for `ms` — so a fast load never flashes a loading skeleton (design guide §4). */
export function useDelayedFlag(on: boolean, ms = 250): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!on) { setShown(false); return; }
    const t = setTimeout(() => setShown(true), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return on && shown;
}
