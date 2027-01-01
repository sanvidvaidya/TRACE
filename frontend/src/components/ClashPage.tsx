import React, { useEffect, useRef, useState } from 'react';
import { TraceNode } from '../types/trace';
import { and, Decision, initials, MAX_BYTES, parseTranscript, requirementFor } from '../lib/meeting';
import {
  Answers, applied, asDecision, askers, clashesIn, cleanRequests, dayName, Found, isDay, MAX_TALKS,
  noteForClash, oneName, Request, requestClashes, saysClash, Talk, tooLong, week,
} from '../lib/clashes';
import { SAMPLE_REQUESTS, SAMPLE_TALKS } from '../lib/sampleClashes';
import { noteAfter } from '../lib/followUps';
import { sayLink } from '../lib/sayBack';
import { track } from '../lib/events';
import { copy, CopyNote, FIELD, MAIN, QUIET } from './CopyNote';
import { Chase, OneMore } from './FollowUps';
import { FileText, Plus } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  nodes: TraceNode[];
  onAdd: (decisions: Decision[]) => void;
  onOpenPlan: () => void;
  /** Goes up each time the made-up week is asked for from another page. */
  openWeek: number;
}
interface Draft { id: number; label: string; said: string; text: string }

const today = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
const LABELS = ['First meeting', 'Second meeting'];
const draft = (id: number): Draft => ({ id, label: LABELS[id - 1] ?? `Conversation ${id}`, said: today(), text: '' });

const Card: React.FC<{ who: string; role: string; verb?: string; children: React.ReactNode; request: Request; tone: 'bad' | 'ok' | 'plain'; note?: string }> = ({ who, role, verb, children, request: r, tone, note }) => {
  const edge = { bad: 'border-red', ok: 'border-ok', plain: 'border-ink-3' }[tone];
  return (
    <details className={`flex-[1_1_180px] min-w-0 bg-sheet border-2 rounded-md ${edge} ${r.suggested ? 'border-dashed' : ''}`}>
      <summary className="p-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="flex-none w-9 h-9 rounded-full bg-ink text-sheet text-sm font-semibold flex items-center justify-center">{initials(who)}</span>
          <span className="min-w-0 leading-tight break-words">{who}{verb && ` ${verb}`}{role && <span className="block text-sm text-ink-3">{role}</span>}</span>
        </span>
        <span className="block mt-2 font-copy text-lg leading-snug break-words">{children}</span>
        {note && <span className="block text-sm text-ink-3 mt-1">{note}</span>}
      </summary>
      <p className="px-3 pb-3 text-[15px] text-ink-2 break-words">{r.from}{r.to && ` to ${r.to}`}: "{r.quote}"<span className="block text-sm text-ink-3">{r.source}</span></p>
    </details>
  );
};

