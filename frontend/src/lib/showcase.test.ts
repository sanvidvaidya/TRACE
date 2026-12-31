import { describe, it, expect } from 'vitest';
import { INITIAL_NODES } from '../data/phoenixData';
import { outage, road } from './showcase';

describe('the scroll scenes', () => {
  it('spreads the outage one real step at a time, ending at a business outcome', () => {
    const o = outage();
    expect(o.steps[0]).toEqual(new Map([['COMP-001', true]]));
    for (let i = 1; i < o.steps.length; i++) expect(o.steps[i].size).toBeGreaterThan(o.steps[i - 1].size);
    const last = [...o.steps[o.steps.length - 1].keys()];
    expect(last).toHaveLength(o.reached + 1);
    expect(last.some((id) => INITIAL_NODES.find((n) => n.id === id)!.node_type === 'BUSINESS_OUTCOME')).toBe(true);
    expect(o.after).toBeLessThan(o.before);
  });
  it('takes the sample from blocked to ready with the scores the README gives', () => {
    expect(road().map((r) => [r.total_score, r.is_ready])).toEqual([[81.7, false], [88.3, false], [95, true]]);
    // The scene's own words: a contradiction, and only 1 of 3 tested.
    expect(road()[0].blocker_details.map((b) => b.id).sort()).toEqual(['conflicts', 'tests']);
    expect(road()[0].blocker_details.find((b) => b.id === 'tests')!.message).toContain('1 of 3');
    expect(road()[1].blocker_details.map((b) => b.id)).toEqual(['tests']);
  });
});
