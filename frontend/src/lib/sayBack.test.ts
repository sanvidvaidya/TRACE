import { describe, it, expect } from 'vitest';
import { notMentioned, readSay, sayLink } from './sayBack';

const ask = { text: 'Investor demo, by Tuesday 5 January', from: 'Anita', to: 'Sam' };
describe('say it back links', () => {
  it.each([[ask], [{ ...ask, heard: 'Ich zeige die Demo 👍 "am Dienstag"' }], [{ text: '演示 <b>&', from: 'Zoë', to: '李' }]])('come back the same', (s) => {
    const link = sayLink('https://x.dev/', s);
    expect(link).toMatch(/^https:\/\/x\.dev\/#say=[\w-]+$/);
    expect(readSay(new URL(link).hash)).toEqual(s);
  });
  it.each(['', '#say=', '#say=%%%', '#say=abc', '#other', `#say=${btoa('{"text":1}')}`, `#say=${btoa('null')}`, `#say=${btoa(JSON.stringify({ ...ask, text: ' ' }))}`])('are ignored when broken: %s', (h) => expect(readSay(h)).toBeNull());
  it('are cut to a sensible length', () => expect(readSay(new URL(sayLink('https://x.dev/', { ...ask, text: 'a'.repeat(5000) })).hash)!.text).toHaveLength(600));
});
describe('what was not mentioned', () => {
  it.each([
    ['I will show the demo on Tuesday', []], ['Demo on the 5th', []], ['I will show the demo', ['Tuesday 5 January']], ['Demo at 5 pm', ['Tuesday 5 January']],
  ])('days: %s', (heard, out) => expect(notMentioned(ask.text, heard)).toEqual(out));
  it('counts ten and 10 as the same number', () => {
    expect(notMentioned('Launch to ten customers within 24 hours', 'We launch to 10 people')).toEqual(['24']);
    expect(notMentioned('Launch to 10 customers', 'ten customers')).toEqual([]);
    expect(notMentioned('Launch to ten customers', 'We launch to all customers')).toEqual(['ten']);
  });
});
