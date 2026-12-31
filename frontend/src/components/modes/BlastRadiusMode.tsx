import React, { useEffect, useMemo, useState } from 'react';
import { TraceNode, TraceEdge } from '../../types/trace';
import { simulateFailureImpact, evaluateReadiness, PROPAGATION, findUnlinked } from '../../lib/readinessEngine';
import { GraphView, TYPE_LABEL } from '../GraphView';
import { Play, ZapOff, RotateCcw } from 'lucide-react';

interface Props {
  nodes: TraceNode[];
  edges: TraceEdge[];
  onSelectNode: (node: TraceNode) => void;
  simulatedFailures: Set<string>;
  onToggleSimulatedFailure: (nodeId: string) => void;
}

const RELATION_TEXT: Record<string, string> = {
  DEPENDS_ON: 'depends on it',
  IMPLEMENTED_BY: 'is built on it',
  FOUNDED_ON: 'rests on it',
  READS_FROM: 'reads from it',
  WRITES_TO: 'writes to it',
  VALIDATED_BY: 'checks it',
  JUSTIFIES: 'is justified by it',
  SUPPORTS: 'is supported by it',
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
    return <div className="max-w-5xl mx-auto pt-12 text-[15px] text-ink-3">Import a file with components or data sources to test outages.</div>;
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
          <p className="text-base text-ink-2 mt-2">Choose something to break, here or on the map. The failure spreads one link at a time to everything that needs it.</p>
        </div>
        <label className="block text-[15px] lg:w-80 shrink-0">
          <span className="font-semibold">Break</span>
          <select value={selectedId} onChange={(e) => pick(e.target.value)} className="mt-1 w-full p-2.5 rounded-sm bg-sheet border border-rule-strong text-ink cursor-pointer">
            {candidates.map((c) => <option key={c.id} value={c.id}>{c.title} ({TYPE_LABEL[c.node_type].toLowerCase()})</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <p className="text-xl leading-snug max-w-3xl" aria-live="polite">
          {reached === 0 ? <>Nothing depends on <strong>{selected?.title}</strong>. That is either good design or a missing link.</> : <>
            Losing <strong>{selected?.title}</strong> reaches <strong className="text-red">{reached} other item{reached === 1 ? '' : 's'}</strong>{goals > 0 && <>, including {goals === 1 ? 'a business outcome' : `${goals} business outcomes`}</>}
            {drop > 0 && <>, and takes the score from {baseline.total_score.toFixed(1)} to {withOutage.total_score.toFixed(1)}</>}.
          </>}
        </p>
        <div className="flex flex-wrap gap-2 shrink-0 text-[15px]">
          <button onClick={() => setRevealed(0)} disabled={!reached} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-ink hover:bg-ink-2 disabled:opacity-40 text-sheet font-semibold cursor-pointer"><Play className="w-4 h-4 fill-current" />Play it again</button>
          <button onClick={() => onToggleSimulatedFailure(selectedId)} title="Feeds this outage into the Map and the Launch score" className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm font-medium border cursor-pointer ${isApplied ? 'bg-red-wash border-red text-red' : 'bg-sheet border-rule hover:border-ink'}`}>
            {isApplied ? <RotateCcw className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}{isApplied ? 'Repair it' : 'Keep it broken everywhere'}
          </button>
        </div>
      </div>

      <GraphView nodes={nodes} edges={edges} selectedId={selectedId} hit={hit} onSelectNode={(n) => (candidates.includes(n) ? pick(n.id) : onSelectNode(n))} />

      {reached > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold">How it spreads</h2>
          <ol className="grid md:grid-cols-2 xl:grid-cols-4 gap-x-6 gap-y-6">
            {steps.map((level, i) => (
              <li key={i} className={`border-t-2 pt-3 transition-colors ${i < revealed ? 'border-red' : 'border-rule'}`}>
                <h3 className="font-semibold">Step {i + 1}</h3>
                <ul className="mt-2 space-y-3">
                  {level.map((h) => {
                    const n = nodeMap.get(h.nodeId);
                    const from = h.via && nodeMap.get(h.via.from);
                    return n && (
                      <li key={h.nodeId} className="text-[15px]">
                        <button onClick={() => onSelectNode(n)} className="text-left font-medium hover:underline underline-offset-4 cursor-pointer">{n.title}</button>
                        {h.via && from && <p className="text-sm text-ink-3">It {RELATION_TEXT[h.via.relation] || h.via.relation.toLowerCase().replace(/_/g, ' ')}: {from.title}</p>}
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
          <p className="text-ink-2">Breaking these would show no effect, because nothing points to them. That can hide real risk.</p>
          <ul className="space-y-1">
            {unlinked.map((n) => <li key={n.id}><button onClick={() => onSelectNode(n)} className="text-left hover:underline underline-offset-4 cursor-pointer">{n.title} <span className="text-ink-3">{n.id}</span></button></li>)}
            {unlinked.length === 0 && <li className="text-ink-3">Everything is linked.</li>}
          </ul>
        </section>
        <details className="text-[15px]">
          <summary className="text-lg font-semibold cursor-pointer">The rules a failure follows</summary>
          <p className="text-ink-2 mt-2">Links have a direction. A failure only travels to things that need the broken item. TRACE uses breadth-first search, so each item appears once, at its shortest distance.</p>
          <table className="w-full mt-2 text-sm">
            <tbody>
              {Object.entries(PROPAGATION).filter(([, d]) => d !== 'none').map(([rel, dir]) => (
                <tr key={rel} className="border-t border-rule">
                  <td className="py-1.5">A {rel.toLowerCase().replace(/_/g, ' ')} B</td>
                  <td className="py-1.5 text-ink-2">{dir === 'reverse' ? 'If B fails, A is affected' : 'If A fails, B is affected'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
    </div>
  );
};
