import React, { useMemo, useState } from 'react';
import { TraceNode, TraceEdge, NodeType } from '../types/trace';
import { auditRequirement } from '../lib/readinessEngine';

const COLUMNS: Array<{ title: string; types: NodeType[] }> = [
  { title: 'Why', types: ['BUSINESS_OUTCOME', 'PROBLEM', 'STAKEHOLDER'] },
  { title: 'Goals and decisions', types: ['GOAL', 'DECISION', 'QUESTION'] },
  { title: 'Requirements', types: ['REQUIREMENT'] },
  { title: 'Built on', types: ['SYSTEM_COMPONENT', 'DATA_SOURCE', 'ASSUMPTION'] },
  { title: 'Workflow', types: ['WORKFLOW_STEP'] },
  { title: 'Tests', types: ['TEST_CASE'] },
];

export const TYPE_LABEL: Record<NodeType, string> = {
  BUSINESS_OUTCOME: 'Outcome', PROBLEM: 'Problem', STAKEHOLDER: 'Stakeholder', GOAL: 'Goal', DECISION: 'Decision', QUESTION: 'Open question',
  REQUIREMENT: 'Requirement', SYSTEM_COMPONENT: 'Component', DATA_SOURCE: 'Data source', ASSUMPTION: 'Assumption', WORKFLOW_STEP: 'Step', TEST_CASE: 'Test',
};

const W = 172, H = 70, COL_GAP = 210, ROW_GAP = 84, TOP = 40, LEFT = 8;

/** Splits a title over two lines that fit the box. */
function twoLines(title: string): string[] {
  const max = 20;
  const lines = [''];
  for (const w of title.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (!last || `${last} ${w}`.length <= max) lines[lines.length - 1] = last ? `${last} ${w}` : w;
    else lines.push(w);
  }
  if (lines.length > 2) lines[1] = `${lines[1].slice(0, max - 1)}…`;
  return lines.slice(0, 2).map((l) => (l.length > max ? `${l.slice(0, max)}…` : l));
}

interface Props {
  nodes: TraceNode[];
  edges: TraceEdge[];
  selectedId?: string;
  onSelectNode: (n: TraceNode) => void;
  /** Items a failure reaches. The value is true for the item that failed. */
  hit: Map<string, boolean>;
  hidden?: Set<string>;
  query?: string;
}

