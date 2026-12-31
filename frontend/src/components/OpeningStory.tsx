import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const HEARD = [
  ['Engineering heard', 'within a second'],
  ['Sales heard', 'by end of day'],
  ['Legal heard', 'once approved'],
];
const LINES = 60;

/** One vague word becomes three plans, then one. Scrolling moves it on; without room or motion it stays a still picture. */
export const OpeningStory: React.FC<{ actions: React.ReactNode }> = ({ actions }) => {
  const outer = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  const [box, setBox] = useState({ w: 0, x: 0 });

  useEffect(() => {
    const read = () => {
      const r = outer.current!.getBoundingClientRect();
      const room = r.height - window.innerHeight;
      const at = room > 200 ? -r.top / room : 0;
      setStep(at > 0.62 ? 2 : at > 0.22 ? 1 : 0);
    };
    read();
    window.addEventListener('scroll', read, { passive: true });
    window.addEventListener('resize', read);
    return () => { window.removeEventListener('scroll', read); window.removeEventListener('resize', read); };
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const s = sheet.current!.getBoundingClientRect();
      const rects = word.current!.getClientRects();
      const last = rects[rects.length - 1];
      setBox({ w: s.width, x: last.left - s.left + last.width / 2 });
    };
    measure();
    document.fonts?.ready.then(() => sheet.current && measure());
    const ro = new ResizeObserver(measure);
    ro.observe(sheet.current!);
    return () => ro.disconnect();
  }, [step]);

  const fixed = step === 2;
  const says = ['Everyone said yes.\nTo three different plans.', 'One word did that.', 'Now there is one plan.'];
  const more = [
    'TRACE reads a product plan the way a careful editor would. It marks what is vague, what contradicts and what nobody can test, before anyone writes code.',
    'TRACE highlights the word and asks the question nobody did: how fast, in hours or minutes?',
    'Pick an answer and the wording is corrected on the page, with your change on show. Then do the same for the rest of the plan.',
  ];

  return (
    <section ref={outer} className="story" aria-label="Why TRACE exists">
      <div className="story-stage">
        <div className="grid">
          {says.map((t, i) => {
            const Tag = i === 0 ? 'h1' : 'h2';
            return (
              <div key={t} className="beat [grid-area:1/1]" data-on={step === i}>
                <Tag className="text-[34px] sm:text-6xl font-bold leading-[1.04] max-w-[15ch] sm:max-w-none sm:whitespace-pre-line">{t}</Tag>
                <p className="text-[16px] sm:text-[17px] leading-relaxed text-ink-2 mt-3 sm:mt-4 max-w-[60ch]">{more[i]}</p>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">{actions}</div>

        <figure className="m-0">
          <div ref={sheet} className="bg-sheet border border-rule px-5 sm:px-8 py-4 sm:py-6 font-copy text-[21px] sm:text-[30px] leading-snug">
            Alert the customer{' '}
            {fixed
              ? <><del className="cut whitespace-nowrap">in real-time</del> <ins ref={word as React.Ref<HTMLModElement>} className="added">within 24 hours</ins></>
              : <>in <span ref={word} className={`whitespace-nowrap ${step === 1 ? "mark" : ""}`}>real-time</span></>}.
          </div>
          <svg width="100%" height={LINES} className="block overflow-visible" aria-hidden="true">
            {box.w > 0 && [1, 3, 5].map((n) => (
              <path key={n} className="tie story-line" pathLength={1} d={`M${box.x},0 V${LINES / 2} H${(box.w * n) / 6} V${LINES}`} fill="none" strokeWidth={2} stroke={fixed ? 'var(--color-ok)' : 'var(--color-red)'} />
            ))}
          </svg>
          <div className="grid grid-cols-3 gap-2 sm:gap-5">
            {HEARD.map(([who, what]) => (
              <div key={who} className={`bg-sheet border px-2.5 sm:px-5 py-3 sm:py-4 transition-colors duration-300 ${fixed ? 'border-ok' : 'border-rule'}`}>
                <div className="text-[13px] sm:text-[15px] text-ink-3">{who}</div>
                <div className={`font-copy font-semibold text-[16px] sm:text-xl leading-snug mt-0.5 min-h-[2.75em] sm:min-h-0 ${fixed ? 'text-ok' : ''}`}>{fixed ? 'within 24 hours' : what}</div>
              </div>
            ))}
          </div>
          <figcaption className="text-sm text-ink-3 mt-2">A made-up example.</figcaption>
        </figure>
      </div>
    </section>
  );
};
