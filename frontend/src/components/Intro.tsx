import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TraceMark } from './TraceMark';

const SEEN = 'trace.intro';
const LENGTH = 2500;

/** Once per tab, and never for someone who has asked for less motion. */
function wanted(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    if (sessionStorage.getItem(SEEN)) return false;
    sessionStorage.setItem(SEEN, '1');
    return true;
  } catch { return false; }
}
const PLAY = wanted();

/** The logo is drawn large, loses its piece, then flies to its place in the header. Any key, click or scroll skips it. */
export const Intro: React.FC<{ ready: boolean }> = ({ ready }) => {
  const [on, setOn] = useState(PLAY);
  const logo = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    // Measured once: after that the logo is already on its way.
    if (!logo.current || logo.current.style.getPropertyValue('--from')) return;
    const r = logo.current.getBoundingClientRect();
    const size = Math.min(5.5, (window.innerWidth * 0.7) / r.width);
    logo.current.style.setProperty('--from', `translate(${window.innerWidth / 2 - r.left - r.width / 2}px, ${window.innerHeight / 2 - r.top - r.height / 2}px) scale(${size})`);
  }, []);

  useEffect(() => {
    if (!on) return;
    const end = () => setOn(false);
    const t = setTimeout(end, LENGTH);
    const skips = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
    skips.forEach((e) => window.addEventListener(e, end, { passive: true }));
    return () => { clearTimeout(t); skips.forEach((e) => window.removeEventListener(e, end)); };
  }, [on]);

  if (!on) return null;
  return (
    // Laid out like the header, so the logo lands exactly on the real one.
    <div className="intro fixed inset-0 z-[100] px-4 sm:px-6 lg:px-8" aria-hidden="true">
      <div className="h-14 flex items-center">
        <div ref={logo} className="intro-logo inline-flex items-center gap-2 font-bold text-xl tracking-[-0.01em]">
          <TraceMark closed={ready} className="h-6 w-auto overflow-visible" />
          <span className="intro-word">{[...'TRACE'].map((c, i) => <span key={i} style={{ '--i': i } as React.CSSProperties}>{c}</span>)}</span>
        </div>
      </div>
    </div>
  );
};