/** The plan as a drawing: reasons on the left, tests on the right, failures in red. */
export const GraphView: React.FC<Props> = ({ nodes, edges, selectedId, onSelectNode, hit, hidden, query = '' }) => {
  const [hover, setHover] = useState<string | null>(null);
  const visible = nodes.filter((n) => !hidden?.has(n.node_type));
  const columns = COLUMNS.filter((c) => visible.some((n) => c.types.includes(n.node_type)));

  const pos = new Map<string, { x: number; y: number }>();
  columns.forEach((col, ci) => {
    let row = 0;
    for (const t of col.types) for (const n of visible) if (n.node_type === t) pos.set(n.id, { x: LEFT + ci * COL_GAP, y: TOP + row++ * ROW_GAP });
  });
  const vague = useMemo(() => new Set(nodes.filter((n) => n.node_type === 'REQUIREMENT' && auditRequirement(n).isAmbiguous).map((n) => n.id)), [nodes]);

  const focus = hover && pos.has(hover) ? hover : null;
  const near = new Set(focus ? [focus] : []);
  edges.forEach((e) => { if (e.source_id === focus) near.add(e.target_id); if (e.target_id === focus) near.add(e.source_id); });

  const q = query.trim().toLowerCase();
  const matches = (n: TraceNode) => !q || n.id.toLowerCase().includes(q) || n.title.toLowerCase().includes(q);
  const width = LEFT * 2 + Math.max(0, columns.length - 1) * COL_GAP + W + 30;
  const height = Math.max(TOP + H, ...[...pos.values()].map((p) => p.y + H)) + 8;

  const lines = edges.flatMap((e) => {
    const a = pos.get(e.source_id), b = pos.get(e.target_id);
    if (!a || !b) return [];
    const same = a.x === b.x, forward = b.x > a.x;
    const x1 = same || forward ? a.x + W : a.x;
    const x2 = same ? b.x + W : forward ? b.x : b.x + W;
    const y1 = a.y + H / 2, y2 = b.y + H / 2;
    const bend = same ? 34 : Math.max(26, Math.abs(x2 - x1) / 2);
    const c1 = same || forward ? x1 + bend : x1 - bend;
    const c2 = same || !forward ? x2 + bend : x2 - bend;
    return [{ e, d: `M${x1},${y1} C${c1},${y1} ${c2},${y2} ${x2},${y2}`, on: !!focus && (e.source_id === focus || e.target_id === focus), hot: hit.has(e.source_id) && hit.has(e.target_id),
      lx: same ? a.x + W + 26 : (x1 + x2) / 2, ly: (y1 + y2) / 2 }];
  });

  return (
    <div className="bg-sheet border border-rule overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block mx-auto my-4" style={{ minWidth: width }} role="group" aria-label="Map of the plan">
        <defs>
          {['line', 'ink', 'red'].map((c) => (
            <marker key={c} id={`tip-${c}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9" fill="none" stroke={`var(--color-${c})`} strokeWidth="2" /></marker>
          ))}
        </defs>
        {columns.map((c, i) => <text key={c.title} x={LEFT + i * COL_GAP} y={22} className="fill-ink-2 text-[15px] font-semibold">{c.title}</text>)}

        {lines.map(({ e, d, on, hot }, i) => {
          const c = hot ? 'red' : on ? 'ink' : 'line';
          return <path key={i} className="link" d={d} fill="none" stroke={`var(--color-${c})`} strokeWidth={hot || on ? 2 : 1.3} strokeDasharray={e.confidence < 1 ? '5 4' : undefined} markerEnd={`url(#tip-${c})`} opacity={focus && !on ? 0.15 : 1} />;
        })}

        {visible.map((n) => {
          const p = pos.get(n.id);
          if (!p) return null;
          const failed = hit.get(n.id), reached = hit.has(n.id);
          const dim = (focus && !near.has(n.id)) || !matches(n);
          const [one, two] = twoLines(n.title);
          return (
            <g key={n.id} transform={`translate(${p.x},${p.y})`} opacity={dim ? 0.25 : 1} role="button" tabIndex={0} aria-label={`${TYPE_LABEL[n.node_type]}: ${n.title}${failed ? ', failed' : reached ? ', affected' : ''}`} className="node cursor-pointer"
              onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)}
              onClick={() => onSelectNode(n)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectNode(n); } }}>
              <rect width={W} height={H} rx={2} fill={failed ? 'var(--color-red)' : reached ? 'var(--color-red-wash)' : 'var(--color-sheet)'}
                stroke={reached ? 'var(--color-red)' : selectedId === n.id ? 'var(--color-ink)' : 'var(--color-rule-strong)'} strokeWidth={selectedId === n.id || reached ? 2 : 1} />
              <text x={11} y={19} className={`text-[12px] ${failed ? 'fill-sheet' : 'fill-ink-3'}`}>{TYPE_LABEL[n.node_type]}{vague.has(n.id) ? ', needs work' : ''}</text>
              <text x={11} y={two ? 37 : 42} className={`text-[14px] font-semibold ${failed ? 'fill-sheet' : 'fill-ink'}`}>{one}</text>
              {two && <text x={11} y={55} className={`text-[14px] font-semibold ${failed ? 'fill-sheet' : 'fill-ink'}`}>{two}</text>}
              <title>{n.title}</title>
            </g>
          );
        })}

        {lines.filter((l) => l.on).map(({ e, lx, ly }, i) => {
          const label = e.relation.replace(/_/g, ' ').toLowerCase() + (e.confidence < 1 ? ' (guessed)' : '');
          const w = label.length * 6.4 + 12;
          return (
            <g key={i} pointerEvents="none">
              <rect x={lx - w / 2} y={ly - 10} width={w} height={20} rx={2} fill="var(--color-ink)" />
              <text x={lx} y={ly + 4} textAnchor="middle" className="fill-sheet text-[12px] font-medium">{label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
