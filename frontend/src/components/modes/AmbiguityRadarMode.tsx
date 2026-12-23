import React, { useState } from 'react';
import { TraceNode, Contradiction } from '../../types/trace';
import { auditRequirement, detectConflicts, applyAuditFix, AuditIssue, AMBIGUITY_PATTERNS } from '../../lib/readinessEngine';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Wand2, Check } from 'lucide-react';

interface Props {
  nodes: TraceNode[];
  onSelectNode: (node: TraceNode) => void;
  onUpdateRequirement: (req: TraceNode, label: string) => void;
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

export const AmbiguityRadarMode: React.FC<Props> = ({ nodes, onSelectNode, onUpdateRequirement, onResolveConflict }) => {
  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const conflicts = detectConflicts(reqs);
  const audits = reqs.map((r) => ({ r, a: auditRequirement(r) }));
  const vagueCount = audits.filter((x) => x.a.isAmbiguous).length;
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(audits.filter((x) => x.a.isAmbiguous).map((x) => [x.r.id, true]))
  );

  const applyFix = (req: TraceNode, issue: AuditIssue, fixIndex: number) => {
    const fix = issue.fixes[fixIndex];
    const next = applyAuditFix(req, issue, fix);
    const what = issue.kind === 'NO_OWNER' ? `owner set to ${fix.label}` : issue.kind === 'NO_CRITERIA' ? 'acceptance criterion added' : `"${issue.match}" → ${fix.label.toLowerCase()}`;
    onUpdateRequirement(next, `${req.id}: ${what}`);
  };

  return (
    <div className="max-w-5xl mx-auto pb-16 pt-8 space-y-6">
      <div className="space-y-2 max-w-3xl">
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Clarify</div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Turn vague requirements into testable ones</h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          TRACE reads each requirement and flags words that cannot be tested ("real-time", "seamless", "users"), missing acceptance criteria and missing owners.
          It also catches requirements that contradict each other. Pick a fix and watch the score recalculate.
        </p>
        <p className="text-[11px] text-slate-500">
          How it detects: fixed word patterns and rules, not a language model. That makes it predictable and explainable, and it also means it can miss vague phrasing it has no rule for.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="p-3 rounded-[4px] bg-[#070b16] border border-slate-800"><div className="text-2xl font-mono font-bold text-white">{reqs.length}</div><div className="text-[10px] uppercase font-mono text-slate-500">Requirements</div></div>
        <div className="p-3 rounded-[4px] bg-[#070b16] border border-slate-800"><div className={`text-2xl font-mono font-bold ${vagueCount ? 'text-amber-400' : 'text-emerald-400'}`}>{vagueCount}</div><div className="text-[10px] uppercase font-mono text-slate-500">Need work</div></div>
        <div className="p-3 rounded-[4px] bg-[#070b16] border border-slate-800"><div className={`text-2xl font-mono font-bold ${conflicts.length ? 'text-rose-400' : 'text-emerald-400'}`}>{conflicts.length}</div><div className="text-[10px] uppercase font-mono text-slate-500">Conflicts</div></div>
      </div>

      {conflicts.map((c) => {
        const a = nodes.find((n) => n.id === c.auto_req)!;
        const m = nodes.find((n) => n.id === c.manual_req)!;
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
              <div className="text-[11px] font-mono uppercase text-slate-400">Pick the operating model. TRACE rewrites the requirements to match:</div>
              <div className="grid sm:grid-cols-3 gap-2">
                {c.options.map((opt, i) => (
                  <button key={i} onClick={() => onResolveConflict(c, i)} className="p-3 rounded-[3px] bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-sky-400/60 text-left text-xs text-slate-200 cursor-pointer flex flex-col gap-2">
                    <span>{opt}</span>
                    <span className="text-[10px] font-mono text-sky-400">Apply →</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })}

      <div className="space-y-3">
        {audits.map(({ r, a }) => {
          const isOpen = !!expanded[r.id];
          return (
            <div key={r.id} className={`rounded-[4px] bg-[#070b16] border ${a.isAmbiguous ? 'border-amber-500/30' : 'border-slate-800'}`}>
              <button onClick={() => setExpanded((e) => ({ ...e, [r.id]: !e[r.id] }))} className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer">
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

              {isOpen && (
                <div className="px-4 pb-4 space-y-3 text-xs border-t border-slate-800/80 pt-3">
                  <p className="text-slate-300 leading-relaxed"><Highlighted text={r.description} /></p>
                  <div className="text-[11px] text-slate-500">Owner: <span className={r.owner ? 'text-slate-300' : 'text-amber-300'}>{r.owner || 'none'}</span></div>

                  {(r.acceptance_criteria || []).length > 0 && (
                    <ul className="space-y-1">
                      {r.acceptance_criteria!.map((c, i) => (
                        <li key={i} className="flex items-start gap-2 text-slate-300"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-px" />{c}</li>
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
                            <Wand2 className="w-3 h-3 text-sky-400" />{f.label}
                          </button>
                        ))}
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
      </div>
    </div>
  );
};
