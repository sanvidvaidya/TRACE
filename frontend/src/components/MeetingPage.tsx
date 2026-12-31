import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TraceNode } from '../types/trace';
import {
  bytes, cleanMeeting, clock, correct, Decision, disagrees, forModel, groupsFor, initials, matchPeople, MAX_BYTES, Meeting,
  noteFor, parseTranscript, renamed, requestMeeting, requirementFor, Seat, seatName, Transcript, Turn,
} from '../lib/meeting';
import { SAMPLE_ANSWER, SAMPLE_TRANSCRIPT } from '../lib/sampleMeeting';
import { track } from '../lib/events';
import { sayLink } from '../lib/sayBack';
import { copy } from './CopyNote';
import { KIND_SAYS, MeetingThreads, people } from './MeetingThreads';
import { FileText, Minus, Plus } from 'lucide-react';
import { toast } from 'sonner';

const QUIET = 'px-3.5 py-2 rounded-sm border border-rule hover:border-ink bg-sheet text-[15px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const MAIN = 'px-3.5 py-2 rounded-sm bg-ink hover:bg-ink-2 disabled:opacity-40 disabled:cursor-not-allowed text-sheet text-[15px] font-semibold cursor-pointer';
const FIELD = 'w-full min-w-0 h-10 px-2.5 rounded-sm bg-sheet border border-rule focus:border-ink outline-none text-[15px]';
const MAX_PEOPLE = 40;

interface Props {
  /** A transcript that was pasted on another page. */
  incoming: { text: string } | null;
  nodes: TraceNode[];
  onAdd: (decisions: Decision[]) => void;
  onRemove: (id: string) => void;
  onOpenPlan: () => void;
}

/** Everyone round the table. The person with the final say is yellow. */
const Table: React.FC<{ names: string[]; final: string }> = ({ names, final }) => {
  const r = names.length > 16 ? 13 : 21;
  return (
    <svg viewBox="0 0 600 190" className="w-full max-w-2xl mx-auto block" role="img" aria-label={`${people(names.length)} round a table`}>
      <rect x={150} y={62} width={300} height={66} rx={33} fill="var(--color-well)" stroke="var(--color-rule-strong)" />
      <text x={300} y={101} textAnchor="middle" fontSize={17} fill="var(--color-ink-3)">{people(names.length)}</text>
      {names.map((name, i) => {
        const a = Math.PI / 2 + (i / names.length) * Math.PI * 2;
        const x = 300 + Math.cos(a) * 232, y = 95 + Math.sin(a) * 70;
        return (
          <g key={name}>
            <circle cx={x} cy={y} r={r} fill={name === final ? 'var(--color-marker)' : 'var(--color-sheet)'} stroke="var(--color-ink)" strokeWidth={2.5} />
            <text x={x} y={y + 5} textAnchor="middle" fontSize={r > 13 ? 15 : 11} fontWeight={600} fill="var(--color-ink)">{initials(name)}</text>
          </g>
        );
      })}
    </svg>
  );
};

/** The meeting from start to end: one bar per person speaking, as tall as they spoke long. Decisions are highlighted. */
const Strip: React.FC<{ turns: Turn[]; decisions: Decision[]; current: Decision; onPick: (d: Decision) => void }> = ({ turns, decisions, current, onPick }) => {
  const timed = turns.every((t) => t.at !== null);
  const last = timed ? Math.max(1, turns[turns.length - 1].end ?? turns[turns.length - 1].at!) : turns.length;
  const at = (i: number) => (((timed ? turns[i].at! : i) + (timed ? 0 : 0.5)) / last) * 96 + 2;
  const most = Math.max(...turns.map((t) => t.text.length));
  return (
    <div className="relative h-16 border-b border-rule-strong" aria-hidden="true">
      {decisions.map((d) => (
        <button key={d.id} tabIndex={-1} onClick={() => onPick(d)} title={d.text} className={`absolute inset-y-0 w-5 -ml-2.5 cursor-pointer bg-marker ${d === current ? 'border-b-[3px] border-ink' : 'opacity-60 hover:opacity-100'}`} style={{ left: `${at(d.line)}%` }} />
      ))}
      {turns.map((t, i) => (
        <i key={i} className="absolute top-1/2 w-[3px] -ml-px bg-ink-2 pointer-events-none" style={{ left: `${at(i)}%`, height: `${15 + (t.text.length / most) * 70}%`, transform: 'translateY(-50%)' }} />
      ))}
    </div>
  );
};

