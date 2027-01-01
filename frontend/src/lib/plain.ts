/**
 * Plain words. TRACE numbers the sentences, the AI says which ones each simple line stands for, and plain rules
 * compare the two. So the original is always the real one, and a skipped sentence cannot go unnoticed.
 */
import { COUNT, DAYS, MONTHS } from './clashes';
import { countsIn, fold, LANGUAGES, strays } from './languages';
import { isMedicine, medicineCodes } from './medicine';
import { alike, and, isText } from './meeting';
import { NAMES } from './names';

export const MAX_CHARS = 6000;
export const MAX_LINES = 120;
export const areLines = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.length <= MAX_LINES && v.every(isText) && v.join('').length <= MAX_CHARS;

const SHORT = /(?:^|\s)(?:mr|mrs|ms|dr|prof|st|no|nr|approx|e\.g|i\.e|etc|vs|tel|ext|tab|tabs|cap|caps|syr|inj|rs)\.\s*$|^\s*\d{1,2}[.)]\s*$/i;
export function sentences(text: string): string[] {
  const cutter = new Intl.Segmenter(undefined, { granularity: 'sentence' });
  return text.split(/\r?\n/).flatMap((line) => {
    const out: string[] = [];
    for (const { segment } of cutter.segment(line)) {
      if (out.length && SHORT.test(out[out.length - 1])) out[out.length - 1] += segment;
      else out.push(segment);
    }
    return out.map((s) => s.trim()).filter(Boolean);
  });
}

/* ---------------- comparing ---------------- */

export const ENGLISH = /\b(?:the|and|your?|is|are|will|with|this)\b/i;

export interface Check { lost: string[]; added: string[]; lostNot: boolean; strays: string[] }

/** Where the digits of other scripts start: Arabic, Persian and Urdu, Hindi and Marathi, Bengali, Punjabi, Gujarati, Tamil, Telugu, Thai, wide, Odia, Kannada, Malayalam, Burmese, Khmer. */
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xbe6, 0xc66, 0xe50, 0xff10, 0xb66, 0xce6, 0xd66, 0x1040, 0x17e0];
const digits = (s: string) => s.replace(/\p{Nd}/gu, (c) => { const at = c.codePointAt(0)!; const zero = ZEROS.find((z) => at >= z && at < z + 10); return zero ? String(at - zero) : c; });
const NUMBER = /\d+(?:[.,:]\d+)*/g;
/** 9:30 is written 9h30 in French, 9点30分 in Chinese and so on. */
const numbersIn = (s: string) => digits(s).replace(/(\d) ?(?:：|h|giờ|点|點|時|시) ?(\d\d)(?!\d)/g, '$1:$2').match(NUMBER) ?? [];
/** 1,000 and 1.000 are the same number in two countries, and so are 5.00 and 5. But 1.5 is not 15. */
export const bare = (n: string) => (/^\d{1,2}(?:,\d\d)+,\d{3}$/.test(n) ? n.replace(/,/g, '') : n)
  .replace(/(?<!^0)[.,](?=\d{3}(?!\d))/g, '').replace(/[,:]/g, '.').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

/** The start of a day or month name, which survives endings and short forms. Some languages change the name next to a day. */
function stems(lang: string, kind: 'weekday' | 'month', index: number): string[] {
  const list = NAMES[lang]?.[kind === 'month' ? 1 : 0].split(' ').map((n) => fold(n).split('|'));
  // As short as it can be without also standing for another name.
  if (list) return list[index].map((name) => {
    const other = (stem: string) => list.some((l, i) => i !== index && l.some((n) => n.startsWith(stem)));
    for (let n = 4; n < name.length; n++) if (!other(name.slice(0, n))) return name.slice(0, n);
    return other(name) ? `${name}(?![\\p{L}\\p{M}])` : name;
  });
  const date = kind === 'month' ? new Date(Date.UTC(2027, index, 15)) : new Date(Date.UTC(2027, 0, 3 + index));
  return [{}, { day: 'numeric' as const, month: 'long' as const }].map((more) => {
    const all = new Intl.DateTimeFormat(lang, { [kind]: 'long', timeZone: 'UTC', ...more }).formatToParts(date);
    // Chinese, Japanese, Korean and Vietnamese number their months: the unit is part of the name.
    const at = all.findIndex((p) => p.type === kind);
    const name = fold(/^\d+$/.test(all[at].value) ? all[at].value + (all[at + 1]?.value ?? '') : all[at].value).replace(/^(?:วัน|ال)/, '');
    if (lang === 'zh' && kind === 'weekday') return name.slice(-1);
    // Swahili days start alike, and Vietnamese ones too.
    return ['vi', 'sw'].includes(lang) || /\d/.test(name) ? name.trim() : name.slice(0, 4);
  });
}
/** Hebrew and Amharic write "in", "to" and "from" onto the name. */
const ONTO: Record<string, string> = { he: '[ובלכמהש]{0,3}', am: '[በለከየእስ]{0,3}' };
export const isEnglish = (lang: string) => lang.startsWith('en');
const short = (name: string) => `${name.slice(0, 3)}(?:${name.slice(3)}|${name === 'september' ? 't|' : ''}${name === 'tuesday' ? 's|' : ''}${name === 'thursday' ? 'rs?|' : ''})`;
const names = (said: string, lang: string, kind: 'weekday' | 'month', index: number) =>
  // "2月" must not be found inside "12月".
  // Filipino uses the English names too.
  (isEnglish(lang) || lang === 'fil') && new RegExp(`\\b${short((kind === 'month' ? MONTHS : DAYS)[index])}\\b`).test(said)
    || !isEnglish(lang) &&
    // Not in the middle of a word: "mar" is in "llamar". Arabic and languages without spaces join words.
    stems(lang, kind, index).some((n) => new RegExp(`${lang === 'ar' || LANGUAGES[lang].joined ? '(?<!\\d)' : `(?<![\\p{L}\\p{M}\\d])${ONTO[lang] ?? ''}`}${n}${/\d$/.test(n) ? '(?!\\d)' : ''}`, 'u').test(said));

