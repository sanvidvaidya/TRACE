import React, { useEffect, useRef, useState } from 'react';
import { LANGUAGE_LIST, LANGUAGES } from '../lib/languages';
import { areLines, cleanPlain, MAX_CHARS, MAX_LINES, Plain, Point, checkPlain, ENGLISH, requestPhoto, requestPlain, sentences, shrink } from '../lib/plain';
import { SAMPLE_LEASE, SAMPLE_LEASE_PLAIN, SAMPLE_LETTER, SAMPLE_PLAIN } from '../lib/samplePlain';
import { calendarFile, datesIn, LetterDate, longDate } from '../lib/letterDates';
import { isMedicine, medicineCodes } from '../lib/medicine';
import { dealIn, DealKind } from '../lib/deal';
import { track } from '../lib/events';
import { CalendarPlus, Camera, FileText, Volume2 } from 'lucide-react';
import { copy, FIELD, MAIN, QUIET, Share } from './CopyNote';

interface Result { plain: Plain; lines: string[]; lang: string; sample: Sample | null }

const SAMPLES = {
  letter: { text: SAMPLE_LETTER, plain: SAMPLE_PLAIN, name: 'A made-up letter' },
  lease: { text: SAMPLE_LEASE, plain: SAMPLE_LEASE_PLAIN, name: 'A made-up rental contract' },
};
type Sample = keyof typeof SAMPLES;

/** A heading in the reader's language, with English under it for whoever is helping. */
const Heading: React.FC<{ id?: string; lang: string; which: 0 | 1 | 3; big?: boolean }> = ({ id, lang, which, big }) => (
  <h2 id={id} className={big ? 'text-3xl sm:text-4xl font-bold' : 'text-2xl font-bold'}>
    <span lang={lang} dir="auto" className="block">{LANGUAGES[lang].say[which]}</span>
    {!lang.startsWith('en') && <span className="block text-[15px] font-medium text-ink-3">{LANGUAGES.en.say[which]}</span>}
  </h2>
);

const Line: React.FC<{ p: Point; lines: string[]; lang: string }> = ({ p, lines, lang }) => {
  const [done, setDone] = useState(false);
  const text = <span lang={lang} dir="auto" className={`block flex-1 min-w-0 font-copy text-xl sm:text-2xl leading-snug break-words ${done ? 'line-through text-ink-3' : ''}`}>{p.plain}</span>;
  return (
    <li className={`bg-sheet border-2 p-4 sm:p-5 ${p.warn.length ? 'border-warn' : 'border-rule'}`}>
      {p.kind === 'do' ? <label dir={LANGUAGES[lang].rtl && "rtl"} className="flex items-start gap-3 cursor-pointer"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} className="mt-1.5 w-5 h-5 shrink-0 accent-ink" />{text}</label> : text}
      {p.warn.map((w) => <p key={w} className="mt-3 px-3 py-2 bg-marker/40 text-[15px]"><strong lang={lang} dir="auto">{LANGUAGES[lang].say[2]}.</strong> {w}</p>)}
      <details className="mt-2 text-[15px]" open={p.warn.length > 0}>
        <summary className="cursor-pointer text-ink-3">Original words</summary>
        <blockquote className="mt-1.5 pl-3 border-l-2 border-line text-ink-2 break-words">{p.lines.map((i) => lines[i]).join(' ')}</blockquote>
      </details>
    </li>
  );
};

const Pick: React.FC<{ value: string; disabled?: boolean; onChange: (lang: string) => void }> = ({ value, disabled, onChange }) => (
  <label className="block text-sm text-ink-3 w-64 max-w-full">Write it in<select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={`${FIELD} text-ink`}>{LANGUAGE_LIST.map(([k, l]) => <option key={k} value={k}>{l.own}{l.own !== l.name && ` (${l.name})`}</option>)}</select></label>
);

/** Reads aloud with a voice that is on this device, so the words are not sent anywhere. Not shown when there is none. */
const Listen: React.FC<{ text: string; lang: string }> = ({ text, lang }) => {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech) return;
    const find = () => { const own = speech.getVoices().filter((v) => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === lang.split('-')[0]); setVoice(own.find((v) => v.lang.replace('_', '-') === lang) ?? own[0] ?? null); };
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

