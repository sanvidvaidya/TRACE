import { RefObject, useEffect, useRef } from 'react';

/** The same rule index.css uses to hold a scene still while the page scrolls. */
const HELD = '(min-height: 640px) and (prefers-reduced-motion: no-preference)';

/** Calls back with how far the page has scrolled through a tall section, 0 to 1. Null when the scene is not held still. */
export function useScrollThrough(ref: RefObject<HTMLElement | null>, onMove: (at: number | null) => void) {
  const move = useRef(onMove);
  move.current = onMove;
  useEffect(() => {
    const read = () => {
      const r = ref.current!.getBoundingClientRect();
      move.current(window.matchMedia(HELD).matches ? Math.min(1, Math.max(0, -r.top / (r.height - window.innerHeight))) : null);
    };
    read();
    window.addEventListener('scroll', read, { passive: true });
    window.addEventListener('resize', read);
    return () => { window.removeEventListener('scroll', read); window.removeEventListener('resize', read); };
  }, []);
}
