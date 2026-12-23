import React, { useMemo, useState } from 'react';
import { TraceNode, TraceEdge, NodeType } from '../../types/trace';
import { simulateFailureImpact, auditRequirement } from '../../lib/readinessEngine';
import { Search } from 'lucide-react';

interface Props {
  nodes: TraceNode[];
  edges: TraceEdge[];
  selectedNode: TraceNode | null;
  onSelectNode: (node: TraceNode) => void;
  projectTitle: string;
  simulatedFailures: Set<string>;
}

const COLUMNS: Array<{ title: string; types: NodeType[] }> = [
  { title: 'Why', types: ['BUSINESS_OUTCOME', 'PROBLEM', 'STAKEHOLDER'] },
  { title: 'Goals & decisions', types: ['GOAL', 'DECISION', 'QUESTION'] },
  { title: 'Requirements', types: ['REQUIREMENT'] },
  { title: 'Built on', types: ['SYSTEM_COMPONENT', 'DATA_SOURCE', 'ASSUMPTION'] },
  { title: 'Workflow', types: ['WORKFLOW_STEP'] },
  { title: 'Tests', types: ['TEST_CASE'] },
];

const COLOR: Record<string, string> = {
  BUSINESS_OUTCOME: '#a78bfa', PROBLEM: '#f472b6', STAKEHOLDER: '#94a3b8', GOAL: '#818cf8', DECISION: '#2dd4bf', QUESTION: '#fbbf24',
  REQUIREMENT: '#38bdf8', SYSTEM_COMPONENT: '#34d399', DATA_SOURCE: '#22d3ee', ASSUMPTION: '#facc15', WORKFLOW_STEP: '#fb923c', TEST_CASE: '#a3e635',
};
const LABEL: Record<string, string> = {
  BUSINESS_OUTCOME: 'Outcome', PROBLEM: 'Problem', STAKEHOLDER: 'Stakeholder', GOAL: 'Goal', DECISION: 'Decision', QUESTION: 'Question',
  REQUIREMENT: 'Requirement', SYSTEM_COMPONENT: 'Component', DATA_SOURCE: 'Data', ASSUMPTION: 'Assumption', WORKFLOW_STEP: 'Step', TEST_CASE: 'Test',
};

const W = 200, H = 52, COL_GAP = 262, ROW_GAP = 66, TOP = 44, LEFT = 16;

