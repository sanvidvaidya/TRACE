import { describe, it, expect } from 'vitest';
import { realQuote, parseTranscript, looksLikeMeeting, cleanMeeting, groupsFor, noteFor, toImport, initials, matchPeople, renamed, correct, requirementFor, forModel, MAX_BYTES, Turn } from './meeting';
import { SAMPLE_TRANSCRIPT, SAMPLE_ANSWER } from './sampleMeeting';
import { evaluateReadiness } from './readinessEngine';
import { importRequirements } from './parsers';

const said = (text: string) => parseTranscript(text).turns.map((t) => [t.at, t.who, t.text]);

describe('reading a transcript', () => {
  it('reads a Zoom file with names, times and numbered cues', () => {
    expect(said('WEBVTT\r\n\r\n1\r\n00:00:01.000 --> 00:00:06.000\r\nPriya Shah: Alerts go out within 24 hours.\r\n\r\n2\r\n00:01:07.500 --> 00:01:11.000\r\nTom: Real-time, got it.\r\n'))
      .toEqual([[1, 'Priya Shah', 'Alerts go out within 24 hours.'], [67, 'Tom', 'Real-time, got it.']]);
  });
  it('reads voice tags, SRT commas, and cues over several lines', () => {
    expect(said('WEBVTT\n\n00:01.000 --> 00:03.000\n<v Dana Lee>A day is\nfine.</v>\n\n00:04.000 --> 00:05.000\n<v.loud Tom>Good.</v>')).toEqual([[1, 'Dana Lee', 'A day is fine.'], [4, 'Tom', 'Good.']]);
    expect(said('1\n00:00:01,000 --> 00:00:02,000\nTom: Hi.\n\n2\n00:00:03,000 --> 00:00:04,000\nDana: Hello.')).toHaveLength(2);
  });
  it.each([
    ['name above, clock time', '[Priya] 09:31:02\nWithin 24 hours.\n\n[Tom] 09:31:12\nGot it.', [[0, 'Priya', 'Within 24 hours.'], [10, 'Tom', 'Got it.']]],
    ['name and time above', 'Priya Shah  0:05\nWithin 24 hours.\nEvery time.\n\nTom  0:15\nGot it.', [[5, 'Priya Shah', 'Within 24 hours. Every time.'], [15, 'Tom', 'Got it.']]],
    ['time first', '[00:00:05] Priya: Within 24 hours.\n[00:00:15] Tom: Got it.', [[5, 'Priya', 'Within 24 hours.'], [15, 'Tom', 'Got it.']]],
    ['no times', 'Priya: Within 24 hours.\nTom: Got it.', [[null, 'Priya', 'Within 24 hours.'], [null, 'Tom', 'Got it.']]],
  ])('reads %s', (_, text, want) => expect(said(text)).toEqual(want));

  it('takes a role written after the name', () => {
    expect(parseTranscript('Priya (Line manager): Yes.\nTom: No.').people).toEqual([{ name: 'Priya', role: 'Line manager' }, { name: 'Tom', role: '' }]);
  });
  it('does not give words to somebody who may not have said them', () => {
    const t = parseTranscript('WEBVTT\n\n00:01.000 --> 00:02.000\nTom: Hi.\n\n00:03.000 --> 00:04.000\nNo name on this one.\n\n00:05.000 --> 00:06.000\nDana: Hi.');
    expect(t.turns.map((x) => x.who)).toEqual(['Tom', 'Unnamed voice', 'Dana']);
  });
  it('does not take a label or half a sentence for a name', () => {
    expect(parseTranscript('Tom: Here is the plan.\nNote: this matters.\nSo here is my big question: why?\nDana: Fine.').people.map((p) => p.name)).toEqual(['Tom', 'Dana']);
  });
  it('joins one person speaking twice in a row', () => {
    expect(said('Tom: One.\nTom: Two.\nDana: Three.')).toEqual([[null, 'Tom', 'One. Two.'], [null, 'Dana', 'Three.']]);
  });
  it('keeps the time of something said minutes later', () => {
    expect(said('[00:00:03] Priya: Hello.\n[00:04:12] Priya: One day.\n[00:04:20] Tom: Yes.').map((t) => t[0])).toEqual([3, 252, 260]);
  });
  it('says what to do when nobody is named, or only one person talks', () => {
    expect(() => parseTranscript('WEBVTT\n\n00:01.000 --> 00:02.000\nHello there.')).toThrow(/who is talking/);
    expect(() => parseTranscript('Tom: Hello.')).toThrow(/two people/);
    expect(() => parseTranscript('')).toThrow();
  });
  it('tells a meeting from a plan', () => {
    expect(looksLikeMeeting(SAMPLE_TRANSCRIPT)).toBe(true);
    expect(looksLikeMeeting('Tom: One.\nDana: Two.\nTom: Three.\nDana: Four.')).toBe(true);
    expect(looksLikeMeeting('# Checkout\n- The page must load in 2 seconds\nOwner: Payments\nPriority: high')).toBe(false);
  });
});

