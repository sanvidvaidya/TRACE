import { describe, it, expect } from 'vitest';
import { applied, asDecision, cleanRequests, clashesIn, dayFor, joinTalks, noteForClash, oneName, Request, week } from './clashes';
import { parseTranscript, requirementFor, toImport } from './meeting';
import { SAMPLE_TALKS, SAMPLE_REQUESTS } from './sampleClashes';

const MON = '2027-01-04';
const TUE = '2027-01-05';
describe('the day somebody meant', () => {
  it.each([
    ['by Tuesday', '2027-01-05'], ['Monday', '2027-01-11'], ['next Tuesday', '2027-01-12'], ['next Friday', '2027-01-15'], ['today', MON], ['EOD', MON], ['tomorrow morning', '2027-01-05'],
    ['the end of the week', '2027-01-08'], ['this week', '2027-01-08'], ['3 March', '2027-03-03'], ['the tenth of March', '2027-03-10'], ['March 3rd', '2027-03-03'],
    ['1 January', '2028-01-01'], ['the 10th', '2027-01-10'], ['the 2nd', '2027-02-02'], ['in two days', '2027-01-06'], ['end of the month', '2027-01-31'], ['Tuesday the 12th', '2027-01-12'],
    ['soon', null], ['', null], ['next week', null], ['31 February', null], ['two people', null], ['we may see', null], ['the second version', null], ['Tuesday or Thursday', null],
  ])('%s', (words, day) => expect(dayFor(words, MON)).toBe(day));
  it('is the same Friday when said on a Friday', () => expect(dayFor('end of the week', '2027-01-08')).toBe('2027-01-08'));
  it('goes to the next month and year', () => expect(dayFor('tomorrow', '2027-12-31')).toBe('2028-01-01'));
});

const talk = (text: string, said = MON, label = 'Call') => ({ label, said, turns: parseTranscript(text, 1).turns });
const TALKS = [
  talk('Anita (CEO): Sam, I need the demo working by Tuesday.\nSam: Ok.\nAnita (CEO): Priya, we launch to ten customers on Thursday.'),
  talk('Ravi: Sam, can we make search smarter by Tuesday?', MON, 'Chat'),
];
const lines = joinTalks(TALKS);
const demo = { type: 'request', id: 1, line: 1, quote: 'I need the demo working by Tuesday', to: 'Sam', what: 'Demo', when: 'by Tuesday', unclear: '' };
const search = { type: 'request', id: 2, line: 4, quote: 'can we make search smarter by Tuesday', to: 'Sam', what: 'Search', when: 'by Tuesday', unclear: 'smarter' };

describe('checking what the AI found', () => {
  it('takes the asker and the date from the transcript, not from the AI', () => {
    const { requests, dropped } = cleanRequests([{ ...demo, from: 'Ravi' }, search], TALKS);
    expect(requests.map((r) => [r.from, r.to, r.day, r.source, r.unclear])).toEqual([['Anita', 'Sam', '2027-01-05', 'Call', ''], ['Ravi', 'Sam', '2027-01-05', 'Chat', 'smarter']]);
    expect(dropped).toBe(0);
    expect(lines).toHaveLength(4);
  });
  it('drops a quote nobody said, and a request somebody made to themselves', () =>
    expect(cleanRequests([{ ...demo, quote: 'I need the invoice paid' }, { ...demo, to: 'Anita' }], TALKS)).toMatchObject({ requests: [], dropped: 2 }));
  it('does not invent a person, a day or an unclear word', () =>
    expect(cleanRequests([{ ...demo, to: 'Bob', when: 'by Friday', unclear: 'better' }], TALKS).requests[0]).toMatchObject({ to: 'Sam', day: null, unclear: '' }) /* Sam, because the line opens with that name */);
  it('counts the same request once when it is repeated', () =>
    expect(cleanRequests([demo, { ...demo, id: 3 }], TALKS).requests).toHaveLength(1));
  it('uses the last day somebody gave for their own request, whatever order the talks are in', () => {
    const early = talk('Anita: Sam, the demo by Tuesday.\nSam: Tight.\nAnita: Ok, the demo by Thursday then.');
    const e = (id: number, line: number, day: string) => ({ ...demo, id, line, quote: `the demo by ${day}`, when: `by ${day}` });
    const moved = cleanRequests([e(1, 1, 'Tuesday'), e(2, 3, 'Thursday'), { type: 'request', id: 3, line: 3, quote: 'the demo by Thursday', to: 'Sam', what: 'demo', when: '' }], [early]).requests;
    expect(moved.map((r) => [r.id, r.day])).toEqual([[1, '2027-01-07']]);
    const later = talk('Anita: Sam, the demo by Friday.\nSam: Ok.', TUE);
    expect(cleanRequests([e(1, 1, 'Friday'), e(2, 3, 'Tuesday')], [later, early]).requests.map((r) => r.day)).toEqual(['2027-01-08']);
  });
  it('takes the name a line opens with when the AI gives none', () => {
    const talks = [talk('Pia: Hi Finn, the letter goes out Tuesday.\nFinn: Ok.\nPia: Finn was right, the van needs cleaning.')];
    const r = (line: number, quote: string) => ({ type: 'request', id: line, line, quote, to: '', what: quote, when: '' });
    expect(cleanRequests([r(1, 'the letter goes out Tuesday'), r(3, 'the van needs cleaning')], talks).requests.map((x) => x.to)).toEqual(['Finn', '']);
  });
  it('survives junk', () => {
    for (const junk of [null, 'x', [null, 5, {}], [{ type: 'request' }], [{ type: 'differs', ids: 'x' }]]) expect(cleanRequests(junk, TALKS).requests).toEqual([]);
  });
});

