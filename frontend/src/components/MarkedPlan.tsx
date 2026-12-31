import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TraceNode, Contradiction, VersionSnapshot } from '../types/trace';
import { auditRequirement, detectConflicts, applyAuditFix, fixReadsWell, acceptTerm, acceptedWords, AuditIssue } from '../lib/readinessEngine';
import { findMarks, nextRequirementId, noteText, originals, wordDiff } from '../lib/markup';
import { AiFinding } from '../lib/aiReview';
import { AiReview } from './AiReview';
import { RequirementEditor } from './RequirementEditor';
import { Check, Pencil, Plus, Undo2 } from 'lucide-react';

export interface PlanActions {
  onUpdateRequirement: (req: TraceNode, label: string, how: 'suggestion' | 'own_words' | 'accepted') => void;
  onAddRequirement: (req: TraceNode) => void;
  onDeleteRequirement: (id: string) => void;
  onDismissConflict: (c: Contradiction) => void;
  onResolveConflict: (c: Contradiction, optionIndex: number) => void;
  aiFindings: AiFinding[] | null;
  onAiFindings: (f: AiFinding[]) => void;
}

interface Props extends PlanActions {
  nodes: TraceNode[];
  history: VersionSnapshot[];
  projectTitle: string;
  /** Requirement to scroll to, when arriving from the to-do list. A new object each time. */
  focus: { id?: string };
  /** True when this plan has just been pasted or imported, so its notes are written in one requirement at a time. */
  arriving: boolean;
  /** Buttons for the top of the sheet. */
  actions: React.ReactNode;
}

const FIX = 'px-2.5 py-1.5 rounded-sm bg-sheet border border-rule hover:border-ink text-ink text-left cursor-pointer';

function blankRequirement(id: string): TraceNode {
  return {
    id, node_type: 'REQUIREMENT', title: '', description: '', acceptance_criteria: [], owner: null,
    priority: 'MEDIUM', epistemic_status: 'SOURCE_FACT', validation_status: 'VALIDATED_BY_HUMAN', confidence: 1, metadata: { auto_title: true },
  };
}

/** One piece of text with its vague words highlighted and, if asked, its edits tracked. */
const Copy: React.FC<{ req: TraceNode; text: string; before?: string; active: string | null; onActive: (k: string | null) => void }> = ({ req, text, before, active, onActive }) => {
  const marks = findMarks(req, text);
  let at = 0;
  return (
    <>
      {(before === undefined ? [{ text, kind: 'same' as const }] : wordDiff(before, text)).map((c, i) => {
        if (c.kind === 'cut') return <del key={i} className="cut">{c.text}</del>;
        const start = at, end = (at += c.text.length);
        const cuts = [start, ...marks.flatMap((m) => [m.start, m.end]).filter((x) => x > start && x < end), end];
        const inner = cuts.slice(1).map((to, k) => {
          const from = cuts[k];
          const hit = marks.find((m) => m.start <= from && m.end >= to);
          const key = `${req.id}:${hit?.patternId}`;
          return hit
            ? <mark key={from} className="mark" data-on={active === key} onMouseEnter={() => onActive(key)} onMouseLeave={() => onActive(null)}>{text.slice(from, to)}</mark>
            : <React.Fragment key={from}>{text.slice(from, to)}</React.Fragment>;
        });
        return c.kind === 'added' ? <React.Fragment key={i}>{' '}<ins className="added">{inner}</ins></React.Fragment> : <React.Fragment key={i}>{inner}</React.Fragment>;
      })}
    </>
  );
};

/** Seconds until the editor reaches this row. Rows further down share the last turn, so nobody waits long. */
const turn = (row: number) => 0.7 + Math.min(row, 6) * 0.45;

