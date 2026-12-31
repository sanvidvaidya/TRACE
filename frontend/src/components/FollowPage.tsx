import React, { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Compared, differs, follow, Followed, MAX_STEPS, noteForLast, Step } from '../lib/follow';
import { CHAINS } from '../lib/sampleChains';
import { CopyNote, FIELD, MAIN, QUIET } from './CopyNote';

const Differences: React.FC<{ c: Compared; from: string; to: string }> = ({ c, from, to }) => (
  <ul className="space-y-3">
    {c.changed.map((d, i) => (
      <li key={`c${i}`} className="bg-sheet border-2 border-red p-4 sm:p-5">
        {d.why.map((w) => <p key={w} className="text-lg sm:text-xl font-bold"><span className="mark">{w}</span></p>)}
        <dl className="mt-3 grid sm:grid-cols-2 gap-3 font-copy text-lg leading-snug">
          <div className="min-w-0"><dt className="font-sans text-sm text-ink-3">{from}</dt><dd className="m-0 break-words">{d.was}</dd></div>
          <div className="min-w-0"><dt className="font-sans text-sm text-ink-3">{to}</dt><dd className="m-0 break-words">{d.now}</dd></div>
        </dl>
      </li>
    ))}
    {c.gone.map((s, i) => <li key={`g${i}`} className="bg-sheet border-2 border-red p-4 sm:p-5"><p className="text-sm text-ink-3">{to} left this out</p><p className="font-copy text-lg leading-snug break-words"><del className="cut">{s}</del></p></li>)}
    {c.added.map((s, i) => <li key={`a${i}`} className="bg-sheet border border-rule p-4 sm:p-5"><p className="text-sm text-ink-3">{from} did not say this</p><p className="font-copy text-lg leading-snug break-words"><ins className="added">{s}</ins></p></li>)}
  </ul>
);

const count = (c: Compared) => c.changed.length + c.gone.length + c.added.length;
const summary = (c: Compared) => (differs(c) ? `${count(c)} ${count(c) === 1 ? 'thing' : 'things'} changed` : 'Nothing changed');

const Result: React.FC<{ f: Followed; onBack: () => void; sample: boolean }> = ({ f, onBack, sample }) => {
  const last = f.people[f.people.length - 1];
  const [open, setOpen] = useState(Math.max(0, f.first));
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl sm:text-4xl font-bold leading-tight max-w-[22ch]">{f.first < 0 ? 'The message arrived the way it was sent' : `It first changed when ${f.people[f.first + 1]} passed it on`}</h1>
        <button onClick={onBack} className={sample ? MAIN : QUIET}>{sample ? 'Use your own' : 'Change the messages'}</button>
      </div>
      <ol className="flex flex-col md:flex-row md:items-center list-none p-0" aria-label="The way the message went">
        {f.people.map((p, i) => (
          <React.Fragment key={i}>
            {i > 0 && (
              <li className="relative flex md:flex-1 min-w-0 items-center md:justify-center pl-3 md:px-2 min-h-16">
                <span aria-hidden="true" className={`absolute left-6 inset-y-0 w-0.5 md:inset-x-0 md:inset-y-auto md:top-1/2 md:w-auto md:h-0.5 ${differs(f.steps[i - 1]) ? 'bg-red' : 'bg-ok'}`} />
                <button onClick={() => setOpen(i - 1)} aria-pressed={open === i - 1} className={`relative px-2.5 py-1.5 rounded-sm border text-[15px] font-medium cursor-pointer ${open === i - 1 ? 'bg-marker border-ink' : 'bg-sheet border-rule hover:border-ink'} ${differs(f.steps[i - 1]) ? 'text-red' : 'text-ok'}`}>{summary(f.steps[i - 1])}</button>
              </li>
            )}
            <li className="bg-sheet border border-ink px-4 py-3 font-semibold text-lg break-words min-w-0 md:max-w-48 self-start md:self-center m-0">{p}</li>
          </React.Fragment>
        ))}
      </ol>
      <section aria-live="polite">
        <h2 className="text-2xl font-bold mb-4">From {f.people[open]} to {f.people[open + 1]}</h2>
        {differs(f.steps[open]) ? <Differences c={f.steps[open]} from={f.people[open]} to={f.people[open + 1]} /> : <p className="text-[17px] text-ink-2">Every number, day, "not" and small word TRACE knows is still there.</p>}
      </section>
      {f.people.length > 2 && differs(f.whole) && <details className="border-t border-rule pt-5"><summary className="cursor-pointer text-lg font-semibold">What {f.people[0]} said, next to what {last} heard</summary><div className="mt-4"><Differences c={f.whole} from={f.people[0]} to={last} /></div></details>}
      {f.whole.changed.length + f.whole.gone.length > 0 && <CopyNote title={`Put it right with ${last}`} note={noteForLast(f)} />}
      <p className="text-sm text-ink-3 max-w-3xl">Fixed rules did this in your browser: no AI, and nothing was sent. They know numbers, units, days, "not" and words such as "may", "only" and "at least", in English. They cannot judge meaning, so a change in other words can slip through.</p>
    </div>
  );
};

