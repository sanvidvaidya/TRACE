import React, { useRef, useState } from 'react';
import { INITIAL_EDGES, INITIAL_NODES } from '../data/phoenixData';
import { outage, road } from '../lib/showcase';
import { useScrollThrough } from '../lib/useScrollThrough';
import { GraphView } from './GraphView';
import { ScoreBar } from './ScoreBar';
import { TraceMark } from './TraceMark';

const HEAD = 'text-3xl sm:text-5xl font-bold leading-[1.06]';
const TEXT = 'text-[16px] sm:text-[17px] leading-relaxed text-ink-2 mt-3 max-w-[60ch]';
const none = () => {};

/** The whole map lies tilted, turns to face you, then one part fails and the failure spreads. */
export const SpreadScene: React.FC<{ action: React.ReactNode }> = ({ action }) => {
  const outer = useRef<HTMLElement>(null);
  const [o] = useState(outage);
  const last = o.steps.length - 1;
  const [step, setStep] = useState(-1);
  useScrollThrough(outer, (at) => {
    const p = at ?? 1;
    outer.current!.style.setProperty('--p', String(p));
    // Flat by a third of the way, then one step of the failure at a time, with time left to read the end.
    setStep(p < 0.34 ? -1 : Math.min(last, Math.floor(((p - 0.34) / 0.5) * (last + 1))));
  });
  const done = step === last;
  return (
    <section ref={outer} className="story scene" aria-labelledby="spread">
      <div className="story-stage">
        <div>
          <h2 id="spread" className={HEAD}>{step < 0 ? 'Every plan leans on something' : done ? 'And the goal goes with it' : 'So one part breaks'}</h2>
          <p className={`${TEXT} sm:min-h-[3.3em]`}>
            {step < 0 ? 'TRACE joins the goals, the requirements, the systems and the tests into one map.'
              : done ? <>Losing the {o.title} reaches <strong className="text-red">{o.reached} other items</strong> and takes the score from {o.before.toFixed(1)} to {o.after.toFixed(1)}.</>
              : <>The {o.title} fails. Follow the red to see what needed it.</>}
          </p>
        </div>
        <div className="tilt" inert aria-hidden="true"><div><GraphView nodes={INITIAL_NODES} edges={INITIAL_EDGES} hit={o.steps[step] ?? new Map()} onSelectNode={none} /></div></div>
        <p className="sr-only">In the sample plan, losing the {o.title} reaches {o.reached} other items, including a business outcome, and takes the score from {o.before.toFixed(1)} to {o.after.toFixed(1)}.</p>
        <div className="relative">{action}</div>
      </div>
    </section>
  );
};

const STAGES = [
  ['The gap is open', 'Two requirements contradict each other, and only 1 of 3 has a passed test. The plan is blocked.'],
  ['Settle the wording', 'Pick one rule and put a number on "real-time". The score goes up, but two requirements still have no passed test.'],
  ['Pass the tests, close the gap', 'Every requirement now has a test recorded as passed. The last piece slides home, and the plan is ready.'],
];

/** The sample plan going from blocked to ready, with the logo's gap closing. */
export const ReadyScene: React.FC<{ action: React.ReactNode }> = ({ action }) => {
  const outer = useRef<HTMLElement>(null);
  const [results] = useState(road);
  const [step, setStep] = useState(0);
  useScrollThrough(outer, (at) => setStep(at === null || at > 0.62 ? 2 : at > 0.26 ? 1 : 0));
  const now = results[step];
  return (
    <section ref={outer} className="story" aria-labelledby="ready">
      <div className="story-stage">
        <div className="grid sm:grid-cols-[auto_1fr] items-center gap-6 sm:gap-14">
          <TraceMark closed={now.is_ready} className="h-28 sm:h-64 w-auto overflow-visible" />
          <div>
            <h2 id="ready" className={HEAD}>{STAGES[step][0]}</h2>
            <p className={`${TEXT} min-h-[5em] sm:min-h-[3.3em]`}>{STAGES[step][1]}</p>
            <p className="mt-4 flex items-baseline gap-3"><strong className="text-5xl sm:text-7xl font-bold">{now.total_score.toFixed(1)}</strong><span className={`text-lg font-semibold ${now.is_ready ? 'text-ok' : 'text-red'}`}>{now.is_ready ? 'Ready to launch' : 'Blocked'}</span></p>
          </div>
        </div>
        <div className="bar-only" inert aria-hidden="true"><ScoreBar readiness={now} onPick={none} /></div>
        <p className="sr-only">Settling the wording and passing the tests takes the sample plan from {results[0].total_score.toFixed(1)}, blocked, to {results[2].total_score.toFixed(1)}, ready to launch.</p>
        <div>{action}<p className="text-sm text-ink-3 mt-3">The made-up sample plan, scored by the same rules as yours.</p></div>
      </div>
    </section>
  );
};
