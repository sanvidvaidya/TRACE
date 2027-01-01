import React, { useEffect, useMemo, useState } from 'react';
import { TraceNode, TraceEdge } from '../../types/trace';
import { simulateFailureImpact, evaluateReadiness, PROPAGATION, findUnlinked } from '../../lib/readinessEngine';
import { GraphView } from '../GraphView';
import { KIND, linkWords } from '../../lib/everyday';
import { Play, ZapOff, RotateCcw } from 'lucide-react';

interface Props {
  nodes: TraceNode[];
  edges: TraceEdge[];
  onSelectNode: (node: TraceNode) => void;
  simulatedFailures: Set<string>;
  onToggleSimulatedFailure: (nodeId: string) => void;
}

/** Why the trouble got here, read from the thing it reached. */
const BECAUSE: Record<string, string> = {
  DEPENDS_ON: 'It needs', IMPLEMENTED_BY: 'This is done by', FOUNDED_ON: 'It relies on', READS_FROM: 'It reads from', WRITES_TO: 'It saves to',
  VALIDATED_BY: 'It tests', JUSTIFIES: 'It counts on', SUPPORTS: 'It counts on',
};

export const BlastRadiusMode: React.FC<Props> = ({ nodes, edges, onSelectNode, simulatedFailures, onToggleSimulatedFailure }) => {
  const candidates = nodes.filter((n) => ['SYSTEM_COMPONENT', 'DATA_SOURCE', 'ASSUMPTION'].includes(n.node_type));
  const [selectedId, setSelectedId] = useState<string>(() => candidates.find((c) => c.id === 'COMP-001')?.id || candidates[0]?.id || '');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [revealed, setRevealed] = useState<number>(still ? 99 : 0);
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const impact = useMemo(() => (selectedId ? simulateFailureImpact(selectedId, nodes, edges) : null), [selectedId, nodes, edges]);
  const baseline = useMemo(() => evaluateReadiness(nodes, new Set(), edges), [nodes, edges]);
  const withOutage = useMemo(() => (selectedId ? evaluateReadiness(nodes, new Set([selectedId]), edges) : baseline), [selectedId, nodes, edges, baseline]);
  const unlinked = useMemo(() => findUnlinked(nodes, edges), [nodes, edges]);

  const maxHop = impact ? Math.max(...impact.hops.map((h) => h.hop)) : 0;

  const pick = (id: string) => { setSelectedId(id); setRevealed(still ? 99 : 0); };
  useEffect(() => {
    if (revealed >= maxHop) return;
    const t = setTimeout(() => setRevealed((r) => r + 1), 650);
    return () => clearTimeout(t);
  }, [revealed, maxHop]);

  if (!impact) {
    return <div className="max-w-5xl mx-auto pt-12 text-[15px] text-ink-3">This plan does not say yet what it is built on, so there is nothing to break. Add a file that names its working parts or where its information comes from.</div>;
  }

  const selected = nodeMap.get(selectedId);
  const isApplied = simulatedFailures.has(selectedId);
  const steps = Array.from({ length: maxHop }, (_, i) => impact.hops.filter((h) => h.hop === i + 1));
  const drop = Math.round((baseline.total_score - withOutage.total_score) * 10) / 10;
  const hit = new Map(impact.hops.filter((h) => h.hop <= revealed).map((h) => [h.nodeId, h.hop === 0]));
  const reached = impact.hops.length - 1;
  const goals = impact.hops.filter((h) => nodeMap.get(h.nodeId)?.node_type === 'BUSINESS_OUTCOME').length;

  return (
    <div className="pb-16 pt-9 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight">If this breaks, what else breaks?</h1>
          <p className="text-base text-ink-2 mt-2">Pretend one part of the plan stops working, and see what stops with it. It is like switching off one fuse to see which lights go out. Nothing really breaks.</p>
        </div>
        <label className="block text-[15px] lg:w-80 shrink-0">
          <span className="font-semibold">What stops working?</span>
          <select value={selectedId} onChange={(e) => pick(e.target.value)} className="mt-1 w-full p-2.5 rounded-sm bg-sheet border border-rule-strong text-ink cursor-pointer">
            {candidates.map((c) => <option key={c.id} value={c.id}>{c.title} ({KIND[c.node_type].name.toLowerCase()})</option>)}
          </select>
        </label>
      </div>

      {selected && <div className="bg-sheet border-l-4 border-red p-4 sm:p-5 max-w-3xl">
        <p className="text-lg font-semibold">{selected.title}</p>
        <p className="text-[17px] mt-1">{selected.description}</p>
        <p className="text-[15px] text-ink-3 mt-2"><strong className="font-semibold text-ink-2">{KIND[selected.node_type].name}.</strong> {KIND[selected.node_type].means}</p>
      </div>}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <p className="text-xl leading-snug max-w-3xl" aria-live="polite">
          {reached === 0 ? <>If this stops, nothing else on the map stops. Either that is true, or the plan forgot to say who needs it.</> : <>
            If this stops, <strong className="text-red">{reached} other thing{reached === 1 ? '' : 's'}</strong> cannot work as planned{goals > 0 && <>, and the result you wanted is at risk</>}.
            {drop > 0 && <> The plan's score falls from {baseline.total_score.toFixed(1)} to {withOutage.total_score.toFixed(1)} out of 100.</>}
          </>}
        </p>
        <div className="flex flex-wrap gap-2 shrink-0 text-[15px]">
          <button onClick={() => setRevealed(0)} disabled={!reached} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-ink hover:bg-ink-2 disabled:opacity-40 text-sheet font-semibold cursor-pointer"><Play className="w-4 h-4 fill-current" />Play it again</button>
          <button onClick={() => onToggleSimulatedFailure(selectedId)} title="Shows it as broken on the Map and counts it in the Launch score" className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm font-medium border cursor-pointer ${isApplied ? 'bg-red-wash border-red text-red' : 'bg-sheet border-rule hover:border-ink'}`}>
            {isApplied ? <RotateCcw className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}{isApplied ? 'Repair it' : 'Leave it broken on every page'}
          </button>
        </div>
      </div>

      <p className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] text-ink-2">
        <span className="inline-flex items-center gap-2"><span className="w-5 h-4 bg-red" />What stopped</span>
        <span className="inline-flex items-center gap-2"><span className="w-5 h-4 bg-red-wash border-2 border-red" />What stops with it</span>
        <span className="inline-flex items-center gap-2"><svg viewBox="0 0 30 10" className="w-8 h-3" aria-hidden="true"><path d="M0,5 H22" stroke="var(--color-red)" strokeWidth="2" /><path d="M21,0 L30,5 L21,10 Z" fill="var(--color-red)" /></svg>Where the trouble goes next</span>
        <span className="xl:hidden text-ink-3">Slide the map sideways to see the rest.</span>
      </p>
      <GraphView nodes={nodes} edges={edges} selectedId={selectedId} hit={hit} onSelectNode={(n) => (candidates.includes(n) ? pick(n.id) : onSelectNode(n))} />

      {reached > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold">What happens, step by step</h2>
          <ol className="grid md:grid-cols-2 xl:grid-cols-4 gap-x-6 gap-y-6">
            {steps.map((level, i) => (
              <li key={i} className={`border-t-2 pt-3 transition-colors ${i < revealed ? 'border-red' : 'border-rule'}`}>
                <h3 className="font-semibold">{i === 0 ? 'First' : i === maxHop - 1 ? 'In the end' : 'Then'}</h3>
                <ul className="mt-2 space-y-3">
                  {level.map((h) => {
                    const n = nodeMap.get(h.nodeId);
                    const from = h.via && nodeMap.get(h.via.from);
                    return n && (
                      <li key={h.nodeId} className="text-[15px]">
                        <button onClick={() => onSelectNode(n)} className="text-left font-medium hover:underline underline-offset-4 cursor-pointer">{n.title}</button>
                        {h.via && from && <p className="text-sm text-ink-3">{BECAUSE[h.via.relation] ?? linkWords(h.via.relation)}: {from.title}</p>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="grid md:grid-cols-2 gap-8 pt-4 border-t border-rule-strong">
        <section className="space-y-2 text-[15px]">
          <h2 className="text-lg font-semibold">Not connected to anything ({unlinked.length})</h2>
          <p className="text-ink-2">The plan does not say what these are for, or who needs them. Something may have been forgotten.</p>
          <ul className="space-y-1">
            {unlinked.map((n) => <li key={n.id}><button onClick={() => onSelectNode(n)} className="text-left hover:underline underline-offset-4 cursor-pointer">{n.title} <span className="text-ink-3">{n.id}</span></button></li>)}
            {unlinked.length === 0 && <li className="text-ink-3">Everything is linked.</li>}
          </ul>
        </section>
        <details className="text-[15px]">
          <summary className="text-lg font-semibold cursor-pointer">How TRACE works this out</summary>
          <p className="text-ink-2 mt-2">Trouble only travels to something that needs the broken part. TRACE follows the lines one at a time and counts each thing once. No AI is used.</p>
          <table className="w-full mt-2 text-sm">
            <tbody>
              {Object.entries(PROPAGATION).filter(([, d]) => d !== 'none').map(([rel, dir]) => (
                <tr key={rel} className="border-t border-rule">
                  <td className="py-1.5">A {linkWords(rel)} B</td>
                  <td className="py-1.5 text-ink-2">{dir === 'reverse' ? 'If B stops, A stops too' : 'If A stops, B is at risk'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
    </div>
  );
};
