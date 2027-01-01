import { describe, expect, it } from 'vitest';
import { bestUse, kindOf, toWav } from './intake';
import { byVoice, fromMarkdown } from './media';
import { medicineCodes } from './medicine';

describe('what a file is', () => {
  it.each([['a.JPG', 'image/jpeg', 'photo'], ['a.opus', '', 'sound'], ['call.mp4', 'video/mp4', 'sound'], ['a.pdf', 'application/pdf', 'document'], ['a.docx', '', 'document'], ['a.vtt', 'text/vtt', 'text'], ['a.exe', '', null], ['a.doc', 'application/msword', null]])('%s', (name, type, kind) => expect(kindOf({ name, type })).toBe(kind));
});
describe('which tool fits', () => {
  it('knows a chat, a system file and a letter', () => {
    expect(bestUse('Ana: We ship Monday.\nBen: Friday, great.\nAna: No, Monday.\nBen: Ok.')).toBe('heard');
    expect(bestUse('openapi: 3.0.0\npaths: {}')).toBe('plan');
    expect(bestUse('Kindly refrain from eating for 6 hours.')).toBe('plain');
    expect(bestUse('')).toBe('plain');
  });
});
it('writes a WAV of the allowed length, with both sides mixed', async () => {
  const wav = new DataView(await toWav([new Float32Array(40_000).fill(1), new Float32Array(40_000)], 2).arrayBuffer());
  expect(wav.byteLength).toBe(44 + 2 * 32_000);
  expect(wav.getUint32(40, true)).toBe(64_000);
  expect(wav.getInt16(44, true)).toBe(16_383);
});
it('starts a new line when the voice changes', () => {
  expect(byVoice([{ speaker: 0, word: 'hi', punctuated_word: 'Hi.' }, { speaker: 1, word: 'yes' }, { speaker: 1, word: 'ok' }, { speaker: 0, word: 'bye' }])).toBe('Voice 1: Hi.\nVoice 2: yes ok\nVoice 1: bye');
  expect(byVoice([])).toBe('');
});
it('keeps only the words of a converted file', () => {
  expect(fromMarkdown('# file.pdf\n## Contents\n### Page 1\nDear **Sam**,\n\n### Page 2\n\nPay 5 * 3.\n')).toBe('Dear Sam,\nPay 5 * 3.');
  expect(fromMarkdown('# file.pdf\n## Contents\n### Page 1\n\n\n')).toBe('');
});
describe('prescription codes', () => {
  it('explains each code once', () => expect(medicineCodes('Tab. Amoxicillin 500 mg B.D. pc, then bd x 5 days').map((c) => c.means)).toEqual(['twice a day', 'after food']));
  it('stays quiet in a text that is not about medicine', () => expect(medicineCodes('The AC in the PC room is broken.')).toEqual([]));
});