/** The plan as a page of copy with an editor's marks on it: problems in the margin, fixes one press away. */
export const MarkedPlan: React.FC<Props> = ({
  nodes, history, projectTitle, focus, arriving, actions, onUpdateRequirement, onAddRequirement, onDeleteRequirement, onDismissConflict, onResolveConflict, aiFindings, onAiFindings,
}) => {
  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const conflicts = detectConflicts(reqs);
  const before = originals(history, projectTitle);
  const [editing, setEditing] = useState<{ id: string; draft?: string; from?: TraceNode } | null>(null);
  const [adding, setAdding] = useState<TraceNode | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [showChanges, setShowChanges] = useState(true);
  const [marking, setMarking] = useState(arriving);
  useEffect(() => {
    if (!arriving) return;
    const t = setTimeout(() => setMarking(false), 5000); // Later edits show at once.
    return () => clearTimeout(t);
  }, []);
  const body = useRef<HTMLDivElement>(null);
  const [ties, setTies] = useState<Array<{ id: string; y1: number; y2: number; rows: number[] }>>([]);

  const changed = (r: TraceNode) => {
    const b = before.get(r.id);
    return !!b && (b.description !== r.description || b.owner !== r.owner || (b.acceptance_criteria || []).join('\n') !== (r.acceptance_criteria || []).join('\n'));
  };
  const edits = reqs.filter((r) => changed(r) || !before.has(r.id)).length;
  const accepted = reqs.filter((r) => acceptedWords(r).length).length;
  const noteCount = conflicts.length + reqs.reduce((n, r) => n + auditRequirement(r).issues.length, 0);

  // Contradictions can sit far apart, so the line between them is measured from the page.
  const pairs = conflicts.map((c) => `${c.id}|${c.req_1}|${c.req_2}`).join(' ');
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const measure = () => {
      const y = (id: string) => (document.getElementById(`req-${id}`)?.offsetTop ?? 0) + 34;
      setTies(pairs ? pairs.split(' ').map((p) => { const [id, a, b] = p.split('|'); return { id, y1: Math.min(y(a), y(b)), y2: Math.max(y(a), y(b)), rows: [a, b].map((x) => reqs.findIndex((r) => r.id === x)) }; }) : []);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pairs]);

  const scrollTo = (id: string) => requestAnimationFrame(() => {
    const el = document.getElementById(`req-${id}`);
    // Centring a tall one would hide its first note under the header.
    el?.scrollIntoView({ behavior: 'smooth', block: el.offsetHeight > innerHeight * 0.7 ? 'start' : 'center' });
  });
  useEffect(() => { if (focus.id) scrollTo(focus.id); }, [focus]);

  const edit = (id: string, draft?: string) => { setEditing({ id, draft }); scrollTo(id); };

  const applyFix = (req: TraceNode, issue: AuditIssue, fixIndex: number) => {
    const fix = issue.fixes[fixIndex];
    const next = applyAuditFix(req, issue, fix);
    if (!fixReadsWell(req, issue)) { setEditing({ id: req.id, from: next }); return; } // Needs a person to finish the sentence.
    const what = issue.kind === 'NO_OWNER' ? `owner set to ${fix.label}` : issue.kind === 'NO_CRITERIA' ? 'acceptance criterion added' : `"${issue.match}" → ${fix.label.toLowerCase()}`;
    onUpdateRequirement(next, `${req.id}: ${what}`, 'suggestion');
  };

  return (
    <section id="sheet" aria-labelledby="sheet-title" className="scroll-mt-20 bg-sheet border border-rule shadow-[0_1px_0_#b6c3cf,0_18px_40px_-28px_#16213a]">
      <div className="px-5 sm:px-8 pt-6 pb-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-rule">
        <div>
          <h2 id="sheet-title" className="font-copy text-2xl sm:text-[28px] font-semibold leading-tight">{projectTitle}</h2>
          <p className="text-[15px] text-ink-2 mt-1" aria-live="polite">
            {reqs.length === 0 ? 'No requirements on this page yet.' : noteCount ? `${noteCount} note${noteCount === 1 ? '' : 's'} on this plan.` : accepted ? `No notes left. A person accepted the wording of ${accepted} requirement${accepted === 1 ? '' : 's'} as clear enough.` : 'No notes left. Every requirement is specific enough to test.'}
            {edits > 0 && (
              <button onClick={() => setShowChanges((s) => !s)} aria-pressed={showChanges} className="ml-2 underline underline-offset-4 decoration-rule hover:decoration-ink cursor-pointer">
                {showChanges ? 'Hide my changes' : `Show my changes (${edits})`}
              </button>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">{actions}</div>
      </div>

      <div ref={body} className={`relative ${marking ? 'marking' : ''}`}>
        <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          {ties.map((t, i) => {
            const x = 7 + (i % 3) * 5;
            return <path key={t.id} className="tie" style={marking ? { animationDelay: `${turn(Math.max(...t.rows)) + 0.4}s` } : undefined} pathLength={1} d={`M${x + 11},${t.y1} H${x} V${t.y2} H${x + 11}`} fill="none" stroke="var(--color-red)" strokeWidth={2} />;
          })}
        </svg>

        {reqs.map((r, row) => {
          const { issues } = auditRequirement(r);
          const starts = conflicts.filter((c) => c.req_1 === r.id);
          const ends = conflicts.filter((c) => c.req_2 === r.id);
          const old = showChanges ? before.get(r.id) : undefined;
          const oldCriteria = new Set(old?.acceptance_criteria || []);
          const isEditing = editing?.id === r.id;
          const words = acceptedWords(r);
          const clean = !issues.length && !starts.length && !ends.length;
          return (
            <div key={r.id} id={`req-${r.id}`} style={{ '--turn': `${turn(row)}s` } as React.CSSProperties} className="scroll-mt-16 grid lg:grid-cols-[minmax(0,1fr)_360px] border-b border-rule last:border-b-0">
              <div className="py-6 pr-5 pl-8 sm:pl-12 lg:pr-10 lg:sticky lg:top-14 lg:self-start">
                {isEditing ? (
                  <RequirementEditor
                    key={editing.draft || r.id}
                    req={editing.from || r}
                    draft={editing.draft}
                    onSave={(next) => { onUpdateRequirement(next, `${r.id}: rewritten`, 'own_words'); setEditing(null); }}
                    onCancel={() => setEditing(null)}
                    onDelete={() => { onDeleteRequirement(r.id); setEditing(null); }}
                  />
                ) : (
                  <>
                    <div className="flex items-baseline justify-between gap-3 text-[13px] text-ink-3">
                      <span>{r.id}{r.owner ? <>, owned by {old && old.owner !== r.owner ? <ins className="added">{r.owner}</ins> : r.owner}</> : ''}</span>
                      <span className="flex gap-3 shrink-0">
                        {changed(r) && <button onClick={() => onUpdateRequirement(before.get(r.id)!, `${r.id}: put back as it was`, 'own_words')} className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"><Undo2 className="w-3.5 h-3.5" />Put it back</button>}
                        <button onClick={() => edit(r.id)} aria-label={`Edit ${r.id}`} className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"><Pencil className="w-3.5 h-3.5" />Edit</button>
                      </span>
                    </div>
                    {!r.metadata?.auto_title && <h3 className="font-copy text-lg font-semibold mt-1.5"><Copy req={r} text={r.title} before={old?.title} active={active} onActive={setActive} /></h3>}
                    <p className="font-copy text-[17px] leading-[1.7] mt-1 max-w-[62ch]"><Copy req={r} text={r.description} before={old?.description} active={active} onActive={setActive} /></p>
                    {(r.acceptance_criteria || []).length > 0 && (
                      <div className="mt-3 text-[15px] text-ink-2 max-w-[66ch]">
                        <span className="text-ink-3">It works when:</span>
                        <ul className="mt-1 space-y-1 list-disc pl-5 marker:text-line">
                          {r.acceptance_criteria!.map((c, i) => <li key={i}>{old && !oldCriteria.has(c) ? <ins className="added">{c}</ins> : c}</li>)}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className={`notes px-5 pl-8 sm:pl-12 lg:pl-6 pb-6 lg:py-6 space-y-5 text-[15px] lg:border-l border-red/25 ${clean || isEditing ? 'hidden lg:block' : ''}`}>
                {/* The editor holds its own copy, so a fix pressed here would be lost on Save. */}
                {isEditing ? <p className="text-ink-3">Save or cancel to see the notes again.</p> : <>
                {starts.map((c) => (
                  <div key={c.id} className="space-y-2">
                    <p><strong className="text-red font-semibold">Contradicts {c.req_2}.</strong> <span className="text-ink-2">{c.description}</span></p>
                    <p className="text-ink-3 text-sm">{editing?.id === c.req_2 ? `Save or cancel your edit of ${c.req_2} first.` : c.prompt}</p>
                    <div className="grid gap-1.5 text-sm">
                      {editing?.id !== c.req_2 && c.options.map((opt, i) => <button key={i} onClick={() => onResolveConflict(c, i)} className={FIX}>{opt}</button>)}
                      {!c.options.length && [c.req_1, c.req_2].map((id) => <button key={id} onClick={() => edit(id)} className={FIX}>Edit {id}</button>)}
                    </div>
                    <button onClick={() => onDismissConflict(c)} className="text-sm text-ink-3 hover:text-ink underline underline-offset-4 decoration-rule cursor-pointer">These two don't conflict</button>
                  </div>
                ))}
                {ends.map((c) => (
                  <p key={c.id}><strong className="text-red font-semibold">Contradicts {c.req_1}.</strong>{' '}
                    <button onClick={() => scrollTo(c.req_1)} className="underline underline-offset-4 decoration-rule hover:decoration-ink cursor-pointer">See the note there</button>
                  </p>
                ))}
                {issues.map((issue, k) => {
                  const key = `${r.id}:${issue.patternId}`;
                  return (
                    <div key={k} onMouseEnter={() => issue.patternId && setActive(key)} onMouseLeave={() => setActive(null)} className="space-y-2">
                      <p>
                        <strong className="text-red font-semibold">{noteText(issue)}.</strong>{' '}
                        <span className="text-ink-2">{issue.fix}</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5 text-sm">
                        {issue.fixes.map((f, i) => <button key={i} onClick={() => applyFix(r, issue, i)} className={FIX}>{f.label}</button>)}
                        <button onClick={() => edit(r.id)} className={FIX}>Write my own</button>
                        {issue.patternId && (
                          <button onClick={() => onUpdateRequirement(acceptTerm(r, issue.patternId!), `${r.id}: "${issue.match}" accepted as clear`, 'accepted')} className="px-1.5 py-1.5 text-ink-3 hover:text-ink cursor-pointer">It's clear enough</button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {clean && (words.length
                  ? <p className="text-ink-2">Owned and testable. {words.map((w) => `"${w}"`).join(', ')} accepted as clear by a person.</p>
                  : <p className="inline-flex items-center gap-1.5 text-ok"><Check className="w-4 h-4" />Clear, owned and testable</p>)}
                </>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="px-5 sm:px-12 py-5 border-t border-rule space-y-6">
        {adding ? (
          <RequirementEditor req={adding} onCancel={() => setAdding(null)} onSave={(next) => { onAddRequirement(next); setAdding(null); }} />
        ) : (
          <button onClick={() => setAdding(blankRequirement(nextRequirementId(nodes, history, projectTitle)))} className="inline-flex items-center gap-1.5 text-[15px] font-medium cursor-pointer hover:underline underline-offset-4"><Plus className="w-4 h-4" />Add a requirement</button>
        )}
        <AiReview reqs={reqs} findings={aiFindings} onFindings={onAiFindings} onUse={edit} />
      </div>
    </section>
  );
};
