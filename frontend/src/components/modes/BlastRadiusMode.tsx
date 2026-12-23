import React, { useEffect, useMemo, useState } from 'react';
import { TraceNode, TraceEdge } from '../../types/trace';
import { simulateFailureImpact, evaluateReadiness, PROPAGATION, findUnlinked } from '../../lib/readinessEngine';
import { Play, ZapOff, RotateCcw, ArrowRight, Info } from 'lucide-react';

interface Props {
  nodes: TraceNode[];
  edges: TraceEdge[];
  onSelectNode: (node: TraceNode) => void;
  simulatedFailures: Set<string>;
  onToggleSimulatedFailure: (nodeId: string) => void;
}

const TYPE_LABEL: Record<string, string> = {
  SYSTEM_COMPONENT: 'Component', DATA_SOURCE: 'Data', REQUIREMENT: 'Requirement', WORKFLOW_STEP: 'Workflow step',
  TEST_CASE: 'Test', GOAL: 'Goal', BUSINESS_OUTCOME: 'Business outcome', ASSUMPTION: 'Assumption', PROBLEM: 'Problem',
  STAKEHOLDER: 'Stakeholder', DECISION: 'Decision', QUESTION: 'Open question',
};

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
  const [revealed, setRevealed] = useState<number>(99);
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const impact = useMemo(() => (selectedId ? simulateFailureImpact(selectedId, nodes, edges) : null), [selectedId, nodes, edges]);
  const baseline = useMemo(() => evaluateReadiness(nodes, new Set(), edges), [nodes, edges]);
  const withOutage = useMemo(() => (selectedId ? evaluateReadiness(nodes, new Set([selectedId]), edges) : baseline), [selectedId, nodes, edges, baseline]);
  const unlinked = useMemo(() => findUnlinked(nodes, edges), [nodes, edges]);

  const maxHop = impact ? Math.max(...impact.hops.map((h) => h.hop)) : 0;

  const run = () => {
    setRevealed(0);
  };
  useEffect(() => {
    if (revealed >= maxHop) return;
    const t = setTimeout(() => setRevealed((r) => r + 1), 650);
    return () => clearTimeout(t);
  }, [revealed, maxHop]);

  useEffect(() => { setRevealed(0); }, [selectedId]);

  if (!impact) {
    return <div className="max-w-5xl mx-auto pt-12 text-sm text-slate-400">Import a file with components or data sources to test outages.</div>;
  }

  const selected = nodeMap.get(selectedId);
  const isApplied = simulatedFailures.has(selectedId);
  const hopsByLevel = Array.from({ length: maxHop + 1 }, (_, i) => impact.hops.filter((h) => h.hop === i));
  const done = revealed >= maxHop;
  const drop = Math.round((baseline.total_score - withOutage.total_score) * 10) / 10;

  return (
    <div className="max-w-6xl mx-auto pb-16 pt-8 space-y-6">
      <div className="space-y-2 max-w-3xl">
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Impact</div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">If this breaks, what else breaks?</h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          Pick a component, data source or assumption. TRACE walks the graph one hop at a time and shows every requirement, workflow step, test and business outcome that depends on it, and the reason for each link.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {candidates.map((c) => (
          <button key={c.id} onClick={() => setSelectedId(c.id)}
            className={`px-3 py-1.5 rounded-[3px] text-xs border cursor-pointer ${selectedId === c.id ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold' : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'}`}>
            <span className="font-mono opacity-60 mr-1">{TYPE_LABEL[c.node_type]}</span>{c.title}
            {simulatedFailures.has(c.id) && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-rose-500 align-middle" />}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-[1fr_auto] gap-4 p-4 rounded-[4px] bg-[#070b16] border border-slate-800">
        <div>
          <div className="text-[10px] font-mono uppercase text-slate-500">Simulating failure of</div>
          <div className="text-lg font-bold text-white">{selected?.title}</div>
          <p className="text-xs text-slate-400 mt-0.5">{selected?.description}</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-center">
            <div className="text-[10px] font-mono uppercase text-slate-500">Reaches</div>
            <div className="text-2xl font-mono font-bold text-white">{impact.hops.length - 1}</div>
            <div className="text-[10px] text-slate-500">items</div>
          </div>
          <div className="text-center">
            <div className="text-[10px] font-mono uppercase text-slate-500">Severity</div>
            <div className={`text-sm font-mono font-bold mt-1.5 ${impact.severity === 'CRITICAL' ? 'text-rose-400' : impact.severity === 'HIGH' ? 'text-amber-400' : impact.severity === 'MEDIUM' ? 'text-yellow-300' : 'text-emerald-400'}`}>{impact.severity}</div>
          </div>
          <div className="text-center">
            <div className="text-[10px] font-mono uppercase text-slate-500">Score</div>
            <div className="text-sm font-mono mt-1.5"><span className="text-slate-400">{baseline.total_score.toFixed(1)}</span> <ArrowRight className="inline w-3 h-3 text-slate-500" /> <span className="text-white font-bold">{withOutage.total_score.toFixed(1)}</span></div>
            <div className="text-[10px] text-rose-400 font-mono">{drop > 0 ? `−${drop}` : '±0'}</div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={run} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[3px] bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"><Play className="w-3.5 h-3.5 fill-current" />Replay hop by hop</button>
        <button onClick={() => onToggleSimulatedFailure(selectedId)} className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[3px] text-xs font-semibold border cursor-pointer ${isApplied ? 'bg-rose-950/50 border-rose-500 text-rose-200' : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-rose-500/60'}`}>
          {isApplied ? <RotateCcw className="w-3.5 h-3.5" /> : <ZapOff className="w-3.5 h-3.5" />}
          {isApplied ? 'Restore it' : 'Keep it broken across the app'}
        </button>
        <span className="text-[11px] text-slate-500 self-center">Keeping it broken feeds the outage into the Map and the Launch score.</span>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="flex gap-3 min-w-max">
          {hopsByLevel.map((level, i) => (
            <div key={i} className={`w-60 shrink-0 space-y-2 transition-opacity duration-500 ${i <= revealed ? 'opacity-100' : 'opacity-0'}`}>
              <div className="text-[10px] font-mono uppercase text-slate-500">{i === 0 ? 'Fails' : `Hop ${i}`}</div>
              {level.map((h) => {
                const n = nodeMap.get(h.nodeId);
                if (!n) return null;
                const from = h.via ? nodeMap.get(h.via.from) : null;
                return (
                  <button key={h.nodeId} onClick={() => onSelectNode(n)}
                    className={`w-full text-left p-2.5 rounded-[3px] border text-xs cursor-pointer ${i === 0 ? 'bg-rose-950/50 border-rose-500/70' : n.node_type === 'BUSINESS_OUTCOME' || n.node_type === 'REQUIREMENT' ? 'bg-rose-950/20 border-rose-500/30' : 'bg-slate-900 border-slate-800'} hover:border-slate-500`}>
                    <div className="text-[10px] font-mono text-slate-500">{TYPE_LABEL[n.node_type]} · {n.id}</div>
                    <div className="text-white font-medium leading-snug">{n.title}</div>
                    {h.via && from && (
                      <div className="text-[10px] text-slate-400 mt-1">because it {RELATION_TEXT[h.via.relation] || h.via.relation.toLowerCase()}: <span className="text-slate-300">{from.title}</span></div>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          {impact.hops.length === 1 && done && (
            <div className="w-72 p-3 rounded-[3px] bg-emerald-950/20 border border-emerald-500/30 text-xs text-emerald-200">
              Nothing depends on this item. That is either good design or a missing link: check whether it should be connected.
            </div>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="p-4 rounded-[4px] bg-[#070b16] border border-slate-800 text-xs space-y-2">
          <div className="flex items-center gap-1.5 text-white font-semibold"><Info className="w-3.5 h-3.5 text-sky-400" />How failure travels</div>
          <p className="text-slate-400 text-[11px]">Links have a direction. A failure only travels to things that need the broken item, never the other way. TRACE uses breadth-first search, so each item is shown at its shortest distance and visited once.</p>
          <table className="w-full text-[11px] font-mono">
            <tbody>
              {Object.entries(PROPAGATION).filter(([, d]) => d !== 'none').map(([rel, dir]) => (
                <tr key={rel} className="border-t border-slate-800/80">
                  <td className="py-1 text-slate-300">A {rel} B</td>
                  <td className="py-1 text-slate-400">{dir === 'reverse' ? 'B fails → A affected' : 'A fails → B affected'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 rounded-[4px] bg-[#070b16] border border-slate-800 text-xs space-y-2">
          <div className="text-white font-semibold">Not connected to anything ({unlinked.length})</div>
          <p className="text-slate-400 text-[11px]">An outage here would show no impact, because nothing in the graph points to these items. That can hide real risk.</p>
          <ul className="space-y-1">
            {unlinked.map((n) => (
              <li key={n.id}><button onClick={() => onSelectNode(n)} className="text-left hover:text-white text-slate-300 cursor-pointer"><span className="font-mono text-slate-500 mr-1.5">{n.id}</span>{n.title}</button></li>
            ))}
            {unlinked.length === 0 && <li className="text-slate-500">Everything is linked.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
};
