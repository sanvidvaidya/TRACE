import { describe, it, expect } from 'vitest';
import { INITIAL_NODES, INITIAL_EDGES } from '../data/phoenixData';
import { evaluateReadiness, scoreRows } from './readinessEngine';
import { importSource } from './parsers';
import { pictureContent, wrapMarked, MAX_ROWS } from './picture';

const ready = evaluateReadiness(INITIAL_NODES, undefined, INITIAL_EDGES);

describe('scoreRows', () => {
  it('splits the whole 100 points into earned and missing', () => {
    const rows = scoreRows(ready);
    const sum = (k: 'points' | 'missing') => rows.reduce((a, r) => a + r[k], 0);
    expect(sum('points') + sum('missing')).toBeCloseTo(100);
    expect(sum('points')).toBeCloseTo(ready.total_score, 1);
    expect(rows.find((r) => r.name === 'Requirement Precision')!.missing).toBeCloseTo(20 / 3);
  });
  it('gives a check with nothing to check no points either way', () => {
    const { nodes } = importSource('- The app must show a receipt', 'requirements');
    for (const r of scoreRows(evaluateReadiness(nodes)).filter((x) => !x.d.assessed)) expect([r.points, r.missing]).toEqual([0, 0]);
  });
});

describe('pictureContent', () => {
  it('shows the real score, verdict and notes of the sample', () => {
    const c = pictureContent(INITIAL_NODES, ready, 'Phoenix');
    expect(c).toMatchObject({ title: 'Phoenix', status: 'Not ready to launch', score: '81.7', hidden: '' });
    expect(c.rows.map((r) => r.id)).toEqual(['REQ-001', 'REQ-002', 'REQ-003']);
    expect(c.rows[1].notes[0]).toBe('Contradicts REQ-003');
    expect(c.rows[1].notes[1]).toMatch(/^"real-time": speed/i);
    expect(c.ties).toEqual([['REQ-002', 'REQ-003']]);
  });
  it('puts requirements with notes first when they do not all fit, and says what is left out', () => {
    const clear = { owner: 'PM', acceptance_criteria: ['Given a purchase, when it completes, then a receipt shows within 5 seconds.'] };
    const nodes = importSource(Array.from({ length: MAX_ROWS + 3 }, (_, i) => `- The app must show report ${i} to managers`).join('\n'), 'requirements').nodes
      .map((n, i) => (i < 4 ? { ...n, ...clear } : n));
    const c = pictureContent(nodes, evaluateReadiness(nodes), 'P');
    expect(c.rows).toHaveLength(MAX_ROWS);
    expect(c.rows.filter((r) => r.notes.length)).toHaveLength(MAX_ROWS - 1);
    expect(c.rows[0].id).toBe('REQ-001');
    expect(c.hidden).toBe('3 more requirements not shown. None has a note.');
  });
});

describe('wrapMarked', () => {
  const width = (s: string) => s.length; // One unit per letter.
  const plain = (lines: ReturnType<typeof wrapMarked>) => lines.map((l) => l.map((r) => r.text).join('').trimEnd());
  it('breaks between words and keeps the marked word marked', () => {
    const lines = wrapMarked('Alert people in real-time, now', [{ start: 16, end: 25, patternId: 'x' }], 16, width);
    expect(plain(lines)).toEqual(['Alert people in', 'real-time, now']);
    expect(lines.flat().filter((r) => r.marked).map((r) => r.text)).toEqual(['real-time']);
  });
  it('breaks a word that is too long, and cuts text that runs on', () => {
    expect(plain(wrapMarked('abcdefghij', [], 4, width))).toEqual(['abcd', 'efgh', 'ij']);
    expect(plain(wrapMarked('one two three four five six', [], 5, width, 2))).toEqual(['one', 'two…']);
  });
});