const T = (who: string, text: string, at: number | null = null): Turn => ({ who, text, at, end: at });
const TURNS = [T('Priya', 'Alerts must go out within 24 hours.', 4), T('Tom', 'So we build it in real-time, got it.', 9), T('Dana', 'A day works.', 12), T('Sam', 'Live alerts, great.', 15), T('Kai', 'Do weekends count?', 18), T('Priya', 'Someone should write the notice.', 30)];
const ALL = ['Priya', 'Tom', 'Dana', 'Sam', 'Kai', 'Arjun'];
const decision = { type: 'decision', id: 1, line: 1, quote: 'within 24 hours', text: 'Alerts must go out within 24 hours.' };
const tom = { type: 'different', id: 1, who: 'Tom', line: 2, quote: 'build it in real-time', heard: 'In real-time' };

describe('checking what the AI said', () => {
  it('keeps answers that match the transcript, and never reads silence as a yes', () => {
    const { decisions: [d], tasks } = cleanMeeting([{ ...decision }, tom, { type: 'agree', id: 1, who: 'Dana', line: 3, quote: 'A day works' }, { type: 'different', id: 1, who: 'Sam', line: 4, quote: 'Live alerts', heard: 'in real time' },
      { type: 'question', id: 1, who: 'Kai', line: 5, quote: 'Do weekends count?', heard: 'Do weekends count?' }, { type: 'task', line: 6, quote: 'write the notice', text: 'Write the notice', owner: '' }], TURNS);
    expect(d.who).toBe('Priya');
    const g = groupsFor(d, ALL);
    expect(g.map((x) => [x.kind, x.heard, x.names])).toEqual([
      ['same', 'Got it', ['Dana']], ['question', 'Do weekends count?', ['Kai']], ['none', 'No answer found', ['Arjun']], ['different', 'In real-time', ['Tom', 'Sam']],
    ]);
    expect(tasks).toEqual([{ line: 5, text: 'Write the notice', quote: 'Someone should write the notice', who: 'Priya' }]);
  });
  it.each([
    ['a made-up quote', { ...tom, quote: 'we ship on Friday' }], ['the wrong person', { ...tom, who: 'Dana' }], ['a line that is not there', { ...tom, line: 99 }],
    ['words said before the decision', { ...tom, who: 'Kai', line: 1, quote: 'Morning' }], ['an unknown decision', { ...tom, id: 7 }], ['no summary', { ...tom, heard: ' ' }], ['nonsense', null],
  ])('drops %s', (_, bad) => {
    const r = cleanMeeting([{ ...decision, line: 2 }, bad], [T('Kai', 'Morning.'), ...TURNS]);
    expect(r.decisions[0].answers).toEqual([]);
    expect(r.dropped).toBe(1);
  });
  it('drops a decision whose quote was never said, with its answers', () => expect(cleanMeeting([{ ...decision, quote: 'by Friday' }, tom], TURNS).decisions).toEqual([]));
  it('finds a quote when the line number is off by a little, but only from the same person', () => {
    expect(cleanMeeting([{ ...decision, line: 2 }, { ...tom, line: 4 }], TURNS).decisions[0].answers.map((a) => [a.who, a.line])).toEqual([['Tom', 1]]);
  });
  it.each([
    ['update the page', 'Hi all. Bea, tickets are free for students, please update the page. Thanks!', 'Bea, tickets are free for students, please update the page'],
    ['free. Please update', 'Hi. Tickets are free. Please update the page. Bye.', 'Tickets are free. Please update the page'],
    ['we ship 2.5 tons', 'Ok, we ship 2.5 tons on Friday, right?', 'Ok, we ship 2.5 tons on Friday, right?'],
    ['Hi', 'Hi', 'Hi'],
  ])('shows the whole sentence around "%s"', (quote, said, whole) => expect(realQuote(quote, said)).toBe(whole));
  it('keeps the part around the quote when a sentence never ends', () => {
    const long = `${'and then we talked '.repeat(30)}about the free tickets ${'and so on and on '.repeat(30)}`;
    const q = realQuote('the free tickets', long)!;
    expect(q).toContain('about the free tickets and so');
    expect(q.length).toBeLessThan(260);
    expect(q).toMatch(/^\.\.\. \S.*\S \.\.\.$/);
  });
  it('shows the real sentence when the AI shortened a quote', () => {
    const turns = [T('Priya', 'Ok. First thing, alerts. They have to go out within 24 hours of a score changing.'), T('Tom', 'Right so, um, we are building a live stream then.')];
    const r = cleanMeeting([{ ...decision, quote: 'alerts within 24 hours' }, { ...tom, quote: 'building live stream' }], turns);
    expect(r.decisions[0].quote).toBe('They have to go out within 24 hours of a score changing');
    expect(r.decisions[0].answers[0].quote).toBe('Right so, um, we are building a live stream then');
  });
  it.each(['alerts within 48 hours', 'alerts hours', 'alerts every single working day'])('still drops a shortened quote that changes what was said: %s', (quote) =>
    expect(cleanMeeting([{ ...decision, quote }], TURNS).decisions).toEqual([]));
  it.each([['Mm-hm.', 0], ['Uh-huh, um.', 0], ['Hmm', 0], ['Yes.', 1], ['Mm, a day, fine.', 1]])('does not take a noise for a yes: %s', (text, n) => {
    const r = cleanMeeting([decision, { type: 'agree', id: 1, who: 'Dana', line: 2, quote: text }], [TURNS[0], T('Dana', text)]);
    expect(r.decisions[0].answers).toHaveLength(n);
  });
  it('uses the last thing somebody said, so a person who corrects themselves got it', () => {
    const turns = [...TURNS, T('Tom', 'Ah, a day, not live. Understood.', 40)];
    expect(cleanMeeting([decision, { type: 'agree', id: 1, who: 'Tom', line: 7, quote: 'Understood' }, tom], turns).decisions[0].answers).toMatchObject([{ who: 'Tom', kind: 'same' }]);
  });
  it('leaves out the last decision when the answer was cut short', () => {
    const second = { ...decision, id: 2, line: 6, quote: 'write the notice' };
    const r = cleanMeeting([decision, tom, second], TURNS, true);
    expect(r.decisions).toHaveLength(1);
    expect(r.stoppedAt).toBe(5);
  });
  it('drops a task that has an owner', () => expect(cleanMeeting([{ type: 'task', line: 6, quote: 'write the notice', text: 'x', owner: 'Tom' }], TURNS).tasks).toEqual([]));
});

