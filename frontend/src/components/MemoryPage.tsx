import React, { useState } from 'react';
import { TraceNode } from '../types/trace';
import { remember } from '../lib/remember';
import { FIELD, QUIET } from './CopyNote';

/** Who decided that? A word search over the saved plan, with the words people really said. */
export const MemoryPage: React.FC<{ nodes: TraceNode[]; before: Map<string, TraceNode>; title: string; onOpen: (id: string) => void }> = ({ nodes, before, title, onOpen }) => {
  const [q, setQ] = useState('');
  const found = remember(nodes, q);
  return (
    <div className="pt-7 sm:pt-9 max-w-6xl mx-auto pb-20 space-y-6">
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Who decided that?</h1>
        <p className="text-[17px] leading-relaxed text-ink-2 mt-3">Search the plan "{title}" for a decision. When it came from a meeting, TRACE shows who said it and their exact words.</p>
        <label className="block mt-5 text-sm text-ink-3">Words to look for<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Why did we choose ten customers?" className={`${FIELD} h-12! text-lg! text-ink`} /></label>
      </div>
      <div aria-live="polite">
        {q.trim() && <p className="text-[15px] text-ink-2 mb-3">{found.length ? `${found.length} found` : 'Nothing in this plan has those words. TRACE only remembers what you put in the plan.'}</p>}
        <ul className="grid md:grid-cols-2 gap-4 items-start">
          {found.slice(0, 20).map((n) => {
            const old = before.get(n.id);
            const meeting = (n.metadata?.meeting_line ?? -1) >= 0;
            return (
              <li key={n.id} className="bg-sheet border border-rule p-5 min-w-0 break-words">
                {meeting && n.raw_source_text && <blockquote className="font-copy text-2xl leading-snug mb-3">"{n.raw_source_text}"</blockquote>}
                {n.metadata?.settled && <p className="mb-2 font-semibold">Settled after that: {String(n.metadata.settled)}</p>}
                <p className={meeting ? 'text-ink-2' : 'font-copy text-2xl leading-snug'}>{n.description}</p>
                <p className="text-[15px] text-ink-3 mt-1">{[n.source_reference && `From: ${n.source_reference}`, n.owner && `Owner: ${n.owner}`].filter(Boolean).join('. ')}</p>
                {old && old.description !== n.description && <p className="text-[15px] mt-2">It used to say: <del className="cut">{old.description}</del></p>}
                <button className={`${QUIET} mt-3`} onClick={() => onOpen(n.id)}>Open in the plan</button>
              </li>
            );
          })}
        </ul>
        {found.length > 20 && <p className="text-[15px] text-ink-3 mt-3">Showing the best 20. Add another word to narrow it down.</p>}
      </div>
    </div>
  );
};
