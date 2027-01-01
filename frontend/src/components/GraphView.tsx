import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TraceNode, TraceEdge } from '../types/trace';
import { KIND, linkWords } from '../lib/everyday';
import { H, layout, threeLines, W } from '../lib/mapLayout';
import { auditRequirement } from '../lib/readinessEngine';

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

/** The plan as a drawing: reasons on the left, tests on the right, failures in red. Only trouble has arrows, and they point where it goes. */
export const GraphView: React.FC<Props> = ({ nodes, edges, selectedId, onSelectNode, hit, hidden, query = '' }) => {
  const [hover, setHover] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => nodes.filter((n) => !hidden?.has(n.node_type)), [nodes, hidden]);
  const { pos, lines, headings, width, height } = useMemo(() => layout(visible, edges, hit), [visible, edges, hit]);
  const vague = useMemo(() => new Set(nodes.filter((n) => n.node_type === 'REQUIREMENT' && auditRequirement(n).isAmbiguous).map((n) => n.id)), [nodes]);

  // The map is wider than most screens, so start with the broken part in view.
  const broken = [...hit].find(([, first]) => first)?.[0];
  useEffect(() => {
    const at = broken && pos.get(broken), el = box.current;
    if (at && el) el.scrollTo({ left: ((at.x + W / 2) / width) * el.scrollWidth - el.clientWidth / 2, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [broken]);

  const focus = hover && pos.has(hover) ? hover : null;
  const on = (l: { from: string; to: string }) => !!focus && (l.from === focus || l.to === focus);
  const near = new Set([focus, ...lines.filter(on).flatMap((l) => [l.from, l.to])]);
  const q = query.trim().toLowerCase();
  const matches = (n: TraceNode) => !q || n.id.toLowerCase().includes(q) || n.title.toLowerCase().includes(q);

  return (
    <div ref={box} className="bg-sheet border border-rule overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block mx-auto my-4" style={{ minWidth: width }} role="group" aria-label="Map of the plan">
        <defs><marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 Z" fill="var(--color-red)" /></marker></defs>
        {headings.map((h) => <text key={h.title} x={h.x} y={22} className="fill-ink-2 text-[15px] font-semibold">{h.title}</text>)}

        {[...lines].sort((a, b) => Number(a.hot) - Number(b.hot)).map((l) => (
          <path key={`${l.from} ${l.to} ${l.e.relation}`} className="link" d={l.d} fill="none" stroke={`var(--color-${l.hot ? 'red' : on(l) ? 'ink' : 'rule-strong'})`} strokeWidth={l.hot || on(l) ? 2 : 1.25}
            strokeDasharray={l.e.confidence < 1 ? '5 4' : undefined} markerEnd={l.hot ? 'url(#tip)' : undefined} opacity={focus && !on(l) ? 0.15 : 1} />
        ))}

        {visible.map((n) => {
          const p = pos.get(n.id);
          if (!p) return null;
          const failed = hit.get(n.id), reached = hit.has(n.id);
          const dim = (focus && !near.has(n.id)) || !matches(n);
          return (
            <g key={n.id} transform={`translate(${p.x},${p.y})`} opacity={dim ? 0.25 : 1} role="button" tabIndex={0} aria-label={`${KIND[n.node_type].name}: ${n.title}${failed ? ', broken' : reached ? ', affected' : ''}`} className="node cursor-pointer"
              onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)}
              onClick={() => onSelectNode(n)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectNode(n); } }}>
              <rect width={W} height={H} rx={2} fill={failed ? 'var(--color-red)' : reached ? 'var(--color-red-wash)' : 'var(--color-sheet)'}
                stroke={reached ? 'var(--color-red)' : selectedId === n.id ? 'var(--color-ink)' : 'var(--color-rule-strong)'} strokeWidth={selectedId === n.id || reached ? 2 : 1} />
              <text x={11} y={18} className={`text-[12px] ${failed ? 'fill-sheet' : 'fill-ink-3'}`}>{KIND[n.node_type].name}{vague.has(n.id) ? ', not clear yet' : ''}</text>
              {threeLines(n.title).map((t, i) => <text key={i} x={11} y={36 + i * 16} className={`text-[14px] font-semibold ${failed ? 'fill-sheet' : 'fill-ink'}`}>{t}</text>)}
              <title>{n.title}</title>
            </g>
          );
        })}

        {lines.filter(on).map(({ e, label: [x, y] }, i) => {
          const text = linkWords(e.relation) + (e.confidence < 1 ? ' (a guess)' : '');
          const w = text.length * 6.4 + 12;
          return (
            <g key={i} pointerEvents="none">
              <rect x={x - w / 2} y={y - 10} width={w} height={20} rx={2} fill="var(--color-ink)" />
              <text x={x} y={y + 4} textAnchor="middle" className="fill-sheet text-[12px] font-medium">{text}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