/** One message, told again and again. Shows at which step it changed. */
export const FollowPage: React.FC = () => {
  const [steps, setSteps] = useState<Step[]>([{ who: '', text: '' }, { who: '', text: '' }]);
  const [shown, setShown] = useState<{ f: Followed; sample: boolean } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const show = (list: Step[], sample: boolean) => { setShown({ f: follow(list), sample }); requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' })); };
  const set = (i: number, more: Partial<Step>) => setSteps(steps.map((s, k) => (k === i ? { ...s, ...more } : s)));
  return (
    <div ref={top} className="pt-7 sm:pt-9 max-w-6xl mx-auto pb-20 space-y-8 scroll-mt-14">
      {shown ? <Result key={shown.f.people.join()} f={shown.f} sample={shown.sample} onBack={() => setShown(null)} /> : <>
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Who changed the message?</h1>
          <p className="text-[17px] leading-relaxed text-ink-2 mt-3">A surgeon tells a nurse, the nurse tells the family. A CEO tells a manager, the manager tells an engineer. Paste each version in order, and TRACE shows where a number, a day or a "not" changed. It also works for two versions of a contract or a policy.</p>
          <div className="flex flex-wrap items-center gap-2 mt-5"><span className="text-[15px] text-ink-3">See an example:</span>{Object.entries(CHAINS).map(([k, c]) => <button key={k} onClick={() => show(c.steps, true)} className={QUIET}>{c.name}</button>)}</div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); show(steps, false); }} className="max-w-3xl space-y-4">
          {steps.map((s, i) => (
            <fieldset key={i} className="bg-sheet border border-ink p-4 sm:p-5 m-0 space-y-3 min-w-0">
              <legend className="sr-only">Version {i + 1}</legend>
              <div className="flex items-end gap-2">
                <label className="block flex-1 text-sm text-ink-3">{i ? 'Then who passed it on?' : 'Who said it first?'}<input value={s.who} maxLength={40} onChange={(e) => set(i, { who: e.target.value })} placeholder={['Surgeon', 'Nurse', 'Daughter'][i] ?? `Person ${i + 1}`} className={`${FIELD} text-ink`} /></label>
                {steps.length > 2 && <button type="button" aria-label={`Remove version ${i + 1}`} onClick={() => setSteps(steps.filter((_, k) => k !== i))} className={`${QUIET} h-10`}><X className="w-4 h-4" /></button>}
              </div>
              <label className="block text-sm text-ink-3">Their words<textarea rows={3} maxLength={6000} value={s.text} onChange={(e) => set(i, { text: e.target.value })} className="mt-1 w-full p-3 bg-well border border-rule focus:border-ink outline-none font-copy text-[17px] text-ink leading-relaxed resize-y" /></label>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={steps.filter((s) => s.text.trim()).length < 2} className={MAIN}>Follow the message</button>
            {steps.length < MAX_STEPS && <button type="button" onClick={() => setSteps([...steps, { who: '', text: '' }])} className={`${QUIET} inline-flex items-center gap-1.5`}><Plus className="w-4 h-4" />Add another person</button>}
          </div>
        </form>
      </>}
    </div>
  );
};
