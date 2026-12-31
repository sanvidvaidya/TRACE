import React, { useRef, useState } from 'react';
import { ScoreBar } from './ScoreBar';
import { ReadinessResult } from '../types/trace';
import { BLOCKER_RULES, scoreRows } from '../lib/readinessEngine';
import { Check, X, ChevronDown, ChevronRight, Lock, Unlock } from 'lucide-react';

/** Shows exactly how the score is calculated, row by row, and why it can be blocked. */
export const ScoreBreakdown: React.FC<{ readiness: ReadinessResult; onJump?: (id: string) => void }> = ({ readiness }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const sums = useRef<HTMLDetailsElement>(null);
  const rows = scoreRows(readiness);
  const show = (name: string) => {
    setOpen({ [name]: true });
    sums.current!.open = true;
    requestAnimationFrame(() => document.getElementById(`check-${name}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };
  const sum = rows.reduce((a, r) => a + r.points, 0);
  const failedRules = new Set(readiness.blocker_details.map((b) => b.id));

  return (
    <div className="space-y-6">
      <ScoreBar readiness={readiness} onPick={show} />

      <details ref={sums} className="rounded-sm border border-rule bg-sheet overflow-hidden">
        <summary className="px-4 py-3 text-[15px] font-bold text-ink cursor-pointer hover:bg-well">See every number behind the score</summary>
        <p className="px-4 pb-3 text-sm text-ink-3">Score = sum of (passed ÷ checked) × weight × 100</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-[13px] text-ink-3 bg-well">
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
                    <tr id={`check-${r.name}`}
                      className="border-t border-rule hover:bg-well cursor-pointer"
                      onClick={() => setOpen((o) => ({ ...o, [r.name]: !o[r.name] }))}
                    >
                      <td className="px-4 py-2.5 text-ink">
                        <span className="inline-flex items-center gap-1.5">
                          {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-ink-3" /> : <ChevronRight className="w-3.5 h-3.5 text-ink-3" />}
                          {r.name}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink-2">{r.d.assessed ? `${r.passed} / ${r.total}` : 'Not assessed'}</td>
                      <td className={`px-3 py-2.5 text-right whitespace-nowrap ${!r.d.assessed ? 'text-ink-3' : r.frac >= 0.8 ? 'text-ok' : r.frac >= 0.5 ? 'text-warn' : 'text-red'}`}>
                        {r.d.assessed ? `${Math.round(r.frac * 100)}%` : '–'}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink-3">{r.d.assessed ? `× ${Math.round(r.weight * 1000) / 10}%` : '–'}</td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap text-ink">{r.d.assessed ? r.points.toFixed(2) : '–'}</td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-well">
                        <td colSpan={5} className="px-4 pb-3 pt-1">
                          <p className="text-[13px] text-ink-3 mb-1"><strong className="text-ink-2">Rule:</strong> {r.d.rule}</p>
                          <p className="text-[13px] text-ink-3 mb-2"><strong className="text-ink-3">Why this weight:</strong> {r.d.rationale}</p>
                          <ul className="space-y-1">
                            {r.d.checks.map((c) => (
                              <li key={c.id} className="flex items-start gap-2 text-[13px]">
                                {c.passed ? <Check className="w-3.5 h-3.5 text-ok shrink-0 mt-px" /> : <X className="w-3.5 h-3.5 text-red shrink-0 mt-px" />}
                                <span className=" text-ink-3 shrink-0">{c.id}</span>
                                <span className="text-ink-2">{c.title}</span>
                                <span className="text-ink-3">: {c.reason}</span>
                              </li>
                            ))}
                            {r.d.checks.length === 0 && <li className="text-[13px] text-ink-3">The project has nothing of this type, so this check is left out and its weight ({Math.round(r.d.weight * 100)}%) is shared among the others.</li>}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              <tr className="border-t border-rule bg-well">
                <td className="px-4 py-2.5 font-semibold text-ink" colSpan={3}>Total</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink-3">{readiness.assessed_weight ? '100%' : '–'}</td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap font-bold text-ink">{sum.toFixed(2)}, rounded to {readiness.total_score.toFixed(1)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="px-4 py-2.5 text-[13px] text-ink-3 border-t border-rule">
          Rates are kept as exact fractions until the end and rounded once, so 2 of 3 counts as 66.67%, not 67%. Checks with nothing to check are left out. Click any row to see each item and why it passed or failed.
        </p>
      </details>

      <div className="rounded-sm border border-rule bg-sheet">
        <div className="px-4 py-3 border-b border-rule">
          <h3 className="text-[15px] font-bold text-ink">Hard rules that block launch, whatever the score</h3>
          <p className="text-[13px] text-ink-3 mt-0.5">
            A weighted average can hide one serious gap behind several good ones. These rules stop that from happening.
          </p>
        </div>
        <ul className="divide-y divide-rule">
          {BLOCKER_RULES.map((rule) => {
            const hit = readiness.blocker_details.find((b) => b.id === rule.id);
            return (
              <li key={rule.id} className="px-4 py-2.5 flex items-start gap-2.5 text-sm">
                {failedRules.has(rule.id) ? <Lock className="w-3.5 h-3.5 text-red mt-0.5 shrink-0" /> : <Unlock className="w-3.5 h-3.5 text-ok mt-0.5 shrink-0" />}
                <div>
                  <div className={failedRules.has(rule.id) ? 'text-red font-medium' : 'text-ink-3'}>{rule.rule}</div>
                  {hit && <div className="text-[13px] text-ink-3 mt-0.5">{hit.message}</div>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
