import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { bestUse, kindOf, Kind, requestFile, requestSound, Use } from '../lib/intake';
import { MAX_SECONDS } from '../lib/media';
import { requestPhoto, shrink } from '../lib/plain';
import { track } from '../lib/events';
import { MAIN, QUIET } from './CopyNote';

const USES: Record<Use, { action: string; looks: string }> = {
  plain: { action: 'Put it in plain words', looks: 'What do you want to do with it?' },
  heard: { action: 'See who understood what', looks: 'This looks like a meeting or a chat.' },
  write: { action: 'Check it before I send it', looks: '' },
  plan: { action: 'Check it as a plan', looks: 'This looks like a plan or a system file.' },
};
const MOST_MB = { photo: 30, sound: 25, document: 5, text: 2 };
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Kept while the site is open, so that looking at a tool does not lose corrected words. */
let kept = '';

/** One place for everything a person can bring. It all becomes text they can correct, and then they choose a tool. */
export const DropBox: React.FC<{ onUse: (use: Use, text: string) => string | null }> = ({ onUse }) => {
  const [text, setText] = useState(kept);
  useEffect(() => { kept = text; }, [text]);
  const [file, setFile] = useState<{ file: File; kind: Exclude<Kind, 'text'>; photo?: string } | null>(null);
  /** The last photo stays visible, so its words can be compared with it. */
  const [photo, setPhoto] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState('');
  /** An answer that arrives after the visitor started over belongs to nobody. */
  const run = useRef(0);
  const settled = useDeferredValue(text);
  const best = useMemo(() => bestUse(settled), [settled]);

  const add = (words: string) => setText((t) => [t.trim(), words].filter(Boolean).join('\n'));
  const clear = () => { run.current++; setBusy(false); setText(''); setFile(null); setPhoto(''); setNote(''); setProblem(''); };

  const take = async (f?: File) => {
    if (!f) return;
    const mine = ++run.current;
    setBusy(false); setProblem(''); setNote(''); setFile(null); setPhoto('');
    const kind = kindOf(f);
    if (!kind) return setProblem('TRACE cannot open that kind of file. Save it as a PDF, take a screenshot of it, or paste the words.');
    if (f.size > MOST_MB[kind] * 1024 * 1024) return setProblem(`That file is over ${MOST_MB[kind]} MB, which is too big to read here.${kind === 'sound' ? ' Cut out the part that matters, or use the transcript from your meeting app.' : ''}`);
    try {
      if (kind === 'text') { const words = await f.text(); if (mine === run.current) add(words); return; }
      const picture = kind === 'photo' ? await shrink(f) : undefined;
      if (mine === run.current) setFile({ file: f, kind, photo: picture });
    } catch (e) { if (mine === run.current) setProblem((e as Error).message); }
  };

  const read = async (voices: 'one' | 'many' = 'one') => {
    if (!file) return;
    const mine = ++run.current;
    setBusy(true); setProblem('');
    try {
      let words: string, says: string;
      if (file.kind === 'photo') {
        words = await requestPhoto(file.photo!);
        says = `Compare the words with your photo, above all the numbers and dates.${/\[(?:unreadable|cut off)\]/.test(words) ? ' Some words could not be read. Fill in the parts in [brackets].' : ''}`;
      } else if (file.kind === 'sound') {
        const { text: heard, heard: to, of } = await requestSound(file.file, voices);
        words = heard;
        const names = new Set(words.match(/^Voice \d+(?=:)/gm));
        says = `${of - to > 1 ? `TRACE listened to the first ${minutes(to)} of ${minutes(of)}. ` : ''}The AI can mishear names, numbers and "not", so correct the words first.${voices === 'many' ? (names.size > 1 ? ' It can also give words to the wrong person. Change "Voice 1" to a real name.' : ' It heard only one voice. Voices that sound alike can run together, so put a name and a colon before each part.') : ''}`;
      } else { words = await requestFile(file.file); says = 'Tables and columns can come out in a different order, so check the words against your file.'; }
      if (mine !== run.current) return;
      add(words); setNote(says); setPhoto(file.photo ?? ''); setFile(null);
      track('ai_review', 'finished');
    } catch (e) {
      if (mine !== run.current) return;
      setProblem(e instanceof Error ? e.message : 'The AI did not finish.');
      track('ai_review', 'failed');
    } finally { if (mine === run.current) setBusy(false); }
  };

  const order = [best, ...(Object.keys(USES) as Use[]).filter((u) => u !== best)];
  return (
    <section aria-labelledby="drop" className={`mt-7 sm:mt-9 bg-sheet border-2 p-5 sm:p-7 ${over ? 'border-ink bg-marker/20' : 'border-ink'}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) take(f); else add(e.dataTransfer.getData('text')); }}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-[58ch]">
          <h2 id="drop" className="text-2xl sm:text-3xl font-bold leading-tight">Drop anything here</h2>
          <p className="text-[15px] sm:text-base text-ink-2 mt-1">A photo of a letter or prescription, a PDF or Word file, a voice note, a video call, a chat. Or type or paste the words.</p>
        </div>
        <label className={`${MAIN} inline-flex items-center gap-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink`}><Upload className="w-4 h-4" />Choose a file or photo<input type="file" accept="image/*,audio/*,video/*,.pdf,.docx,.odt,.txt,.md,.vtt,.srt,.yaml,.yml,.json,.tf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; take(f); }} /></label>
      </div>
      {file && <div className="mt-5 p-4 bg-well space-y-3">
        {file.photo ? <img src={file.photo} alt="Your photo" className="max-h-72 max-w-full border border-rule" /> : <p className="font-semibold break-words">{file.file.name}</p>}
        <p className="text-[15px] text-ink-2 leading-relaxed max-w-[75ch]">To read it, TRACE sends {file.kind === 'sound' ? 'the sound' : file.kind === 'photo' ? 'the photo' : 'the file'} to Cloudflare's AI service. TRACE does not store it, but keeps a scrambled form of your internet address until midnight UTC to share the AI out fairly. Only send what you are allowed to share{file.kind === 'sound' ? ', and only a recording the people in it agreed to' : ''}.</p>
        {busy ? <p role="status" className="font-semibold">{file.kind === 'sound' ? 'Listening…' : 'Reading…'}</p> : <div className="flex flex-wrap gap-2">
          {file.kind === 'sound' ? <>
            <button onClick={() => read('one')} className={MAIN}>One person talks</button>
            <button onClick={() => read('many')} className={MAIN}>Several people talk</button>
          </> : <button onClick={() => read()} className={MAIN}>{file.kind === 'photo' ? 'Read the photo' : 'Read the file'}</button>}
          <button onClick={() => setFile(null)} className={QUIET}>Cancel</button>
        </div>}
        {file.kind === 'sound' && <p className="text-sm text-ink-3">TRACE listens to the first {MAX_SECONDS.one / 60} minutes of one person, or {MAX_SECONDS.many / 60} minutes of several. Telling people apart is a trial: voices that sound alike often come back as one person. For a real meeting, the transcript from Zoom or Teams works much better.</p>}
      </div>}
      {problem && <p role="alert" className="mt-4 text-[15px] text-red">{problem}</p>}
      {photo && <img src={photo} alt="Your photo" className="mt-5 max-h-96 max-w-full border border-rule" />}
      {note && <p role="status" className="mt-4 px-3 py-2 bg-marker/40 text-[15px]"><strong>Check this.</strong> {note}</p>}
      <textarea aria-label="The words" rows={text ? 8 : 2} value={text} onChange={(e) => { setText(e.target.value); setProblem(''); }} placeholder="Paste or type here"
        onPaste={(e) => { const f = e.clipboardData.files[0]; if (f && !e.clipboardData.getData('text')) { e.preventDefault(); take(f); } }}
        dir="auto" className="mt-5 w-full p-4 bg-well border border-rule focus:border-ink outline-none font-copy text-lg leading-relaxed placeholder:text-ink-3 resize-y" />
      {text.trim() && <div className="mt-4">
        <p className="font-semibold">{USES[best].looks}</p>
        <div className="flex flex-wrap gap-2 mt-2">
          {order.map((u) => <button key={u} onClick={() => setProblem(onUse(u, text) ?? '')} className={u === best ? MAIN : QUIET}>{USES[u].action}</button>)}
          <button onClick={clear} className={`${QUIET} sm:ml-auto`}>Clear</button>
        </div>
      </div>}
    </section>
  );
};
