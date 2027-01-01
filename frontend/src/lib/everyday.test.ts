import { describe, expect, it } from 'vitest';
import { INITIAL_EDGES, INITIAL_NODES } from '../data/phoenixData';
import { CHECK, KIND, linkWords } from './everyday';
import { auditRequirement, detectConflicts, DIMENSION_SPECS, evaluateReadiness, PROPAGATION } from './readinessEngine';
import { layout } from './mapLayout';

describe('everyday words', () => {
  it('explain every check, every kind of item and every link', () => {
    expect(Object.keys(CHECK).sort()).toEqual(DIMENSION_SPECS.map((d) => d.key).sort());
    for (const n of INITIAL_NODES) expect(KIND[n.node_type].means).toBeTruthy();
    for (const r of Object.keys(PROPAGATION)) expect(linkWords(r)).not.toBe(r.toLowerCase().replace(/_/g, ' '));
  });
  it('keep the sample what it was: one vague requirement, one contradiction, the same score', () => {
    const reqs = INITIAL_NODES.filter((n) => n.node_type === 'REQUIREMENT');
    expect(reqs.filter((r) => auditRequirement(r).isAmbiguous).map((r) => r.id)).toEqual(['REQ-002']);
    expect(detectConflicts(reqs).map((c) => c.id)).toEqual(['CONF-REQ-002-REQ-003']);
    expect(evaluateReadiness(INITIAL_NODES, new Set(), INITIAL_EDGES).total_score).toBe(81.7);
  });
  it('name requirements by title in what blocks a launch, not by number', () => {
    const said = evaluateReadiness(INITIAL_NODES, new Set(['COMP-001']), INITIAL_EDGES).blockers.join(' ');
    expect(said).toContain('"A manager approves every contact"');
    expect(said).toContain('"Check every customer daily"');
    expect(said).not.toMatch(/REQ-\d/);
  });
});

it('names three contradictions and counts the rest', () => {
  const req = (id: string, description: string) => ({ ...INITIAL_NODES.find((n) => n.id === id)!, description });
  const many = [INITIAL_NODES.find((n) => n.id === 'REQ-003')!, ...Array.from({ length: 5 }, (_, i) => ({ ...req('REQ-002', INITIAL_NODES.find((n) => n.id === 'REQ-002')!.description), id: `REQ-9${i}` }))];
  const said = evaluateReadiness(many, new Set(), []).blocker_details.find((b) => b.id === 'conflicts')!.message;
  expect(said.match(/contradict each other/g)).toHaveLength(3);
  expect(said).toContain('And 2 more.');
});

describe('the lines on the map', () => {
  const none = new Map<string, boolean>();
  it('never meet at the same point of a box', () => {
    const ends = layout(INITIAL_NODES, INITIAL_EDGES, none).lines.flatMap((l) => l.ends.map((p) => p.join()));
    expect(new Set(ends).size).toBe(ends.length);
  });
  it('point the way the trouble travels, and only there', () => {
    const hit = new Map([['COMP-001', true], ['REQ-001', false], ['STEP-001', false], ['GOAL-001', false], ['BO-001', false], ['REQ-002', false], ['REQ-003', false]]);
    const { lines } = layout(INITIAL_NODES, INITIAL_EDGES, hit);
    const hot = lines.filter((l) => l.hot).map((l) => `${l.from}>${l.to}`).sort();
    expect(hot).toEqual(['COMP-001>REQ-001', 'COMP-001>STEP-001', 'GOAL-001>BO-001', 'REQ-001>GOAL-001']);
  });
  it('do not cross between the first columns of the sample', () => {
    const { pos } = layout(INITIAL_NODES, INITIAL_EDGES, none);
    const y = (id: string) => pos.get(id)!.y;
    expect(y('REQ-003') < y('REQ-002')).toBe(y('DEC-001') < y('Q-001'));
  });
  it('survive a link to an item that is not there', () => {
    expect(layout(INITIAL_NODES.slice(0, 1), INITIAL_EDGES, none).lines).toEqual([]);
  });
});
