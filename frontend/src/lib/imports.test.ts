import { describe, it, expect } from 'vitest';
import { INITIAL_NODES, INITIAL_EDGES } from '../data/phoenixData';
import { TraceNode } from '../types/trace';
import {
  evaluateReadiness, auditRequirement, applyAuditFix, acceptTerm, detectConflicts, dismissConflict,
  resolveConflict, draftTestFor, nextFixes,
} from './readinessEngine';
import { isPlaceholderCriterion } from './readinessEngine';
import { importSource, mergeImport } from './parsers';
import { isUntouchedSample, readProject, writeProject } from './project';
import { SAMPLES } from './samples';

const load = (text: string) => mergeImport({ nodes: [], edges: [] }, importSource(text), 'replace');
const score = (g: { nodes: TraceNode[]; edges: any[] }) => evaluateReadiness(g.nodes, new Set(), g.edges);
const req = (description: string, id = 'REQ-001'): TraceNode => ({
  id, node_type: 'REQUIREMENT', title: '', description, owner: 'Team', acceptance_criteria: ['Given a paid order, when the page opens, then the order total is shown.'],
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
    expect(score({ nodes: [...g.nodes, d.test], edges: [...g.edges, d.edge] }).blocker_details.map((b) => b.id)).toEqual(['tests']);
    const r = score({ nodes: [...g.nodes, { ...d.test, test_status: 'PASSED' }], edges: [...g.edges, d.edge] });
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
    const r = req('All users must see their orders.');
    const issue = auditRequirement(r).issues[0];
    expect(applyAuditFix(r, issue, issue.fixes[1]).description).toBe('All support agents must see their orders.');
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

describe('reopening the sample', () => {
  const old = INITIAL_NODES.map((n) => (n.id === 'TEST-001' ? { ...n, test_status: undefined } : n));
  const entry = { id: 'h-0', title: 'Loaded', timestamp: '10:00', nodesCount: old.length, score: 78.3, nodes: old, edges: INITIAL_EDGES };
  const reopen = (over: object) => isUntouchedSample(readProject(writeProject({ title: 'Phoenix', nodes: old, edges: INITIAL_EDGES, history: [entry], ...over })));
  it('replaces an old copy nobody edited', () => expect(reopen({})).toBe(true));
  it('keeps a recorded test result, which is not in the change log', () =>
    expect(reopen({ nodes: old.map((n) => (n.id === 'TEST-001' ? { ...n, test_status: 'FAILED' } : n)) })).toBe(false));
  it('keeps logged edits and imported plans', () => {
    expect(reopen({ history: [{ ...entry, id: 'h-1' }, entry] })).toBe(false);
    expect(reopen({ history: [] })).toBe(false);
  });
});

describe('a plan has to earn Ready', () => {
  it.each(['Given x, when y, then z.', 'Given a user, when they click, then it works.', 'TBD', 'Given [a starting point], when [x], then [y].', 'Given a card, when paid, then works as expected.'])(
    'does not accept "%s" as a criterion', (ac) => expect(isPlaceholderCriterion(ac)).toBe(true));
  it.each(['Given a valid card, when the customer pays, then a receipt is shown.', 'No message is sent without a signed approval.'])(
    'accepts "%s"', (ac) => expect(isPlaceholderCriterion(ac)).toBe(false));
  it('blocks the nonsense plan that used to score 100', () => {
    const g = load('Problem: x\n1. The moon must sing to the database.\nGiven x, when y, then z.\nOwner: Me');
    expect(draftTestFor(g.nodes.find((n) => n.node_type === 'REQUIREMENT')!, new Set())).toBeNull();
    expect(score(g).is_ready).toBe(false);
  });
});

describe('contradictions beyond automatic vs manual', () => {
  const kinds = (a: string, b: string) => detectConflicts([req(a, 'REQ-001'), req(b, 'REQ-002')]).map((c) => c.kind);
  it.each([
    ['Order records must be deleted after 30 days.', 'Order records must be kept for 7 years.', 'RETENTION'],
    ['The search page must load within 2 seconds.', 'The search page must load within 10 seconds.', 'LIMIT'],
    ['Guests must be able to check out without an account.', 'Every buyer must create an account before paying.', 'ACCESS'],
    ['Guests can check out without an account.', 'Shoppers must sign in to check out.', 'ACCESS'],
    ['The app must store card numbers.', 'The app must not store card numbers.', 'OPPOSITE'],
  ])('finds "%s" vs "%s"', (a, b, kind) => {
    expect(kinds(a, b)).toEqual([kind]);
    expect(kinds(b, a)).toEqual([kind]);
  });
  it.each([
    ['Order records must be kept for 7 years.', 'Order records must be deleted after 10 years.'],
    ['Server logs must be deleted after 30 days.', 'Invoices must be kept for 7 years.'],
    ['The search page must load within 2 seconds.', 'The export must finish within 10 minutes.'],
    ['The search page must load within 2 seconds.', 'The search page must load within 2000 ms.'],
    ['Guests can view products without an account.', 'Sellers must create an account to list products for sale.'],
    ['The app must store card tokens.', 'The app must not send marketing emails.'],
  ])('leaves "%s" and "%s" alone', (a, b) => expect(kinds(a, b)).toEqual([]));
  it.each([0, 1])('option %i puts one figure in both', (option) => {
    const nodes = [req('Order records must be deleted after 30 days.', 'REQ-001'), req('Order records must be kept for 7 years.', 'REQ-002')];
    const fixed = resolveConflict(nodes, detectConflicts(nodes)[0], option);
    const after = nodes.map((n) => fixed[n.id] || n);
    expect(after.every((n) => n.description.includes(option ? '7 years' : '30 days'))).toBe(true);
    expect(detectConflicts(after)).toEqual([]);
  });
});

describe('vague words, with fewer false alarms', () => {
  it.each(['be delightful', 'be engaging', 'show relevant results', 'reply in a timely manner', 'finish in a reasonable time', 'look clean', 'fail gracefully', 'handle a large number of orders', 'be world-class', 'be best-in-class', 'notify every user'])(
    'flags "%s"', (words) => expect(auditRequirement(req(`The page must ${words}`)).isAmbiguous).toBe(true));
  it.each(['Users must see their own orders.', 'The export must include user IDs.', 'The schema must support many-to-many links.', 'The loan must accrue simple interest.', 'The job must clean up old files.', 'All user accounts must have an email address.'])(
    'does not flag "%s"', (text) => expect(auditRequirement(req(text)).notes).toEqual([]));
});

describe('the ways people really write plans', () => {
  const reqs = (text: string) => importSource(text).nodes.filter((n) => n.node_type === 'REQUIREMENT');
  it('reads user stories and their criteria', () => {
    const [a, b] = reqs('As a shopper, I want to save my cart so that I can pay later.\nAcceptance criteria:\n- The cart is still there after 7 days\n- Sold-out items must be marked\n\n- As an admin, I need to export orders');
    expect(a).toMatchObject({ title: 'Save my cart', acceptance_criteria: ['The cart is still there after 7 days', 'Sold-out items must be marked'] });
    expect(b.title).toBe('Export orders');
  });
  it('splits a paragraph into its rules and keeps the line number', () => {
    const r = reqs('Intro\nThe page must show the total. It must also show tax.');
    expect(r.map((n) => n.description)).toEqual(['The page must show the total.', 'It must also show tax.']);
    expect(r[1].source_reference).toBe('Line 2');
  });
  it('reads plain prose and says it guessed', () => {
    const r = importSource('Customers can pay by card. Receipts will be emailed. We like blue.');
    expect(r.nodes.map((n) => n.description)).toEqual(['Customers can pay by card.', 'Receipts will be emailed.']);
    expect(r.warnings).toHaveLength(1);
  });
});
