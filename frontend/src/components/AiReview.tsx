import React, { useState } from 'react';
import { TraceNode } from '../types/trace';
import { AiFinding, MAX_CHARS, MAX_ITEMS, isReviewItem, requestReview, toReviewItem } from '../lib/aiReview';
import { track } from '../lib/events';
import { Sparkles } from 'lucide-react';

interface Props {
  reqs: TraceNode[];
  findings: AiFinding[] | null;
  onFindings: (f: AiFinding[]) => void;
  onUse: (reqId: string, wording: string) => void;
}

/** Optional second opinion. Nothing is sent until the button is pressed. */
export const AiReview: React.FC<Props> = ({ reqs, findings, onFindings, onUse }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unchecked, setUnchecked] = useState<string[]>([]);

  const items = reqs.map(toReviewItem).filter(isReviewItem).slice(0, MAX_ITEMS);
  const left = reqs.length - items.length;
  // A finding is stale once the words it quotes have been edited away.
  const open = findings?.filter((f) => {
    const r = reqs.find((x) => x.id === f.id);
    return r && `${r.title} ${r.description}`.toLowerCase().replace(/\s+/g, ' ').includes(f.quote.toLowerCase().replace(/\s+/g, ' ').trim());
  });

  const run = async () => {
    setBusy(true);
    setError('');
    setUnchecked([]);
    try {
      const review = await requestReview(items);
      onFindings(review.findings);
      setUnchecked(review.unchecked || []);
      track('ai_review', 'finished');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The AI review did not finish.');
      track('ai_review', 'failed');
    } finally {
      setBusy(false);
    }
  };

  if (!items.length) return null;
  return (
    <section className="p-4 rounded-sm bg-sheet border border-rule space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="text-[15px] font-bold text-ink">Want a second opinion from AI?</h2>
          <p className="text-sm text-ink-3 mt-1 leading-relaxed">
            It can spot problems the word rules miss. Pressing the button sends the text of {items.length === 1 ? 'your requirement' : `${items.length} requirements`} to
            Cloudflare's AI service. TRACE does not store it. To share reviews out fairly, it keeps a scrambled form of your internet address until midnight UTC. The AI can be wrong, and it never changes your score.
          </p>
          {left > 0 && <p className="text-sm text-warn mt-1">{left} will be left out: a review covers up to {MAX_ITEMS} requirements of up to {MAX_CHARS} characters.</p>}
        </div>
        <button onClick={run} disabled={busy} className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-sheet border border-ink-3 hover:border-ink disabled:opacity-50 text-ink text-sm font-semibold cursor-pointer">
          <Sparkles className="w-3.5 h-3.5 text-ink" />{busy ? 'Reading…' : findings ? 'Review again' : 'Review with AI'}
        </button>
      </div>
      <div aria-live="polite" className="space-y-2">
        {error && <p className="text-sm text-warn">{error}</p>}
        {unchecked.length > 0 && <p className="text-sm text-warn">The AI gave no usable answer for {unchecked.join(', ')}, so it says nothing about {unchecked.length > 1 ? 'them' : 'it'}.</p>}
        {open && !open.length && !error && !busy && <p className="text-sm text-ink-2">{findings!.length ? 'You have dealt with everything it raised.' : 'It raised no problems. That is not proof there are none.'}</p>}
        {open?.map((f, i) => (
          <div key={`${f.id}-${i}`} className="p-3 rounded-sm bg-sheet border border-rule text-sm space-y-1.5">
            <div className="text-ink"><span className=" text-ink-3 mr-2">{f.id}</span>{f.problem}</div>
            <div className="text-ink-3">Because it says "{f.quote}"</div>
            {f.question && <div className="text-ink-2">Ask your team: {f.question}</div>}
            {f.suggestion && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                <span className="flex-1 text-ink-2">Suggested: {f.suggestion}</span>
                <button onClick={() => onUse(f.id, f.suggestion)} className="shrink-0 self-start px-2.5 py-1.5 rounded-sm border border-rule hover:border-ink text-ink cursor-pointer">Edit from this</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