const R = (id: number, from: string, to: string, what: string, day: string | null, more: Partial<Request> = {}): Request =>
  ({ id, line: id, from, to, what, day, when: '', quote: what, source: 'Call', at: null, unclear: '', ...more });
const three = [R(1, 'Anita', 'Sam', 'Demo', TUE), R(2, 'Ravi', 'Sam', 'Search', TUE), R(3, 'Lena', 'Sam', 'Sign-up page', TUE)];

describe('finding clashes', () => {
  it('finds different people wanting different things from one person on one day', () =>
    expect(clashesIn(three, [])).toMatchObject([{ kind: 'day', ids: [1, 2, 3] }]));
  it.each([
    ['one asker', [three[0], R(2, 'Anita', 'Sam', 'Search', TUE)]],
    ['the same work', [three[0], R(2, 'Ravi', 'Sam', 'demo', TUE)]],
    ['two days', [three[0], R(2, 'Ravi', 'Sam', 'Search', '2027-01-06')]],
    ['two workers', [three[0], R(2, 'Ravi', 'Priya', 'Search', TUE)]],
    ['no day', [R(1, 'Anita', 'Sam', 'Demo', null), R(2, 'Ravi', 'Sam', 'Search', null)]],
    ['nobody named', [R(1, 'Anita', '', 'Demo', TUE), R(2, 'Ravi', '', 'Search', TUE)]],
  ])('is not a clash: %s', (_n, list) => expect(clashesIn(list, [])).toEqual([]));
  it('finds two versions and unclear requests', () => {
    const list = [R(1, 'Anita', 'Priya', 'Launch', null), R(2, 'Anita', 'Omar', 'Launch', null), R(3, 'Ravi', 'Sam', 'Search', null, { unclear: 'smarter' })];
    expect(clashesIn(list, [{ about: 'Launch', versions: [{ id: 1, says: 'Ten' }, { id: 2, says: 'Everyone' }] }]).map((c) => c.kind)).toEqual(['versions', 'unclear']);
    expect(clashesIn(list.slice(1), [{ about: 'Launch', versions: [{ id: 1, says: 'Ten' }, { id: 2, says: 'Everyone' }] }]).map((c) => c.kind)).toEqual(['unclear']);
  });
});