describe('using the meeting', () => {
  const d = cleanMeeting([decision, tom], TURNS).decisions[0];
  it('writes a note to each person who needs one', () => {
    const note = noteFor(d, ['Priya', 'Tom', 'Dana']);
    expect(note).toContain('Tom');
    expect(note).toContain('Alerts must go out within 24 hours.');
    expect(note).toContain('Dana');
    expect(noteFor({ ...d, answers: [] }, ['Priya'])).toBe('');
  });
  it('turns decisions into requirements the plan can check, with where they were said', () => {
    const r = toImport([d], 'Planning');
    expect(r.nodes).toHaveLength(1);
    expect(r.nodes[0]).toMatchObject({ id: 'REQ-001', node_type: 'REQUIREMENT', description: 'Alerts must go out within 24 hours.', source_reference: 'Meeting, 0:04, Priya', raw_source_text: 'Alerts must go out within 24 hours' });
    expect(evaluateReadiness(r.nodes, new Set(), r.edges).is_ready).toBe(false);
    expect(Object.keys(r.nodes[0]).sort()).toEqual(expect.arrayContaining(Object.keys(importRequirements('- The app must open.').nodes[0]).sort()));
  });
  it('knows a decision is already in the plan, even after its wording was edited or the speaker renamed', () => {
    const [n] = toImport([d], 'x').nodes;
    expect(requirementFor([{ ...n, id: 'REQ-009', description: 'Edited.' }], { ...d, who: 'P. Shah' })?.id).toBe('REQ-009');
    expect(requirementFor([{ ...n, metadata: {} }], d)).toBeUndefined();
    expect(requirementFor([n], { ...d, line: 8 })).toBeUndefined(); // The same words, said about something else.
    expect(requirementFor([n], { ...d, quote: 'something else' })).toBeUndefined();
  });
  it('tells people with the same first letter apart', () => expect(['Dana', 'Deepa', 'Tom Reed', '李', ''].map(initials)).toEqual(['Da', 'De', 'TR', '李', '?']));
  it('sends names, words and line numbers, and nothing else', () => {
    expect(forModel(TURNS.slice(0, 2))).toBe('1 Priya: Alerts must go out within 24 hours.\n2 Tom: So we build it in real-time, got it.');
    expect(MAX_BYTES).toBeLessThan(64 * 1024);
  });
  it('keeps the sample honest: every saved answer passes the same checks', () => {
    const { turns, people } = parseTranscript(SAMPLE_TRANSCRIPT);
    const r = cleanMeeting(SAMPLE_ANSWER, turns);
    expect(r.dropped).toBe(0);
    expect(r.decisions.length).toBeGreaterThanOrEqual(3);
    expect(people.length).toBe(7);
    expect(r.tasks).toHaveLength(1);
  });
});