export const MeetingPage: React.FC<Props> = ({ incoming, nodes, onAdd, onRemove, onOpenPlan }) => {
  const [text, setText] = useState('');
  const [talk, setTalk] = useState<Transcript | null>(null);
  const [isSample, setIsSample] = useState(false);
  const [rows, setRows] = useState<Seat[]>([]);
  const [count, setCount] = useState(0);
  const [finalRow, setFinalRow] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [found, setFound] = useState<{ meeting: Meeting; turns: Turn[]; names: string[]; roles: Map<string, string> } | null>(null);
  const [currentId, setCurrentId] = useState(0);
  const [person, setPerson] = useState('');
  const [fixes, setFixes] = useState<Record<number, Record<string, 'same' | 'none'>>>({});
  const [words, setWords] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [dropped, setDropped] = useState<number[]>([]);
  const top = useRef<HTMLDivElement>(null);
  /** An answer that arrives after the visitor started over belongs to nobody. */
  const run = useRef(0);

  const show = (meeting: Meeting, turns: Turn[], seats: Seat[]) => {
    const { people: names } = matchPeople(seats, seats.length);
    const roles = new Map<string, string>();
    seats.forEach((r, i) => { if (r.role.trim()) roles.set(seatName(seats, i), r.role.trim()); });
    setFound({ meeting, turns, names, roles });
    const first = meeting.decisions.find(disagrees) ?? meeting.decisions[0];
    setCurrentId(first?.id ?? 0);
    setPerson(first?.answers.find((a) => a.kind === 'different')?.who ?? '');
    setFixes({}); setWords({}); setDropped([]); setEditing(null);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }));
  };

  const readSample = (turns: Turn[], seats: Seat[]) => {
    const name = (who: string) => { const i = seats.findIndex((r) => r.from === who); return i < 0 ? who : seatName(seats, i); };
    const said = renamed(turns, seats);
    show(cleanMeeting(SAMPLE_ANSWER.map((e) => ('who' in e ? { ...e, who: name(e.who) } : e)), said), said, seats);
  };

  const open = (raw: string) => {
    run.current++;
    setBusy(false);
    setText(raw);
    setFound(null);
    setProblem('');
    setAgreed(false);
    try {
      const t = parseTranscript(raw);
      const seats = t.people.map((p) => ({ from: p.name, name: p.name, role: p.role }));
      const sample = raw === SAMPLE_TRANSCRIPT;
      if (bytes(forModel(t.turns)) > MAX_BYTES) throw new Error('This meeting is too long to read in one go. TRACE can take about an hour of talking: paste one part of it at a time.');
      setTalk(t);
      setIsSample(sample);
      setRows(seats);
      setCount(seats.length);
      setFinalRow(0);
      if (sample) readSample(t.turns, seats);
    } catch (e) {
      setTalk(null);
      setProblem(e instanceof Error ? e.message : 'TRACE could not read that.');
    }
  };

  useEffect(() => { if (incoming) open(incoming.text); }, [incoming]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // So the same file can be chosen again.
    if (!file) return;
    if (/^(?:audio|video)\//.test(file.type)) { setTalk(null); setProblem('TRACE cannot listen to recordings yet. In Zoom, download the "Audio transcript" file of the meeting and choose that instead.'); return; }
    if (file.size > 2 * 1024 * 1024) { setTalk(null); setProblem('That file is over 2 MB, which is more than a transcript should be.'); return; }
    open(await file.text());
  };

  const setNumber = (n: number) => {
    const talking = rows.filter((r) => r.from !== null).length;
    const next = Math.max(2, Math.min(MAX_PEOPLE, n));
    setCount(next);
    // Rows for people who said nothing come and go with the number. People who talked always stay.
    setRows((old) => (next > old.length ? [...old, ...Array.from({ length: next - old.length }, () => ({ from: null, name: '', role: '' }))] : old.slice(0, Math.max(next, talking))));
    if (finalRow >= Math.max(next, talking)) setFinalRow(0);
  };
  const edit = (i: number, change: Partial<Seat>) => setRows((old) => old.map((r, j) => (j === i ? { ...r, ...change } : r)));

  const seats = useMemo(() => matchPeople(rows, count), [rows, count]);
  const finalName = rows[finalRow] ? seatName(rows, finalRow) : '';

  const read = async () => {
    if (!talk) return;
    if (isSample) return readSample(talk.turns, rows);
    const mine = ++run.current;
    setBusy(true);
    setProblem('');
    try {
      const turns = renamed(talk.turns, rows);
      const meeting = await requestMeeting(turns, turns.some((t) => t.who === finalName) ? finalName : '');
      if (mine !== run.current) return;
      show(meeting, turns, rows);
      track('ai_review', 'finished');
    } catch (e) {
      if (mine !== run.current) return;
      setProblem(e instanceof Error ? e.message : 'The AI did not finish.');
      track('ai_review', 'failed');
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };

  const startOver = () => { run.current++; setBusy(false); setTalk(null); setFound(null); setText(''); setProblem(''); };

  const title = 'pt-9 sm:pt-12 max-w-6xl mx-auto pb-20 space-y-8 scroll-mt-14';

  /* ---------- who heard what ---------- */
  if (found) {
    const { meeting, turns, names, roles } = found;
    const decisions = meeting.decisions.filter((d) => !dropped.includes(d.id))
      .map((d) => correct({ ...d, text: words[d.id] ?? d.text }, fixes[d.id] ?? {}));
    const listed = [...decisions].sort((a, b) => Number(disagrees(b)) - Number(disagrees(a)) || a.line - b.line);
    const current = decisions.find((d) => d.id === currentId) ?? listed[0];
    const inPlan = (d: Decision) => !!requirementFor(nodes, d);
    const pick = (d: Decision) => {
      setCurrentId(d.id);
      setEditing(null);
      setPerson(d.answers.find((a) => a.kind === 'different')?.who ?? '');
    };
    const settled = !!current && inPlan(current);
    const waiting = decisions.filter((d) => !inPlan(d));
    const original = meeting.decisions.find((d) => d.id === current?.id);
    const theirs = current?.answers.find((a) => a.who === person);
    const note = current ? noteFor(current, names) : '';
    const counts = current ? groupsFor(current, names).reduce((c, g) => ({ ...c, [g.kind]: (c[g.kind] ?? 0) + g.names.length }), {} as Record<string, number>) : {};
    const apart = decisions.filter(disagrees).length;

    return (
      <div ref={top} className={title}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Who heard what</h1>
            <p className="text-[17px] leading-relaxed text-ink-2 mt-2">
              {isSample && 'This meeting is made up. '}
              {decisions.length ? `${decisions.length} decision${decisions.length === 1 ? '' : 's'}, ${apart ? decisions.length === 1 ? 'and people left with different versions of it' : `and people left with different versions of ${apart === decisions.length ? 'every one' : apart}` : 'and nobody was found repeating a different version'}.` : 'No decisions to show.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setFound(null)} className={QUIET}>Change who was there</button>
            <button onClick={startOver} className={isSample ? MAIN : QUIET}>{isSample ? 'Use your own meeting' : 'Another meeting'}</button>
          </div>
        </div>

        {meeting.stoppedAt !== undefined && <p role="status" className="p-3 bg-marker/30 border border-warn text-warn text-[15px]">The AI ran out of room{meeting.stoppedAt > 0 ? ` around ${clock(turns[meeting.stoppedAt].at) || `line ${meeting.stoppedAt + 1}`}` : ''}, so anything decided after that is missing. Paste the rest of the meeting by itself to read it.</p>}

        {!current && <div className="bg-sheet border border-rule p-5 sm:p-8 text-[17px] text-ink-2">The AI found no firm decisions in this meeting. That is not proof there were none.</div>}

        {current && <>
          <div>
            <Strip turns={turns} decisions={decisions} current={current} onPick={pick} />
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Decisions, disagreements first">
              {listed.map((d) => (
                <li key={d.id} className="max-w-full">
                  <button onClick={() => pick(d)} aria-pressed={d.id === current.id} className={`max-w-full text-left px-3 py-2 rounded-sm border text-[15px] cursor-pointer ${d.id === current.id ? 'border-ink bg-marker' : 'border-rule bg-sheet hover:border-ink'}`}>
                    {clock(d.at) && <span className="text-ink-2 mr-1.5">{clock(d.at)}</span>}
                    {d.text.length > 60 ? `${d.text.slice(0, 57)}...` : d.text}
                    {inPlan(d) ? <span className="ml-1.5 text-ok font-semibold">In the plan</span> : disagrees(d) && <span className="ml-1.5 text-red font-semibold">Differs</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <section aria-label="This decision" className="bg-sheet border border-rule px-4 sm:px-8 py-7">
            {editing === null ? (
              <h2 className="font-copy text-center text-[23px] sm:text-[32px] font-normal leading-[1.45] max-w-3xl mx-auto"><span className="bg-marker px-2 box-decoration-clone">{current.text}</span></h2>
            ) : (
              <form className="max-w-3xl mx-auto space-y-2" onSubmit={(e) => { e.preventDefault(); setWords({ ...words, [current.id]: editing.trim() }); setEditing(null); }}>
                <label htmlFor="decision" className="font-semibold text-[15px]">What was decided, in your words</label>
                <textarea id="decision" autoFocus rows={2} maxLength={300} value={editing} onChange={(e) => setEditing(e.target.value)} className="w-full p-3 bg-well border border-rule focus:border-ink outline-none font-copy text-xl" />
                <div className="flex gap-2"><button type="submit" disabled={!editing.trim()} className={MAIN}>Save</button><button type="button" onClick={() => setEditing(null)} className={QUIET}>Cancel</button></div>
              </form>
            )}
            <p className="text-center text-[15px] text-ink-3 mt-3">{current.who} said "{current.quote}"{clock(current.at) && ` at ${clock(current.at)}`}</p>
            <p className="text-center text-[15px] text-ink-2 mt-1" aria-live="polite">
              {(['same', 'different', 'question', 'none'] as const).filter((k) => counts[k]).map((k) => `${counts[k]} ${KIND_SAYS[k]}`).join(', ')}
            </p>

            <MeetingThreads decision={current} everyone={names} roles={roles} settled={settled} selected={person} onSelect={setPerson} />

            <div className="mt-6 pt-5 border-t border-rule min-h-32 text-center" aria-live="polite">
              {person && person !== current.who ? <>
                <p className="font-copy text-lg leading-snug">
                  {theirs?.quote ? <>{person}{roles.get(person) && `, ${roles.get(person)}`}: "{theirs.quote}"</> : theirs ? `You marked ${person} as understood.` : `TRACE found no answer from ${person}. It never counts silence as a yes.`}
                </p>
                {!settled && <label className="max-w-full inline-flex flex-wrap items-center justify-center gap-2 mt-3 text-[15px] text-ink-2">
                  Not right? {person}
                  <select value={fixes[current.id]?.[person] ?? 'ai'} onChange={(e) => {
                    const { [person]: _, ...others } = fixes[current.id] ?? {};
                    setFixes({ ...fixes, [current.id]: e.target.value === 'ai' ? others : { ...others, [person]: e.target.value as 'same' | 'none' } });
                  }} className="max-w-full h-9 px-2 bg-sheet border border-rule rounded-sm text-ink">
                    <option value="ai">{KIND_SAYS[original?.answers.find((a) => a.who === person)?.kind ?? 'none']}, as TRACE read it</option>
                    <option value="same">understood</option>
                    <option value="none">did not answer this</option>
                  </select>
                </label>}
              </> : <p className="text-[15px] text-ink-3">Press a person to see what they said.</p>}
            </div>

            <div className="flex flex-wrap justify-center gap-2 mt-4">
              {settled
                ? <><button onClick={onOpenPlan} className={MAIN}>See it in the plan</button><button onClick={() => onRemove(requirementFor(nodes, current)!.id)} className={QUIET}>Undo</button></>
                : <>
                  <button onClick={() => onAdd([current])} disabled={editing !== null} className={MAIN}>Put this in the plan</button>
                  <button onClick={() => setEditing(current.text)} disabled={editing !== null} className={QUIET}>Edit the wording</button>
                  <button onClick={() => {
                    const id = current.id;
                    setDropped((old) => [...old, id]);
                    setPerson('');
                    toast('Removed from this list.', { action: { label: 'Undo', onClick: () => setDropped((old) => old.filter((x) => x !== id)) } });
                  }} className={QUIET}>Not a decision</button>
                </>}
            </div>
          </section>

          <div className="grid lg:grid-cols-2 gap-8">
            <section aria-labelledby="note">
              <h2 id="note" className="text-xl font-bold">Note to send</h2>
              {note ? <>
                <pre className="mt-3 p-4 bg-sheet border border-rule font-sans text-[15px] leading-relaxed whitespace-pre-wrap">{note}</pre>
                <button className={`${QUIET} mt-3`} onClick={() => navigator.clipboard.writeText(note).then(() => toast.success('Note copied'), () => toast.error('Your browser blocked copying. Select the text instead.'))}>Copy the note</button>
              </> : <p className="mt-3 text-[15px] text-ink-2">Everyone showed they understood this one, so there is nothing to send.</p>}
              {current && <div className="mt-6">
                <h3 className="text-lg font-semibold">Ask somebody to say it back</h3>
                <p className="text-[15px] text-ink-2 mt-1">Copy their link. They read the decision, then write what they understood.</p>
                <div className="flex flex-wrap gap-2 mt-3">{names.filter((n) => n !== current.who).map((n) => <button key={n} className={QUIET} onClick={() => copy(sayLink(location.origin + location.pathname, { text: current.text, from: current.who, to: n }), 'Link copied', `Send it to ${n}.`)}>{n}</button>)}</div>
              </div>}
            </section>
            <section aria-labelledby="tasks">
              <h2 id="tasks" className="text-xl font-bold">Nobody took this on</h2>
              {meeting.tasks.length ? <ul className="mt-3 border-t border-rule-strong">
                {meeting.tasks.map((t, i) => (
                  <li key={i} className="py-3 border-b border-rule"><span className="block font-semibold">{t.text}</span><span className="block text-[15px] text-ink-3">{t.who} said "{t.quote}"{clock(turns[t.line].at) && ` at ${clock(turns[t.line].at)}`}</span></li>
                ))}
              </ul> : <p className="mt-3 text-[15px] text-ink-2">No task was found without an owner.</p>}
            </section>
          </div>
        </>}

        <div className="flex flex-wrap items-center gap-3 text-sm text-ink-3">
          {waiting.length > 1 && <button onClick={() => onAdd(waiting)} disabled={editing !== null} className={QUIET}>Put all {waiting.length} in the plan</button>}
          <p className="flex-1 min-w-60">
            {!isSample && 'An AI read this meeting and can miss things or be wrong. '}Every quote was checked against the transcript{meeting.dropped > 0 && `, and ${meeting.dropped} answer${meeting.dropped === 1 ? '' : 's'} that did not match ${meeting.dropped === 1 ? 'was' : 'were'} left out`}. This page is not saved: what you put in the plan is.
          </p>
        </div>
      </div>
    );
  }

  /* ---------- the transcript, then who was there ---------- */
  return (
    <div ref={top} className={title}>
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Everyone left the call. Did they hear the same thing?</h1>
        <p className="text-[17px] leading-relaxed text-ink-2 mt-3">Give TRACE the transcript of a meeting. It finds what was decided, shows who understood it differently, and puts the right version in your plan.</p>
        <button onClick={() => open(SAMPLE_TRANSCRIPT)} className={`${QUIET} mt-5`}>See a made-up meeting</button>
      </div>

      {!talk && (
        <form onSubmit={(e) => { e.preventDefault(); open(text); }} className="bg-sheet border border-ink p-5 sm:p-8 space-y-3">
          <label htmlFor="transcript" className="block text-lg font-semibold">Paste the transcript</label>
          <textarea id="transcript" rows={9} value={text} onChange={(e) => { setText(e.target.value); setProblem(''); }} aria-describedby="transcript-note"
            placeholder={'Priya: Alerts must go out within 24 hours.\nTom: So we build it in real-time, got it.\nDana: Within a day works for my team.'}
            className="w-full p-4 bg-well border border-rule focus:border-ink outline-none font-copy text-[17px] leading-relaxed placeholder:text-ink-3 resize-y" />
          {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
          <p id="transcript-note" className="text-sm text-ink-3">Zoom's .vtt transcript, an .srt file, or plain text with a name before each line. Nothing is sent until you press "Read this meeting" on the next step.</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!text.trim()} className={MAIN}>Next: who was there</button>
            <label className={`${QUIET} inline-flex items-center gap-1.5 focus-within:outline-2 focus-within:outline-ink`}>
              <FileText className="w-4 h-4" />Choose a file
              <input type="file" accept=".vtt,.srt,.txt,audio/*,video/*" className="sr-only" onChange={handleFile} />
            </label>
          </div>
        </form>
      )}

      {talk && (
        <form onSubmit={(e) => { e.preventDefault(); read(); }} className="bg-sheet border border-ink p-5 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold">Who was on the call?</h2>
            <div className="flex items-center gap-2" role="group" aria-label="People on the call, including you">
              <button type="button" onClick={() => setNumber(count - 1)} disabled={count <= 2} aria-label="One person fewer" className={`${QUIET} px-2.5!`}><Minus className="w-4 h-4" /></button>
              <span aria-live="polite" className="min-w-24 text-center text-xl font-semibold">{people(count)}</span>
              <button type="button" onClick={() => setNumber(count + 1)} disabled={count >= MAX_PEOPLE} aria-label="One person more" className={`${QUIET} px-2.5!`}><Plus className="w-4 h-4" /></button>
            </div>
          </div>
          <p className={`border-l-[3px] pl-3 text-[15px] ${seats.problem ? 'border-red text-red' : 'border-ok text-ink-2'}`} aria-live="polite">
            {seats.problem || (seats.people.length > seats.talking
              ? `TRACE heard ${people(seats.talking)}. The other ${seats.people.length - seats.talking} said nothing, so they will show as never answered.`
              : seats.people.length < count ? `TRACE counts ${people(seats.people.length)}, because one name is used twice.` : `TRACE heard ${people(seats.talking)} talking. If someone was there but said nothing, press +.`)}
          </p>
          <Table names={seats.people} final={finalName} />
          <div>
            <div className="grid grid-cols-[1fr_1fr_4rem] gap-2 text-sm text-ink-3"><span>Name</span><span>Role, if you like</span><span className="text-center">Final say</span></div>
            {rows.map((r, i) => (
              <div key={r.from ?? i} className="grid grid-cols-[1fr_1fr_4rem] gap-2 mt-2 items-center">
                <input className={FIELD} maxLength={40} value={r.name} placeholder={`Person ${i + 1}`} aria-label={r.from ? `Name for ${r.from}` : `Name of person ${i + 1}, who said nothing`} onChange={(e) => edit(i, { name: e.target.value })} />
                <input className={FIELD} maxLength={40} value={r.role} placeholder="Role" aria-label={`Role of ${seatName(rows, i)}`} onChange={(e) => edit(i, { role: e.target.value })} />
                <label className="h-10 flex items-center justify-center cursor-pointer"><input type="radio" name="final" className="w-4 h-4 accent-ink" checked={finalRow === i} onChange={() => setFinalRow(i)} aria-label={`${seatName(rows, i)} has the final say`} /></label>
              </div>
            ))}
          </div>
          {!isSample && <div className="space-y-3 pt-1">
            <p className="text-[15px] text-ink-2 leading-relaxed">Reading it sends the names and words above to Cloudflare's AI service. TRACE does not store them. Roles stay in your browser. To share the AI out fairly, TRACE keeps a scrambled form of your internet address until midnight UTC.</p>
            <label className="flex items-start gap-2.5 text-[15px] cursor-pointer"><input type="checkbox" className="mt-1 w-4 h-4 accent-ink" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />Everyone on this call agreed to it being written down and shared this way</label>
          </div>}
          {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={busy || !!seats.problem || (!isSample && !agreed)} className={MAIN}>{busy ? 'Reading…' : 'Read this meeting'}</button>
            <button type="button" onClick={startOver} className={QUIET}>Start over</button>
            {!isSample && !agreed && !seats.problem && <span className="text-sm text-ink-3">Tick the box first.</span>}
          </div>
        </form>
      )}
    </div>
  );
};