/** Finds numbers, days, months and "not" that are in one text and not in the other. Reads day names and "not" in English originals only. */
export function checkPlain(source: string, plain: string, lang: string, all = source): Check {
  const said = digits(fold(plain)).replace(/(\d) (?=[月日])/g, '$1');
  const has = new Set([...numbersIn(plain).map(bare), ...countsIn(plain, lang)]);
  const lost: { at: number; words: string }[] = [];
  // English words can be numbers elsewhere: "due" is two in Italian, "on" is ten in Turkish.
  const known = new Set((ENGLISH.test(all) ? ['en'] : Object.keys(LANGUAGES)).flatMap((l) => countsIn(all, l)));
  for (const n of numbersIn(all)) known.add(bare(n));
  for (const m of digits(source).matchAll(NUMBER)) {
    const [n] = m;
    // Many countries write 6 pm as 18.
    const late = /^\s*p\.?m\b/i.test(source.slice(m.index + n.length)) && parseInt(n) < 12 ? bare(n.replace(/^\d+/, (h) => String(Number(h) + 12))) : bare(n);
    known.add(late);
    if (!has.has(bare(n)) && !has.has(late)) lost.push({ at: m.index, words: n });
  }
  for (const m of source.matchAll(/\b[a-z]+\b/gi)) {
    const word = m[0].toLowerCase();
    const count = COUNT.indexOf(word) + 1;
    // "One" is usually not a number, as in "the new one".
    if (count > 1 && !has.has(String(count))) lost.push({ at: m.index, words: m[0] });
    if (count === 1) known.add('1');
    // "May" and "March" are only months with a capital letter.
    if (m[0][0] === m[0][0].toLowerCase()) continue;
    const day = DAYS.indexOf(word);
    // "May" at the start of a sentence asks for something: "May I".
    const month = word === 'may' && !/\d/.test(source.slice(Math.max(0, m.index - 4), m.index + 7)) ? -1 : MONTHS.indexOf(word);
    // Some languages write May as the fifth month.
    if (month >= 0) known.add(String(month + 1));
    if ((day >= 0 && !names(said, lang, 'weekday', day)) || (month >= 0 && !names(said, lang, 'month', month))) lost.push({ at: m.index, words: m[0] });
  }
  return {
    lost: [...new Set(lost.sort((a, b) => a.at - b.at).map((l) => l.words))],
    added: [...new Set(numbersIn(plain).filter((n) => !known.has(bare(n))))],
    lostNot: /\b(?:not|no(?!\.)|without|never|cannot|refrain|avoid|prohibited|forbidden)\b|n['’]t\b/i.test(source.replace(/\bnot? (?:less|more|later|earlier|fewer|sooner) than\b|\b(?:no|without) (?:extra |additional )?(?:charge|cost|fee)s?\b/gi, '')) && !LANGUAGES[lang].not.test(fold(plain)),
    strays: strays(plain, lang, all),
  };
}

export const warnings = (c: Check): string[] => [
  ...(c.lost.length ? [`The original says ${and(c.lost)}, and this line may not.`] : []),
  ...(c.added.length ? [`This line says ${and(c.added)}, and the original does not.`] : []),
  ...(c.lostNot ? ['The original has a "not" or "no", and this line may have lost it.'] : []),
  ...(c.strays.length ? [`${and(c.strays.map((w) => `"${w}"`))} ${c.strays.length > 1 ? 'were' : 'was'} not put into this language.`] : []),
];

/** What the writer said that is missing once their message is translated there and back. */
export function lostBack(line: string, back: string, lang: string): string[] {
  const c = checkPlain(line, back, lang);
  return [...c.lost, ...(c.lostNot ? ['the "not"'] : [])];
}

/** The day and month names a text uses, in another language. An AI often leaves these in English. */
export function namesFor(lines: string[], lang: string): string {
  if (!NAMES[lang]) return '';
  const list = [...DAYS.map((d, i) => [d, NAMES[lang][0].split(' ')[i]]), ...MONTHS.map((m, i) => [m, NAMES[lang][1].split(' ')[i]])];
  return list.map(([en, own]) => [`${en[0].toUpperCase()}${en.slice(1)}`, own.split('|')[0]]).filter(([en]) => lines.some((l) => new RegExp(`\\b${en}\\b`).test(l))).map((x) => x.join(' = ')).join(', ');
}

export interface Point { kind: 'do' | 'know'; lines: number[]; plain: string; warn: string[] }
export interface Plain { points: Point[]; words: { word: string; means: string }[]; missed: number[]; dropped: number }

const ITEM = /^\s*(\d{1,2})[.)]\s+/;
/** The lines without the numbers of a list, which are not facts. "5. Mai" on its own is a date, so a list starts at 1 and needs a neighbour. */
function withoutListNumbers(lines: string[]): string[] {
  const at = new Set(lines.flatMap((l) => ITEM.exec(l)?.[1] ?? []).map(Number));
  return lines.map((l) => { const n = Number(ITEM.exec(l)?.[1]); return at.has(1) && (at.has(n - 1) || at.has(n + 1)) ? l.replace(ITEM, '') : l; });
}

