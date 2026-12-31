import { describe, it, expect } from 'vitest';
import { follow, step } from './follow';
import { CHAINS } from './sampleChains';

const says = (a: string, b: string) => step(a, b).changed.flatMap((c) => c.why);
describe('one retelling', () => {
  it.each([
    ['Take 5 mg twice a day.', 'Take 5 mg twice a day.'],
    ['Do not eat for 6 hours before the operation.', "Don't eat for six hours before the operation."],
    ['The demo must work by Tuesday 5 January at 3 pm.', 'The demo must work by Tue 5 January at 15:00.'],
    ['The drug may help some patients sleep.', 'The drug could help some patients sleep.'],
    ['Pay at least $50 within 30 days.', 'Pay a minimum of $50 within 30 days.'],
    ['Take it twice a day.', 'Take it twice daily.'], ['Take it once a day.', 'Take it every day.'], ['Read the daily report.', 'Read the report.'], ['Wait 5 days or more.', 'Wait at least 5 days.'],
    ['Come back if the pain gets worse.', 'Come back when the pain gets worse.'],
  ])('is the same: %s / %s', (a, b) => expect(step(a, b)).toEqual({ changed: [], gone: [], added: [] }));
  it.each([
    ['Take 5 mg twice a day.', 'Take 50 mg twice a day.', /5.*50/],
    ['Take 5 mg twice a day.', 'Take 5 ml twice a day.', /5 mg.*5 ml/],
    ['Take the tablets for 3 weeks.', 'Take the tablets for 3 days.', /3 weeks.*3 days/],
    ['Take 5 mg twice a day.', 'Take 5 mg daily.', /"twice" became "daily"/], ['Come in 2 weeks, or sooner if it bleeds.', 'Come in 2 weeks if it bleeds.', /or sooner/],
    ['Take one tablet twice a day.', 'Take one tablet three times a day.', /twice/],
    ['Do not stop the blood thinner.', 'Stop the blood thinner.', /"not"/],
    ['Stop the blood thinner.', 'Do not stop the blood thinner.', /"not"/],
    ['The drug may help patients sleep.', 'The drug helps patients sleep.', /may/],
    ['Launch to ten customers on Monday.', 'Launch to all customers on Monday.', /ten/],
    ['Launch to customers on Monday.', 'Launch to customers on Friday.', /Monday.*Friday/],
    ['Keep at least 10 beds free.', 'Keep 10 beds free.', /at least/],
    ['Eat only soft food tonight.', 'Eat soft food tonight.', /only/],
    ['Call us if the wound bleeds.', 'Call us, the wound bleeds.', /if/],
  ])('has changed: %s / %s', (a, b, why) => expect(says(a, b).join(' ')).toMatch(why));
  it('finds a sentence that disappeared, and one nobody said', () => {
    const s = step('Take the tablet with water. Bring your insurance card.', 'Take the tablet with water. Parking is free on Sundays.');
    expect(s.gone).toEqual(['Bring your insurance card.']);
    expect(s.added).toEqual(['Parking is free on Sundays.']);
    expect(s.changed).toEqual([]);
  });
  it('sees numbers that swapped places', () => expect(says('Take 5 mg in the morning. Take 10 mg at night.', 'Take 10 mg in the morning. Take 5 mg at night.')).toHaveLength(2));
  it('lets one sentence become two', () => expect(step('Take 5 mg in the morning and 10 mg at night.', 'Take 5 mg in the morning. Take 10 mg at night.')).toEqual({ changed: [], gone: [], added: [] }));
});
describe('a whole chain', () => {
  it('compares each step with the one before it, and the last with the first', () => {
    const f = follow([{ who: 'A', text: 'Pay 10 on Monday.' }, { who: 'B', text: 'Pay 10 on Monday.' }, { who: 'C', text: 'Pay 100 on Monday.' }]);
    expect(f.steps.map((s) => s.changed.length)).toEqual([0, 1]);
    expect(f.whole.changed).toHaveLength(1);
    expect(f.first).toBe(1);
  });
  it('skips empty steps', () => expect(follow([{ who: 'A', text: 'Hi there.' }, { who: 'B', text: ' ' }, { who: 'C', text: 'Hi there.' }]).steps).toHaveLength(1));
  it.each(Object.entries(CHAINS))('has a made-up example that goes wrong: %s', (_, c) => { const f = follow(c.steps); expect(f.first).toBeGreaterThanOrEqual(0); expect(f.whole.changed.length).toBeGreaterThan(0); });
});
