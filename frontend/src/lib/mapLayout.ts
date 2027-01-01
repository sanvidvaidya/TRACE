/** Where the boxes and lines of the map go. */
import { NodeType, TraceEdge, TraceNode } from '../types/trace';
import { PROPAGATION } from './readinessEngine';

const COLUMNS: Array<{ title: string; types: NodeType[] }> = [
  { title: 'Why we do this', types: ['BUSINESS_OUTCOME', 'PROBLEM', 'STAKEHOLDER'] },
  { title: 'Goals and decisions', types: ['GOAL', 'DECISION', 'QUESTION'] },
  { title: 'What it must do', types: ['REQUIREMENT'] },
  { title: 'What it is built on', types: ['SYSTEM_COMPONENT', 'DATA_SOURCE', 'ASSUMPTION'] },
  { title: 'Steps', types: ['WORKFLOW_STEP'] },
  { title: 'Tests', types: ['TEST_CASE'] },
];
export const W = 172, H = 78;
const COL_GAP = 216, ROW_GAP = 98, TOP = 40, LEFT = 8;
const GAP = COL_GAP - W;

type Point = [number, number];
export interface MapLine { e: TraceEdge; from: string; to: string; /** The trouble travels along this line. */ hot: boolean; d: string; ends: [Point, Point]; label: Point }

export function layout(visible: TraceNode[], edges: TraceEdge[], hit: Map<string, boolean>) {
  const columns = COLUMNS.filter((c) => visible.some((n) => c.types.includes(n.node_type)));
  const pos = new Map<string, { x: number; y: number; col: number; row: number }>();
  columns.forEach((c, col) => {
    // Level with what it is linked to on the left, so that fewer lines cross.
    const level = (n: TraceNode) => {
      const rows = edges.flatMap((e) => (e.source_id === n.id ? pos.get(e.target_id)?.row ?? [] : e.target_id === n.id ? pos.get(e.source_id)?.row ?? [] : []));
      return rows.length ? rows.reduce((a, b) => a + b, 0) / rows.length : Infinity;
    };
    const order = c.types.flatMap((t) => visible.filter((n) => n.node_type === t)).map((n) => ({ n, at: level(n) }));
    order.sort((a, b) => (a.at === b.at ? 0 : a.at - b.at)).forEach(({ n }, row) => pos.set(n.id, { x: LEFT + col * COL_GAP, y: TOP + row * ROW_GAP, col, row }));
  });

  const drawn = edges.flatMap((e) => {
    const way = PROPAGATION[e.relation] ?? 'none';
    const [from, to] = way === 'reverse' ? [e.target_id, e.source_id] : [e.source_id, e.target_id];
    const a = pos.get(from), b = pos.get(to);
    if (!a || !b || from === to) return [];
    return [{ e, from, to, a, b, hot: way !== 'none' && hit.has(from) && hit.has(to), outRight: b.col >= a.col, inRight: b.col <= a.col }];
  });

  // Each line gets its own place on the side of a box, in the order of where it goes.
  const sides = new Map<string, Array<{ key: string; far: number }>>();
  const side = (id: string, right: boolean, key: string, far: number) => { const k = `${id} ${right}`; sides.set(k, [...(sides.get(k) ?? []), { key, far }]); };
  drawn.forEach((l, i) => { side(l.from, l.outRight, `${i}a`, l.b.y); side(l.to, l.inRight, `${i}b`, l.a.y); });
  const place = new Map<string, number>();
  sides.forEach((list) => list.sort((p, q) => p.far - q.far).forEach(({ key }, i) => place.set(key, (H * (i + 1)) / (list.length + 1))));

  const lines = drawn.map(({ e, from, to, a, b, hot, outRight, inRight }, i): MapLine => {
    const x1 = a.x + (outRight ? W : 0), x2 = b.x + (inRight ? W : 0);
    const y1 = a.y + place.get(`${i}a`)!, y2 = b.y + place.get(`${i}b`)!;
    const s = outRight ? 1 : -1, t = inRight ? 1 : -1;
    const ends: [Point, Point] = [[x1, y1], [x2, y2]];
    if (a.col === b.col) return { e, from, to, hot, ends, d: `M${x1},${y1} C${x1 + 36},${y1} ${x2 + 36},${y2} ${x2},${y2}`, label: [x1 + 26, (y1 + y2) / 2] };
    if (Math.abs(a.col - b.col) > 1) {
      // Past other boxes: along the gap above the row it is going to.
      const lane = b.y - (ROW_GAP - H) / 2;
      const m1 = x1 + s * GAP, m2 = x2 + t * GAP;
      return { e, from, to, hot, ends, d: `M${x1},${y1} C${x1 + (s * GAP) / 2},${y1} ${x1 + (s * GAP) / 2},${lane} ${m1},${lane} L${m2},${lane} C${x2 + (t * GAP) / 2},${lane} ${x2 + (t * GAP) / 2},${y2} ${x2},${y2}`, label: [(m1 + m2) / 2, lane] };
    }
    const mid = (x1 + x2) / 2;
    return { e, from, to, hot, ends, d: `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`, label: [mid, (y1 + y2) / 2] };
  });

  return {
    pos, lines, headings: columns.map((c, i) => ({ title: c.title, x: LEFT + i * COL_GAP })),
    width: LEFT * 2 + Math.max(0, columns.length - 1) * COL_GAP + W + 30,
    height: Math.max(TOP + H, ...[...pos.values()].map((p) => p.y + H)) + 8,
  };
}

/** Splits a title over three lines that fit the box. */
export function threeLines(title: string): string[] {
  const max = 21;
  const lines = [''];
  for (const w of title.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (!last || `${last} ${w}`.length <= max) lines[lines.length - 1] = last ? `${last} ${w}` : w;
    else lines.push(w);
  }
  if (lines.length > 3) lines[2] = `${lines[2].slice(0, max - 1)}…`;
  return lines.slice(0, 3).map((l) => (l.length > max ? `${l.slice(0, max)}…` : l));
}
