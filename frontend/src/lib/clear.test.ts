import { describe, it, expect } from 'vitest';
import { unclear } from './clear';
const today = '2027-01-06'; // A Wednesday.
const found = (t: string) => unclear(t, today).map((u) => u.words);
describe('before you send', () => {
  it.each([
    ['Can we meet next Friday?', ['next Friday']], ['Please pay by 03/04.', ['03/04']], ['Please pay by 13/04.', []], ['Pay by 04/04.', []], ['I need it ASAP.', ['ASAP']], ['Send it by EOD.', ['EOD']],
    ['Someone should call the bank.', ['Someone should']], ['We meet biweekly.', ['biweekly']], ['See you at 7.', ['at 7']], ['See you at 7 pm.', []], ['See you at 7:30.', ['at 7:30']], ['See you at 19:00.', []], ['Look at 7 beds.', []],
    ['I am away until Friday.', ['until Friday']], ['Ask the PCP about it.', ['PCP']], ['Ask the PCP (your family doctor) about it.', []], ['Send a PDF, OK?', []], ['STOP NOW PLEASE', []],
    ['It would be great if you could sign it.', ['It would be great if']], ['Bring a few copies.', ['a few']], ['Make the page better.', ['better']], ['The office is closed on Friday 8 January.', []], ['Let us table this.', ['table this']], ['Put it on the table.', []],
  ])('%s', (t, words) => expect(found(t)).toEqual(words));
  it('says both days "next Friday" can mean', () => expect(unclear('Can we meet next Friday?', today)[0].could).toEqual(['on Friday 8 January', 'on Friday 15 January']));
  it('says both dates 03/04 can mean', () => expect(unclear('Pay by 03/04.', today)[0].could).toEqual(['3 April', '4 March']));
  it('points at the right letters', () => { const t = 'Hi. ASAP please, ASAP.'; expect(unclear(t, today).map((u) => t.slice(u.at, u.at + u.words.length))).toEqual(['ASAP', 'ASAP']); });
});
