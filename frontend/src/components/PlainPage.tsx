import React, { useEffect, useRef, useState } from 'react';
import { areLines, cleanPlain, LANGUAGES, MAX_CHARS, Plain, Point, requestPlain, sentences } from '../lib/plain';
import { SAMPLE_LETTER, SAMPLE_PLAIN } from '../lib/samplePlain';
import { track } from '../lib/events';
import { FileText, Volume2 } from 'lucide-react';
import { copy, FIELD, MAIN, QUIET } from './CopyNote';

interface Result { plain: Plain; lines: string[]; lang: string; sample: boolean }

const Line: React.FC<{ p: Point; lines: string[]; lang: string }> = ({ p, lines, lang }) => {
  const [done, setDone] = useState(false);
  const text = <span lang={lang} className={`font-copy text-xl sm:text-2xl leading-snug break-words ${done ? 'line-through text-ink-3' : ''}`}>{p.plain}</span>;
  return (
    <li className={`bg-sheet border-2 p-4 sm:p-5 ${p.warn.length ? 'border-warn' : 'border-rule'}`}>
      {p.kind === 'do' ? <label className="flex items-start gap-3 cursor-pointer"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} className="mt-1.5 w-5 h-5 shrink-0 accent-ink" />{text}</label> : text}
      {p.warn.map((w) => <p key={w} className="mt-3 px-3 py-2 bg-marker/40 text-[15px]"><strong>Check this.</strong> {w}</p>)}
      <details className="mt-2 text-[15px]" open={p.warn.length > 0}>
        <summary className="cursor-pointer text-ink-3">Original words</summary>
        <blockquote className="mt-1.5 pl-3 border-l-2 border-line text-ink-2 break-words">{p.lines.map((i) => lines[i]).join(' ')}</blockquote>
      </details>
    </li>
  );
};

/** Reads aloud with a voice that is on this device, so the words are not sent anywhere. Not shown when there is none. */
const Listen: React.FC<{ text: string; lang: string }> = ({ text, lang }) => {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech) return;
    const find = () => setVoice(speech.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith(lang)) ?? null);
    find();
    speech.addEventListener?.('voiceschanged', find);
    return () => { speech.removeEventListener?.('voiceschanged', find); speech.cancel(); setOn(false); };
  }, [lang, text]);
  if (!voice) return null;
  const press = () => {
    speechSynthesis.cancel();
    if (on) return setOn(false);
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 0.9;
    u.onend = u.onerror = () => setOn(false);
    setOn(true);
    speechSynthesis.speak(u);
  };
  return <button onClick={press} className={`${QUIET} inline-flex items-center gap-1.5`}><Volume2 className="w-4 h-4" />{on ? 'Stop' : 'Listen'}</button>;
};

