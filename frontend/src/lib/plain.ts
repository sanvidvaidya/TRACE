/**
 * Plain words. TRACE numbers the sentences, the AI says which ones each simple line stands for, and plain rules
 * compare the two. So the original is always the real one, and a skipped sentence cannot go unnoticed.
 */
import { COUNT, DAYS, MONTHS } from './clashes';
import { alike, and, isText } from './meeting';

/** The languages the model's makers support. */
export const LANGUAGES: Record<string, { name: string; own: string; not: RegExp }> = {
  en: { name: 'English', own: 'English', not: /\b(?:not|no|never|none|nothing|cannot|without|avoid|stop|unable|forbidden)\b|n['’]t\b/i },
  hi: { name: 'Hindi', own: 'हिन्दी', not: /नहीं|(?:^|\s)न(?:\s|$)|(?:^|\s)ना(?:\s|$)|मत|बिना|मना|वर्जित/ },
  es: { name: 'Spanish', own: 'Español', not: /(?:^|[^\p{L}])(?:no|nunca|nada|ning\p{L}*|sin|ni|evit\p{L}*|prohibid\p{L}*)(?![\p{L}])/iu },
  fr: { name: 'French', own: 'Français', not: /(?:^|[^\p{L}])(?:ne|n['’]\p{L}+|pas|jamais|rien|aucun\p{L}*|sans|évite\p{L}*|interdit\p{L}*)(?![\p{L}])/iu },
  de: { name: 'German', own: 'Deutsch', not: /\b(?:nicht|kein\p{L}*|nie|niemals|nichts|ohne|verboten|vermeide\p{L}*)\b/iu },
  it: { name: 'Italian', own: 'Italiano', not: /(?:^|[^\p{L}])(?:non|mai|niente|nessun\p{L}*|senza|evit\p{L}*|vietat\p{L}*)(?![\p{L}])/iu },
  pt: { name: 'Portuguese', own: 'Português', not: /(?:^|[^\p{L}])(?:não|nunca|nada|nenhum\p{L}*|sem|nem|evit\p{L}*|proibid\p{L}*)(?![\p{L}])/iu },
  th: { name: 'Thai', own: 'ไทย', not: /ไม่|ห้าม|อย่า|งด|ปราศจาก/ },
};
/** Two to ten in each language. */
const COUNTS: Record<string, string[]> = Object.fromEntries(Object.entries({
  en: COUNT.slice(1).join(' '), hi: 'दो तीन चार पांच|पाँच छह|छः|छ सात आठ नौ दस', es: 'dos tres cuatro cinco seis siete ocho nueve diez', fr: 'deux trois quatre cinq six sept huit neuf dix',
  de: 'zwei drei vier fünf sechs sieben acht neun zehn', it: 'due tre quattro cinque sei sette otto nove dieci', pt: 'dois|duas três quatro cinco seis sete oito nove dez', th: 'สอง สาม สี่ ห้า หก เจ็ด แปด เก้า สิบ',
}).map(([lang, words]) => [lang, words.split(' ')]));
/** Numbers written as words. Thai puts no spaces between words, so there a part of the text is enough. */
const countsIn = (text: string, lang: string) => {
  const words = new Set(text.toLowerCase().split(/[^\p{L}\p{M}]+/u));
  return COUNTS[lang].flatMap((ways, i) => (ways.split('|').some((w) => (lang === 'th' ? text.includes(w) : words.has(w))) ? [String(i + 2)] : []));
};
export const isLanguage = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(LANGUAGES, v);
export const MAX_CHARS = 6000;
const MAX_LINES = 120;
export const areLines = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.length <= MAX_LINES && v.every(isText) && v.join('').length <= MAX_CHARS;

const SHORT = /(?:^|\s)(?:mr|mrs|ms|dr|prof|st|no|nr|approx|e\.g|i\.e|etc|vs|tel|ext)\.\s*$/i;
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

export interface Check { lost: string[]; added: string[]; lostNot: boolean }

/** 1,000 and 1.000 are the same number written in two countries, so only the digits count. Hindi and Thai digits become 0 to 9. */
/** Hindi letters can be written with or without a dot below. */
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\u093c/g, '').normalize('NFC');
const digits = (s: string) => s.replace(/[०-९๐-๙]/g, (c) => String((c.codePointAt(0)! - (c < '๐' ? 0x966 : 0xe50)) % 10));
const numbersIn = (s: string) => (digits(s).match(/\d+(?:[.,:]\d+)*/g) ?? []);
const bare = (n: string) => n.replace(/\D/g, '');

/** The first letters of a day or month in a language, which survive endings and short forms. */
function stem(lang: string, kind: 'weekday' | 'month', index: number): string {
  const day = kind === 'month' ? new Date(Date.UTC(2027, index, 15)) : new Date(Date.UTC(2027, 0, 3 + index));
  const name = day.toLocaleDateString(lang, { [kind]: 'long', timeZone: 'UTC' });
  return fold(name).replace(/^วัน/, '').slice(0, lang === 'th' ? 4 : 3);
}

/** Finds numbers, days, months and "not" that are in one text and not in the other. Reads day names and "not" in English originals only. */
export function checkPlain(source: string, plain: string, lang: string, all = source): Check {
  const said = fold(plain);
  const has = new Set([...numbersIn(plain).map(bare), ...countsIn(plain, lang)]);
  const lost: { at: number; words: string }[] = [];
  const known = new Set(Object.keys(COUNTS).flatMap((l) => countsIn(all, l)));
  for (const n of numbersIn(all)) known.add(bare(n));
  for (const m of digits(source).matchAll(/\d+(?:[.,:]\d+)*/g)) {
    const [n] = m;
    // Many countries write 6 pm as 18.
    const [hour, ...rest] = n.split(/[:.]/);
    const late = /^\s*p\.?m\b/i.test(source.slice(m.index + n.length)) && Number(hour) < 12 ? [Number(hour) + 12, ...rest].join('') : bare(n);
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
    if ((day >= 0 && !said.includes(stem(lang, 'weekday', day))) || (month >= 0 && !said.includes(stem(lang, 'month', month)))) lost.push({ at: m.index, words: m[0] });
  }
  return {
    lost: [...new Set(lost.sort((a, b) => a.at - b.at).map((l) => l.words))],
    added: [...new Set(numbersIn(plain).filter((n) => !known.has(bare(n))))],
    lostNot: /\b(?:not|never|cannot|refrain|avoid|prohibited|forbidden)\b|n['’]t\b/i.test(source.replace(/\bnot (?:less|more|later|earlier|fewer) than\b/gi, '')) && !LANGUAGES[lang].not.test(plain),
  };
}

export const warnings = (c: Check): string[] => [
  ...(c.lost.length ? [`The original says ${and(c.lost)}, and this line may not.`] : []),
  ...(c.added.length ? [`This line says ${and(c.added)}, and the original does not.`] : []),
  ...(c.lostNot ? ['The original says not to do something, and this line may have lost that.'] : []),
];

export interface Point { kind: 'do' | 'know'; lines: number[]; plain: string; warn: string[] }
export interface Plain { points: Point[]; words: { word: string; means: string }[]; missed: number[]; dropped: number }

export function cleanPlain(entries: unknown, lines: string[], lang: string): Plain {
  const out: Plain = { points: [], words: [], missed: [], dropped: 0 };
  const all = ` ${alike(lines.join(' '))} `;
  for (const e of Array.isArray(entries) ? entries : []) {
    if (e?.type === 'word') {
      if (isText(e.word) && isText(e.means) && all.includes(` ${alike(e.word)} `)) out.words.push({ word: e.word.trim().slice(0, 60), means: e.means.trim().slice(0, 200) });
      else out.dropped++;
    } else if (e?.type === 'do' || e?.type === 'know') {
      const used = [...new Set((Array.isArray(e.lines) ? e.lines : [e.lines ?? e.line]).map((n: unknown) => Number(n) - 1))].filter((i): i is number => lines[i as number] !== undefined);
      if (!used.length || !isText(e.plain)) { out.dropped++; continue; }
      const plain = e.plain.trim();
      out.points.push({ kind: e.type, lines: used, plain, warn: warnings(checkPlain(used.map((i) => lines[i]).join(' '), plain, lang, lines.join('\n'))) });
    }
  }
  out.missed = lines.flatMap((_, i) => (out.points.some((p) => p.lines.includes(i)) ? [] : [i]));
  return out;
}

export async function requestPlain(lines: string[], to: string): Promise<Plain> {
  let res: Response;
  try {
    res = await fetch('/api/plain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lines, to }) });
  } catch {
    throw new Error('Could not reach the AI. Check your connection and try again.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body?.entries)) throw new Error(body?.error || 'The AI is not available right now.');
  const plain = cleanPlain(body.entries, lines, to);
  if (!plain.points.length) throw new Error('The AI gave no usable answer. Try again in a minute.');
  return plain;
}
