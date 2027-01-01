import { describe, it, expect } from 'vitest';
import { cleanReply, lostBack } from './plain';
describe('a reply', () => {
  const lines = ['मैं मंगलवार को नहीं आ सकता।', 'क्या 14 जनवरी को 9:30 बजे ठीक है?'];
  it('keeps the order and checks the numbers', () => {
    expect(cleanReply([{ line: 2, text: 'Is 14 January at 9:30 fine?' }, { line: 1, text: 'I cannot come on Tuesday.' }], lines, 'en')).toEqual([{ line: 0, text: 'I cannot come on Tuesday.', warn: [] }, { line: 1, text: 'Is 14 January at 9:30 fine?', warn: [] }]);
    expect(cleanReply([{ line: 2, text: 'Is 14 January at 19:30 fine?' }], lines, 'en')[1]!.warn).toHaveLength(2);
  });
  it('shows a skipped line, and survives nonsense', () => { expect(cleanReply([{ line: 9, text: 'x' }, null, { line: 1 }], lines, 'en')).toEqual([null, null]); expect(cleanReply('no', lines, 'en')).toEqual([null, null]); });
});

describe('translated back', () => {
  it.each([
    ['Please do not come on Friday 5 March.', 'It is Monday, March 5.', ['Friday', 'the "not"']], ['Please do not come on Friday 5 March.', 'Please do not come on Friday, March 5.', []], ['Bring 2 photos.', 'Bring two photos with you.', []],
  ])('%s > %s', (line, back, lost) => expect(lostBack(line, back, 'en')).toEqual(lost));
});
