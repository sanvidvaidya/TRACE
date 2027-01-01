import { expect, it } from 'vitest';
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
