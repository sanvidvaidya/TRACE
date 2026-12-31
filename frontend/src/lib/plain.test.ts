import { describe, it, expect } from 'vitest';
import { areLines, checkPlain, cleanPlain, LANGUAGES, MAX_CHARS, sentences, warnings } from './plain';
import { SAMPLE_LETTER, SAMPLE_PLAIN } from './samplePlain';

describe('splitting a text', () => {
  it('keeps sentences whole and drops empty lines', () => expect(sentences('Dear Mrs. Okafor,\n\nYour scan is at 9.30. Call Dr. Lee, e.g. by phone.\n- Bring this letter')).toEqual(['Dear Mrs. Okafor,', 'Your scan is at 9.30.', 'Call Dr. Lee, e.g. by phone.', '- Bring this letter']));
  it('works without full stops and in other scripts', () => expect(sentences('एक बात है। दूसरी बात है।')).toHaveLength(2));
  it('has nothing for nothing', () => expect(sentences(' \n ')).toEqual([]));
});

describe('what got lost', () => {
  it.each([
    ['Come at 9:30 on 14 January.', 'Venga el 14 de enero a las 9:30.', 'es', []],
    ['Come at 9:30 on 14 January.', 'Venga el 14 de enero.', 'es', ['9:30']],
    ['Come on Tuesday.', 'Venga el jueves.', 'es', ['Tuesday']],
    ['Come on Tuesday.', 'Komm am Dienstag.', 'de', []],
    ['Come on Thursday 14 January.', '14 जनवरी, गुरुवार को आएँ।', 'hi', []],
    ['Come on Thursday 14 January.', 'गुरुवार, १४ जनवरी को आएँ।', 'hi', []],
    ['Come on Tuesday.', 'มาวันอังคาร', 'th', []],
    ['Pay 1,000 euros.', 'Paga 1.000 euros.', 'es', []],
    ['Wait ten days.', 'Espere 10 días.', 'es', []],
    ['Wait ten days.', 'Espere diez días.', 'es', []],
    ['Wait ten days.', 'Espere dos días.', 'es', ['ten']],
    ['Stop two days before 9 February.', '9 फरवरी से दो दिन पहले बंद करें।', 'hi', []],
    ['Give three months notice.', 'แจ้งล่วงหน้าสามเดือน', 'th', []],
    ['Come on 9 February.', 'Venez le 9 février.', 'fr', []],
    ['You may go. We may call.', 'Puede ir.', 'es', []],
    ['See the first page.', 'Vea la primera página.', 'es', []],
  ])('%s / %s', (source, plain, lang, lost) => expect(checkPlain(source, plain, lang).lost).toEqual(lost));
  it('notices a number that was never there', () => {
    expect(checkPlain('Pay soon.', 'Pay within 14 days.', 'en').added).toEqual(['14']);
    expect(checkPlain('Pay in two days.', 'Pay in 2 days.', 'en').added).toEqual([]);
    expect(checkPlain('Pague en tres días.', 'Pay in 3 days.', 'en').added).toEqual([]);
    expect(checkPlain('Dinner at 7.', 'Abendessen um 19 Uhr.', 'de')).toMatchObject({ lost: ['7'], added: ['19'] });
  });
  it.each([
    ['Do not eat before the scan.', 'Coma antes del escáner.', 'es', true], ['Do not eat before the scan.', 'No coma antes del escáner.', 'es', false], ["Don't eat.", 'Eat.', 'en', true],
    ['You must never open it.', 'इसे कभी न खोलें।', 'hi', false], ['Do not eat.', 'N’avalez rien.', 'fr', false], ['You cannot park here.', 'Hier ist Parken verboten.', 'de', false], ['Do not eat.', 'ห้ามกิน', 'th', false], ['Eat it all.', 'Eat.', 'en', false],
    ['Give not less than 3 months, no later than May.', 'Avise al menos 3 meses antes.', 'es', false], ['Do not give less than 3.', 'Dé 3.', 'es', true],
  ])('a lost "not": %s / %s', (source, plain, lang, lost) => expect(checkPlain(source, plain, lang).lostNot).toBe(lost));
  it('knows 6 pm is 18, and 6 is not', () => {
    for (const [s, p] of [['After 6 pm.', 'Após 18h.'], ['At 6:30 p.m.', 'Às 18:30.'], ['At 12 pm.', 'Às 12h.'], ['After 6 pm.', 'Após as 6 da tarde.']]) expect(checkPlain(s, p, 'pt')).toMatchObject({ lost: [], added: [] });
    expect(checkPlain('At 6.', 'Às 18h.', 'pt')).toMatchObject({ lost: ['6'], added: ['18'] });
    expect(checkPlain('At 6 am.', 'Às 18h.', 'pt').lost).toEqual(['6']);
  });
  it('allows a date from elsewhere in the text', () => {
    const lines = ['The rate changes on 1 May.', 'You can leave before that date.'];
    expect(cleanPlain([{ type: 'do', lines: [2], plain: 'You can leave before 1 May.' }, { type: 'know', lines: [1], plain: 'It changes on 1 May.' }], lines, 'en').points.flatMap((p) => p.warn)).toEqual([]);
    expect(cleanPlain([{ type: 'do', lines: [2], plain: 'You can leave before 7 May.' }], lines, 'en').points[0].warn).toHaveLength(1);
  });
  it('says it in words', () => {
    expect(warnings({ lost: ['9:30', 'Tuesday'], added: ['14'], lostNot: true })).toEqual(['The original says 9:30 and Tuesday, and this line may not.', 'This line says 14, and the original does not.', 'The original says not to do something, and this line may have lost that.']);
    expect(warnings({ lost: [], added: [], lostNot: false })).toEqual([]);
  });
});

