import React from 'react';
import { toast } from 'sonner';

export const QUIET = 'px-3.5 py-2 rounded-sm border border-rule hover:border-ink bg-sheet text-[15px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
export const MAIN = 'px-3.5 py-2 rounded-sm bg-ink hover:bg-ink-2 disabled:opacity-40 disabled:cursor-not-allowed text-sheet text-[15px] font-semibold cursor-pointer';
export const FIELD = 'w-full min-w-0 h-10 px-2.5 rounded-sm bg-sheet border border-rule focus:border-ink outline-none text-[15px]';

export const copy = (text: string, done: string, description?: string) =>
  navigator.clipboard.writeText(text).then(() => toast.success(done, { description }), () => toast.error('Your browser blocked copying. Select the text instead.', { description: text }));

/** Opens the phone's own share sheet. Most computers do not have one, and there only copying is offered. */
export const Share: React.FC<{ text: string }> = ({ text }) => (typeof navigator !== 'undefined' && 'share' in navigator
  ? <button onClick={() => navigator.share({ text }).catch(() => {})} className={QUIET}>Share</button> : null);

/** A message to paste into chat or email. */
export const CopyNote: React.FC<{ title: string; note: string }> = ({ title, note }) => (
  <div className="mt-6 max-w-2xl">
    <h2 className="text-lg font-bold">{title}</h2>
    <pre className="mt-2 p-4 bg-sheet border border-rule font-sans text-[15px] leading-relaxed whitespace-pre-wrap break-words">{note}</pre>
    <div className="flex flex-wrap gap-2 mt-2"><button className={QUIET} onClick={() => copy(note, 'Message copied')}>Copy the message</button><Share text={note} /></div>
  </div>
);
