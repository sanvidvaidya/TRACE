import React, { useMemo, useState } from 'react';
import { TraceNode, TraceEdge, NodeType } from '../../types/trace';
import { simulateFailureImpact } from '../../lib/readinessEngine';
import { GraphView } from '../GraphView';
import { KIND } from '../../lib/everyday';
import { Search } from 'lucide-react';

interface Props {
  nodes: TraceNode[];
  edges: TraceEdge[];
  selectedNode: TraceNode | null;
  onSelectNode: (node: TraceNode) => void;
  projectTitle: string;
  simulatedFailures: Set<string>;
}

export const SystemsCanvasMode: React.FC<Props> = ({ nodes, edges, selectedNode, onSelectNode, projectTitle, simulatedFailures }) => {
  const [query, setQuery] = useState('');
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const hit = useMemo(() => {
    const m = new Map<string, boolean>();
    simulatedFailures.forEach((id) => simulateFailureImpact(id, nodes, edges).affectedNodeIds.forEach((x) => m.set(x, false)));
    simulatedFailures.forEach((id) => m.set(id, true));
    return m;
  }, [simulatedFailures, nodes, edges]);

  const toggle = (t: string) => setHidden((h) => {
    const next = new Set(h);
    if (!next.delete(t)) next.add(t);
    return next;
  });

  return (
    <div className="pb-16 pt-9 space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight">How the plan fits together</h1>
          <p className="text-base text-ink-2 mt-2">{projectTitle}. Read it like a story, from left to right: why you do it, what it must do, what it is built on, and how you know it works. A line joins things that belong together. Point at a box to see how, or press it to read what it means.</p>
        </div>
        <label className="flex items-center gap-2 px-3 py-2 rounded-sm bg-sheet border border-rule focus-within:border-ink w-full md:w-64">
          <Search className="w-4 h-4 text-ink-3" />
          <span className="sr-only">Find something</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find something" className="bg-transparent outline-none text-[15px] w-full placeholder:text-ink-3" />
        </label>
      </div>
      <p className="xl:hidden text-sm text-ink-3">The map is wide. Slide it sideways to see the rest.</p>
      <GraphView nodes={nodes} edges={edges} selectedId={selectedNode?.id} onSelectNode={onSelectNode} hit={hit} hidden={hidden} query={query} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px]">
        {(Object.keys(KIND) as NodeType[]).filter((t) => nodes.some((n) => n.node_type === t)).map((t) => (
          <label key={t} className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={!hidden.has(t)} onChange={() => toggle(t)} className="accent-ink" />{KIND[t].name} ({nodes.filter((n) => n.node_type === t).length})
          </label>
        ))}
      </div>
      <p className="text-sm text-ink-3">A dashed line is a link TRACE guessed from matching names. Check it before you trust it.</p>
    </div>
  );
};