const save = (d: LetterDate, title: string) => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([calendarFile(d, title, `${d.day}-${d.line}-${Date.now()}`)], { type: 'text/calendar' }));
  link.download = `${d.day}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

/** The exact dates, read by rules from the original and not from what the AI wrote. */
const Dates: React.FC<{ lines: string[] }> = ({ lines }) => {
  const dates = datesIn(lines, new Date().toLocaleDateString('en-CA'));
  if (!dates.length) return null;
  return (
    <section aria-labelledby="dates" className="max-w-3xl">
      <h2 id="dates" className="text-2xl font-bold">Dates to remember</h2>
      <ul className="mt-3 border-t border-rule">{dates.map((d, i) => (
        <li key={i} className="py-3 border-b border-rule flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-64"><p className="font-semibold">{longDate(d.day)}{d.time && `, ${d.time}`}</p><p className="text-[15px] text-ink-2 break-words">{lines[d.line]}</p>{d.odd && <p className="mt-2 px-3 py-2 bg-marker/40 text-[15px]">{d.odd}</p>}</div>
          <button onClick={() => save(d, lines[d.line])} className={`${QUIET} inline-flex items-center gap-1.5`}><CalendarPlus className="w-4 h-4" />Add to calendar</button>
        </li>
      ))}</ul>
    </section>
  );
};

/** The reader says it back. Rules look for what they left out; nothing is sent. */
const SayBack: React.FC<{ points: Point[]; lang: string }> = ({ points, lang }) => {
  const [mine, setMine] = useState('');
  const [checked, setChecked] = useState('');
  const left = checked ? points.flatMap((p) => { const c = checkPlain(p.plain, checked, lang); return c.lost.length || c.lostNot ? [{ p, lost: [...c.lost, ...(c.lostNot ? ['the "not"'] : [])] }] : []; }) : [];
  return (
    <section aria-labelledby="back" className="max-w-3xl">
      <h2 id="back" className="text-2xl font-bold">Did you get it right?</h2>
      <form className="mt-2 space-y-3" onSubmit={(e) => { e.preventDefault(); setChecked(mine.trim()); }}>
        <label htmlFor="mine" className="block text-[17px] text-ink-2">Without looking up, write what you have to do, and when. This stays on your device.</label>
        <textarea id="mine" rows={3} lang={lang} dir="auto" value={mine} onChange={(e) => { setMine(e.target.value); setChecked(''); }} className="w-full p-4 bg-sheet border border-rule focus:border-ink outline-none font-copy text-xl leading-relaxed resize-y" />
        <button type="submit" disabled={!mine.trim()} className={QUIET}>Compare it with the letter</button>
      </form>
      <div role="status">{checked && (left.length ? <><p className="mt-4 font-semibold">Look at {left.length === 1 ? 'this line' : 'these lines'} again:</p><ul className="mt-2 space-y-2">{left.map(({ p, lost }, i) => <li key={i} className="bg-sheet border-2 border-warn p-4"><p lang={lang} dir="auto" className="font-copy text-xl break-words">{p.plain}</p><p className="text-[15px] text-ink-2 mt-1">You did not mention: {lost.join(', ')}.</p></li>)}</ul></>
        : <p className="mt-4 text-[17px]">You mentioned every number{ENGLISH.test(points.map((p) => p.plain).join(' ')) && ', day and "not"'}. TRACE cannot judge the meaning, so read the lines once more.</p>)}</div>
    </section>
  );
};

/** What the short codes on a prescription usually mean, from a fixed list. */
const Medicine: React.FC<{ text: string }> = ({ text }) => {
  const codes = medicineCodes(text);
  return isMedicine(text) ? (
    <section aria-labelledby="medicine" className="max-w-3xl p-4 sm:p-5 border-2 border-warn bg-sheet">
      <h2 id="medicine" className="text-2xl font-bold">This is about medicine</h2>
      <p className="text-[17px] mt-1">Check the name, the dose and how often with your pharmacist or doctor before you take it. TRACE does not know if a dose is right.</p>
      {codes.length > 0 && <><p className="mt-4 font-semibold">What the short codes usually mean</p><dl className="mt-1 border-t border-rule">{codes.map((c) => <div key={c.code} className="py-2 border-b border-rule flex gap-6"><dt className="font-semibold w-20 shrink-0">{c.code}</dt><dd className="m-0 text-ink-2">{c.means}</dd></div>)}</dl></>}
    </section>
  ) : null;
};

const NO_LINES: Plain = { points: [], words: [], missed: [], dropped: 0 };
const DEAL: [DealKind, string][] = [['owe', 'What you pay'], ['amount', 'Other amounts'], ['you', 'What you promise'], ['they', 'What they promise you'], ['end', 'How to get out'], ['watch', 'Watch out']];

/** A bill or contract, sorted by rules. The sentences are always the real ones. */
const Deal: React.FC<{ plain: Plain; lines: string[]; lang: string }> = ({ plain, lines, lang }) => {
  const deal = dealIn(lines);
  if (!deal.length) return null;
  return (
    <section aria-labelledby="deal" className="max-w-3xl">
      <h2 id="deal" className="text-3xl sm:text-4xl font-bold">What you pay, and who promises what</h2>
      <p className="text-[17px] text-ink-2 mt-2">TRACE takes you for the one who pays, rents or works. It sorts by fixed rules, in English only, and can miss a promise. Read the whole paper before you sign or pay.</p>
      {DEAL.map(([kind, title]) => {
        const here = deal.filter((d) => d.kind === kind);
        return here.length > 0 && (
          <div key={kind} className={`mt-5 bg-sheet border-2 p-4 sm:p-5 ${kind === 'watch' ? 'border-red' : 'border-rule'}`}>
            <h3 className={`text-lg font-bold ${kind === 'watch' ? 'text-red' : ''}`}>{title}</h3>
            <ul className="mt-1">{here.map((d) => {
              const simple = plain.points.filter((p) => p.lines.includes(d.line) && !p.warn.length).map((p) => p.plain).join(' ');
              return (
                <li key={d.line} className="py-3 border-t border-rule first:border-0">
                  {d.amounts.length > 0 && <p className="text-2xl font-bold break-words">{d.amounts.join(', ')}</p>}
                  {simple && <p lang={lang} dir="auto" className="font-copy text-xl leading-snug break-words">{simple}</p>}
                  <p className={simple ? 'text-[15px] text-ink-3 mt-1 break-words' : 'text-[17px] break-words'}>{lines[d.line]}</p>
                </li>
              );
            })}</ul>
          </div>
        );
      })}
    </section>
  );
};

/** Any text in plain words, in a language of choice, with the original beside every line. */
export const PlainPage: React.FC<{ incoming: { text: string } | null }> = ({ incoming }) => {
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState('');
  /** The photo is still on the way to becoming text. */
  const [unread, setUnread] = useState(false);
  const [lang, setLang] = useState('en');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const top = useRef<HTMLDivElement>(null);
  /** An answer that arrives after the visitor started over belongs to nobody. */
  const run = useRef(0);
  /** Answers already paid for, so going back to a language is instant and free. */
  const seen = useRef(new Map<string, Plain>());

  useEffect(() => { if (incoming) { run.current++; setBusy(false); setProblem(''); setResult(null); setPhoto(''); setUnread(false); setText(incoming.text); } }, [incoming]);

  const show = (r: Result) => { setResult(r); requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' })); };
  const openSample = (which: Sample, to: string) => {
    run.current++; setBusy(false); setProblem('');
    const lines = sentences(SAMPLES[which].text);
    show({ plain: cleanPlain(SAMPLES[which].plain[to], lines, to), lines, lang: to, sample: which });
  };
  const read = async (to: string) => {
    const lines = sentences(text);
    if (!areLines(lines)) return setProblem(`That is too long to read in one go. Paste up to about two pages: ${MAX_CHARS.toLocaleString('en-GB')} letters and ${MAX_LINES} lines.`);
    const mine = ++run.current;
    setBusy(true); setProblem('');
    try {
      const key = `${to} ${text}`;
      const plain = seen.current.get(key) ?? await requestPlain(lines, to);
      seen.current.set(key, plain);
      if (mine !== run.current) return;
      show({ plain, lines, lang: to, sample: null });
      track('ai_review', 'finished');
    } catch (e) {
      if (mine !== run.current) return;
      setProblem(e instanceof Error ? e.message : 'The AI did not finish.');
      track('ai_review', 'failed');
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };
  const readPhoto = async () => {
    const mine = ++run.current;
    setBusy(true); setProblem('');
    try {
      const words = await requestPhoto(photo);
      if (mine !== run.current) return;
      // A second page goes under the first.
      setText((t) => [t.trim(), words].filter(Boolean).join('\n'));
      setUnread(false);
      track('ai_review', 'finished');
    } catch (e) {
      if (mine !== run.current) return;
      setProblem(e instanceof Error ? e.message : 'The AI did not finish.');
      track('ai_review', 'failed');
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };
  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    run.current++; setBusy(false); setProblem('');
    try { setPhoto(await shrink(file)); setUnread(true); } catch (x) { setProblem((x as Error).message); }
  };
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(?:txt|md)$/i.test(file.name)) return setProblem('TRACE can only open plain text files here. Bring a PDF, a Word file or a recording to "Drop anything here" on the Home page.');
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
          <p className="text-[15px] text-ink-2">{sample ? `${SAMPLES[sample].name}. ` : ''}{lines.length} sentence{lines.length === 1 ? '' : 's'} in, {plain.points.length} simple line{plain.points.length === 1 ? '' : 's'} out.</p>
          <button onClick={() => { run.current++; setBusy(false); setResult(null); }} className={sample ? MAIN : QUIET}>{sample ? 'Use your own' : 'Change the text'}</button>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Language">
          {!sample && <Pick value={result.lang} disabled={busy} onChange={(l) => { setLang(l); read(l); }} />}
          {sample && Object.keys(SAMPLES[sample].plain).map((l) => (
            <button key={l} lang={l} aria-pressed={l === result.lang} onClick={() => openSample(sample, l)} className={`px-3.5 py-2 rounded-sm border text-[15px] font-medium cursor-pointer disabled:opacity-40 ${l === result.lang ? 'bg-marker border-ink' : 'bg-sheet border-rule hover:border-ink'}`}>{LANGUAGES[l].own}</button>
          ))}
          {busy && <span role="status" className="self-center text-[15px] text-ink-2">Reading…</span>}
        </div>
        {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
        {LANGUAGES[result.lang].weak && <p className="px-3 py-2 bg-marker/40 text-[15px] max-w-3xl"><strong>The AI is weaker in {LANGUAGES[result.lang].name}.</strong> Ask someone who reads it to check before you rely on this.</p>}
        <Medicine text={lines.join('\n')} />
        <Deal plain={plain} lines={lines} lang={result.lang} />
        <div key={result.lang} className="space-y-8">
          {(['do', 'know'] as const).map((kind) => part(kind).length > 0 && (
            <section key={kind} aria-labelledby={kind}>
              <Heading id={kind} lang={result.lang} which={kind === 'do' ? 0 : 1} big={kind === 'do'} />
              <ul className="mt-4 space-y-3 max-w-3xl">{part(kind).map((p, i) => <Line key={i} p={p} lines={lines} lang={result.lang} />)}</ul>
            </section>
          ))}
          {plain.missed.length > 0 && <section aria-labelledby="missed" className="max-w-3xl p-4 sm:p-5 bg-red-wash border-2 border-red">
            <Heading id="missed" lang={result.lang} which={3} />
            <p className="text-[15px] mt-1">No simple line covers these. Read them yourself.</p>
            <ul className="mt-3 space-y-2 list-disc pl-5">{plain.missed.map((i) => <li key={i} className="break-words">{lines[i]}</li>)}</ul>
          </section>}
          <Dates lines={lines} />
          {plain.words.length > 0 && <section aria-labelledby="words" className="max-w-3xl">
            <h2 id="words" className="text-2xl font-bold">Hard words</h2>
            <dl className="mt-3 border-t border-rule">{plain.words.map((w) => <div key={w.word} className="py-3 border-b border-rule sm:flex gap-6"><dt className="font-semibold sm:w-48 shrink-0 break-words">{w.word}</dt><dd lang={result.lang} dir="auto" className="m-0 text-ink-2 break-words">{w.means}</dd></div>)}</dl>
          </section>}
        </div>
        {part('do').length > 0 && <SayBack key={`${result.lang}${lines[0]}`} points={part('do')} lang={result.lang} />}
        <div className="flex flex-wrap gap-2">
          <button onClick={() => copy(all, 'Simple version copied')} className={QUIET}>Copy the simple version</button>
          <Share text={all} />
          <Listen text={all} lang={result.lang} />
        </div>
        <p className="text-sm text-ink-3 max-w-3xl">
          {sample ? 'These simple versions were written by hand. ' : 'An AI wrote this and it can be wrong. '}
          {flagged ? `TRACE marked ${flagged} line${flagged === 1 ? '' : 's'} to check. ` : 'TRACE found no lost number. '}It compares numbers everywhere, and day names, months and "not" when the original is in English. It cannot check the meaning. For health, money or law, follow the original and ask the people who sent it.
        </p>
      </div>
    );
  }

  return (
    <div ref={top} className={frame}>
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Hard to read? Get it in plain words, in your language.</h1>
        <p className="text-[17px] leading-relaxed text-ink-2 mt-3">Take a photo or paste the words: a letter from the hospital, a bill, a rental contract, a school notice, your own notes. A bill or contract is also sorted into what you pay, what you promise, and how to get out. TRACE keeps the original beside every line, and tells you when a number or a sentence got lost.</p>
        <div className="flex flex-wrap gap-2 mt-5">
          <button onClick={() => openSample('letter', 'en')} className={QUIET}>See a made-up letter</button>
          <button onClick={() => openSample('lease', 'en')} className={QUIET}>See a made-up rental contract</button>
        </div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (unread) readPhoto(); else read(lang); }} className="bg-sheet border border-ink p-5 sm:p-8 space-y-4">
        <div className="flex flex-wrap gap-2">
          <label className={`${QUIET} inline-flex items-center gap-1.5 focus-within:outline-2 focus-within:outline-ink`}><Camera className="w-4 h-4" />{photo ? 'Add another photo' : 'Take or choose a photo'}<input type="file" accept="image/*" className="sr-only" onChange={handlePhoto} /></label>
          <label className={`${QUIET} inline-flex items-center gap-1.5 focus-within:outline-2 focus-within:outline-ink`}><FileText className="w-4 h-4" />Choose a text file<input type="file" accept=".txt,.md" className="sr-only" onChange={handleFile} /></label>
        </div>
        {photo && <figure className="m-0 space-y-2">
          <img src={photo} alt="Your photo" className="max-h-96 max-w-full border border-rule" />
          <figcaption className="text-[15px]">{unread ? 'Next, press "Read the photo".' : <><strong>Compare the words below with your photo,</strong> above all the numbers and dates. TRACE cannot tell when a photo was misread.{/\[(?:unreadable|cut off)\]/.test(text) && ' Some words could not be read. Fill in the parts in [brackets].'}</>}</figcaption>
        </figure>}
        <label htmlFor="any" className="block text-lg font-semibold">{photo ? 'The words' : 'Or paste the words'}</label>
        <textarea id="any" rows={8} value={text} onChange={(e) => { setText(e.target.value); setProblem(''); }} placeholder="Kindly refrain from eating for 6 hours prior to your appointment." className="w-full p-4 bg-well border border-rule focus:border-ink outline-none font-copy text-[17px] leading-relaxed placeholder:text-ink-3 resize-y" />
        <Pick value={lang} onChange={setLang} />
        <div className="space-y-3 border-t border-rule pt-5">
          <p className="text-[15px] text-ink-2 leading-relaxed">Reading it sends your photo or words to Cloudflare's AI service. TRACE does not store them. To share the AI out fairly, TRACE keeps a scrambled form of your internet address until midnight UTC. Take out names and account numbers you do not want to send.</p>
          <label className="flex items-start gap-2.5 text-[15px] cursor-pointer"><input type="checkbox" className="mt-1 w-4 h-4 accent-ink" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />I am allowed to share this letter or text this way</label>
          {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
          <button type="submit" disabled={busy || !agreed || !(unread || text.trim())} className={MAIN}>{busy ? 'Reading…' : unread ? 'Read the photo' : 'Make it plain'}</button>
        </div>
      </form>
      {/* These need no AI, so they still help when it is not available. */}
      {problem && !busy && <><Medicine text={text} /><Deal plain={NO_LINES} lines={sentences(text)} lang="en" /></>}
    </div>
  );
};
