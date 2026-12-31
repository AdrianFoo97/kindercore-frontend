import { useState, useEffect } from 'react';
import { PHONE_MAX_WIDTH, TABLET_MAX_WIDTH } from '../constants/layout.js';

export function useIsMobile() {
  const [width, setWidth] = useState(window.innerWidth);

  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setWidth(window.innerWidth));
    };
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); cancelAnimationFrame(raf); };
  }, []);

  return { isMobile: width < PHONE_MAX_WIDTH, isTablet: width < TABLET_MAX_WIDTH, width };
}
