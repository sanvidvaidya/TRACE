import { describe, it, expect } from 'vitest';
import { remember } from './remember';
import { asDecision } from './clashes';
import { toImport } from './meeting';

const d = (id: number, who: string, to: string, what: string, quote: string) => asDecision({ id, line: id, from: who, to, what, quote, day: null, when: '', source: 'Leadership call', at: null, unclear: '' });
const { nodes } = toImport([d(1, 'Anita', 'Priya', 'Launch to ten customers', 'we launch to ten customers on Thursday'), d(2, 'Ravi', 'Sam', 'Search', 'can we make search smarter')], 'x');
describe('finding a decision again', () => {
  it('ignores the question words and finds it by the words that matter', () => expect(remember(nodes, 'Why did we choose ten customers?').map((n) => n.id)).toEqual(['REQ-001']));
  it('finds it by who said it, and by part of a word', () => {
    expect(remember(nodes, 'what did ravi say').map((n) => n.id)).toEqual(['REQ-002']);
    expect(remember(nodes, 'customer').map((n) => n.id)).toEqual(['REQ-001']);
  });
  it('puts the better match first', () => expect(remember(nodes, 'launch search smarter').map((n) => n.id)).toEqual(['REQ-002', 'REQ-001']));
  it('finds nothing for nothing', () => { for (const q of ['', '???', 'why did we', 'giraffe']) expect(remember(nodes, q)).toEqual([]); });
  it('remembers which conversation it came from', () => expect(nodes[0].source_reference).toBe('Leadership call, Anita'));
});
