import React, { useState } from 'react';
import { dayName, isDay, Request, Talk } from '../lib/clashes';
import { changes, noteForChange, noteForQuiet, quietOnes, room } from '../lib/followUps';
import { and } from '../lib/meeting';
import { copy, FIELD, MAIN, QUIET } from './CopyNote';

const COPY = 'mt-2 text-[15px] underline underline-offset-4 decoration-line hover:decoration-ink cursor-pointer';

/** Requests nobody answered, and days that moved. */
export const Chase: React.FC<{ requests: Request[]; talks: Talk[] }> = ({ requests, talks }) => {
  const quiet = quietOnes(requests, talks);
  const moved = changes(requests, talks);
  if (!quiet.length && !moved.length) return null;
  return (
    <div className="grid md:grid-cols-2 gap-4 items-start">
      {quiet.length > 0 && <section aria-labelledby="quiet" className="bg-sheet border border-rule p-4 sm:p-5">
        <h2 id="quiet" className="text-2xl font-bold">Nobody answered</h2>
        <p className="text-[15px] text-ink-2 mt-1">These can turn into "I thought you were doing it".</p>
        <ul>
          {quiet.map(({ request: r, why }) => (
            <li key={r.id} className="py-3 border-t border-rule mt-3">
              <p className="font-semibold break-words">{r.what}</p>
              <p className="text-[15px] text-ink-2 break-words">{r.from} asked {r.to} in "{r.source}". {why === 'absent' ? `${r.to} never spoke there.` : `${r.to} said nothing after that.`}</p>
              <button className={COPY} onClick={() => copy(noteForQuiet(r), 'Message copied', noteForQuiet(r))}>Copy a message to {r.to}</button>
            </li>
          ))}
        </ul>
      </section>}
      {moved.length > 0 && <section aria-labelledby="moved" className="bg-sheet border border-rule p-4 sm:p-5">
        <h2 id="moved" className="text-2xl font-bold">What changed</h2>
        <p className="text-[15px] text-ink-2 mt-1">A new day only helps the people who heard it.</p>
        <ul>
          {moved.map((c) => (
            <li key={c.request.id} className="py-3 border-t border-rule mt-3">
              <p className="font-semibold break-words">{c.request.what}</p>
              <p className="text-[15px]"><del className="cut">{dayName(c.from.day)}</del> <ins className="added">{dayName(c.request.day!)}</ins></p>
              <p className="text-[15px] text-ink-2 mt-1 break-words">{c.missed.length
                ? `${and(c.missed)} may still have the old day: nothing shows ${c.missed.length === 1 ? 'they' : 'that they'} heard the new one.`
                : 'Everyone who spoke when the old day was given also spoke when it changed.'}</p>
              {c.missed.length > 0 && <button className={COPY} onClick={() => copy(noteForChange(c), 'Message copied', noteForChange(c))}>Copy a message to {and(c.missed)}</button>}
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
};

/** Before one more request goes out: what the person already has that day. */
export const OneMore: React.FC<{ requests: Request[]; people: string[]; onAdd: (r: Pick<Request, 'from' | 'to' | 'what' | 'day'>) => void }> = ({ requests, people, onAdd }) => {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [what, setWhat] = useState('');
  const [day, setDay] = useState('');
  const r = to && isDay(day) ? room(requests, to, day) : null;
  const ready = !!r && !!from && from !== to && !!what.trim();
  return (
    <section aria-labelledby="one-more" className="bg-sheet border border-rule p-4 sm:p-5">
      <h2 id="one-more" className="text-2xl font-bold">Before you ask for one more thing</h2>
      <p className="text-[15px] text-ink-2 mt-1">See what a yes would cost. TRACE only knows about the requests on this page.</p>
      <form className="grid sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_1fr] gap-3 mt-4 items-end" onSubmit={(e) => { e.preventDefault(); if (ready) { onAdd({ from, to, what: what.trim(), day }); setWhat(''); } }}>
        <label className="text-sm text-ink-3 min-w-0">Who is asking<select className={`${FIELD} text-ink`} value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Choose</option>{people.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="text-sm text-ink-3 min-w-0">For whom<select className={`${FIELD} text-ink`} value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose</option>{people.filter((p) => p !== from).map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="text-sm text-ink-3 min-w-0">What<input className={`${FIELD} text-ink`} value={what} maxLength={80} onChange={(e) => setWhat(e.target.value)} /></label>
        <label className="text-sm text-ink-3 min-w-0">By when<input type="date" className={`${FIELD} text-ink`} value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <div aria-live="polite" className="sm:col-span-2 lg:col-span-4">
          {r && (r.there.length ? (
            <div className="p-4 bg-red-wash border-2 border-red rounded-md">
              <p className="text-lg font-semibold">{to} already has {r.there.length === 1 ? 'something' : `${r.there.length} things`} on {dayName(day)}</p>
              <ul className="list-disc pl-5 mt-1 text-[15px]">{r.there.map((x) => <li key={x.id} className="break-words">{x.what}, for {x.from}</li>)}</ul>
              <p className="text-[15px] mt-2">Which of these would you move? The next working day with nothing on it is <button type="button" className="underline underline-offset-4 cursor-pointer" onClick={() => setDay(r.free)}>{dayName(r.free)}</button>.</p>
            </div>
          ) : <p className="p-4 bg-well border border-rule text-[15px]">{to} has nothing else on {dayName(day)} that TRACE knows of.</p>)}
        </div>
        <div className="sm:col-span-2 lg:col-span-4"><button type="submit" disabled={!ready} className={r?.there.length ? QUIET : MAIN}>{r?.there.length ? 'Ask anyway' : 'Add this request'}</button></div>
      </form>
    </section>
  );
};
