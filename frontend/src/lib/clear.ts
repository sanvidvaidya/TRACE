/** Before you send: words that two careful readers can take in two ways. Plain rules for English, no AI. */
import { dayFor, dayName, DAYS, isDay, MONTHS } from './clashes';

export interface Unclear { at: number; words: string; why: string; /** Clear words to use instead, when the rules know them. */ could: string[] }
interface Rule { re: RegExp; why: string; could?: (m: RegExpMatchArray, today: string) => string[] | null; ok?: (m: RegExpMatchArray, text: string) => boolean }

const DAY = `(?:${DAYS.join('|')})`;
const KNOWN = new Set('OK USA US UK EU UN PDF TV ID AM PM DNA ATM GPS CEO CTO CFO HR IT FAQ PIN SMS URL USB'.split(' '));
const RULES: Rule[] = [
  { re: new RegExp(`\\bnext ${DAY}\\b`, 'gi'), why: 'Some people mean the first one coming up, others the one in the week after.',
    could: (m, today) => { const day = m[0].split(/\s+/)[1]; const [near, far] = [dayFor(day, today), dayFor(m[0], today)]; return !near || !far || near === far ? null : [near, far].map((d) => `on ${dayName(d)}`); } },
  { re: /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d\d))?\b(?!%|\s+(?:of|an?|cups?|tablets?|hours?|pounds?|inch(?:es)?|miles?)\b)/g, why: 'Some countries write the day first, others the month.',
    could: (m) => { const [a, b] = [Number(m[1]), Number(m[2])]; if (a === b || a > 12 || b > 12 || !a || !b || (/[.-]/.test(m[0]) && !m[3])) return null; const y = m[3] ? ` ${m[3].length === 2 ? `20${m[3]}` : m[3]}` : ''; const say = (d: number, mo: number) => `${d} ${MONTHS[mo - 1].replace(/^./, (c) => c.toUpperCase())}${y}`; return [say(a, b), say(b, a)]; } },
  { re: /\b(?:ASAP|as soon as possible|EOD|COB|EOW|end of (?:the )?(?:day|week|month)|in due course|at your earliest convenience|when you get a chance|soon|shortly)\b/gi, why: 'Everybody has a different day or hour in mind. Give one.' },
  { re: /\bbi-?(?:weekly|monthly)\b/gi, why: 'This can mean twice in one, or once in two.', could: (m) => (/week/i.test(m[0]) ? ['every two weeks', 'twice a week'] : ['every two months', 'twice a month']) },
  { re: new RegExp(`\\buntil ${DAY}\\b`, 'gi'), why: 'Is that day still included?', could: (m) => { const day = m[0].split(/\s+/)[1]; return [`up to and including ${day}`, `until the day before ${day}`]; } },
  { re: /\bat (1[0-2]|[1-9])(:\d\d)?(?=\s*(?:$|[.,!?;)\n]|(?:on|tomorrow|today|tonight|and|with|for|in the)\b))/gi, why: 'Morning or evening?', could: (m) => ['am', 'pm'].map((h) => `${m[0]} ${h}`) },
  { re: /\b(?:midnight on|at midnight)\b/gi, why: 'The start of that day, or the end of it?' },
  { re: /\b(?:someone|somebody|anyone|anybody) (?:should|must|needs to|has to|could|can)\b|\b(?:can|could) (?:someone|somebody|anyone|anybody)\b/gi, why: 'Nobody knows it is them. Name one person.' },
  { re: /\b(?:it would be (?:great|nice|good|helpful) if|if possible|no rush,? but|you might want to|maybe you could|perhaps you could)\b/gi, why: 'Is this a must, or can they say no? Many people will hear that they can.' },
  { re: /\b(?:a few|several|a couple of|a lot of|a while)\b/gi, why: 'How many, or how long? Give a number.' },
  { re: /\b(?:better|nicer|smarter|cleaner|properly|quickly|user-friendly)\b/gi, why: 'What should be different when it is done?' },
  { re: /\btable (?:this|that|it|the (?:issue|topic|question|discussion|motion))\b/gi, why: 'In Britain this means talk about it now. In America it means put it off.', could: () => ['discuss it now', 'discuss it later'] },
  { re: /\bnot un\w+/gi, why: 'Two "nots" in one. Say it the short way.' },
  { re: /\b[A-Z]{2,5}\b/g, why: 'Will every reader know these letters? Write the words out once.',
    ok: (m, text) => !KNOWN.has(m[0]) && !text.includes(`(${m[0]})`) && !new RegExp(`\\b${m[0]}\\s*\\(`).test(text) && text.indexOf(m[0]) === m.index && !/\b[A-Z]{2,}\s+$/.test(text.slice(0, m.index)) && !/^\s+[A-Z]{2,}\b/.test(text.slice(m.index! + m[0].length)) },
];

export function unclear(text: string, today: string): Unclear[] {
  if (!isDay(today)) return [];
  const out: Unclear[] = [];
  for (const r of RULES) for (const m of text.matchAll(r.re)) {
    const at = m.index, could = r.could?.(m, today);
    if (could === null || (r.ok && !r.ok(m, text)) || out.some((u) => at < u.at + u.words.length && u.at < at + m[0].length)) continue;
    out.push({ at, words: m[0], why: r.why, could: could ?? [] });
  }
  return out.sort((a, b) => a.at - b.at);
}
export const swap = (text: string, u: Unclear, words: string) => text.slice(0, u.at) + words + text.slice(u.at + u.words.length);
