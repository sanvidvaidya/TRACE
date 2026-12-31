import { describe, it, expect } from 'vitest';
import { findMarks, originals, whatChanged, wordDiff } from './markup';
import { resolveConflict, detectConflicts, acceptTerm, applyAuditFix, auditRequirement } from './readinessEngine';
import { INITIAL_NODES } from '../data/phoenixData';
import { importSource } from './parsers';
import { VersionSnapshot } from '../types/trace';

const req = (text: string) => importSource(text, 'requirements').nodes[0];
const words = (text: string) => { const r = req(text); return findMarks(r, r.description).map((m) => r.description.slice(m.start, m.end)); };

describe('findMarks', () => {
  it('marks the exact words, every time they appear', () => {
    expect(words('- The search must be fast and the export must be fast')).toEqual(['fast', 'fast']);
    expect(words('- The app must alert every user')).toEqual(['user']);
  });
  it('agrees with the score: a wording rule fires only where something is marked', () => {
    for (const text of ['- Orders must load quickly', '- Orders must load quickly, within 2 seconds', '- The system must be easy, robust and scalable', '- Refunds over $500 must be approved']) {
      const r = req(text);
      const rules = new Set(auditRequirement(r).issues.flatMap((i) => i.patternId ?? []));
      expect(new Set(findMarks(r, `${r.title} ${r.description}`).map((m) => m.patternId))).toEqual(rules);
    }
  });
  it('leaves wording a person has accepted alone', () => {
    const r = req('- Orders must load quickly');
    const id = findMarks(r, r.description)[0].patternId;
    expect(findMarks(acceptTerm(r, id), r.description)).toEqual([]);
  });
});

describe('wordDiff', () => {
  it('shows a fix as a cut and an addition, and rebuilds both versions', () => {
    const before = INITIAL_NODES.find((n) => n.id === 'REQ-002')!;
    const issue = auditRequirement(before).issues.find((i) => i.patternId === 'latency')!;
    const after = applyAuditFix(before, issue, issue.fixes[2]);
    const d = wordDiff(before.description, after.description);
    expect(d.filter((c) => c.kind !== 'added').map((c) => c.text).join('')).toBe(before.description);
    expect(d.filter((c) => c.kind !== 'cut').map((c) => c.text).join('')).toBe(after.description);
    expect(d.some((c) => c.kind === 'cut' && c.text.includes('real-time'))).toBe(true);
  });
  it('groups neighbouring edits instead of alternating word by word', () => {
    expect(wordDiff('send it in real time now please ok', 'send it every 24 hours now please ok').map((c) => c.kind)).toEqual(['same', 'cut', 'added', 'same']);
  });
  it('copes with empty and identical text', () => {
    expect(wordDiff('', '')).toEqual([]);
    expect(wordDiff('a b', 'a b')).toEqual([{ text: 'a b', kind: 'same' }]);
  });
});

describe('originals', () => {
  const snap = (title: string, description: string, projectTitle = 'P'): VersionSnapshot =>
    ({ id: title, title, projectTitle, timestamp: '', nodesCount: 1, score: 0, edges: [], nodes: [{ ...INITIAL_NODES.find((n) => n.id === 'REQ-001')!, description }] });
  it('goes back to when this plan was loaded, not to the project before it', () => {
    const history = [snap('REQ-001: rewritten', 'c'), snap('Imported "P"', 'b'), snap('Loaded Project Phoenix sample', 'a', 'Other')];
    expect(originals(history, 'P').get('REQ-001')!.description).toBe('b');
  });
  it('starts again after a reset, but not after adding a file to the plan', () => {
    expect(originals([snap('x', 'c'), snap('Reset to the Project Phoenix sample', 'b'), snap('y', 'a')], 'P').get('REQ-001')!.description).toBe('b');
    expect(originals([snap('Imported "Q" into the current project', 'c'), snap('Imported "P"', 'a')], 'P').get('REQ-001')!.description).toBe('a');
  });
});

describe('whatChanged', () => {
  const start: VersionSnapshot = { id: '0', title: 'Loaded Project Phoenix sample', projectTitle: 'P', timestamp: '', nodesCount: 1, score: 81.7, nodes: INITIAL_NODES, edges: [] };
  it('says nothing when nothing happened', () => expect(whatChanged([start], 'P', INITIAL_NODES, 81.7)).toEqual([]));
  it('counts only what a person really did', () => {
    const reqs = INITIAL_NODES.filter((n) => n.node_type === 'REQUIREMENT');
    const r = resolveConflict(reqs, detectConflicts(reqs)[0], 0) as any;
    const fixed = r.updates || r;
    const nodes = INITIAL_NODES.map((n) => (fixed[n.id] as typeof n) || n);
    const said = whatChanged([start], 'P', nodes, 88.3);
    expect(said).toContain('1 contradiction settled');
    expect(said).toContain('Score from 81.7 to 88.3');
    expect(said.join()).not.toMatch(/test|added/);
  });
});
