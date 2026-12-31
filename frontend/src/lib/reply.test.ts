import { describe, it, expect } from 'vitest';
import { cleanReply } from './plain';
describe('a reply', () => {
  const lines = ['मैं मंगलवार को नहीं आ सकता।', 'क्या 14 जनवरी को 9:30 बजे ठीक है?'];
  it('keeps the order and checks the numbers', () => {
    expect(cleanReply([{ line: 2, text: 'Is 14 January at 9:30 fine?' }, { line: 1, text: 'I cannot come on Tuesday.' }], lines, 'en')).toEqual([{ line: 0, text: 'I cannot come on Tuesday.', warn: [] }, { line: 1, text: 'Is 14 January at 9:30 fine?', warn: [] }]);
    expect(cleanReply([{ line: 2, text: 'Is 14 January at 19:30 fine?' }], lines, 'en')[1]!.warn).toHaveLength(2);
  });
  it('shows a skipped line, and survives nonsense', () => { expect(cleanReply([{ line: 9, text: 'x' }, null, { line: 1 }], lines, 'en')).toEqual([null, null]); expect(cleanReply('no', lines, 'en')).toEqual([null, null]); });
});