export const SystemsCanvasMode: React.FC<Props> = ({ nodes, edges, selectedNode, onSelectNode, projectTitle, simulatedFailures }) => {
  const [hover, setHover] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const visible = nodes.filter((n) => !hidden.has(n.node_type));
  const pos = useMemo(() => {
    const p: Record<string, { x: number; y: number }> = {};
    COLUMNS.forEach((col, ci) => {
      let row = 0;
      for (const t of col.types) for (const n of visible.filter((v) => v.node_type === t)) {
        p[n.id] = { x: LEFT + ci * COL_GAP, y: TOP + row * ROW_GAP };
        row++;
      }
    });
    return p;
  }, [visible]);

  const impacted = useMemo(() => {
    const s = new Set<string>();
    simulatedFailures.forEach((id) => simulateFailureImpact(id, nodes, edges).affectedNodeIds.forEach((x) => s.add(x)));
    return s;
  }, [simulatedFailures, nodes, edges]);

  const focus = hover || selectedNode?.id || null;
  const neighbours = useMemo(() => {
    const s = new Set<string>();
    if (!focus) return s;
    s.add(focus);
    edges.forEach((e) => { if (e.source_id === focus) s.add(e.target_id); if (e.target_id === focus) s.add(e.source_id); });
    return s;
  }, [focus, edges]);

  const q = query.trim().toLowerCase();
  const matches = (n: TraceNode) => !q || n.id.toLowerCase().includes(q) || n.title.toLowerCase().includes(q);

  const rows = Math.max(1, ...Object.values(pos).map((p) => (p.y - TOP) / ROW_GAP + 1));
  const width = LEFT * 2 + (COLUMNS.length - 1) * COL_GAP + W;
  const height = TOP + rows * ROW_GAP + 10;
  const drawn = edges.filter((e) => pos[e.source_id] && pos[e.target_id]);
  const present = new Set(nodes.map((n) => n.node_type));

  return (
    <div className="pb-16 pt-8 space-y-4">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Map</div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">{projectTitle}</h1>
          <p className="text-xs text-slate-400 mt-1">Every item and link TRACE knows about, from the business reason on the left to the tests on the right. Hover to trace a path, click to inspect.</p>
        </div>
        <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-[3px] bg-slate-900 border border-slate-800 text-xs w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an item" className="bg-transparent outline-none text-slate-200 w-full" />
        </label>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {Object.keys(LABEL).filter((t) => present.has(t as NodeType)).map((t) => (
          <button key={t} onClick={() => setHidden((h) => { const n = new Set(h); n.has(t) ? n.delete(t) : n.add(t); return n; })}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] border text-[11px] cursor-pointer ${hidden.has(t) ? 'border-slate-800 text-slate-600' : 'border-slate-700 text-slate-300'}`}>
            <span className="w-2 h-2 rounded-[1px]" style={{ background: hidden.has(t) ? '#334155' : COLOR[t] }} />{LABEL[t]} {nodes.filter((n) => n.node_type === t).length}
          </button>
        ))}
        <span className="text-[11px] text-slate-500 self-center ml-1">— solid: declared link · dashed: inferred from matching names</span>
      </div>

      <div className="rounded-[4px] bg-[#070b16] border border-slate-800 overflow-auto max-h-[72vh]">
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{ minWidth: 980 }} className="block" role="img" aria-label="Dependency graph">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="#64748b" />
            </marker>
          </defs>
          {COLUMNS.map((c, i) => (
            <text key={c.title} x={LEFT + i * COL_GAP} y={22} className="fill-slate-500" style={{ font: '600 10px ui-monospace, monospace', letterSpacing: '0.08em' }}>{c.title.toUpperCase()}</text>
          ))}

          {drawn.map((e, i) => {
            const a = pos[e.source_id], b = pos[e.target_id];
            const forward = b.x > a.x;
            const sameCol = a.x === b.x;
            const x1 = sameCol ? a.x + W : forward ? a.x + W : a.x;
            const x2 = sameCol ? b.x + W : forward ? b.x : b.x + W;
            const y1 = a.y + H / 2, y2 = b.y + H / 2;
            const bend = sameCol ? 40 : Math.max(40, Math.abs(x2 - x1) / 2);
            const c1 = sameCol ? x1 + bend : forward ? x1 + bend : x1 - bend;
            const c2 = sameCol ? x2 + bend : forward ? x2 - bend : x2 + bend;
            const d = `M${x1},${y1} C${c1},${y1} ${c2},${y2} ${x2},${y2}`;
            const on = focus && (e.source_id === focus || e.target_id === focus);
            const dim = focus && !on;
            const hot = impacted.has(e.source_id) && impacted.has(e.target_id);
            return (
              <g key={i} opacity={dim ? 0.12 : 1}>
                <path d={d} fill="none" stroke={hot ? '#f43f5e' : on ? '#38bdf8' : '#475569'} strokeWidth={on ? 1.8 : 1.1}
                  strokeDasharray={e.confidence < 1 ? '4 4' : undefined} markerEnd="url(#arrow)" />
              </g>
            );
          })}

          {visible.map((n) => {
            const p = pos[n.id];
            if (!p) return null;
            const isSel = selectedNode?.id === n.id;
            const dim = (focus && !neighbours.has(n.id)) || !matches(n);
            const failed = simulatedFailures.has(n.id);
            const hit = impacted.has(n.id);
            const flag = n.node_type === 'REQUIREMENT' && auditRequirement(n).isAmbiguous;
            return (
              <g key={n.id} transform={`translate(${p.x},${p.y})`} opacity={dim ? 0.25 : 1} className="cursor-pointer"
                onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onClick={() => onSelectNode(n)}>
                <rect width={W} height={H} rx={3} fill={failed ? '#4c0519' : hit ? '#2a0a14' : '#0f172a'} stroke={isSel ? '#38bdf8' : hit ? '#f43f5e' : '#1e293b'} strokeWidth={isSel ? 2 : 1} />
                <rect width={3} height={H} rx={1} fill={COLOR[n.node_type]} />
                <text x={12} y={18} className="fill-slate-500" style={{ font: '500 10px ui-monospace, monospace' }}>{LABEL[n.node_type]} · {n.id}{flag ? '  ⚠ vague' : ''}</text>
                <text x={12} y={37} className="fill-slate-100" style={{ font: '600 12.5px Inter, system-ui, sans-serif' }}>
                  {n.title.length > 27 ? n.title.slice(0, 26) + '…' : n.title}
                </text>
                <title>{n.title}</title>
              </g>
            );
          })}

          {focus && drawn.filter((e) => e.source_id === focus || e.target_id === focus).map((e, i) => {
            const a = pos[e.source_id], b = pos[e.target_id];
            const sameCol = a.x === b.x;
            const forward = b.x > a.x;
            const x1 = sameCol || forward ? a.x + W : a.x;
            const x2 = sameCol ? b.x + W : forward ? b.x : b.x + W;
            const x = sameCol ? a.x + W + 34 : (x1 + x2) / 2;
            const y = (a.y + b.y) / 2 + H / 2;
            const label = e.relation.replace(/_/g, ' ').toLowerCase() + (e.confidence < 1 ? ' (inferred)' : '');
            return (
              <g key={`l${i}`} pointerEvents="none">
                <rect x={x - label.length * 2.9 - 5} y={y - 9} width={label.length * 5.8 + 10} height={15} rx={2} fill="#0c4a6e" stroke="#38bdf8" strokeWidth={0.6} />
                <text x={x} y={y + 2} textAnchor="middle" className="fill-sky-100" style={{ font: '600 9.5px ui-monospace, monospace' }}>{label}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
