import { describe, it, expect } from 'vitest';
import { INITIAL_NODES, INITIAL_EDGES } from '../data/phoenixData';
import { TraceNode } from '../types/trace';
import {
  evaluateReadiness, auditRequirement, applyAuditFix, acceptTerm, detectConflicts, dismissConflict,
  resolveConflict, draftTestFor, nextFixes,
} from './readinessEngine';
import { importSource, mergeImport } from './parsers';
import { readProject, writeProject } from './project';
import { SAMPLES } from './samples';

const load = (text: string) => mergeImport({ nodes: [], edges: [] }, importSource(text), 'replace');
const score = (g: { nodes: TraceNode[]; edges: any[] }) => evaluateReadiness(g.nodes, new Set(), g.edges);
const req = (description: string, id = 'REQ-001'): TraceNode => ({
  id, node_type: 'REQUIREMENT', title: '', description, owner: 'Team', acceptance_criteria: ['Given a, when b, then c.'],
  epistemic_status: 'SOURCE_FACT', validation_status: 'PROPOSED_BY_AI', confidence: 1,
});

const FLAWLESS = `# Receipts
Problem: Support cannot see why orders fail, which costs 40 hours a week.
1. The checkout must show a receipt within 3 seconds.
Given a valid card, when the customer pays, then a receipt is shown within 3 seconds.
Owner: Payments`;

describe('scoring an imported plan', () => {
  it('lets a flawless plan be ready, and names what was not assessed', () => {
    const g = load(FLAWLESS);
    const d = draftTestFor(g.nodes.find((n) => n.node_type === 'REQUIREMENT')!, new Set())!;
    const r = score({ nodes: [...g.nodes, d.test], edges: [...g.edges, d.edge] });
    expect(r.total_score).toBe(100);
    expect(r.is_ready).toBe(true);
    expect(r.not_assessed).toEqual(['Stakeholder Alignment', 'Data Readiness', 'Workflow Precision', 'Architecture Bounds', 'Governance & Security']);
    expect(r.assessed_weight).toBeCloseTo(0.45);
  });

  it('never calls a project with no requirements ready', () => {
    const r = score(load(SAMPLES.find((s) => s.id === 'compose')!.text));
    expect(r.blocker_details.map((b) => b.id)).toEqual(['scope']);
    expect(score({ nodes: [], edges: [] })).toMatchObject({ total_score: 0, is_ready: false });
  });

  it('a failed test blocks launch', () => {
    const nodes = INITIAL_NODES.map((n) => (n.node_type === 'TEST_CASE' ? { ...n, test_status: 'FAILED' as const } : n));
    const r = evaluateReadiness(nodes, new Set(), INITIAL_EDGES);
    expect(r.blocker_details.map((b) => b.id)).toContain('failed-tests');
  });

  it('puts blocking problems first in the fix list', () => {
    const fixes = nextFixes(INITIAL_NODES, evaluateReadiness(INITIAL_NODES, new Set(), INITIAL_EDGES));
    expect(fixes[0].title).toBe('Settle REQ-002 vs REQ-003');
    const firstOptional = fixes.findIndex((f) => !f.blocks);
    expect(fixes.slice(firstOptional).every((f) => !f.blocks)).toBe(true);
    expect(fixes.find((f) => f.id === 'clear-REQ-002')!.points).toBe(6.7);
  });
});

