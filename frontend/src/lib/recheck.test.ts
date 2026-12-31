import { describe, it, expect } from 'vitest';
import { INITIAL_EDGES, INITIAL_NODES } from '../data/phoenixData';
import { replaceRequirements } from './readinessEngine';
import { readProject, writeProject } from './project';
import { toPng } from './picture';

describe('problems found when the redesign was reviewed', () => {
  it('keeps the words of a test a person wrote when its requirement is reworded', () => {
    const req = INITIAL_NODES.find((n) => n.id === 'REQ-001')!;
    const test = INITIAL_NODES.find((n) => n.id === 'TEST-001')!;
    const out = replaceRequirements(INITIAL_NODES, INITIAL_EDGES, { 'REQ-001': { ...req, description: `${req.description} It is shown to the account owner.` } });
    expect(out.nodes.find((n) => n.id === 'TEST-001')).toEqual({ ...test, test_status: 'PENDING' });
    expect(out.reset).toEqual(['TEST-001']);
  });
  it('marks where the change log skips edits, so no edit is credited with the ones that were dropped', () => {
    const entry = (i: number) => ({ id: `v${i}`, title: `Edit ${i}`, timestamp: '10:00', nodesCount: 1, score: 50 + i, nodes: INITIAL_NODES, edges: INITIAL_EDGES, projectTitle: 'P' });
    const save = (n: number) => readProject(writeProject({ title: 'P', nodes: INITIAL_NODES, edges: INITIAL_EDGES, history: Array.from({ length: n }, (_, i) => entry(n - 1 - i)) })).history;
    expect(save(21).filter((h) => h.gap).map((h) => h.id)).toEqual(['v0']);
    expect(save(5).some((h) => h.gap)).toBe(false);
  });
  it('says so when a picture is too big for the browser, instead of saving an empty file', () => {
    expect(() => toPng({ toDataURL: () => 'data:,' } as unknown as HTMLCanvasElement)).toThrow();
  });
});
