import { describe, it, expect } from 'vitest';
import { INITIAL_NODES, INITIAL_EDGES } from '../data/phoenixData';
import { TraceNode, VersionSnapshot } from '../types/trace';
import { acceptTerm, auditRequirement, detectConflicts, draftTestFor, evaluateReadiness, nextFixes, replaceRequirements } from './readinessEngine';
import { importSource, mergeImport } from './parsers';
import { findMarks, nextRequirementId, originals, whatChanged } from './markup';
import { readProject, writeProject } from './project';
import { SAMPLES } from './samples';
import worker, { Env } from '../worker/index';

const reqs = (text: string) => importSource(text, 'requirements').nodes.filter((n) => n.node_type === 'REQUIREMENT');
const texts = (text: string) => reqs(text).map((r) => r.description);
const snap = (title: string, nodes: TraceNode[], score = 0): VersionSnapshot =>
  ({ id: title, title, projectTitle: 'P', timestamp: '', nodesCount: nodes.length, score, nodes, edges: [] });

describe('a pasted plan keeps its own numbers', () => {
  it.each([
    '99.9% uptime must be kept every month',
    '1.5 seconds is the most the page must take to load',
    '10.000 orders must be handled each day',
    '-5 degrees must be the lowest reading shown',
  ])('leaves "%s" alone', (line) => expect(texts(line)).toEqual([line]));

  it.each(['1. ', '2) ', '1.', '1.1 ', '2.3.1 ', '1.1. ', '- ', '* ', '- [ ] ', '- [x] ', '1. [ ] '])('removes the list mark "%s"', (mark) =>
    expect(texts(`${mark}The app must show a receipt`)).toEqual(['The app must show a receipt']));

  it('reads ticked-off acceptance criteria', () =>
    expect(reqs('The app must show a receipt\nAcceptance criteria:\n- [ ] A receipt shows within 3 seconds')[0].acceptance_criteria).toEqual(['A receipt shows within 3 seconds']));

  it('keeps the requirement numbers the plan already uses', () =>
    expect(reqs('- The app must log in\n- REQ-2: The app must send receipts\n- REQ-1: The app must send invoices\n- REQ-1: The app must send refunds').map((r) => [r.id, r.description])).toEqual([
      ['REQ-003', 'The app must log in'], ['REQ-002', 'The app must send receipts'], ['REQ-001', 'The app must send invoices'], ['REQ-004', 'The app must send refunds'],
    ]));

  it('does not leave half a number behind', () => expect(texts('REQ-1.2: The app must send receipts')).toEqual(['The app must send receipts']));
});

describe('time limits on different things', () => {
  it.each([
    ['The orders page must load within 2 seconds', 'The profile page must load within 3 seconds'],
    ['The API must respond within 2 seconds', 'The app must respond within 3 seconds'],
  ])('"%s" does not contradict "%s"', (a, b) => expect(detectConflicts(reqs(`- ${a}\n- ${b}`))).toEqual([]));
  it('still catches two limits on one thing', () =>
    expect(detectConflicts(reqs('- The orders page must load within 2 seconds\n- The orders page must load within 3 seconds'))).toHaveLength(1));
});

describe('an imported file does not pass checks nobody made', () => {
  const FILES = [...SAMPLES.filter((s) => s.id !== 'requirements').map((s) => s.text),
    'apiVersion: v1\nkind: Secret\nmetadata: { name: keys }', 'resource "aws_db_instance" "main" {}'];
  it.each(FILES)('%#: nothing is confirmed, owned or classified', (text) => {
    const { nodes } = importSource(text);
    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes.filter((n) => n.is_confirmed || n.owner || n.contains_pii != null)).toEqual([]);
  });
});

describe('a test follows the words it was drafted from', () => {
  const base = { ...reqs('- The app must show a receipt within 5 seconds')[0], owner: 'PM', acceptance_criteria: ['Given a purchase, when it completes, then a receipt shows within 5 seconds.'] };
  const { test, edge } = draftTestFor(base, new Set())!;
  const passed = { ...test, test_status: 'PASSED' as const };
  const rewrite = (change: Partial<TraceNode>) => replaceRequirements([base, passed], [edge], { [base.id]: { ...base, ...change } });

  it('is drafted again when its criterion changes', () => {
    const t = rewrite({ title: 'Email an invoice', acceptance_criteria: ['Given a purchase, when it completes, then an invoice is emailed within 60 seconds.'] }).nodes[1];
    expect(t).toMatchObject({ id: test.id, title: 'Verify: Email an invoice', then: 'an invoice is emailed within 60 seconds', test_status: 'PENDING' });
  });
  it('keeps its steps when only the description changes', () =>
    expect(rewrite({ description: 'The app must show a clear receipt within 5 seconds' }).nodes[1]).toMatchObject({ then: test.then, test_status: 'PENDING' }));
  it('is removed when there is nothing left to test', () => {
    const next = rewrite({ acceptance_criteria: [] });
    expect(next.nodes.map((n) => n.id)).toEqual([base.id]);
    expect(next.edges).toEqual([]);
    expect(next.removed).toEqual([test.id]);
  });
  it('is left alone when only the owner changes', () => expect(rewrite({ owner: 'Ops' }).nodes[1]).toEqual(passed));
});

