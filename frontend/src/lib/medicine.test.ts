import { expect, it } from 'vitest';
import { unclear } from './clear';
import { datesIn } from './letterDates';
import { isMedicine, medicineCodes } from './medicine';
import { cleanPlain, sentences } from './plain';

const RX = sentences('1. Tab. Amoxicillin 500 mg TDS PC x 7 days\n2. Tab. Paracetamol 650 mg PRN, max 4 a day\n3. Syr. Cetirizine 5 [unreadable] x 5 days\nReview after 1 week');
const warn = (line: number, plain: string, lines = RX) => cleanPlain([{ type: 'do', lines: [line], plain }], lines, 'en').points[0].warn.join(' ');

it('keeps each medicine on one line', () => expect(RX).toHaveLength(4));
it('marks a number of tablets the prescription does not give', () => expect(warn(1, 'Take 1 tablet of Amoxicillin 500 mg 3 times a day after food for 7 days.')).toBe('This line says 1, and the original does not.'));
it('knows that TDS is 3 times, and that list numbers are not facts', () => {
  expect(warn(1, 'Take Amoxicillin 500 mg 3 times a day after food for 7 days.')).toBe('');
  expect(warn(2, 'Take Paracetamol 650 mg only when you need it, at most 4 a day.')).toBe('');
});
it('marks a wrong number of times a day', () => expect(warn(1, 'Take Amoxicillin 500 mg 4 times a day after food for 7 days.')).toContain('says 4'));
it('says when a dose could not be read', () => expect(warn(3, 'Take Cetirizine 5 [unreadable] for 5 days.')).toContain('could not be read'));
it('still checks a date that starts a line', () => expect(warn(1, 'Come in May.', ['5. May is the last day.'])).toContain('5'));
it.each(['Rent drops in May.', 'Open a new tab.', 'We agreed a cap. Then we left.', 'Bring your tablet to class.'])('is not about medicine: %s', (t) => expect(isMedicine(t)).toBe(false));
it.each(['Take two tablets.', 'Tab. Amoxicillin', 'Your 5mg tablet', 'Use the eye drops'])('is about medicine: %s', (t) => expect(isMedicine(t)).toBe(true));
it('reads a code without its last dot', () => expect(medicineCodes('Tab. X 5 mg B.D')).toEqual([{ code: 'B.D', means: 'twice a day', times: 2 }]));
it('keeps dates that look like a list', () => expect(warn(1, 'Blood test on May 7.', ['5. Mai: Blutabnahme', '6. Mai: Kontrolle'])).toContain('5'));
it('does not move a date that just passed to next year', () => {
  expect(datesIn(['See our letter of 20 December.'], '2027-01-01')).toEqual([]);
  expect(datesIn(['Come on 5 January.'], '2026-12-20')[0].day).toBe('2027-01-05');
});
it('does not read half a tablet as a date', () => expect(unclear('Take 1/2 tablet.', '2027-01-01').filter((u) => u.words === '1/2')).toEqual([]));
