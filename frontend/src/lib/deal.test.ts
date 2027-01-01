import { describe, expect, it } from 'vitest';
import { amountsIn, dealIn } from './deal';
import { cleanPlain, sentences } from './plain';
import { SAMPLE_LEASE, SAMPLE_LEASE_PLAIN, SAMPLE_LETTER } from './samplePlain';

const kinds = (text: string) => dealIn(sentences(text)).map((d) => d.kind);
const LEASE = 'This lease agreement is between the Landlord and the Tenant.\n';

describe('bills and contracts', () => {
  it('sorts the sentences of a contract', () => {
    for (const [line, kind] of [
      ['The Tenant shall pay rent of $1,200 on the first day of each month.', 'owe'],
      ['The Tenant shall keep the flat clean.', 'you'],
      ['You may not keep pets.', 'you'],
      ['The Landlord shall repair the heating within 7 days.', 'they'],
      ['The Landlord will return the deposit of $2,400 within 30 days.', 'they'],
      ['The Tenant may end this lease with 60 days written notice.', 'end'],
      ['This lease renews automatically for one year.', 'watch'],
      ['A late fee of $75 applies after the 5th.', 'watch'],
      ['The Landlord may raise the rent at any time.', 'watch'],
      ['The deposit is non-refundable.', 'watch'],
      ['The Employee shall receive a salary of $52,000 per year, payable monthly.', 'they'],
      ['You will be paid $20 an hour.', 'they'],
      ['You will be charged $20 an hour.', 'owe'],
      ['Your card will be charged £10 if you lose your key.', 'owe'],
      ['We will take payment of £30 on the 1st of each month.', 'owe'],
      ['We will charge you $5 for paper bills.', 'owe'],
      ["You'll need to bring a towel.", 'you'],
      ["We won't refund any fees you have paid.", 'watch'],
      ['Prices may go up.', 'watch'],
      ['The lock-in period shall be 6 months.', 'end'],
      ['Electricity charges shall be borne by the Lessee.', 'owe'],
      ['The Lessee shall pay a monthly rent of Rs. 15,000/- in advance.', 'owe'],
    ]) expect([line, kinds(LEASE + line)]).toEqual([line, [kind]]);
  });
  it('sorts the lines of a bill', () => {
    expect(kinds('Invoice 2231\nCleaning: $180.00\nPayment received: $50.00\nAmount due: $130.00\nPlease pay by 14 March 2027.')).toEqual(['amount', 'amount', 'owe', 'owe']);
  });
  it('reads who a promise belongs to from the nearest name', () => {
    expect(kinds(`${LEASE}If the Tenant asks in writing, the Landlord shall fix the roof.`)).toEqual(['they']);
    expect(kinds(`${LEASE}When the Landlord asks, the Tenant shall open the door.`)).toEqual(['you']);
  });
  it('finds amounts in several currencies and leaves plain numbers alone', () => {
    expect(amountsIn('Pay €1.250,00 or Rs. 4,500 or 300 dollars or £20, not 45 minutes.')).toEqual(['€1.250,00', 'Rs. 4,500', '300 dollars', '£20']);
    expect(amountsIn('Payment received -$84.20')).toEqual(['-$84.20']);
    expect(amountsIn('The total is $130.')).toEqual(['$130']);
  });
  it('stays away from other letters', () => {
    expect(kinds(SAMPLE_LETTER)).toEqual([]);
    expect(kinds('You must not eat for 6 hours. We will call you.')).toEqual([]);
    expect(kinds('The team agreed to spend $500 on the party. Sam will book it.')).toEqual([]);
  });
  it('the made-up lease shows every kind, and its simple lines lose nothing', () => {
    const lines = sentences(SAMPLE_LEASE);
    expect(new Set(kinds(SAMPLE_LEASE))).toEqual(new Set(['owe', 'you', 'they', 'end', 'watch']));
    for (const [lang, entries] of Object.entries(SAMPLE_LEASE_PLAIN)) {
      const p = cleanPlain(entries, lines, lang);
      expect([lang, p.missed, p.dropped, p.points.flatMap((x) => x.warn)]).toEqual([lang, [], 0, []]);
    }
  });
});

it('a code such as BD makes "2 times a day" a known number, and 3 times still a wrong one', () => {
  const warn = (plain: string) => cleanPlain([{ type: 'do', lines: [1], plain }], ['Tab. Amoxicillin 500 mg BD'], 'en').points[0].warn;
  expect(warn('Take Amoxicillin 500 mg 2 times a day.')).toEqual([]);
  expect(warn('Take Amoxicillin 500 mg 3 times a day.').join()).toContain('3');
});
