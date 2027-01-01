import React, { useState } from 'react';
import { ScoreBar } from './ScoreBar';
import { ReadinessResult } from '../types/trace';
import { ask, CHECK } from '../lib/everyday';
import { BLOCKER_RULES, scoreRows } from '../lib/readinessEngine';
import { Check, X, ChevronDown, ChevronRight, Lock, Unlock } from 'lucide-react';

/** Shows exactly how the score is calculated, row by row, and why it can be blocked. */
export const ScoreBreakdown: React.FC<{ readiness: ReadinessResult; onJump?: (id: string) => void }> = ({ readiness }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const rows = scoreRows(readiness);
  const show = (name: string) => document.getElementById(`check-${name}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const sum = rows.reduce((a, r) => a + r.points, 0);
  const failedRules = new Set(readiness.blocker_details.map((b) => b.id));

  return (
    <div className="space-y-6">
      <div className="max-w-2xl">
        <h2 className="text-2xl font-bold">{rows.length} questions, 100 points</h2>
        <p className="text-[17px] text-ink-2 mt-1">TRACE asks the plan {rows.length} questions. A wider bar is a more important question. A dashed red part means something is still missing. Press a bar to see what.</p>
      </div>
      <ScoreBar readiness={readiness} onPick={show} />

      <ul className="grid md:grid-cols-2 gap-4">
        {[...rows].sort((a, b) => b.missing - a.missing).map((r) => {
          const wrong = r.d.checks.filter((c) => !c.passed);
          return (
            <li key={r.name} id={`check-${r.name}`} className={`bg-sheet border-2 p-4 sm:p-5 ${wrong.length ? 'border-red' : 'border-rule'}`}>
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-lg font-bold leading-snug">{ask(r.name)}</h3>
                <span className={`shrink-0 inline-flex items-center gap-1.5 text-[15px] font-semibold ${!r.d.assessed ? 'text-ink-3' : wrong.length ? 'text-red' : 'text-ok'}`}>
                  {r.d.assessed && (wrong.length ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />)}
                  {!r.d.assessed ? 'Nothing to check' : wrong.length ? `${r.passed} of ${r.total} yes` : 'Yes'}
                </span>
              </div>
              <p className="text-[15px] text-ink-2 mt-2">{CHECK[r.name]?.means}</p>
              <p className="text-[15px] text-ink-3 mt-2">Everyday example: {CHECK[r.name]?.like}</p>
              {wrong.length > 0 && <div className="mt-3 pt-3 border-t border-rule text-[15px]">
                <p className="font-semibold">Still missing</p>
                <ul className="mt-1 space-y-1">{wrong.map((c) => <li key={c.id}>{c.title}<span className="block text-sm text-ink-3">{c.reason}</span></li>)}</ul>
              </div>}
              {r.d.assessed && <p className="text-sm text-ink-3 mt-3">{r.points.toFixed(1)} of {(r.weight * 100).toFixed(1)} points</p>}
            </li>
          );
        })}
      </ul>

      <details className="rounded-sm border border-rule bg-sheet overflow-hidden">
        <summary className="px-4 py-3 text-[15px] font-bold text-ink cursor-pointer hover:bg-well">See the sums behind the score</summary>
        <p className="px-4 pb-3 text-sm text-ink-3">For each question: the share that passed, times what the question is worth. Add them up and you have the score.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-[13px] text-ink-3 bg-well">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Question</th>
                <th className="text-right px-3 py-2 font-medium">Passed</th>
                <th className="text-right px-3 py-2 font-medium">Share</th>
                <th className="text-right px-3 py-2 font-medium">Worth</th>
                <th className="text-right px-4 py-2 font-medium">Points</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isOpen = !!open[r.name];
                return (
                  <React.Fragment key={r.name}>
                    <tr
                      className="border-t border-rule hover:bg-well cursor-pointer"
                      onClick={() => setOpen((o) => ({ ...o, [r.name]: !o[r.name] }))}
                    >
                      <td className="px-4 py-2.5 text-ink">
                        <span className="inline-flex items-center gap-1.5">
                          {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-ink-3" /> : <ChevronRight className="w-3.5 h-3.5 text-ink-3" />}
                          {ask(r.name)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink-2">{r.d.assessed ? `${r.passed} / ${r.total}` : 'Nothing to check'}</td>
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
          TRACE rounds only once, at the very end. A question with nothing to check is left out, and the others count for more. Press a row to see each item and the exact rule.
        </p>
      </details>

      <div className="rounded-sm border border-rule bg-sheet">
        <div className="px-4 py-3 border-b border-rule">
          <h3 className="text-[15px] font-bold text-ink">{BLOCKER_RULES.length} things that stop a launch, whatever the score</h3>
          <p className="text-[13px] text-ink-3 mt-0.5">
            A car with perfect paint and no brakes should not drive. A high score can hide one serious problem in the same way, so each of these stops the launch on its own. A green open lock means it is fine.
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
