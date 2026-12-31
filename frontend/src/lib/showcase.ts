/** What the scroll scenes show. Worked out from the sample plan by the same engine as the rest of the site. */
import { INITIAL_EDGES, INITIAL_NODES } from '../data/phoenixData';
import { ReadinessResult } from '../types/trace';
import { applyAuditFix, auditRequirement, detectConflicts, draftTestFor, evaluateReadiness, resolveConflict, simulateFailureImpact } from './readinessEngine';

const BROKEN = 'COMP-001';

/** One failure, one step further each time. The value is true for the item that failed. */
export function outage() {
  const { hops } = simulateFailureImpact(BROKEN, INITIAL_NODES, INITIAL_EDGES);
  const last = Math.max(...hops.map((h) => h.hop));
  return {
    title: INITIAL_NODES.find((n) => n.id === BROKEN)!.title,
    steps: Array.from({ length: last + 1 }, (_, i) => new Map(hops.filter((h) => h.hop <= i).map((h) => [h.nodeId, h.hop === 0]))),
    reached: hops.length - 1,
    before: evaluateReadiness(INITIAL_NODES, new Set(), INITIAL_EDGES).total_score,
    after: evaluateReadiness(INITIAL_NODES, new Set([BROKEN]), INITIAL_EDGES).total_score,
  };
}

/** The sample as it starts, once its wording is settled, and once its tests are recorded as passed. */
export function road(): ReadinessResult[] {
  let nodes = INITIAL_NODES;
  let edges = INITIAL_EDGES;
  const start = evaluateReadiness(nodes, new Set(), edges);

  for (const c of detectConflicts(nodes.filter((n) => n.node_type === 'REQUIREMENT'))) {
    const settled = resolveConflict(nodes, c, 0);
    nodes = nodes.map((n) => settled[n.id] || n);
  }
  nodes = nodes.map((n) => {
    if (n.node_type !== 'REQUIREMENT') return n;
    const vague = auditRequirement(n).issues.find((i) => i.kind === 'PATTERN' && i.fixes.length);
    return vague ? applyAuditFix(n, vague, vague.fixes[vague.fixes.length - 1]) : n;
  });
  const worded = evaluateReadiness(nodes, new Set(), edges);

  for (const r of nodes.filter((n) => n.node_type === 'REQUIREMENT' && !nodes.some((t) => t.node_type === 'TEST_CASE' && t.requirement_id === n.id))) {
    const d = draftTestFor(r, new Set(nodes.map((n) => n.id)));
    if (d) { nodes = [...nodes, d.test]; edges = [...edges, d.edge]; }
  }
  nodes = nodes.map((n) => (n.node_type === 'TEST_CASE' ? { ...n, test_status: 'PASSED' as const } : n));
  return [start, worded, evaluateReadiness(nodes, new Set(), edges)];
}
