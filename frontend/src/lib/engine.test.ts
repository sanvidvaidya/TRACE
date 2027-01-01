import { describe, it, expect } from 'vitest';
import data from '../data/phoenixData.json';
import { TraceNode, TraceEdge } from '../types/trace';
import {
  evaluateReadiness, simulateFailureImpact, auditRequirement, applyAuditFix,
  detectConflicts, resolveConflict, draftTestFor, DIMENSION_SPECS, findUnlinked,
} from './readinessEngine';
import { importSource, detectKind, mergeImport } from './parsers';
import { SAMPLES } from './samples';

const NODES = (data as any).nodes as TraceNode[];
const EDGES = (data as any).edges as TraceEdge[];
const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.text;

describe('readiness score on the Project Phoenix sample', () => {
  const r = evaluateReadiness(NODES, new Set(), EDGES);

  it('weights add up to exactly 100%', () => {
    expect(DIMENSION_SPECS.reduce((a, d) => a + d.weight, 0)).toBeCloseTo(1, 10);
  });

  it('scores 81.7 using exact fractions', () => {
    expect(r.total_score).toBe(81.7);
  });

  it('is blocked by test coverage and the REQ-002 / REQ-003 conflict', () => {
    expect(r.is_ready).toBe(false);
    expect(r.blocker_details.map((b) => b.id).sort()).toEqual(['conflicts', 'tests']);
    expect(r.dimensions['Testability Coverage'].notes).toBe('1 of 3 pass');
  });

  it('lists the failing item behind every lost point', () => {
    const failing = r.dimensions['Requirement Precision'].checks.filter((c) => !c.passed).map((c) => c.id);
    expect(failing).toEqual(['REQ-002']);
  });
});

describe('fixing the sample end to end', () => {
  it('goes from blocked 81.7 to ready 95 once the tests pass', () => {
    let nodes = [...NODES];
    let edges = [...EDGES];
    const conflict = detectConflicts(nodes.filter((n) => n.node_type === 'REQUIREMENT'))[0];
    expect(conflict.auto_req).toBe('REQ-002');
    const upd = resolveConflict(nodes, conflict, 0);
    nodes = nodes.map((n) => upd[n.id] || n);
    expect(evaluateReadiness(nodes, new Set(), edges).total_score).toBe(81.7);

    let req2 = nodes.find((n) => n.id === 'REQ-002')!;
    const issue = auditRequirement(req2).issues.find((i) => i.patternId === 'latency')!;
    expect(issue.match?.toLowerCase()).toBe('real-time');
    req2 = applyAuditFix(req2, issue, issue.fixes[2]);
    expect(req2.description).not.toMatch(/real-time/i);
    nodes = nodes.map((n) => (n.id === req2.id ? req2 : n));
    expect(evaluateReadiness(nodes, new Set(), edges).total_score).toBe(88.3);

    for (const id of ['REQ-002', 'REQ-003']) {
      const d = draftTestFor(nodes.find((n) => n.id === id)!, new Set(nodes.map((n) => n.id)))!;
      nodes = [...nodes, d.test];
      edges = [...edges, d.edge];
    }
    // Drafting a test proves nothing: still blocked until both are run and pass.
    const drafted = evaluateReadiness(nodes, new Set(), edges);
    expect(drafted.total_score).toBe(88.3);
    expect(drafted.is_ready).toBe(false);
    nodes = nodes.map((n) => (n.node_type === 'TEST_CASE' ? { ...n, test_status: 'PASSED' as const } : n));
    const final = evaluateReadiness(nodes, new Set(), edges);
    expect(final.total_score).toBe(95);
    expect(final.is_ready).toBe(true);
  });
});

describe('blast radius', () => {
  it('follows link direction from the customer risk checker to the business outcome', () => {
    const s = simulateFailureImpact('COMP-001', NODES, EDGES);
    expect(s.hops.map((h) => `${h.hop}:${h.nodeId}`)).toEqual([
      '0:COMP-001', '1:REQ-001', '1:STEP-001', '2:GOAL-001', '2:TEST-001', '3:BO-001',
    ]);
    expect(s.severity).toBe('CRITICAL');
  });

  it('does not travel against the arrow', () => {
    // BO-001 is the end of the chain: nothing depends on it.
    expect(simulateFailureImpact('BO-001', NODES, EDGES).hops).toHaveLength(1);
  });

  it('an outage lowers the score and adds a blocker', () => {
    const r = evaluateReadiness(NODES, new Set(['COMP-001']), EDGES);
    expect(r.total_score).toBe(61.7);
    expect(r.blocker_details.some((b) => b.id === 'outage')).toBe(true);
  });

  it('finds items nothing links to', () => {
    expect(findUnlinked(NODES, EDGES).map((n) => n.id)).toContain('DATA-003');
  });
});

describe('importers', () => {
  it.each([
    ['requirements', 'requirements'], ['compose', 'compose'], ['openapi', 'openapi'],
    ['kubernetes', 'kubernetes'], ['terraform', 'terraform'],
  ])('detects the %s sample', (id, kind) => {
    expect(detectKind(sample(id))).toBe(kind);
  });

  it('reads plain-English requirements with criteria and owners', () => {
    const r = importSource(sample('requirements'));
    const reqs = r.nodes.filter((n) => n.node_type === 'REQUIREMENT');
    expect(reqs).toHaveLength(5);
    expect(reqs[0].owner).toBe('Payments team');
    expect(reqs[0].acceptance_criteria).toHaveLength(1);
    expect(auditRequirement(reqs[1]).notes.join(' ')).toMatch(/Speed is not defined/);
    expect(detectConflicts(reqs)).toEqual([]);
  });

  it('reads Docker Compose depends_on as links', () => {
    const r = importSource(sample('compose'));
    expect(r.nodes.map((n) => n.id).sort()).toEqual(['DATA-POSTGRES', 'DATA-REDIS', 'SVC-ORDERS', 'SVC-PAYMENTS', 'SVC-WEB']);
    expect(r.edges).toHaveLength(5);
  });

  it('reads Terraform references in HCL', () => {
    const r = importSource(sample('terraform'));
    expect(r.edges.map((e) => `${e.source_id}>${e.target_id}`)).toContain('TF-AWS-LAMBDA-FUNCTION-PAYMENTS>TF-AWS-DB-INSTANCE-ORDERS');
  });

  it('links requirements to infrastructure they name, marked as inferred', () => {
    let g = mergeImport({ nodes: [], edges: [] }, importSource(sample('requirements')), 'replace');
    g = mergeImport(g, importSource(sample('compose')), 'merge');
    expect(g.inferred.length).toBeGreaterThan(0);
    expect(g.inferred.every((e) => e.confidence < 1)).toBe(true);
    // A database outage now reaches requirements through the inferred links.
    const s = simulateFailureImpact('DATA-POSTGRES', g.nodes, g.edges);
    expect(s.affectedRequirements.length).toBeGreaterThan(0);
  });

  it('renumbers clashing ids when merging', () => {
    const g = mergeImport({ nodes: NODES, edges: EDGES }, importSource(sample('requirements')), 'merge');
    const ids = g.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