/** Numbers from elsewhere in a text are fine in a line, but not in one about a medicine: there an extra number is a dose. */
function warnPoint(source: string, plain: string, lang: string, all: string): string[] {
  const medicine = isMedicine(source);
  const known = medicine ? [source, ...medicineCodes(source).map((c) => `${c.means} ${c.times ?? ''}`)].join(' ') : all;
  return [
    ...(/\[(?:unreadable|cut off)\]/i.test(source) ? [`Part of the original could not be read here. ${medicine ? 'Ask your pharmacist or doctor what it says.' : 'Ask what it says.'}`] : []),
    ...warnings(checkPlain(source, plain, lang, known)),
  ];
}

export function cleanPlain(entries: unknown, lines: string[], lang: string): Plain {
  const out: Plain = { points: [], words: [], missed: [], dropped: 0 };
  const all = ` ${alike(lines.join(' '))} `;
  const facts = withoutListNumbers(lines);
  for (const e of Array.isArray(entries) ? entries : []) {
    if (e?.type === 'word') {
      if (isText(e.word) && isText(e.means) && all.includes(` ${alike(e.word)} `)) out.words.push({ word: e.word.trim().slice(0, 60), means: e.means.trim().slice(0, 200) });
      else out.dropped++;
    } else if (e?.type === 'do' || e?.type === 'know') {
      const used = [...new Set((Array.isArray(e.lines) ? e.lines : [e.lines ?? e.line]).map((n: unknown) => Number(n) - 1))].filter((i): i is number => lines[i as number] !== undefined);
      if (!used.length || !isText(e.plain)) { out.dropped++; continue; }
      const plain = e.plain.trim();
      out.points.push({ kind: e.type, lines: used, plain, warn: warnPoint(used.map((i) => facts[i]).join(' '), plain, lang, facts.join('\n')) });
    }
  }
  out.missed = lines.flatMap((_, i) => (out.points.some((p) => p.lines.includes(i)) ? [] : [i]));
  return out;
}

export const ask = (path: string, send: unknown) => post(path, JSON.stringify(send), 'application/json');
export async function post(path: string, send: BodyInit, type: string): Promise<any> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'content-type': type }, body: send });
  } catch {
    throw new Error('Could not reach the AI. Check your connection and try again.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.error || 'The AI is not available right now.');
  return body;
}

/** The words in a photo, as the AI reads them. */
export const requestPhoto = async (photo: string): Promise<string> => (await ask('/api/photo', { photo })).text;

/** Makes a photo small enough to send. Drawing it again also drops the place and time a phone stores in it. */
export async function shrink(file: File): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => { throw new Error('TRACE cannot open that picture. Try a JPG or PNG, or take a screenshot of it.'); });
  const scale = Math.min(1, 1800 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export interface Reply { line: number; text: string; warn: string[] }
/** One line of the message for every line written, checked like any other. A line the AI skipped is null. */
export function cleanReply(entries: unknown, lines: string[], to: string): (Reply | null)[] {
  const all = Array.isArray(entries) ? entries : [];
  return lines.map((was, i) => {
    const text = all.filter((e) => Number(e?.line) === i + 1 && isText(e.text)).map((e) => e.text.trim()).join(' ');
    return text ? { line: i, text, warn: warnings(checkPlain(was, text, to, lines.join('\n'))) } : null;
  });
}

/** What was written, in the language of the person who will read it. */
export async function requestReply(lines: string[], to: string): Promise<(Reply | null)[]> {
  const reply = cleanReply((await ask('/api/reply', { lines, to })).entries, lines, to);
  if (!reply.some(Boolean)) throw new Error('The AI gave no usable answer. Try again in a minute.');
  return reply;
}

export async function requestPlain(lines: string[], to: string): Promise<Plain> {
  const body = await ask('/api/plain', { lines, to });
  const plain = cleanPlain(body.entries, lines, to);
  if (!plain.points.length) throw new Error('The AI gave no usable answer. Try again in a minute.');
  return plain;
}
