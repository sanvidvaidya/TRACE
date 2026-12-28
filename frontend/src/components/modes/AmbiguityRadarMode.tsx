import React, { useEffect, useState } from 'react';
import { TraceNode, Contradiction } from '../../types/trace';
import { auditRequirement, detectConflicts, applyAuditFix, fixReadsWell, acceptTerm, AuditIssue, AMBIGUITY_PATTERNS, isPlaceholderCriterion } from '../../lib/readinessEngine';
import { AiFinding } from '../../lib/aiReview';
import { AiReview } from '../AiReview';
import { RequirementEditor } from '../RequirementEditor';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Wand2, Check, Pencil, Plus } from 'lucide-react';

interface Props {
  nodes: TraceNode[];
  onSelectNode: (node: TraceNode) => void;
  onUpdateRequirement: (req: TraceNode, label: string, how: 'suggestion' | 'own_words' | 'accepted') => void;
  onAddRequirement: (req: TraceNode) => void;
  onDeleteRequirement: (id: string) => void;
  onDismissConflict: (c: Contradiction) => void;
  aiFindings: AiFinding[] | null;
  onAiFindings: (f: AiFinding[]) => void;
  /** Requirement to open and scroll to, when arriving from a fix list. */
  focusId?: string;
  onResolveConflict: (c: Contradiction, optionIndex: number) => void;
}

/** Highlights the words that triggered a vague-wording check. */
const Highlighted: React.FC<{ text: string }> = ({ text }) => {
  const parts: Array<{ s: string; hit: boolean }> = [];
  const re = new RegExp(AMBIGUITY_PATTERNS.map((p) => `(?:${p.regex.source})`).join('|'), 'gi');
  let last = 0;
  for (const m of text.matchAll(re)) {
    parts.push({ s: text.slice(last, m.index), hit: false });
    parts.push({ s: m[0], hit: true });
    last = m.index! + m[0].length;
  }
  parts.push({ s: text.slice(last), hit: false });
  return <>{parts.map((p, i) => (p.hit ? <mark key={i} className="bg-amber-400/20 text-amber-200 rounded-[2px] px-0.5 underline decoration-amber-400 decoration-dotted">{p.s}</mark> : <span key={i}>{p.s}</span>))}</>;
};

function blankRequirement(nodes: TraceNode[]): TraceNode {
  const taken = new Set(nodes.map((n) => n.id));
  let n = 1;
  while (taken.has(`REQ-${String(n).padStart(3, '0')}`)) n++;
  return {
    id: `REQ-${String(n).padStart(3, '0')}`, node_type: 'REQUIREMENT', title: '', description: '', acceptance_criteria: [], owner: null,
    priority: 'MEDIUM', epistemic_status: 'SOURCE_FACT', validation_status: 'VALIDATED_BY_HUMAN', confidence: 1, metadata: { auto_title: true },
  };
}