describe('who was on the call', () => {
  const rows = [{ from: 'Priya', name: 'Priya', role: '' }, { from: 'iPhone', name: 'Tom', role: '' }, { from: 'Tom', name: 'Tom', role: '' }, { from: null, name: '', role: 'Legal' }];
  it('counts one name used twice as one person, and a row with no words as somebody quiet', () => {
    expect(matchPeople(rows, 3)).toEqual({ people: ['Priya', 'Tom', 'Person 4'], talking: 2, problem: '' });
  });
  it('asks when more people talked than were on the call', () => {
    expect(matchPeople([{ from: 'A', name: 'Ann', role: '' }, { from: 'B', name: 'Bo', role: '' }, { from: 'C', name: 'Cy', role: '' }], 2).problem).toMatch(/3 people talking/);
  });
  it('never lets a blank name join two people', () => {
    expect(matchPeople([{ from: 'A', name: ' ', role: '' }, { from: 'B', name: '', role: '' }], 2).people).toEqual(['Person 1', 'Person 2']);
  });
  it('puts the new names on the words', () => expect(renamed([T('iPhone', 'Hi.'), T('Priya', 'Hello.')], rows).map((t) => t.who)).toEqual(['Tom', 'Priya']));
  it('lets a person correct the AI, and put it back', () => {
    const d = cleanMeeting([decision, tom], TURNS).decisions[0];
    expect(correct(d, { Tom: 'none' }).answers).toEqual([]);
    expect(correct(d, { Tom: 'same' }).answers[0]).toMatchObject({ who: 'Tom', kind: 'same', heard: '' });
    expect(correct(d, { Dana: 'same' }).answers).toHaveLength(2);
    expect(correct(d, {})).toEqual(d);
  });
});
