import React, { useState } from 'react';
import { ReadinessResult } from '../types/trace';
import { BLOCKER_RULES } from '../lib/readinessEngine';
import { Check, X, ChevronDown, ChevronRight, Lock, Unlock } from 'lucide-react';

/** Shows exactly how the score is calculated, row by row, and why it can be blocked. */
export const ScoreBreakdown: React.FC<{ readiness: ReadinessResult; onJump?: (id: string) => void }> = ({ readiness }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const rows = Object.entries(readiness.dimensions).map(([name, d]) => {
    const passed = d.checks.filter((c) => c.passed).length;
    const total = d.checks.length;
    const frac = total ? passed / total : 0;
    const weight = d.assessed ? d.weight / readiness.assessed_weight : 0;
    return { name, d, passed, total, frac, weight, points: frac * weight * 100 };
  });
  const sum = rows.reduce((a, r) => a + r.points, 0);
  const failedRules = new Set(readiness.blocker_details.map((b) => b.id));

  return (
    <div className="space-y-6">
      <div className="rounded-[4px] border border-slate-800 bg-[#070b16] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-white">How the score is calculated</h3>
          <code className="text-[11px] font-mono text-slate-400">score = Σ (items passed ÷ items checked) × weight × 100</code>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-[10px] uppercase font-mono text-slate-500 bg-slate-900/60">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Check</th>
                <th className="text-right px-3 py-2 font-medium">Passed</th>
                <th className="text-right px-3 py-2 font-medium">Rate</th>
                <th className="text-right px-3 py-2 font-medium">Weight</th>
                <th className="text-right px-4 py-2 font-medium">Points</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isOpen = !!open[r.name];
                return (
                  <React.Fragment key={r.name}>
                    <tr
                      className="border-t border-slate-800/80 hover:bg-slate-900/50 cursor-pointer"
                      onClick={() => setOpen((o) => ({ ...o, [r.name]: !o[r.name] }))}
                    >
                      <td className="px-4 py-2.5 text-slate-200">
                        <span className="inline-flex items-center gap-1.5">
                          {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-500" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-500" />}
                          {r.name}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-slate-300">{r.d.assessed ? `${r.passed} / ${r.total}` : 'Not assessed'}</td>
                      <td className={`px-3 py-2.5 text-right font-mono whitespace-nowrap ${!r.d.assessed ? 'text-slate-600' : r.frac >= 0.8 ? 'text-emerald-400' : r.frac >= 0.5 ? 'text-amber-400' : 'text-rose-400'}`}>
                        {r.d.assessed ? `${Math.round(r.frac * 100)}%` : '–'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-slate-400">{r.d.assessed ? `× ${Math.round(r.weight * 1000) / 10}%` : '–'}</td>
                      <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap text-white">{r.d.assessed ? r.points.toFixed(2) : '–'}</td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-slate-950/60">
                        <td colSpan={5} className="px-4 pb-3 pt-1">
                          <p className="text-[11px] text-slate-400 mb-1"><strong className="text-slate-300">Rule:</strong> {r.d.rule}</p>
                          <p className="text-[11px] text-slate-500 mb-2"><strong className="text-slate-400">Why this weight:</strong> {r.d.rationale}</p>
                          <ul className="space-y-1">
                            {r.d.checks.map((c) => (
                              <li key={c.id} className="flex items-start gap-2 text-[11px]">
                                {c.passed ? <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-px" /> : <X className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-px" />}
                                <span className="font-mono text-slate-500 shrink-0">{c.id}</span>
                                <span className="text-slate-300">{c.title}</span>
                                <span className="text-slate-500">: {c.reason}</span>
                              </li>
                            ))}
                            {r.d.checks.length === 0 && <li className="text-[11px] text-slate-500">The project has nothing of this type, so this check is left out and its weight ({Math.round(r.d.weight * 100)}%) is shared among the others.</li>}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              <tr className="border-t border-slate-700 bg-slate-900/60">
                <td className="px-4 py-2.5 font-semibold text-white" colSpan={3}>Total</td>
                <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-slate-400">{readiness.assessed_weight ? '100%' : '–'}</td>
                <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap font-bold text-white">{sum.toFixed(2)} → {readiness.total_score.toFixed(1)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="px-4 py-2.5 text-[11px] text-slate-500 border-t border-slate-800">
          Rates are kept as exact fractions until the end and rounded once, so 2 of 3 counts as 66.67%, not 67%. Checks with nothing to check are left out. Click any row to see each item and why it passed or failed.
        </p>
      </div>

      <div className="rounded-[4px] border border-slate-800 bg-[#070b16]">
        <div className="px-4 py-3 border-b border-slate-800">
          <h3 className="text-sm font-bold text-white">Hard rules that block launch, whatever the score</h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            A weighted average can hide one serious gap behind several good ones. These rules stop that from happening.
          </p>
        </div>
        <ul className="divide-y divide-slate-800/80">
          {BLOCKER_RULES.map((rule) => {
            const hit = readiness.blocker_details.find((b) => b.id === rule.id);
            return (
              <li key={rule.id} className="px-4 py-2.5 flex items-start gap-2.5 text-xs">
                {failedRules.has(rule.id) ? <Lock className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" /> : <Unlock className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />}
                <div>
                  <div className={failedRules.has(rule.id) ? 'text-rose-200 font-medium' : 'text-slate-400'}>{rule.rule}</div>
                  {hit && <div className="text-[11px] text-slate-400 mt-0.5">{hit.message}</div>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
