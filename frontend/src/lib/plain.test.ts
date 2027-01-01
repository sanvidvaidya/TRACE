import { describe, it, expect } from 'vitest';
import { areLines, checkPlain, cleanPlain, MAX_CHARS, namesFor, sentences, warnings } from './plain';
import { countsIn, LANGUAGE_COUNT, LANGUAGES } from './languages';
import { DAYS, MONTHS } from './clashes';
import { NAMES } from './names';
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
  // One faithful line in each language: a weekday, a month, a time and a "not" must all be found.
  it.each([
    ['ar', 'لا تأكل قبل الساعة 9:30 يوم الثلاثاء 14 مايو.'], ['ar', 'لا تأكل قبل الساعة ٩:٣٠ يوم الثلاثاء ١٤ مايو.'], ['bn', 'মঙ্গলবার, ১৪ মে ৯:৩০-এর আগে খাবেন না।'], ['zh', '5月14日星期二9:30之前不要吃东西。'], ['zh', '5月14日周二9:30之前请勿进食。'],
    ['nl', 'Eet niet voor 9.30 uur op dinsdag 14 mei.'], ['fil', 'Huwag kumain bago mag-9:30 sa Martes, Mayo 14.'], ['fr', 'Ne mangez pas avant 9h30 le mardi 14 mai.'], ['de', 'Essen Sie am Dienstag, 14. Mai, vor 9:30 Uhr nichts.'],
    ['gu', 'મંગળવાર, 14 મેના રોજ 9:30 પહેલાં ખાશો નહીં.'], ['hi', 'मंगलवार, 14 मई को 9:30 से पहले न खाएँ।'], ['id', 'Jangan makan sebelum pukul 9.30 pada hari Selasa, 14 Mei.'], ['it', 'Non mangi prima delle 9:30 di martedì 14 maggio.'],
    ['ja', '5月14日火曜日の9:30より前に食べないでください。'], ['ko', '5월 14일 화요일 9:30 전에 드시지 마세요.'], ['mr', 'मंगळवार, 14 मे रोजी 9:30 पूर्वी खाऊ नका.'], ['pl', 'Nie jedz przed 9:30 we wtorek 14 maja.'], ['pt', 'Não coma antes das 9h30 na terça-feira, 14 de maio.'],
    ['pa', 'ਮੰਗਲਵਾਰ, 14 ਮਈ ਨੂੰ 9:30 ਤੋਂ ਪਹਿਲਾਂ ਨਾ ਖਾਓ।'], ['ru', 'Не ешьте до 9:30 во вторник, 14 мая.'], ['es', 'No coma antes de las 9:30 del martes 14 de mayo.'], ['sw', 'Usile kabla ya saa 9:30 siku ya Jumanne, 14 Mei.'], ['ta', 'செவ்வாய்க்கிழமை, மே 14 அன்று 9:30க்கு முன் சாப்பிட வேண்டாம்.'],
    ['te', 'మంగళవారం, మే 14న 9:30కి ముందు తినవద్దు.'], ['th', 'ห้ามกินก่อน 9:30 วันอังคารที่ 14 พฤษภาคม'], ['tr', '14 Mayıs Salı günü 9:30’dan önce yemeyin.'], ['uk', 'Не їжте до 9:30 у вівторок, 14 травня.'], ['ur', 'منگل، 14 مئی کو 9:30 سے پہلے نہ کھائیں۔'], ['vi', 'Đừng ăn trước 9:30 thứ Ba, ngày 14 tháng 5.'],
  ])('raises no false alarm in %s: %s', (lang, plain) => {
    expect(checkPlain('Do not eat before 9:30 on Tuesday 14 May.', plain, lang)).toEqual({ lost: [], added: [], lostNot: false, strays: [] });
    // The same line cannot pass for another day, month or time.
    expect(checkPlain('Do not eat before 7:15 on Friday 14 October.', plain, lang).lost).toEqual(['7:15', 'Friday', 'October']);
  });
  it.each(Object.keys(NAMES))('finds its own days and months, and no others, in %s', (lang) => {
    const [days, months] = NAMES[lang].map((l) => l.split(' ').map((n) => n.split('|')));
    expect([days.length, months.length]).toEqual([7, 12]);
    DAYS.forEach((d, i) => days[i].forEach((n) => expect([n, DAYS.filter((x) => !checkPlain(`Come on ${x[0].toUpperCase()}${x.slice(1)}.`, `9 ${n} 9`, lang).lost.length)]).toEqual([n, [d]])));
    MONTHS.forEach((d, i) => months[i].forEach((n) => expect([n, MONTHS.filter((x) => !checkPlain(`Come on 9 ${x[0].toUpperCase()}${x.slice(1)}.`, `9 ${n} 9`, lang).lost.length)]).toEqual([n, [d]])));
  });
  it.each([
    ['ನಿಮ್ಮ ಫಲಿತಾಂಶಗಳು 5 ಮಾರ್ಚ್ ರೊಳಗೆ ಸಿದ್ಧ estarán.', 'kn', ['estarán']], ['A vérvételen 您 204-es szobában lesz.', 'hu', ['您']], ['मुझे blood टेस्ट', 'hi', ['blood']], ['Mr. Haddad, 5 mg ଗୋଟି', 'or', []],
    ['名前はタロウです。', 'ja', []], ['See a@b.org and www.b.org', 'hi', ['See', 'and']], ['Vaš test', 'sr', ['Vaš', 'test']], ['Take the test.', 'en', []],
  ])('finds words from another alphabet: %s', (line, lang, found) => expect(checkPlain('Mr. Haddad, your blood test. Take 5 mg by 5 March.', line, lang).strays).toEqual(found));
  it('gives the AI the day and month names it needs, and no others', () => { expect(namesFor(['Come on Friday 5 March. You may.'], 'hr')).toBe('Friday = petak, March = ožujka'); expect(namesFor(['Come on Friday.'], 'es')).toBe(''); });
  it('knows every language in full', () => {
    for (const [lang, l] of Object.entries(LANGUAGES)) {
      expect([lang, l.counts.length, l.say.filter(Boolean).length]).toEqual([lang, 9, 4]);
      l.counts.forEach((ways, i) => expect([lang, countsIn(ways.split('|')[0], lang)]).toEqual([lang, expect.arrayContaining([String(i + 2)])]));
    }
  });
  it('counts regional versions of a language once', () => expect(LANGUAGE_COUNT).toBe(63));

  it('does not take English words for numbers in other languages', () => {
    // "due" is two in Italian and "on" is ten in Turkish.
    expect(checkPlain('The payment is due on Monday.', 'Pay in 2 days and 10 hours, on Monday.', 'en').added).toEqual(['2', '10']);
  });
  it.each([
    ['Take 1.5 tablets a day.', 'Take 15 tablets a day.', 'en', ['1.5']], ['Pay $5.00.', 'Pay $500.', 'en', ['5.00']], ['Pay 1,284.50.', 'Pague 1.284,50.', 'es', []], ['Pay $5.00.', 'Pay $5.', 'en', []], ['Take 0.125 mg.', 'Take 125 mg.', 'en', ['0.125']],
    ['Earn 1,00,000 rupees.', '1,00,000 रुपये कमाएँ।', 'hi', []], ['Come at 8:15.', 'Venez à 8 h 15.', 'fr', []], ['Come at 8:15.', '8点15分来。', 'zh', []], ['Come at 9:00.', 'Kommen Sie um 9 Uhr.', 'de', []],
    ['Pay the rent on Monday.', 'Pay the rent money on Friday.', 'en', ['Monday']], ['Call us on Tuesday.', 'Llamar el jueves.', 'es', ['Tuesday']], ['Call on Tuesday.', 'Llame en marzo.', 'es', ['Tuesday']], ['Come in June.', 'Venez en juillet.', 'fr', ['June']], ['Pay on Tuesday.', 'Pay on Tue.', 'en', []], ['Come ten minutes early.', 'يرجى الوصول قبل الموعد بعشر دقائق.', 'ar', []], ['It ends on 24 September.', 'Matatapos sa 24 September.', 'fil', []],
    ['Pay by Friday 16 April.', '请在 4 月 16 日星期五之前付款。', 'zh', []], ['Pay by Friday 16 April.', "Сплатіть до п'ятниці 16 квітня.", 'uk', []], ['Pay by Friday 16 April.', 'Сплатіть до п’ятниці 16 квітня.', 'uk', []], ['Pay by Friday 16 April.', 'Paguen el viernes 16 April.', 'es', ['April']],
  ])('keeps numbers and days apart: %s / %s', (s, p, l, lost) => expect(checkPlain(s, p, l).lost).toEqual(lost));
  it.each([
    ['No food after midnight.', 'Eat food after midnight.', true], ['Take it without food.', 'Take it with food.', true], ['See No. 5.', 'See number 5.', false], ['No later than 5 May.', 'By 5 May.', false], ['There is no charge.', 'It is free.', false],
  ])('a lost "no": %s / %s', (s, p, lost) => expect(checkPlain(s, p, 'en').lostNot).toBe(lost));
  it('says it in words', () => {
    expect(warnings({ lost: ['9:30', 'Tuesday'], added: ['14'], lostNot: true, strays: [] })).toEqual(['The original says 9:30 and Tuesday, and this line may not.', 'This line says 14, and the original does not.', 'The original has a "not" or "no", and this line may have lost it.']);
    expect(warnings({ lost: [], added: [], lostNot: false, strays: [] })).toEqual([]);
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
it('knows a Telugu verb that says no', () => expect(checkPlain('Phone calls do not count.', 'ఫోన్ కాల్‌లను అభ్యంతరంగా పరిగణించరు.', 'te').lostNot).toBe(false));
