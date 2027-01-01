import React, { useEffect, useRef, useState } from 'react';
import { swap, unclear } from '../lib/clear';
import { LANGUAGE_LIST, LANGUAGES } from '../lib/languages';
import { areLines, lostBack, Reply, requestReply, sentences } from '../lib/plain';
import { track } from '../lib/events';
import { copy, FIELD, MAIN, QUIET, Share } from './CopyNote';

const SAMPLE = 'Hi Sam, could someone send the report ASAP? We meet next Friday at 7, so I need it by 03/02. Please make the summary better.';
const today = () => new Date().toLocaleDateString('en-CA');
const Lang: React.FC<{ label: string; value: string; onChange: (l: string) => void }> = ({ label, value, onChange }) => (
  <label className="block text-sm text-ink-3 w-64 max-w-full">{label}<select value={value} onChange={(e) => onChange(e.target.value)} className={`${FIELD} text-ink`}>{LANGUAGE_LIST.map(([k, l]) => <option key={k} value={k}>{l.own}{l.own !== l.name && ` (${l.name})`}</option>)}</select></label>
);

interface Sent { lines: string[]; reply: (Reply | null)[]; back: (Reply | null)[] | null; to: string; mine: string }

/** Before it is sent: words people read in two ways, and the same message in the reader's language. */
export const WritePage: React.FC<{ incoming: { text: string } | null }> = ({ incoming }) => {
  const [text, setText] = useState('');
  const [mine, setMine] = useState('en');
  const [to, setTo] = useState('es');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState<Sent | null>(null);
  const run = useRef(0);
  const found = unclear(text, today());
  const change = (t: string) => { run.current++; setBusy(false); setText(t); setSent(null); setProblem(''); };
  useEffect(() => { if (incoming) change(incoming.text); }, [incoming]);

  const translate = async () => {
    const lines = sentences(text);
    if (!areLines(lines)) return setProblem('That is too long to do in one go. Shorten it, or do one half at a time.');
    const now = ++run.current;
    setBusy(true); setProblem(''); setSent(null);
    try {
      const reply = await requestReply(lines, to);
      if (now !== run.current) return;
      setSent({ lines, reply, back: null, to, mine });
      // The writer often cannot read the result, so it is translated back for them.
      const there = reply.map((r) => r?.text ?? '');
      const at = there.flatMap((t, i) => (t ? [i] : []));
      const again = await requestReply(at.map((i) => there[i].replace(/\s+/g, ' ')), mine);
      if (now !== run.current) return;
      setSent({ lines, reply, back: lines.map((_, i) => (at.includes(i) ? again[at.indexOf(i)] : null)), to, mine });
      track('ai_review', 'finished');
    } catch (e) {
      if (now !== run.current) return;
      setProblem(e instanceof Error ? e.message : 'The AI did not finish.');
      track('ai_review', 'failed');
    } finally { if (now === run.current) setBusy(false); }
  };

  let from = 0;
  const parts = found.flatMap((u, i) => { const piece = [text.slice(from, u.at), <span key={i} className="mark">{u.words}</span>]; from = u.at + u.words.length; return piece; });
  return (
    <div className="pt-7 sm:pt-9 max-w-6xl mx-auto pb-20 space-y-8">
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Before you send it</h1>
        <p className="text-[17px] leading-relaxed text-ink-2 mt-3">Write your message. TRACE marks the words two people could read in two ways, such as "next Friday" or 03/04. Then it can put the message into the language of the person who will read it.</p>
        {!text && <button onClick={() => change(SAMPLE)} className={`${QUIET} mt-5`}>Try a made-up message</button>}
      </div>
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="min-w-0">
          <label htmlFor="out" className="block text-lg font-semibold">Your message</label>
          <textarea id="out" rows={7} maxLength={6000} value={text} onChange={(e) => change(e.target.value)} className="mt-2 w-full p-4 bg-sheet border border-ink outline-none font-copy text-xl leading-relaxed resize-y" />
          {found.length > 0 && <p className="mt-3 font-copy text-lg leading-relaxed whitespace-pre-wrap break-words" aria-label="Your message with the unclear words marked">{parts}{text.slice(from)}</p>}
        </div>
        <section aria-live="polite" className="min-w-0">
          <h2 className="text-lg font-semibold">{!text.trim() ? 'What people could misread' : found.length ? `${found.length} ${found.length === 1 ? 'thing' : 'things'} people could misread` : 'Nothing TRACE knows of is unclear'}</h2>
          {!text.trim() && <p className="text-[15px] text-ink-3 mt-2">It shows up here while you type. Nothing is sent.</p>}
          {!!text.trim() && !found.length && <p className="text-[15px] text-ink-2 mt-2">These rules only read English, and they cannot see everything.</p>}
          <ul className="mt-2 space-y-2">{found.map((u) => (
            <li key={u.at} className="bg-sheet border border-rule p-4">
              <p className="font-semibold break-words">"{u.words}"</p><p className="text-[15px] text-ink-2">{u.why}</p>
              {u.could.length > 0 && <div className="flex flex-wrap items-center gap-2 mt-2"><span className="text-[15px] text-ink-3">I mean</span>{u.could.map((c) => <button key={c} onClick={() => change(swap(text, u, c))} className={QUIET}>{c}</button>)}</div>}
            </li>
          ))}</ul>
        </section>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); translate(); }} className="bg-sheet border border-ink p-5 sm:p-8 space-y-4 max-w-3xl">
        <h2 className="text-2xl font-bold">Send it in their language</h2>
        <div className="flex flex-wrap gap-4"><Lang label="You write in" value={mine} onChange={(l) => { setMine(l); change(text); }} /><Lang label="They read" value={to} onChange={(l) => { setTo(l); change(text); }} /></div>
        <p className="text-[15px] text-ink-2 leading-relaxed">This sends your message to Cloudflare's AI service, twice: once to translate it, and once to translate it back so you can check it. TRACE does not store it. To share the AI out fairly, TRACE keeps a scrambled form of your internet address until midnight UTC.</p>
        <label className="flex items-start gap-2.5 text-[15px] cursor-pointer"><input type="checkbox" className="mt-1 w-4 h-4 accent-ink" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />I am allowed to share this message this way</label>
        {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
        <button type="submit" disabled={busy || !agreed || !text.trim() || mine === to} className={MAIN}>{busy ? 'Translating…' : 'Translate it'}</button>
      </form>
      {sent && <section aria-labelledby="there" className="max-w-4xl">
        <h2 id="there" className="text-2xl font-bold">What they will read</h2>
        <ul className="mt-4 space-y-3">{sent.reply.map((r, i) => {
          const back = sent.back?.[i]?.text, lost = back ? lostBack(sent.lines[i], back, sent.mine) : [];
          return (
          <li key={i} className={`bg-sheet border-2 p-4 sm:p-5 ${!r || r.warn.length || lost.length ? 'border-warn' : 'border-rule'}`}>
            {r ? <p lang={sent.to} dir="auto" className="font-copy text-xl sm:text-2xl leading-snug break-words">{r.text}</p> : <p className="text-red">The AI left this line out.</p>}
            {r?.warn.map((w) => <p key={w} className="mt-3 px-3 py-2 bg-marker/40 text-[15px]"><strong>Check this.</strong> {w}</p>)}
            {lost.length > 0 && <p className="mt-3 px-3 py-2 bg-marker/40 text-[15px]"><strong>Check this.</strong> Translated back, it has lost {lost.join(', ')}.</p>}
            <dl className="mt-3 text-[15px] grid sm:grid-cols-2 gap-3"><div className="min-w-0"><dt className="text-ink-3">You wrote</dt><dd dir="auto" className="m-0 break-words">{sent.lines[i]}</dd></div><div className="min-w-0"><dt className="text-ink-3">It says, translated back</dt><dd lang={sent.mine} dir="auto" className="m-0 break-words">{sent.back ? back ?? 'Not translated back' : busy ? 'Translating back…' : 'Not translated back'}</dd></div></dl>
          </li>);
        })}</ul>
        <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => copy(sent.reply.map((r) => r?.text).filter(Boolean).join('\n'), 'Message copied')} className={QUIET} disabled={sent.reply.some((r) => !r)}>Copy what they will read</button>{sent.reply.every(Boolean) && <Share text={sent.reply.map((r) => r!.text).join('\n')} />}</div>
        {LANGUAGES[sent.to].weak && <p className="mt-4 px-3 py-2 bg-marker/40 text-[15px]"><strong>The AI is weaker in {LANGUAGES[sent.to].name}.</strong> Ask someone who reads it to check before you send this.</p>}
        <p className="text-sm text-ink-3 mt-4">An AI translated this and it can be wrong. If "translated back" does not say what you meant, write that line in shorter words and try again. For health, money or law, ask a person who speaks both languages.</p>
      </section>}
    </div>
  );
};
