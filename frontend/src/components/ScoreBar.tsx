import React from 'react';
import { ReadinessResult } from '../types/trace';
import { scoreRows } from '../lib/readinessEngine';

/** The score as one bar of 100 points. Each check is as wide as its weight, and missing points are gaps. */
export const ScoreBar: React.FC<{ readiness: ReadinessResult; onPick: (check: string) => void }> = ({ readiness, onPick }) => {
  const rows = scoreRows(readiness).filter((r) => r.d.assessed);
  const lost = rows.filter((r) => r.missing > 0).sort((a, b) => b.missing - a.missing);
  const one = (n: number) => n.toFixed(1);
  if (!rows.length) return null;
  return (
    <section aria-label="Where the points come from" className="space-y-4">
      <div className="flex items-start gap-1">
        {rows.map((r, i) => (
          <button key={r.name} onClick={() => onPick(r.name)} style={{ flexGrow: r.weight, '--i': i } as React.CSSProperties}
            title={`${r.name}: ${one(r.points)} of ${one(r.weight * 100)} points`} aria-label={`${r.name}: ${one(r.points)} of ${one(r.weight * 100)} points. Show why`}
            className="group basis-0 min-w-0 text-left cursor-pointer">
            <span className="flex h-12 gap-0.5">
              {r.points > 0 && <span className="earned bg-ink group-hover:bg-ink-2" style={{ flexGrow: r.frac }} />}
              {r.missing > 0 && <span className="border-2 border-dashed border-red bg-red-wash" style={{ flexGrow: 1 - r.frac }} />}
            </span>
            <span className="hidden md:block mt-2 pr-1 text-[13px] leading-tight text-ink-2 group-hover:underline underline-offset-4 [overflow-wrap:normal]">{r.name}</span>
          </button>
        ))}
      </div>
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        <span className="inline-flex items-center gap-2"><span className="w-4 h-3 bg-ink" />Earned, {one(readiness.total_score)}</span>
        {lost.length > 0 && <span className="inline-flex items-center gap-2"><span className="w-4 h-3 border-2 border-dashed border-red bg-red-wash" />Missing, {one(100 - readiness.total_score)}</span>}
      </p>
      {lost.length > 0 && (
        <ul className="border-t border-rule">
          {lost.map((r) => (
            <li key={r.name} className="border-b border-rule">
              <button onClick={() => onPick(r.name)} className="group w-full py-2.5 flex items-baseline justify-between gap-4 text-left text-[15px] cursor-pointer">
                <span><span className="font-semibold group-hover:underline underline-offset-4">{r.name}</span> <span className="text-ink-3">{r.passed} of {r.total} pass</span></span>
                <span className="shrink-0 text-red font-semibold">{one(r.missing)} missing</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