describe('titles TRACE shortened itself', () => {
  it('does not flag a word that only the cut created', () => {
    const [r] = reqs('- The system must delete old saved files for each user account');
    expect(auditRequirement(r).issues.map((i) => i.match).filter(Boolean)).toEqual([]);
  });
  it('quotes a blank as it was written, and highlights it', () => {
    const [r] = reqs('- The system must email the weekly report to [finance lead name] on Monday');
    expect(auditRequirement(r).issues.map((i) => i.match).filter(Boolean)).toEqual(['[finance lead name]']);
    expect(findMarks(r, r.description)).toHaveLength(1);
  });
});

describe('a simulated outage', () => {
  const down = new Set([INITIAL_NODES.find((n) => n.title === 'Risk Scoring Service')!.id]);
  const calm = evaluateReadiness(INITIAL_NODES, undefined, INITIAL_EDGES);
  const out = evaluateReadiness(INITIAL_NODES, down, INITIAL_EDGES);
  it('adds one thing to do, and does not ask for finished work again', () => {
    const ids = (r: typeof calm) => nextFixes(INITIAL_NODES, r).map((f) => f.id);
    expect(ids(out).filter((id) => !ids(calm).includes(id))).toEqual(['outage']);
    expect(ids(calm).filter((id) => !ids(out).includes(id))).toEqual([]);
  });
  it('does not change how many requirements have a passed test', () => {
    const tests = (r: typeof calm) => r.blocker_details.find((b) => b.id === 'tests')!.message;
    expect(tests(out)).toBe(tests(calm));
  });
});

describe('the original plan is kept', () => {
  const at = (i: number) => [{ ...reqs('- The app must show a receipt')[0], description: `version ${i}` }];
  const history = [...Array.from({ length: 20 }, (_, i) => snap(`edit ${20 - i}`, at(20 - i), 20 - i)), snap('Imported "P"', at(0), 0)];
  it('through many edits, a save and a reload', () => {
    const p = readProject(writeProject({ title: 'P', nodes: at(20), edges: [], history }));
    expect(p.history).toHaveLength(15);
    expect(originals(p.history, 'P').get('REQ-001')!.description).toBe('version 0');
    expect(whatChanged(p.history, 'P', p.nodes, 20)).toContain('Score from 0.0 to 20.0');
  });
  it('and its numbers are not given to a new requirement', () => {
    const [a, b] = reqs('- The app must show a receipt\n- The app must send an invoice');
    const log = [snap('Removed REQ-001', [b]), snap('Imported "P"', [a, b])];
    expect(nextRequirementId([b], log, 'P')).toBe('REQ-003');
    const merged = mergeImport({ nodes: [b], edges: [] }, importSource('- The app must list prices', 'requirements'), 'merge', originals(log, 'P').keys());
    expect(merged.nodes.map((n) => n.id)).toEqual(['REQ-002', 'REQ-003']);
  });
});

describe('a word accepted by a person', () => {
  const r = { ...reqs('- The checkout must be fast')[0], owner: 'PM', acceptance_criteria: ['Given a full cart, when checkout opens, then it shows within 2 seconds.'] };
  const flagged = auditRequirement(r).issues.find((i) => i.patternId)!;
  const reason = (n: TraceNode) => evaluateReadiness([n]).dimensions['Requirement Precision'].checks[0];
  it('passes, but is not reported as TRACE finding it specific', () => {
    const c = reason(acceptTerm(r, flagged.patternId!));
    expect(c.passed).toBe(true);
    expect(c.reason).toBe('Owned and testable. "fast" was accepted as clear by a person');
  });
  it('is forgotten once the word is gone', () =>
    expect(reason({ ...acceptTerm(r, flagged.patternId!), title: 'Checkout', description: 'The checkout must open within 2 seconds' }).reason).toBe('Specific, owned and testable'));
});

describe('AI review limit', () => {
  const keyFor = async (ip: string) => {
    let key = '';
    const env: Env = { AI: { run: async () => ({}) }, REVIEW_LIMIT: { limit: async (o) => { key = o.key; return { success: false }; } } };
    await worker.fetch(new Request('https://x.test/api/review', {
      method: 'POST', headers: { origin: 'https://x.test', 'cf-connecting-ip': ip }, body: JSON.stringify({ items: [{ id: 'REQ-001', title: 'a', description: 'The app must work' }] }),
    }), env);
    return key;
  };
  it('counts one IPv6 network as one visitor', async () => {
    expect(await keyFor('2001:db8:1:2:aaaa::1')).toBe(await keyFor('2001:db8:1:2:bbbb:1:2:3'));
    expect(await keyFor('2001:db8::1')).toBe(await keyFor('2001:db8:0:0:9::1'));
    expect(await keyFor('2001:db8:1:2::1')).not.toBe(await keyFor('2001:db8:1:3::1'));
  });
  it('keeps IPv4 visitors apart', async () => expect(await keyFor('192.0.2.1')).toBe('192.0.2.1'));
});