describe('checking what the AI wrote', () => {
  const lines = ['Come on 14 January.', 'Bring your consent form.', 'The office closes at 5.'];
  it('keeps the original beside each line, and lists what nobody covered', () => {
    const r = cleanPlain([{ type: 'do', lines: [1], plain: 'Come on 14 January.' }, { type: 'word', word: 'consent form', means: 'A paper that says you agree.' }, { type: 'know', lines: [2, 2], plain: 'You need a form.' }], lines, 'en');
    expect(r.points).toEqual([{ kind: 'do', lines: [0], plain: 'Come on 14 January.', warn: [] }, { kind: 'know', lines: [1], plain: 'You need a form.', warn: [] }]);
    expect(r.words).toEqual([{ word: 'consent form', means: 'A paper that says you agree.' }]);
    expect(r.missed).toEqual([2]);
  });
  it('survives junk, and drops lines and words that are not in the text', () => {
    const r = cleanPlain([null, 3, { type: 'do', lines: [9], plain: 'x' }, { type: 'do', lines: 'a', plain: 'x' }, { type: 'do', lines: [1], plain: ' ' }, { type: 'word', word: 'escrow', means: 'x' }, { type: 'know', line: 3, plain: 'It closes at 5.' }], lines, 'en');
    expect(r.points.map((p) => p.lines)).toEqual([[2]]);
    expect(r.words).toEqual([]);
    expect(r.dropped).toBe(4);
    expect(cleanPlain('nonsense', lines, 'en').missed).toEqual([0, 1, 2]);
  });
  it('refuses too much text', () => {
    expect(areLines(['a'])).toBe(true);
    for (const bad of [[], [''], 'a', [1], ['x'.repeat(MAX_CHARS + 1)], Array(200).fill('a')]) expect(areLines(bad)).toBe(false);
  });
  it('keeps the sample honest: nothing is lost in any language', () => {
    const source = sentences(SAMPLE_LETTER);
    for (const [lang, entries] of Object.entries(SAMPLE_PLAIN)) {
      expect(LANGUAGES[lang]).toBeTruthy();
      const r = cleanPlain(entries, source, lang);
      expect([lang, r.missed, r.dropped, r.points.flatMap((p) => p.warn)]).toEqual([lang, [], 0, []]);
    }
  });
});
