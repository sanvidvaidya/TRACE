import React, { useRef, useState } from 'react';
import { INITIAL_EDGES, INITIAL_NODES } from '../data/phoenixData';
import { outage, road } from '../lib/showcase';
import { applied, clashesIn, cleanRequests, dayName, week } from '../lib/clashes';
import { initials, parseTranscript } from '../lib/meeting';
import { SAMPLE_REQUESTS, SAMPLE_TALKS } from '../lib/sampleClashes';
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
            {step < 0 ? 'TRACE joins the goals, the work, the working parts and the tests into one map.'
              : done ? <>Without the {o.title.toLowerCase()}, <strong className="text-red">{o.reached} other things</strong> stop too. That takes the score from {o.before.toFixed(1)} to {o.after.toFixed(1)}.</>
              : <>The {o.title.toLowerCase()} stops working. Follow the red to see what needed it.</>}
          </p>
        </div>
        <div className="tilt" inert aria-hidden="true"><div><GraphView nodes={INITIAL_NODES} edges={INITIAL_EDGES} hit={o.steps[step] ?? new Map()} onSelectNode={none} /></div></div>
        <p className="sr-only">In the sample plan, losing the {o.title.toLowerCase()} stops {o.reached} other things, including the result the plan is for, and takes the score from {o.before.toFixed(1)} to {o.after.toFixed(1)}.</p>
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

/** The made-up week from the Notes page, read by the same rules. */
const theWeek = () => {
  const { requests, differs } = cleanRequests(SAMPLE_REQUESTS, SAMPLE_TALKS.map((t) => ({ ...t, turns: parseTranscript(t.text, 1).turns })));
  const clashes = clashesIn(requests, differs);
  const clash = clashes.find((c) => c.kind === 'day')!;
  const pick = (list: typeof requests) => list.filter((r) => clash.ids.includes(r.id));
  return { who: requests.find((r) => r.id === clash.ids[0])!.to, day: requests.find((r) => r.id === clash.ids[0])!.day!, before: pick(requests), after: pick(applied(requests, clashes, { [clash.key]: String(clash.ids[0]) })) };
};

/** One request, then three on the same day, then one question that sorts them out. */
export const TuesdayScene: React.FC<{ action: React.ReactNode }> = ({ action }) => {
  const outer = useRef<HTMLElement>(null);
  const [w] = useState(theWeek);
  const [step, setStep] = useState(0);
  useScrollThrough(outer, (at) => setStep(at === null ? 1 : at > 0.62 ? 2 : at > 0.24 ? 1 : 0));
  const says = [
    [`${w.before[0].from} wants something from ${w.who} on Tuesday`, 'One clear request. Nothing wrong so far.'],
    ['Then two more people want Tuesday too', `None of them knows about the others. ${w.who} can do three things badly, or guess whose matters most.`],
    ['One question, asked in time', 'TRACE reads the meetings and chats, finds the clash and writes the message to all three. Dashed cards are days it suggests, until they agree.'],
  ][step];
  const cards = step === 2 ? w.after : w.before.slice(0, step === 0 ? 1 : 3);
  return (
    <section ref={outer} className="story" aria-labelledby="tuesday">
      <div className="story-stage">
        <div>
          <h2 id="tuesday" className={HEAD}>{says[0]}</h2>
          <p className={`${TEXT} min-h-[4.9em] sm:min-h-[3.3em]`}>{says[1]}</p>
        </div>
        <ol className="grid sm:grid-cols-5 gap-1.5 sm:gap-3">
          {week(w.day, []).map((day) => {
            const here = cards.filter((r) => r.day === day);
            const bad = here.length > 1;
            return (
              <li key={day} className={`rounded-md border-2 p-2 sm:p-3 flex sm:block items-center gap-3 sm:min-h-72 transition-colors duration-300 ${bad ? 'bg-red-wash border-red' : 'bg-sheet border-rule'}`}>
                <p className="w-12 sm:w-auto shrink-0 text-[15px] font-semibold">{dayName(day, 'short').split(' ')[0]}</p>
                <div className="flex sm:block flex-1 min-w-0 gap-1.5 sm:space-y-2 sm:mt-2">
                  {here.map((r) => (
                    <div key={r.id} className={`land flex-1 min-w-0 bg-sheet border-2 rounded-sm px-2 py-1.5 sm:p-2.5 ${bad ? 'border-red' : r.suggested ? 'border-dashed border-ink-3' : 'border-ok'}`}>
                      <p className="hidden sm:flex items-center gap-2 text-[15px]"><span aria-hidden="true" className="w-7 h-7 rounded-full bg-ink text-sheet text-xs font-semibold flex items-center justify-center">{initials(r.from)}</span>{r.from}</p>
                      <p className="font-copy text-[15px] sm:text-lg leading-tight sm:mt-1.5">{r.what}</p>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
        <div>{action}<p className="text-sm text-ink-3 mt-3">A made-up team.</p></div>
      </div>
    </section>
  );
};
