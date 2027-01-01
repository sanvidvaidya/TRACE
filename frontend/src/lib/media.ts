/** The longest recording TRACE listens to. Telling voices apart costs ten times more, and reading the meeting must still fit in the same day. */
export const MAX_SECONDS = { one: 300, many: 240 };
/** The files the server can turn into text, and their usual ending. */
export const FILES = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.oasis.opendocument.text': 'odt',
};

/** One line for each time the voice changes. The speech model numbers voices from 0. */
export function byVoice(words: { speaker?: number; word: string; punctuated_word?: string }[]): string {
  const lines: { who: number; said: string[] }[] = [];
  for (const w of words) {
    const who = w.speaker ?? 0;
    if (lines[lines.length - 1]?.who !== who) lines.push({ who, said: [] });
    lines[lines.length - 1].said.push(w.punctuated_word ?? w.word);
  }
  return lines.map((l) => `Voice ${l.who + 1}: ${l.said.join(' ')}`).join('\n');
}

/** The words of a converted file, without the headings and signs the converter adds. */
export const fromMarkdown = (text: string) => text
  .replace(/^# file\.\w+\n(?:## Contents\n)?/, '').replace(/^### Page \d+$/gm, '')
  .replace(/^#{1,6} +/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\n{2,}/g, '\n').trim();
