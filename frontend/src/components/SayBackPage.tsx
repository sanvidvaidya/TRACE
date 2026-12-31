import React, { useRef, useState } from 'react';
import { Toaster } from 'sonner';
import { notMentioned, Say, sayLink } from '../lib/sayBack';
import { copy, CopyNote, MAIN, QUIET } from './CopyNote';
import { TraceMark } from './TraceMark';

const Words: React.FC<{ who: string; children: string }> = ({ who, children }) => (
  <figure className="bg-sheet border border-rule p-5 m-0 min-w-0">
    <figcaption className="text-[15px] text-ink-3 break-words">{who}</figcaption>
    <blockquote className="font-copy text-2xl leading-snug mt-1 break-words whitespace-pre-wrap">{children}</blockquote>
  </figure>
);

/** Opened from a link. The person reads the request, it is hidden, and they write it in their own words. */
export const SayBackPage: React.FC<{ say: Say; onClose: () => void }> = ({ say, onClose }) => {
  const [step, setStep] = useState<'read' | 'write' | 'compare'>(say.heard ? 'compare' : 'read');
  const [mine, setMine] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const heard = say.heard ?? mine.trim();
  const missing = notMentioned(say.text, heard);
  const go = (s: typeof step) => { setStep(s); requestAnimationFrame(() => title.current?.focus({ preventScroll: true })); };
  const link = () => sayLink(location.origin + location.pathname, { ...say, heard });
  const heading = { read: `${say.from} asked you for something, ${say.to}`, write: 'Now say it back', compare: say.heard ? `${say.to} said it back` : 'Is it the same thing?' }[step];

  return (
    <div className="min-h-screen bg-desk text-ink">
      <header className="border-b border-rule"><div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-bold text-xl"><TraceMark closed={step === 'compare' && !missing.length} className="h-6 w-auto overflow-visible" />TRACE</span>
        <button onClick={onClose} className="text-[15px] underline underline-offset-4 cursor-pointer">Open TRACE</button>
      </div></header>
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-6">
        <h1 ref={title} tabIndex={-1} className="font-copy text-[30px] sm:text-[42px] font-normal leading-tight outline-none break-words">{heading}</h1>

        {step === 'read' && <>
          <Words who={`${say.from} wrote`}>{say.text}</Words>
          <p className="text-[17px] text-ink-2 leading-relaxed">Next, this disappears and you write down what you understood. It takes a minute, and it shows a mix-up before any work is done.</p>
          <button onClick={() => go('write')} className={MAIN}>I have read it</button>
        </>}

        {step === 'write' && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (mine.trim()) go('compare'); }}>
          <label htmlFor="mine" className="block text-[17px] text-ink-2">What will you do, and by when? Use your own words.</label>
          <textarea id="mine" rows={4} maxLength={600} value={mine} onChange={(e) => setMine(e.target.value)} className="w-full p-4 bg-sheet border border-rule focus:border-ink outline-none font-copy text-xl leading-relaxed resize-y" />
          <div className="flex flex-wrap gap-2"><button type="submit" disabled={!mine.trim()} className={MAIN}>Compare the two</button><button type="button" onClick={() => go('read')} className={QUIET}>Read it again</button></div>
        </form>}

        {step === 'compare' && <>
          <div className="grid sm:grid-cols-2 gap-4"><Words who={`${say.from} asked`}>{say.text}</Words><Words who={`${say.to} understood`}>{heard}</Words></div>
          {missing.length > 0
            ? <p role="status" className="p-4 bg-marker/40 border border-warn text-[17px]">Not mentioned: <strong>{missing.join(', ')}</strong>. That may be fine, or it may be the mix-up.</p>
            : <p className="text-[17px] text-ink-2">No day or number is missing. TRACE cannot judge the meaning, so read both once more.</p>}
          {say.heard
            ? <CopyNote title={`If it is not the same, tell ${say.to}`} note={`${say.to}: not quite. I asked for "${say.text}", and you understood "${heard}". Can we talk before you start?`} />
            : <div className="space-y-2">
              <div className="flex flex-wrap gap-2"><button onClick={() => copy(link(), 'Link copied', `Send it to ${say.from}.`)} className={MAIN}>Copy the link for {say.from}</button><button onClick={() => go('write')} className={QUIET}>Change my words</button></div>
              <p className="text-[15px] text-ink-3">{say.from} only sees this when you send them the link.</p>
            </div>}
        </>}
        <p className="text-sm text-ink-3 border-t border-rule pt-4">The words are inside the link itself. TRACE does not store them, and anyone who has the link can read them. TRACE does not check who wrote them.</p>
      </main>
      <Toaster position="bottom-right" />
    </div>
  );
};