export const ClashPage: React.FC<Props> = ({ nodes, onAdd, onOpenPlan, openWeek }) => {
  const [drafts, setDrafts] = useState<Draft[]>(() => [draft(1), draft(2)]);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [found, setFound] = useState<(Found & { roles: Map<string, string>; people: string[]; talks: Talk[]; sample: boolean }) | null>(null);
  const [requests, setRequests] = useState<Request[]>([]);
  const [answers, setAnswers] = useState<Answers>({});
  const [at, setAt] = useState(0);
  const [meaning, setMeaning] = useState('');
  const top = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  /** An answer that arrives after the visitor started over belongs to nobody. */
  const run = useRef(0);

  const parse = (d: Omit<Draft, 'id'>) => {
    const { turns, people } = parseTranscript(d.text, 1);
    return { talk: { label: d.label.trim() || 'Conversation', said: d.said, turns } as Talk, people };
  };
  const parseAll = (list: Omit<Draft, 'id'>[]) => {
    const parsed = list.map(parse);
    return oneName(parsed.map((p) => p.talk)).map((talk, i) => ({ talk, people: parsed[i].people.map((p, n, all) => ({ ...p, name: talk.turns[parsed[i].talk.turns.findIndex((t) => t.who === all[n].name)].who })) }));
  };
  const show = (f: Found, parsed: ReturnType<typeof parse>[], sample: boolean) => {
    const roles = new Map(parsed.flatMap((p) => p.people.filter((x) => x.role).map((x) => [x.name, x.role] as const)));
    setFound({ ...f, roles, talks: parsed.map((p) => p.talk), sample, people: [...new Set([...parsed.flatMap((p) => p.people.map((x) => x.name)), ...f.requests.map((r) => r.to)])].filter(Boolean) });
    setRequests(f.requests); setAnswers({}); setAt(0); setMeaning('');
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }));
  };
  const openSample = () => { run.current++; setBusy(false); const parsed = parseAll(SAMPLE_TALKS); show(cleanRequests(SAMPLE_REQUESTS, parsed.map((p) => p.talk)), parsed, true); };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (openWeek) openSample(); }, [openWeek]);

  const change = (id: number, c: Partial<Draft>) => { setProblem(''); setDrafts((old) => old.map((d) => (d.id === id ? { ...d, ...c } : d))); };
  const handleFile = async (id: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (/^(?:audio|video)\//.test(file.type)) return setProblem('Bring a recording to "Drop anything here" on the Home page, or choose the transcript file of the meeting here.');
    if (file.size > 2 * 1024 * 1024) return setProblem('That file is over 2 MB, which is more than a transcript should be.');
    change(id, { text: await file.text(), label: file.name.replace(/\.[^.]+$/, '').slice(0, 40) });
  };

  const filled = drafts.filter((d) => d.text.trim());
  const read = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const d of filled) {
      if (!isDay(d.said)) return setProblem(`Choose the day "${d.label}" happened. "By Tuesday" depends on it.`);
      try { parse(d); } catch { return setProblem(`"${d.label}" does not say who is talking. Put a name and a colon before each line, like "Anita: I need the demo by Tuesday."`); }
    }
    const parsed = parseAll(filled);
    const talks = parsed.map((p) => p.talk);
    if (tooLong(talks, MAX_BYTES)) return setProblem('That is more than TRACE can read in one go, which is about an hour of talking in total. Take one out, or paste only the part that matters.');
    const mine = ++run.current;
    setBusy(true);
    setProblem('');
    try {
      const f = await requestClashes(talks);
      if (mine !== run.current) return;
      show(f, parsed, false);
      track('ai_review', 'finished');
    } catch (err) {
      if (mine !== run.current) return;
      setProblem(err instanceof Error ? err.message : 'The AI did not finish.');
      track('ai_review', 'failed');
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };

  const frame = 'pt-7 sm:pt-9 max-w-6xl mx-auto pb-20 space-y-8 scroll-mt-14';

  if (found) {
    const clashes = clashesIn(requests, found.differs);
    const index = Math.min(at, Math.max(0, clashes.length - 1));
    const clash = clashes[index];
    const answer = clash && answers[clash.key];
    const after = applied(requests, clashes, answers);
    const open = clashes.filter((c) => !answers[c.key]).length;
    const byId = (list: Request[], id: number) => list.find((r) => r.id === id)!;
    const role = (name: string) => found.roles.get(name) ?? '';
    const go = (n: number) => { setAt(n); setMeaning(''); requestAnimationFrame(() => title.current?.focus({ preventScroll: true })); };
    const settle = (value: string) => { setAnswers({ ...answers, [clash.key]: value }); setMeaning(''); requestAnimationFrame(() => title.current?.focus({ preventScroll: true })); };
    const undo = () => { const { [clash.key]: _, ...rest } = answers; setAnswers(rest); };
    const alter = (id: number, c: Partial<Request>) => setRequests(requests.map((r) => (r.id === id ? { ...r, ...c } : r)));
    const remove = (r: Request) => {
      const mine = run.current;
      setRequests((old) => old.filter((x) => x.id !== r.id));
      // Undo belongs to this list, not to one opened since.
      toast('Removed from this list.', { action: { label: 'Undo', onClick: () => { if (mine === run.current) setRequests((old) => (old.some((x) => x.id === r.id) ? old : [...old, r].sort((a, b) => a.id - b.id))); } } });
    };
    const inPlan = (r: Request) => !!requirementFor(nodes, asDecision(r));
    const waiting = after.filter((r) => !inPlan(r));
    const next = clashes.findIndex((c, i) => i !== index && !answers[c.key]);
    const says = clash && saysClash(clash, requests);
    const note = clash && (answer ? noteAfter(clash, requests, after, answer) : noteForClash(clash, requests));
    const unsettled = new Set(clashes.filter((c) => !answers[c.key]).flatMap((c) => c.ids));
    const addOne = (r: Pick<Request, 'from' | 'to' | 'what' | 'day'>) => {
      const id = Math.max(0, ...found.requests.map((x) => x.id), ...requests.map((x) => x.id)) + 1;
      setRequests([...requests, { ...r, id, line: -id, when: '', quote: r.what, source: 'Typed in by hand', at: null, unclear: '' }]);
      toast.success(`Added for ${r.to}.`);
    };
    const everyone = [...new Set(after.map((r) => r.to))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b));

    const calendar = () => {
      if (clash.kind !== 'day') return null;
      const theirs = after.filter((r) => r.to === clash.who && r.day);
      const inClash = theirs.filter((r) => clash.ids.includes(r.id)).map((r) => r.day!);
      return <ol className="space-y-1.5">
        {week(clash.day, inClash).map((day) => {
          const crowded = !answer && day === clash.day;
          return (
            <li key={day} className={`grid grid-cols-[3.5rem_1fr] gap-2.5 items-center rounded-md border-2 px-2.5 py-2 min-h-13 ${crowded ? 'bg-red-wash border-red' : 'bg-sheet border-sheet'}`}>
              <span className="font-semibold leading-tight">{dayName(day, 'short').split(' ')[0]}<span className="block text-sm font-normal text-ink-3">{dayName(day, 'short').split(' ').slice(1).join(' ')}</span></span>
              <div className="flex flex-wrap gap-2.5 min-w-0">
                {theirs.filter((r) => r.day === day).map((r) => {
                  const part = clash.ids.includes(r.id);
                  return <Card key={r.id} who={r.from} role={role(r.from)} request={r} tone={!part ? 'plain' : !answer ? 'bad' : r.suggested ? 'plain' : 'ok'} note={r.suggested ? 'Suggested day' : undefined}>{r.what}</Card>;
                })}
              </div>
            </li>
          );
        })}
      </ol>;
    };

    return (
      <div ref={top} className={frame}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] text-ink-2">
            {found.sample && 'This team is made up. '}{requests.length} request{requests.length === 1 ? '' : 's'} from {found.talks.length} conversation{found.talks.length === 1 ? '' : 's'}. {clashes.length ? open ? `${open} of ${clashes.length} clash${clashes.length === 1 ? '' : 'es'} left to settle.` : 'Every clash is settled.' : ''}
          </p>
          <button onClick={() => { run.current++; setFound(null); }} className={found.sample ? MAIN : QUIET}>{found.sample ? 'Use your own' : 'Change the conversations'}</button>
        </div>
        {found.cut && <p role="status" className="p-3 bg-marker/30 border border-warn text-warn text-[15px]">The AI ran out of room, so some requests are missing. Read fewer conversations at a time.</p>}

        {!clash && <section className="bg-sheet border border-rule p-5 sm:p-8">
          <h1 className="text-3xl font-bold">{requests.length ? 'No clashes found' : 'No requests found'}</h1>
          <p className="text-[17px] text-ink-2 mt-2">{requests.length ? 'No two people want different things from one person on the same day. Check the list below: a missing name or day can hide a clash.' : 'TRACE looks for lines where somebody asks a person to do something. That it found none is not proof there were none.'}</p>
        </section>}

        {clash && says && <section aria-label="This clash">
          <p className="text-[15px] text-ink-3">Clash {index + 1} of {clashes.length}</p>
          <h1 ref={title} tabIndex={-1} className="font-copy text-[27px] sm:text-[38px] font-normal leading-tight mt-1 mb-5 outline-none break-words">
            {!answer ? says.title : clash.kind === 'day' ? `${byId(requests, Number(answer)).what} comes first` : clash.kind === 'versions' ? 'Everyone has the same version' : `"${clash.word}" now means something`}
          </h1>

          {clash.kind === 'day' ? calendar() : (
            <div className="flex flex-wrap gap-2.5">
              {clash.ids.map((id) => {
                const r = byId(requests, id);
                const tone = answer ? 'ok' as const : 'bad' as const;
                if (clash.kind === 'versions') {
                  const told = r.to || 'The room';
                  return <Card key={id} who={told} role={role(r.to)} verb={answer ? 'has' : 'was told'} request={r} tone={tone}>{answer || clash.versions.find((v) => v.id === id)!.says}</Card>;
                }
                const [before, ...rest] = r.quote.split(new RegExp(`(?<=.*)(${clash.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i'));
                return <Card key={id} who={r.from} role={role(r.from)} verb={r.to && `asked ${r.to}`} request={r} tone={tone}>{answer ? `${r.what}: ${answer}` : <>"{before}{rest.length > 0 && <mark className="bg-marker text-ink px-0.5">{rest[0]}</mark>}{rest.slice(1).join('')}"</>}</Card>;
              })}
            </div>
          )}
          <p className="text-sm text-ink-3 mt-2">Press a card to see the exact words.</p>

          <div className="mt-6" aria-live="polite">
            <h2 className="text-xl font-bold">{answer ? 'Settled' : says.question}</h2>
            <p className="text-[15px] text-ink-2 mt-0.5">
              {!answer ? `This is not for ${clash.kind === 'day' ? clash.who : 'the team'} to guess. Ask ${and(askers(clash, requests))}${askers(clash, requests).length > 1 ? ' together' : ''}, then press the answer.`
                : clash.kind === 'day' ? 'Dashed cards are days TRACE suggests. They are not agreed until the people who asked say so.' : 'The list below now says this.'}
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {!answer && clash.kind === 'day' && clash.ids.map((id) => <button key={id} onClick={() => settle(String(id))} className={QUIET}>{byId(requests, id).what}</button>)}
              {!answer && clash.kind === 'versions' && [...new Set(clash.versions.map((v) => v.says))].map((v) => <button key={v} onClick={() => settle(v)} className={QUIET}>{v}</button>)}
              {!answer && clash.kind === 'unclear' && <form className="flex flex-wrap gap-2 w-full max-w-xl" onSubmit={(e) => { e.preventDefault(); if (meaning.trim()) settle(meaning.trim()); }}>
                <input value={meaning} onChange={(e) => setMeaning(e.target.value)} maxLength={120} aria-label={says.question} placeholder="It finds misspelled words" className={`${FIELD} flex-1 min-w-52!`} />
                <button type="submit" disabled={!meaning.trim()} className={MAIN}>Save the answer</button>
              </form>}
              {answer && next >= 0 && <button onClick={() => go(next)} className={MAIN}>Next clash</button>}
              {answer && !after.some((r) => clash.ids.includes(r.id) && inPlan(r)) && <button onClick={undo} className={QUIET}>Undo</button>}
              {!answer && clashes.length > 1 && <button onClick={() => go((index + 1) % clashes.length)} className="px-2 py-2 text-[15px] underline underline-offset-2 cursor-pointer">Skip for now</button>}
            </div>
          </div>

          {note && <CopyNote title={answer ? 'Tell them the answer' : 'Message to send'} note={note} />}
        </section>}

        <Chase requests={requests} talks={found.talks} />
        {requests.length > 0 && <OneMore requests={after} people={found.people} onAdd={addOne} />}

        {after.length > 0 && <section aria-labelledby="lists" className="pt-2">
          <h2 id="lists" className="text-2xl font-bold">Who does what, by when</h2>
          <p className="text-[15px] text-ink-2 mt-1">{found.sample ? 'Change a name or a day' : 'An AI found these. Fix a name or a day if it got one wrong'}, and the clashes update.</p>
          <div className="mt-4 grid md:grid-cols-2 gap-4 items-start">
            {everyone.map((name) => (
              <div key={name} className="bg-sheet border border-rule p-4">
                <h3 className="text-lg font-semibold break-words">{name || 'Nobody named'}{role(name) && <span className="font-normal text-ink-3">, {role(name)}</span>}</h3>
                <ul>
                  {after.filter((r) => r.to === name).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9')).map((r) => (
                    <li key={r.id} className="py-3 border-t border-rule mt-3 first:mt-2">
                      <p className="font-semibold break-words">{r.what}</p>
                      <p className="text-[15px] text-ink-2">{r.day ? `${r.suggested ? 'Suggested: ' : ''}${dayName(r.day)}` : r.when ? `"${r.when}" is not an exact day` : 'No day given'}, asked by {r.from}</p>
                      {r.to && !unsettled.has(r.id) && <button className="block mt-1 text-[15px] underline underline-offset-4 decoration-line hover:decoration-ink cursor-pointer" onClick={() => copy(sayLink(location.origin + location.pathname, { text: `${r.what}${r.day ? `, by ${dayName(r.day)}${r.suggested ? ' (a suggestion)' : ''}` : ''}`, from: r.from, to: r.to }), 'Link copied', `Send it to ${r.to}. They say it back in their own words.`)}>Copy a link for {r.to} to say it back</button>}
                      <details className="mt-1 text-[15px]">
                        <summary className="cursor-pointer text-ink-3">Exact words, and fixes</summary>
                        <p className="mt-2 text-ink-2 break-words">"{r.quote}" <span className="text-ink-3">{r.source}</span></p>
                        {inPlan(r) ? <button onClick={onOpenPlan} className="mt-2 underline underline-offset-4 decoration-line hover:decoration-ink cursor-pointer">This is in the plan. Change it there.</button> : <div className="flex flex-wrap gap-2 mt-2 items-end">
                          <label className="flex-1 min-w-32 text-sm text-ink-3">For<select value={r.to} onChange={(e) => alter(r.id, { to: e.target.value })} className={FIELD}><option value="">Nobody named</option>{found.people.filter((p) => p !== r.from).map((p) => <option key={p}>{p}</option>)}</select></label>
                          <label className="flex-1 min-w-36 text-sm text-ink-3">Day<input type="date" value={byId(requests, r.id).day ?? ''} onChange={(e) => { if (!e.target.value || isDay(e.target.value)) alter(r.id, { day: e.target.value || null }); }} className={FIELD} /></label>
                          <button onClick={() => remove(byId(requests, r.id))} className={QUIET}>Not a request</button>
                        </div>}
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-5">
            {waiting.length ? <button onClick={() => onAdd(waiting.map(asDecision))} disabled={open > 0} className={MAIN}>Put {waiting.length === 1 ? 'it' : `all ${waiting.length}`} in the plan</button> : <button onClick={onOpenPlan} className={MAIN}>See them in the plan</button>}
            {waiting.length > 0 && open > 0 && <span className="text-[15px] text-ink-3">Settle the clashes first.</span>}
          </div>
        </section>}

        <p className="text-sm text-ink-3 max-w-3xl">
          {!found.sample && 'An AI read these and can miss requests or be wrong. '}Every quote was checked against the conversation{found.dropped > 0 && `, and ${found.dropped} that did not match ${found.dropped === 1 ? 'was' : 'were'} left out`}. TRACE works out dates from the day each conversation happened. It does not know how long work takes. This page is not saved: what you put in the plan is.
        </p>
      </div>
    );
  }

  return (
    <div ref={top} className={frame}>
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Everybody wants it by Tuesday. Who goes first?</h1>
        <p className="text-[17px] leading-relaxed text-ink-2 mt-3">Give TRACE the meetings and chats where people asked for things. It shows where the requests collide, and writes the question to send back.</p>
        <button onClick={openSample} className={`${QUIET} mt-5`}>See a made-up week</button>
      </div>
      <form onSubmit={read} className="bg-sheet border border-ink p-5 sm:p-8 space-y-6">
        {drafts.map((d) => (
          <fieldset key={d.id} className="space-y-2 min-w-0">
            <legend className="sr-only">{d.label}</legend>
            <div className="flex flex-wrap gap-2 items-end">
              <label className="flex-[2_1_12rem] text-sm text-ink-3">Meeting, chat or email<input className={`${FIELD} text-ink`} maxLength={40} value={d.label} onChange={(e) => change(d.id, { label: e.target.value })} /></label>
              <label className="flex-[1_1_9rem] text-sm text-ink-3">Day it happened<input type="date" className={`${FIELD} text-ink`} value={d.said} onChange={(e) => change(d.id, { said: e.target.value })} /></label>
            </div>
            <textarea rows={4} value={d.text} onChange={(e) => change(d.id, { text: e.target.value })} aria-label={`What was said in ${d.label}`} placeholder={d.id === 1 ? 'Anita: Sam, I need the demo working by Tuesday.' : 'Ravi: Sam, can we make search smarter by Tuesday?'}
              className="w-full p-3 bg-well border border-rule focus:border-ink outline-none font-copy text-[17px] leading-relaxed placeholder:text-ink-3 resize-y" />
            <div className="flex flex-wrap gap-2">
              <label className={`${QUIET} inline-flex items-center gap-1.5 focus-within:outline-2 focus-within:outline-ink`}><FileText className="w-4 h-4" />Choose a file<input type="file" accept=".vtt,.srt,.txt,audio/*,video/*" className="sr-only" aria-label={`Choose a file for ${d.label}`} onChange={(e) => handleFile(d.id, e)} /></label>
              {drafts.length > 1 && <button type="button" onClick={() => { setProblem(''); setDrafts(drafts.filter((x) => x.id !== d.id)); }} className={QUIET}>Remove</button>}
            </div>
          </fieldset>
        ))}
        {drafts.length < MAX_TALKS && <button type="button" onClick={() => setDrafts([...drafts, draft(Math.max(...drafts.map((d) => d.id)) + 1)])} className={`${QUIET} inline-flex items-center gap-1.5`}><Plus className="w-4 h-4" />Add another</button>}
        <div className="space-y-3 border-t border-rule pt-5">
          <p className="text-[15px] text-ink-2 leading-relaxed">Reading them sends the names and words above to Cloudflare's AI service. TRACE does not store them. To share the AI out fairly, TRACE keeps a scrambled form of your internet address until midnight UTC.</p>
          <label className="flex items-start gap-2.5 text-[15px] cursor-pointer"><input type="checkbox" className="mt-1 w-4 h-4 accent-ink" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />The people in these conversations agreed to them being shared this way</label>
          {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
          <button type="submit" disabled={busy || !agreed || !filled.length} className={MAIN}>{busy ? 'Reading…' : 'Find the clashes'}</button>
        </div>
      </form>
    </div>
  );
};
