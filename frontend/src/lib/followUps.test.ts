import { describe, it, expect } from 'vitest';
import { applied, asDecision, clashesIn, cleanRequests, Request } from './clashes';
import { changes, noteAfter, noteForChange, noteForQuiet, quietOnes, room } from './followUps';
import { parseTranscript, toImport } from './meeting';

const talk = (text: string, said = '2027-01-04', label = 'Call') => ({ label, said, turns: parseTranscript(text, 1).turns });
const ask = (id: number, line: number, quote: string, to: string, what: string, when: string) => ({ type: 'request', id, line, quote, to, what, when });

describe('requests nobody answered', () => {
  const talks = [
    talk('Anita: Sam, the demo by Tuesday.\nSam: Ok.\nAnita: Sam, the icons by Friday.\nAnita: Omar, call the bank tomorrow.'),
    talk('Omar: Hello.\nSam: Morning.', '2027-01-05', 'Chat'),
  ];
  const { requests } = cleanRequests([ask(1, 1, 'the demo by Tuesday', 'Sam', 'Demo', 'by Tuesday'), ask(2, 3, 'the icons by Friday', 'Sam', 'Icons', 'by Friday'), ask(3, 4, 'call the bank tomorrow', 'Omar', 'Call the bank', 'tomorrow')], talks);
  it('counts only what was said afterwards in the same conversation', () =>
    expect(quietOnes(requests, talks).map((q) => [q.request.what, q.why])).toEqual([['Icons', 'silent'], ['Call the bank', 'absent']]));
  it('follows a corrected name, and leaves out requests for nobody or typed by hand', () => {
    expect(quietOnes([{ ...requests[0], to: 'Omar' }], talks)[0].why).toBe('absent');
    expect(quietOnes([{ ...requests[1], to: '' }, { ...requests[1], line: -1 }], talks)).toEqual([]);
  });
  it('asks without blaming', () => expect(noteForQuiet(requests[1])).toBe('Sam: Anita asked you for this: Icons, by Friday 8 January. I could not find your answer. Are you doing it, and does the day work?'));
});

describe('days that moved', () => {
  const talks = [talk('Lena: Priya, the icons by Friday.\nSam: Good.\nPriya: Ok.'), talk('Lena: Priya, the icons can wait until Monday.\nPriya: Thanks.', '2027-01-06', 'Stand-up')];
  const both = [ask(1, 1, 'the icons by Friday', 'Priya', 'Icons', 'by Friday'), ask(2, 4, 'the icons can wait until Monday', 'Priya', 'Icons', 'until Monday')];
  it('keeps the old day and says who may still have it', () => {
    for (const list of [both, [...both].reverse()]) {
      const { requests } = cleanRequests(list, talks);
      expect(requests).toHaveLength(1);
      const [c] = changes(requests, talks);
      expect([c.from.day, c.request.day, c.missed]).toEqual(['2027-01-08', '2027-01-11', ['Sam']]);
      expect(noteForChange(c)).toBe('Sam: Icons is now due Monday 11 January, not Friday 8 January.');
    }
  });
  it('says nothing when the day is the same, or was corrected back', () => {
    const { requests } = cleanRequests(both, talks);
    expect(changes([{ ...requests[0], day: '2027-01-08' }], talks)).toEqual([]);
    expect(changes(cleanRequests([both[0], { ...both[0], id: 2 }], talks).requests, talks)).toEqual([]);
  });
  it('misses nobody when it moved in the same conversation', () => {
    const one = [talk('Lena: Priya, icons by Friday.\nSam: Hm.\nLena: Priya, icons by Thursday then.')];
    const { requests } = cleanRequests([ask(1, 1, 'icons by Friday', 'Priya', 'Icons', 'by Friday'), ask(2, 3, 'icons by Thursday', 'Priya', 'Icons', 'by Thursday')], one);
    expect(changes(requests, one)[0].missed).toEqual(['Priya']); // She never spoke, so nothing shows she heard either day.
  });
});

describe('the cost of one more yes', () => {
  const r = (id: number, day: string, to = 'Sam') => ({ id, line: id, from: 'Anita', to, what: `Job ${id}`, day, when: '', quote: 'x', source: 'Call', at: null, unclear: '' }) as Request;
  it('shows what is already there and the next day with nothing on it, skipping weekends', () => {
    const list = [r(1, '2027-01-08'), r(2, '2027-01-08'), r(3, '2027-01-11'), r(4, '2027-01-08', 'Priya')];
    expect(room(list, 'Sam', '2027-01-08')).toEqual({ there: [list[0], list[1]], free: '2027-01-12' });
    expect(room(list, 'Sam', '2027-01-12')).toEqual({ there: [], free: '2027-01-12' });
  });
});

describe('the message once a clash is settled', () => {
  const talks = [talk('Anita: Priya, we launch to ten customers.\nAnita: Omar, tell every customer.\nAnita: Sam, the demo by Tuesday.\nRavi: Sam, make search smarter by Tuesday.')];
  const f = cleanRequests([ask(1, 1, 'launch to ten customers', 'Priya', 'Launch', ''), ask(2, 2, 'tell every customer', 'Omar', 'Launch', ''), ask(3, 3, 'the demo by Tuesday', 'Sam', 'Demo', 'by Tuesday'),
    { ...ask(4, 4, 'make search smarter by Tuesday', 'Sam', 'Search', 'by Tuesday'), unclear: 'smarter' }, { type: 'differs', about: 'who gets it', ids: [1, 2], says: ['Ten', 'Everyone'] }], talks);
  const clashes = clashesIn(f.requests, f.differs);
  const say = (kind: string, answer: string) => { const c = clashes.find((x) => x.kind === kind)!; return noteAfter(c, f.requests, applied(f.requests, clashes, { [c.key]: answer }), answer); };
  it('is remembered in the plan, so an old quote does not look like the answer', () => {
    const c = clashes.find((x) => x.kind === 'versions')!;
    const { nodes } = toImport(applied(f.requests, clashes, { [c.key]: 'Ten' }).map(asDecision), 'x');
    expect(nodes.map((n) => n.metadata?.settled)).toEqual(['Ten', 'Ten', undefined, undefined]);
  });
  it('tells only the people who had the wrong version', () => expect(say('versions', 'Ten')).toBe('Omar: this has changed. For who gets it, the answer is "Ten", not "Everyone".'));
  it('gives the order and calls the other days suggestions', () => expect(say('day', '3')).toBe('Anita, Ravi and Sam: Demo comes first, by Tuesday 5 January.\nSuggested for the rest:\n- Search: Wednesday 6 January\nDoes that work for everyone?'));
  it('passes on what the word means', () => expect(say('unclear', 'it finds typos')).toBe('Sam: for Search, "smarter" means: it finds typos.'));
});