describe('settling', () => {
  const [c] = clashesIn(three, []);
  it('keeps the first on its day and suggests free working days for the rest', () => {
    const busy = [...three, R(4, 'Lena', 'Sam', 'Icons', '2027-01-06')];
    const out = applied(busy, clashesIn(busy, []), { [c.key]: '2' });
    expect(out.map((r) => [r.id, r.day, !!r.suggested])).toEqual([[1, '2027-01-07', true], [2, TUE, false], [3, '2027-01-08', true], [4, '2027-01-06', false]]);
  });
  it('never suggests a weekend', () => {
    const fri = three.map((r) => ({ ...r, day: '2027-01-08' }));
    const [f] = clashesIn(fri, []);
    expect(applied(fri, [f], { [f.key]: '1' }).map((r) => r.day)).toEqual(['2027-01-08', '2027-01-11', '2027-01-12']);
  });
  it('changes nothing until it is answered', () => expect(applied(three, [c], {})).toEqual(three));
  it('forgets the answer when a request in it is changed', () => {
    const edited = [{ ...three[0], day: '2027-01-06' }, three[1], three[2]];
    expect(clashesIn(edited, [])[0].key).not.toBe(c.key);
  });
  it('writes one note to everyone who asked, without claiming it is impossible', () => {
    const note = noteForClash(c, three);
    for (const w of ['Anita', 'Ravi', 'Lena', 'Demo', 'Search', 'Sign-up page', 'Which one comes first?']) expect(note).toContain(w);
    expect(note).not.toMatch(/can't|cannot|impossible/i);
  });
  it('shows the working week, and a weekend or later day only when something is on it', () => {
    expect(week(TUE, [TUE])).toEqual(['2027-01-04', TUE, '2027-01-06', '2027-01-07', '2027-01-08']);
    expect(week('2027-01-08', ['2027-01-08', '2027-01-11']).slice(-2)).toEqual(['2027-01-08', '2027-01-11']);
    expect(week('2027-01-09', ['2027-01-09'])).toContain('2027-01-09');
  });
});

it('goes into the plan with its owner and its day', () => {
  const plan = (r: Request) => toImport([asDecision(r)], 'x').nodes[0];
  expect(plan(three[0])).toMatchObject({ owner: 'Sam', description: 'Sam must deliver: Demo, by Tuesday 5 January.' });
  expect(plan(R(1, 'Anita', '', 'Demo', null)).owner).toBeNull();
});

it('the made-up week matches its own transcripts and shows all three kinds', () => {
  const talks = SAMPLE_TALKS.map((t) => ({ ...t, turns: parseTranscript(t.text, 1).turns }));
  const r = cleanRequests(SAMPLE_REQUESTS, talks);
  expect(r.dropped).toBe(0);
  expect(clashesIn(r.requests, r.differs).map((c) => c.kind)).toEqual(['day', 'versions', 'unclear']);
});

describe('found by the audit', () => {
  const talk = (text: string, label = 'Chat') => ({ label, said: '2027-01-04', turns: parseTranscript(text, 1).turns });
  it.each([['the day after tomorrow', '2027-01-06'], ['the 10th of next month', '2027-02-10'], ['a week from Tuesday', null], ['two weeks after Friday', null], ['tomorrow', '2027-01-05']])('dates: %s', (words, day) => expect(dayFor(words, '2027-01-04')).toBe(day));
  it('keeps two differences between the same requests apart', () => {
    const r = (id: number): Request => ({ id, line: id, from: 'A', to: id === 1 ? 'B' : 'C', what: 'Launch', day: null, when: '', quote: 'q', source: 's', at: null, unclear: '' });
    const versions = (a: string, b: string) => [{ id: 1, says: a }, { id: 2, says: b }];
    const keys = clashesIn([r(1), r(2)], [{ about: 'who gets it', versions: versions('Ten', 'All') }, { about: 'the price', versions: versions('$5', '$9') }]).map((c) => c.key);
    expect(new Set(keys).size).toBe(2);
  });
  it('treats Sam and Sam Lee as one person, unless there are two Sams', () => {
    const who = (talks: ReturnType<typeof talk>[]) => oneName(talks).flatMap((t) => t.turns.map((x) => x.who));
    expect(who([talk('Sam Lee: Yes, will do.'), talk('Sam: ok')])).toEqual(['Sam Lee', 'Sam Lee']);
    expect(who([talk('Sam Lee: Yes.\nSam Wu: No.'), talk('Sam: ok')])).toEqual(['Sam Lee', 'Sam Wu', 'Sam']);
  });
  it('knows two decisions from one sentence apart', () => {
    const d = (id: number, text: string) => ({ id, line: 0, at: null, who: 'A', quote: 'Alerts go out within 24 hours and only managers can switch them off', text, answers: [] });
    const saved = toImport([d(1, 'Alerts must go out within 24 hours.')], 'x').nodes;
    expect(requirementFor(saved, d(1, 'Alerts must go out within 24 hours.'))).toBeTruthy();
    expect(requirementFor(saved, d(2, 'Only managers must switch alerts off.'))).toBeUndefined();
    delete saved[0].metadata!.meeting_id; // Saved before this was stored.
    expect(requirementFor(saved, d(2, 'x'))).toBeTruthy();
  });
  it('reads names in small letters, and times after lunch', () => {
    expect(parseTranscript('anita: sam, demo by Tuesday\nsam: ok').people.map((p) => p.name)).toEqual(['anita', 'sam']);
    expect(parseTranscript('Tom: I can.\npriya: we ship on Friday\nTom: Good.\npriya: yes').turns.map((t) => t.who)).toEqual(['Tom', 'priya', 'Tom', 'priya']);
    expect(parseTranscript('Tom: The rule is\nremember: be kind\nAna: ok').people).toHaveLength(2);
    expect(parseTranscript('Priya Shah 12:50 PM\nHi\nTom Reed 1:10 PM\nHello').turns.map((t) => t.at)).toEqual([0, 1200]);
  });
});
