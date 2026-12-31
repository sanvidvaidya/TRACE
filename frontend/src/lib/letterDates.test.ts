import { describe, it, expect } from 'vitest';
import { calendarFile, datesIn } from './letterDates';
const today = '2027-01-06';
describe('dates in a letter', () => {
  it.each([
    ['Your scan is on Tuesday 9 February at 7:45.', '2027-02-09', '07:45'], ['Pay by April 16, 2027.', '2027-04-16', ''], ['Come on the 3rd of March at 2 pm.', '2027-03-03', '14:00'], ['Come on 3 March at 2.30pm.', '2027-03-03', '14:30'], ['It ends on 5 January.', '2028-01-05', ''],
  ])('%s', (t, day, time) => expect(datesIn([t], today)).toEqual([{ line: 0, day, time, odd: '' }]));
  it.each([['You may 5 times ask.'], ['It was sent on 3 March 2020.'], ['Pay by 31 February.'], ['Call us next week.']])('leaves out: %s', (t) => expect(datesIn([t], today)).toEqual([]));
  it('says when the day and the date do not fit', () => expect(datesIn(['Come on Friday 9 February.'], today)[0].odd).toMatch(/9 February 2027 is a Tuesday/));
  it('makes a calendar file', () => {
    const f = calendarFile({ line: 0, day: '2027-02-09', time: '07:45', odd: '' }, 'Scan; bring card, and\nID', 'id1');
    expect(f).toContain('DTSTART:20270209T074500\r\n'); expect(f).toContain('SUMMARY:Scan\\; bring card\\, and ID'); expect(f.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(calendarFile({ line: 0, day: '2027-02-28', time: '', odd: '' }, 'é'.repeat(200), 'x')).toMatch(/DTSTART;VALUE=DATE:20270228\r\nDTEND;VALUE=DATE:20270301/);
  });
});