describe('conflicts need the same subject', () => {
  const pair = (a: string, b: string) => detectConflicts([req(a, 'REQ-001'), req(b, 'REQ-002')]);

  it('does not set payment retries against refund approvals', () => {
    expect(detectConflicts(load(SAMPLES[0].text).nodes.filter((n) => n.node_type === 'REQUIREMENT'))).toEqual([]);
  });
  it('finds a real one', () => {
    expect(pair('Refunds must be issued automatically.', 'Refunds must be manually approved by a lead.')).toHaveLength(1);
  });
  it('reads "must not need manual approval" as no gate', () => {
    expect(pair('Refunds must be issued automatically.', 'Refunds must not need manual approval.')).toEqual([]);
  });
  it('reads "nothing is sent without human review" as a gate', () => {
    const c = pair('Emails must be sent automatically.', 'No emails may be sent without human review.');
    expect(c[0]).toMatchObject({ auto_req: 'REQ-001', manual_req: 'REQ-002' });
  });
  it('can be dismissed by a person', () => {
    const nodes = [req('Refunds must be issued automatically.', 'REQ-001'), req('Refunds must be manually approved.', 'REQ-002')];
    expect(detectConflicts(dismissConflict(nodes, detectConflicts(nodes)[0]))).toEqual([]);
  });
  it.each([0, 1, 2])('resolution option %i settles the Phoenix conflict', (option) => {
    const c = detectConflicts(INITIAL_NODES.filter((n) => n.node_type === 'REQUIREMENT'))[0];
    const fixed = resolveConflict(INITIAL_NODES, c, option);
    expect(detectConflicts(INITIAL_NODES.map((n) => fixed[n.id] || n).filter((n) => n.node_type === 'REQUIREMENT'))).toEqual([]);
  });
});

describe('vague wording', () => {
  it.each(['be fast', 'be easy to use', 'be scalable', 'be secure', 'load quickly', 'support cards, wallets, etc.', 'handle many orders'])(
    'flags "%s"', (words) => expect(auditRequirement(req(`The page must ${words}`)).isAmbiguous).toBe(true)
  );
  it('keeps a requirement open while it has a blank to fill in', () => {
    expect(auditRequirement(req('The page must load within [2] seconds.')).notes).toEqual(["A blank still has to be filled in ('[2]')"]);
  });
  it('accepts a speed word that comes with a figure', () => {
    expect(auditRequirement(req('The page must load quickly, within 2 seconds.')).isAmbiguous).toBe(false);
  });
  it('rewrites the checkout sample into sentences that still make sense', () => {
    let r = load(SAMPLES[0].text).nodes.find((n) => n.id === 'REQ-002')!;
    for (const kind of ['latency', 'actor']) {
      const issue = auditRequirement(r).issues.find((i) => i.patternId === kind)!;
      r = applyAuditFix(r, issue, issue.fixes[0]);
    }
    expect(r.description).toBe('Order history should load with under 500 ms latency for every customer.');
    expect(r.title).toBe('Order history should load with under 500…');
  });
  it('keeps plurals plural', () => {
    const r = req('Users must see their orders.');
    const issue = auditRequirement(r).issues[0];
    expect(applyAuditFix(r, issue, issue.fixes[1]).description).toBe('Support agents must see their orders.');
  });
  it('lets a person accept a word', () => {
    expect(auditRequirement(acceptTerm(req('Use the secure enclave.'), 'quality')).isAmbiguous).toBe(false);
  });
});

describe('reading and saving plans', () => {
  it('reads a plain bullet list and says it guessed', () => {
    const r = importSource('- Show past orders\n- Export orders to CSV');
    expect(r.nodes.map((n) => n.description)).toEqual(['Show past orders', 'Export orders to CSV']);
    expect(r.warnings).toHaveLength(1);
  });
  it('round-trips a project file through import', () => {
    const file = writeProject({ title: 'Phoenix', nodes: INITIAL_NODES, edges: INITIAL_EDGES, history: [] });
    const g = importSource(file);
    expect(g).toMatchObject({ kind: 'trace', title: 'Phoenix', nodes: INITIAL_NODES, edges: INITIAL_EDGES });
    expect(mergeImport({ nodes: [], edges: [] }, g, 'replace').inferred).toEqual([]);
  });
  it.each(['{"trace_project":2}', '{"trace_project":1,"nodes":[{"id":1}],"edges":[]}'])('rejects %s', (text) => {
    expect(() => readProject(text)).toThrow();
  });
});