/** Any text in plain words, in a language of choice, with the original beside every line. */
export const PlainPage: React.FC = () => {
  const [text, setText] = useState('');
  const [lang, setLang] = useState('en');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const top = useRef<HTMLDivElement>(null);
  /** An answer that arrives after the visitor started over belongs to nobody. */
  const run = useRef(0);

  const show = (r: Result) => { setResult(r); requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' })); };
  const openSample = (to: string) => {
    run.current++; setBusy(false); setProblem('');
    const lines = sentences(SAMPLE_LETTER);
    setResult({ plain: cleanPlain(SAMPLE_PLAIN[to], lines, to), lines, lang: to, sample: true });
  };
  const read = async (to: string) => {
    const lines = sentences(text);
    if (!areLines(lines)) return setProblem(`That is too long to read in one go. Paste up to about two pages (${MAX_CHARS.toLocaleString('en-GB')} letters).`);
    const mine = ++run.current;
    setBusy(true); setProblem('');
    try {
      const plain = await requestPlain(lines, to);
      if (mine !== run.current) return;
      show({ plain, lines, lang: to, sample: false });
      track('ai_review', 'finished');
    } catch (e) {
      if (mine !== run.current) return;
      setProblem(e instanceof Error ? e.message : 'The AI did not finish.');
      track('ai_review', 'failed');
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(?:txt|md)$/i.test(file.name)) return setProblem('TRACE can only open plain text files here. For anything else, copy the words and paste them.');
    if (file.size > 100_000) return setProblem('That file is too long. Paste the part that matters.');
    setProblem(''); setText(await file.text());
  };
  const frame = 'pt-7 sm:pt-9 max-w-6xl mx-auto pb-20 space-y-8 scroll-mt-14';

  if (result) {
    const { plain, lines, sample } = result;
    const part = (kind: Point['kind']) => plain.points.filter((p) => p.kind === kind);
    const all = [...part('do'), ...part('know')].map((p) => p.plain).join('\n');
    const flagged = plain.points.filter((p) => p.warn.length).length;
    return (
      <div ref={top} className={frame}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] text-ink-2">{sample ? 'A made-up letter. ' : ''}{lines.length} sentence{lines.length === 1 ? '' : 's'} in, {plain.points.length} simple line{plain.points.length === 1 ? '' : 's'} out.</p>
          <button onClick={() => { run.current++; setBusy(false); setResult(null); }} className={sample ? MAIN : QUIET}>{sample ? 'Use your own' : 'Change the text'}</button>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Language">
          {(sample ? Object.keys(SAMPLE_PLAIN) : Object.keys(LANGUAGES)).map((l) => (
            <button key={l} lang={l} disabled={busy} aria-pressed={l === result.lang} onClick={() => (l === result.lang ? undefined : sample ? openSample(l) : read(l))} className={`px-3.5 py-2 rounded-sm border text-[15px] font-medium cursor-pointer disabled:opacity-40 ${l === result.lang ? 'bg-marker border-ink' : 'bg-sheet border-rule hover:border-ink'}`}>{LANGUAGES[l].own}</button>
          ))}
          {busy && <span role="status" className="self-center text-[15px] text-ink-2">Reading…</span>}
        </div>
        {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
        <div key={result.lang} className="space-y-8">
          {([['do', 'What you need to do'], ['know', 'Good to know']] as const).map(([kind, title]) => part(kind).length > 0 && (
            <section key={kind} aria-label={title}>
              <h1 className={kind === 'do' ? 'text-3xl sm:text-4xl font-bold' : 'text-2xl font-bold'}>{title}</h1>
              <ul className="mt-4 space-y-3 max-w-3xl">{part(kind).map((p, i) => <Line key={i} p={p} lines={lines} lang={result.lang} />)}</ul>
            </section>
          ))}
          {plain.missed.length > 0 && <section aria-labelledby="missed" className="max-w-3xl p-4 sm:p-5 bg-red-wash border-2 border-red">
            <h2 id="missed" className="text-2xl font-bold">Left out by the AI</h2>
            <p className="text-[15px] mt-1">No simple line covers these. Read them yourself.</p>
            <ul className="mt-3 space-y-2 list-disc pl-5">{plain.missed.map((i) => <li key={i} className="break-words">{lines[i]}</li>)}</ul>
          </section>}
          {plain.words.length > 0 && <section aria-labelledby="words" className="max-w-3xl">
            <h2 id="words" className="text-2xl font-bold">Hard words</h2>
            <dl className="mt-3 border-t border-rule">{plain.words.map((w) => <div key={w.word} className="py-3 border-b border-rule sm:flex gap-6"><dt className="font-semibold sm:w-48 shrink-0 break-words">{w.word}</dt><dd lang={result.lang} className="m-0 text-ink-2 break-words">{w.means}</dd></div>)}</dl>
          </section>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => copy(all, 'Simple version copied')} className={QUIET}>Copy the simple version</button>
          <Listen text={all} lang={result.lang} />
        </div>
        <p className="text-sm text-ink-3 max-w-3xl">
          {sample ? 'The simple versions of this letter were written by hand. ' : 'An AI wrote this and it can be wrong. '}
          {flagged ? `TRACE marked ${flagged} line${flagged === 1 ? '' : 's'} to check. ` : 'TRACE found no lost number. '}It compares numbers everywhere, and day names, months and "not" when the original is in English. It cannot check the meaning. For health, money or law, follow the original and ask the people who sent it.
        </p>
      </div>
    );
  }

  return (
    <div ref={top} className={frame}>
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Hard to read? Get it in plain words, in your language.</h1>
        <p className="text-[17px] leading-relaxed text-ink-2 mt-3">A letter from the hospital, a rental contract, a school notice or your own notes. TRACE keeps the original beside every line, and tells you when a number or a sentence got lost.</p>
        <button onClick={() => openSample('en')} className={`${QUIET} mt-5`}>See a made-up letter</button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); read(lang); }} className="bg-sheet border border-ink p-5 sm:p-8 space-y-4">
        <label htmlFor="any" className="block text-lg font-semibold">Paste the text</label>
        <textarea id="any" rows={8} value={text} onChange={(e) => { setText(e.target.value); setProblem(''); }} placeholder="Kindly refrain from eating for 6 hours prior to your appointment." className="w-full p-4 bg-well border border-rule focus:border-ink outline-none font-copy text-[17px] leading-relaxed placeholder:text-ink-3 resize-y" />
        <div className="flex flex-wrap gap-3 items-end">
          <label className={`${QUIET} inline-flex items-center gap-1.5 focus-within:outline-2 focus-within:outline-ink`}><FileText className="w-4 h-4" />Choose a text file<input type="file" accept=".txt,.md" className="sr-only" onChange={handleFile} /></label>
          <label className="text-sm text-ink-3 w-52">Write it in<select value={lang} onChange={(e) => setLang(e.target.value)} className={`${FIELD} text-ink`}>{Object.entries(LANGUAGES).map(([k, l]) => <option key={k} value={k}>{l.own}{l.own !== l.name && ` (${l.name})`}</option>)}</select></label>
        </div>
        <div className="space-y-3 border-t border-rule pt-5">
          <p className="text-[15px] text-ink-2 leading-relaxed">Reading it sends the words above to Cloudflare's AI service. TRACE does not store them. To share the AI out fairly, TRACE keeps a scrambled form of your internet address until midnight UTC. Take out names and account numbers you do not want to send.</p>
          <label className="flex items-start gap-2.5 text-[15px] cursor-pointer"><input type="checkbox" className="mt-1 w-4 h-4 accent-ink" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />I am allowed to share this text this way</label>
          {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
          <button type="submit" disabled={busy || !agreed || !text.trim()} className={MAIN}>{busy ? 'Reading…' : 'Make it plain'}</button>
        </div>
      </form>
    </div>
  );
};
