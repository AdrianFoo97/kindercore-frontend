import { useEffect, useRef, type RefObject } from 'react';

/** Whether this is still on screen, to ask when a request ends: a page they've left mustn't move them or ask them anything. */
export function useOnScreen(): RefObject<boolean> {
  const onScreen = useRef(false);
  useEffect(() => {
    onScreen.current = true;
    return () => { onScreen.current = false; };
  }, []);
  return onScreen;
}