export const AmbiguityRadarMode: React.FC<Props> = ({
  nodes, onSelectNode, onUpdateRequirement, onResolveConflict, onAddRequirement, onDeleteRequirement, onDismissConflict, aiFindings, onAiFindings, focusId,
}) => {
  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const conflicts = detectConflicts(reqs);
  const audits = reqs.map((r) => ({ r, a: auditRequirement(r) }));
  const vagueCount = audits.filter((x) => x.a.isAmbiguous).length;
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries([...audits.filter((x) => x.a.isAmbiguous).map((x) => x.r.id), ...(focusId ? [focusId] : [])].map((id) => [id, true]))
  );
  const [editing, setEditing] = useState<{ id: string; draft?: string; from?: TraceNode } | null>(null);
  const [adding, setAdding] = useState<TraceNode | null>(null);

  const scrollTo = (id: string) => requestAnimationFrame(() => document.getElementById(`req-${id}`)?.scrollIntoView({ block: 'center' }));
  useEffect(() => { if (focusId) scrollTo(focusId); }, [focusId]);

  const edit = (id: string, draft?: string) => {
    setExpanded((e) => ({ ...e, [id]: true }));
    setEditing({ id, draft });
    scrollTo(id);
  };

  const applyFix = (req: TraceNode, issue: AuditIssue, fixIndex: number) => {
    const fix = issue.fixes[fixIndex];
    const next = applyAuditFix(req, issue, fix);
    if (!fixReadsWell(req, issue)) { setEditing({ id: req.id, from: next }); return; } // Needs a person to finish the sentence.
    const what = issue.kind === 'NO_OWNER' ? `owner set to ${fix.label}` : issue.kind === 'NO_CRITERIA' ? 'acceptance criterion added' : `"${issue.match}" → ${fix.label.toLowerCase()}`;
    onUpdateRequirement(next, `${req.id}: ${what}`, 'suggestion');
  };

  return (
    <div className="max-w-5xl mx-auto pb-16 pt-8 space-y-6">
      <div className="space-y-2 max-w-3xl">
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Clarify</div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Turn vague requirements into testable ones</h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          TRACE reads each requirement and flags words that cannot be tested ("real-time", "easy", "scalable"), missing acceptance criteria and missing owners.
          It also catches requirements that contradict each other. Pick a fix, or write your own words, and the score recalculates.
        </p>
        <p className="text-[11px] text-slate-500">
          These checks are fixed word rules, so the same plan always gets the same result. They can miss vague phrasing they have no rule for, which is what the optional AI review is for.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="p-3 rounded-[4px] bg-[#070b16] border border-slate-800"><div className="text-2xl font-mono font-bold text-white">{reqs.length}</div><div className="text-[10px] uppercase font-mono text-slate-500">Requirements</div></div>
        <div className="p-3 rounded-[4px] bg-[#070b16] border border-slate-800"><div className={`text-2xl font-mono font-bold ${vagueCount ? 'text-amber-400' : 'text-emerald-400'}`}>{vagueCount}</div><div className="text-[10px] uppercase font-mono text-slate-500">Need work</div></div>
        <div className="p-3 rounded-[4px] bg-[#070b16] border border-slate-800"><div className={`text-2xl font-mono font-bold ${conflicts.length ? 'text-rose-400' : 'text-emerald-400'}`}>{conflicts.length}</div><div className="text-[10px] uppercase font-mono text-slate-500">Conflicts</div></div>
      </div>

      <AiReview reqs={reqs} findings={aiFindings} onFindings={onAiFindings} onUse={edit} />

      {conflicts.map((c) => {
        const a = nodes.find((n) => n.id === c.req_1)!;
        const m = nodes.find((n) => n.id === c.req_2)!;
        return (
          <div key={c.id} className="p-5 rounded-[4px] bg-[#070b16] border border-rose-500/40 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-mono font-bold uppercase text-rose-300">Conflict · blocks launch</div>
                <h3 className="text-base font-bold text-white">{c.title}</h3>
                <p className="text-xs text-slate-300 mt-1">{c.description}</p>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2 text-xs">
              {[a, m].map((r) => (
                <button key={r.id} onClick={() => onSelectNode(r)} className="text-left p-3 rounded-[3px] bg-slate-900 border border-slate-800 hover:border-slate-600 cursor-pointer">
                  <div className="font-mono text-slate-500 text-[10px]">{r.id}</div>
                  <div className="text-white font-medium">{r.title}</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">{r.description}</div>
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-slate-400">{c.prompt}</div>
              <div className="grid sm:grid-cols-3 gap-2">
                {c.options.map((opt, i) => (
                  <button key={i} onClick={() => onResolveConflict(c, i)} className="p-3 rounded-[3px] bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-sky-400/60 text-left text-xs text-slate-200 cursor-pointer flex flex-col gap-2">
                    <span>{opt}</span>
                    <span className="text-[10px] font-mono text-sky-400">Apply →</span>
                  </button>
                ))}
                {!c.options.length && [a, m].map((r) => (
                  <button key={r.id} onClick={() => edit(r.id)} className="p-3 rounded-[3px] bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-sky-400/60 text-left text-xs text-slate-200 cursor-pointer inline-flex items-center gap-2">
                    <Pencil className="w-3 h-3 text-sky-400" />Edit {r.id}
                  </button>
                ))}
              </div>
              <button onClick={() => onDismissConflict(c)} className="text-xs text-slate-400 hover:text-white underline underline-offset-2 cursor-pointer">These two don't conflict</button>
            </div>
          </div>
        );
      })}

      <div className="space-y-3">
        {audits.map(({ r, a }) => {
          const isOpen = !!expanded[r.id];
          return (
            <div key={r.id} id={`req-${r.id}`} className={`rounded-[4px] bg-[#070b16] border ${a.isAmbiguous ? 'border-amber-500/30' : 'border-slate-800'}`}>
              <button aria-expanded={isOpen} onClick={() => setExpanded((e) => ({ ...e, [r.id]: !e[r.id] }))} className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono text-slate-500 shrink-0">{r.id}</span>
                  <span className="text-sm font-semibold text-white truncate">{r.title}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-[2px] border ${a.isAmbiguous ? 'bg-amber-950/40 text-amber-300 border-amber-500/30' : 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30'}`}>
                    {a.isAmbiguous ? `${a.issues.length} issue${a.issues.length > 1 ? 's' : ''}` : 'Testable'}
                  </span>
                  {isOpen ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                </div>
              </button>

              {isOpen && editing?.id === r.id && (
                <div className="px-4 pb-4 pt-3 border-t border-slate-800/80">
                  <RequirementEditor
                    key={editing.draft || r.id}
                    req={editing.from || r}
                    draft={editing.draft}
                    onSave={(next) => { onUpdateRequirement(next, `${r.id}: rewritten`, 'own_words'); setEditing(null); }}
                    onCancel={() => setEditing(null)}
                    onDelete={() => { onDeleteRequirement(r.id); setEditing(null); }}
                  />
                </div>
              )}

              {isOpen && editing?.id !== r.id && (
                <div className="px-4 pb-4 space-y-3 text-xs border-t border-slate-800/80 pt-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm text-slate-200 leading-relaxed"><Highlighted text={r.description} /></p>
                    <button onClick={() => edit(r.id)} className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[3px] border border-slate-700 hover:border-sky-400 text-slate-200 cursor-pointer"><Pencil className="w-3 h-3" />Edit</button>
                  </div>
                  <div className="text-[11px] text-slate-500">Owner: <span className={r.owner ? 'text-slate-300' : 'text-amber-300'}>{r.owner || 'none'}</span></div>

                  {(r.acceptance_criteria || []).length > 0 && (
                    <ul className="space-y-1">
                      {r.acceptance_criteria!.map((c, i) => (
                        <li key={i} className="flex items-start gap-2 text-slate-300">{isPlaceholderCriterion(c) ? <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-px" /> : <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-px" />}{c}</li>
                      ))}
                    </ul>
                  )}

                  {a.issues.map((issue, idx) => (
                    <div key={idx} className="p-3 rounded-[3px] bg-amber-950/20 border border-amber-500/30 space-y-2">
                      <div className="text-amber-200">
                        <strong>{issue.reason}</strong>
                        {issue.match && <> · triggered by <code className="font-mono">"{issue.match}"</code></>}
                        <span className="text-slate-400"> · {issue.fix}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {issue.fixes.map((f, i) => (
                          <button key={i} onClick={() => applyFix(r, issue, i)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] bg-slate-900 border border-slate-700 hover:border-sky-400/70 text-slate-200 cursor-pointer">
                            {fixReadsWell(r, issue) ? <Wand2 className="w-3 h-3 text-sky-400" /> : <Pencil className="w-3 h-3 text-sky-400" />}{f.label}
                          </button>
                        ))}
                        <button onClick={() => edit(r.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] bg-slate-900 border border-slate-700 hover:border-sky-400/70 text-slate-200 cursor-pointer">
                          <Pencil className="w-3 h-3 text-sky-400" />Write my own
                        </button>
                        {issue.patternId && (
                          <button onClick={() => onUpdateRequirement(acceptTerm(r, issue.patternId!), `${r.id}: "${issue.match}" accepted as clear`, 'accepted')} className="px-2.5 py-1 text-slate-400 hover:text-white cursor-pointer">
                            Clear enough here
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {!a.isAmbiguous && (
                    <div className="flex items-center gap-1.5 text-emerald-300"><CheckCircle2 className="w-3.5 h-3.5" />Specific, owned and has criteria a test can check.</div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {adding ? (
          <div className="p-4 rounded-[4px] bg-[#070b16] border border-sky-500/40">
            <RequirementEditor req={adding} onCancel={() => setAdding(null)} onSave={(next) => { onAddRequirement(next); setAdding(null); }} />
          </div>
        ) : (
          <button onClick={() => setAdding(blankRequirement(nodes))} className="w-full p-3 rounded-[4px] border border-dashed border-slate-700 hover:border-sky-400/60 text-sm text-slate-300 inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" />Add a requirement
          </button>
        )}
      </div>
    </div>
  );
};
