/**
 * Follow the message. Compares each retelling with the one before it by plain rules: numbers with their units, days,
 * "not", and small words such as "may", "only" and "at least". No AI, and nothing leaves the browser.
 */
import { COUNT, DAYS, MONTHS } from './clashes';
import { and } from './meeting';
import { bare, sentences } from './plain';

export interface Step { who: string; text: string }
export interface Changed { was: string; now: string; why: string[] }
export interface Compared { changed: Changed[]; gone: string[]; added: string[] }
export interface Followed { people: string[]; steps: Compared[]; whole: Compared; /** The first retelling that differs, or -1. */ first: number }

export const MAX_STEPS = 8;
export const differs = (c: Compared) => c.changed.length + c.gone.length + c.added.length > 0;

/* ---------------- numbers and days ---------------- */

type Fact = { words: string; at: number } & ({ kind: 'number'; value: string; unit: string } | { kind: 'time' | 'day' | 'month'; value: string });
const UNITS: [string, RegExp][] = [
  ['minute', /^min(?:ute)?s?$/], ['hour', /^h(?:ou)?rs?$|^h$/], ['day', /^days?$/], ['week', /^weeks?$/], ['month', /^months?$/], ['year', /^years?$/], ['time', /^times$/],
  ['mg', /^mg$|^milligrams?$/], ['mcg', /^mcg$|^µg$|^micrograms?$/], ['g', /^g$|^grams?$/], ['kg', /^kg$|^kilos?$|^kilograms?$/], ['ml', /^ml$|^millilit(?:re|er)s?$/], ['l', /^l$|^lit(?:re|er)s?$/],
  ['%', /^%$|^percent$/], ['$', /^\$$|^dollars?$/], ['€', /^€$|^euros?$/], ['£', /^£$|^pounds?$/], ['₹', /^₹$|^rupees?$/],
];
const unitOf = (word = '') => UNITS.find(([, re]) => re.test(word.toLowerCase()))?.[0] ?? '';
const names = (list: string[]) => list.map((n) => `${n[0].toUpperCase()}${n.slice(1, 3)}(?:${n.slice(3)}${n === 'september' ? '|t' : n === 'tuesday' ? '|s' : n === 'thursday' ? '|rs?' : ''})?`).join('|');
const FACT = new RegExp(String.raw`\b(\d{1,2})(?:[:.](\d\d))?\s*([ap])\.?m\b|\b(\d{1,2}):(\d\d)\b|(?:([$€£₹])\s?)?(?<![\w.,])(\d+(?:[.,]\d+)*|(?:${COUNT.slice(1).join('|')})\b)(?=(?:[\s-]?(%|[a-zµ]+))?)|\b(twice|once(?= (?:a|an|per|every|daily)\b)|(?<!\b(?:twice|times|once|the|a|your|our) )(?:daily|every day))\b|\b(${names(DAYS)})\b|\b(${names(MONTHS)})\b`, 'gi');

function facts(text: string): Fact[] {
  return [...text.matchAll(FACT)].flatMap((m): Fact[] => {
    const [all, h, min, half, h24, min24, money, n, word, twice, day, month] = m;
    const at = m.index;
    if (h) return [{ kind: 'time', value: `${(Number(h) % 12) + (/p/i.test(half) ? 12 : 0)}:${min ?? '00'}`, words: all, at }];
    if (h24) return [{ kind: 'time', value: `${Number(h24)}:${min24}`, words: all, at }];
    if (twice) return [{ kind: 'number', value: /^t/i.test(twice) ? '2' : '1', unit: 'time', words: all, at }];
    if (n) {
      const unit = unitOf(money ?? word);
      const count = COUNT.indexOf(n.toLowerCase()) + 1;
      return [{ kind: 'number', value: count ? String(count) : bare(n), unit, words: money ? `${money}${n}` : unit ? `${n}${/^[\s-]/.test(text.slice(at + all.length)) ? ' ' : ''}${word}` : n, at }];
    }
    // "may" and "sat" are only names with a capital letter.
    const name = day ?? month;
    if (name[0] !== name[0].toUpperCase()) return [];
    if (name === 'May' && !/\d/.test(text.slice(Math.max(0, at - 4), at + 7))) return [];
    return [{ kind: day ? 'day' : 'month', value: name.toLowerCase().slice(0, 3), words: all, at }];
  });
}

const same = (a: Fact, b: Fact): boolean => {
  if (a.kind === 'number' && b.kind === 'number') return a.value === b.value && (!a.unit || !b.unit || a.unit === b.unit);
  // "at 3" and "at 3 pm".
  if (a.kind === 'number' && b.kind === 'time') return !a.unit && b.value.endsWith(':00') && parseInt(b.value) % 12 === Number(a.value) % 12;
  if (a.kind === 'time' && b.kind === 'number') return same(b, a);
  return a.kind === b.kind && a.value === b.value;
};
const without = (a: Fact[], b: Fact[]) => [...new Set(a.filter((x) => !b.some((y) => same(x, y))).map((x) => x.words))];

/* ---------------- small words that carry the meaning ---------------- */

const N = String.raw`(?=\s+(?:[$€£₹]?\d|(?:${COUNT.join('|')})\b))`;
/** The words that count, and others that say nearly the same. */
const SMALL: [RegExp, RegExp?][] = [
  [/\b(?:not|no(?!\.)|never|without|cannot)\b|n['’]t\b/i, /\b(?:avoid|refrain|forbidden|prohibited|stay away|none|nothing)\b/i],
  [/\b(?:may(?!\s+\d)|might|could|possibly|perhaps|probably|likely|maybe)\b/, /\b(?:can|possible|suggests?|perhaps|maybe|some|appears?|seems?)\b/i],
  [/\bat least\b|\bno (?:less|fewer) than\b|\bminimum\b/i, /\bor more\b|\bmore than\b|\bover\b/i],
  [/\bup to\b|\bat most\b|\bno more than\b|\bmaximum\b/i, /\bor less\b|\bless than\b|\bunder\b|\bwithin\b/i],
  [new RegExp(String.raw`\b(?:about|around|roughly|approximately|nearly|almost)${N}`, 'i'), /\bor so\b|\bish\b/i],
  [/\bor (?:sooner|earlier|later|more|less)\b/i, /\b(?:at least|at most|up to|minimum|maximum|no (?:more|less|later|earlier) than|sooner|earlier|within|before|over|under)\b/i],
  [/\bonly\b/i, /\b(?:just|except|solely|nothing but)\b/i],
  [/\b(?:if|unless)\b/i, /\b(?:when|whenever|in case|should you|except)\b/i],
];
/** "No later than Friday" does not say no to anything. */
const plainly = (s: string) => s.replace(/\bno (?:later|sooner|earlier) than\b/gi, 'by').replace(/\bno (?=(?:less|fewer|more) than\b)/gi, 'no-');
const small = (was: string, now: string): string[] => SMALL.flatMap(([core, near], i) => {
  const [a, b] = i ? [was, now] : [plainly(was).replace(/no-/g, ''), plainly(now).replace(/no-/g, '')];
  const [x, y] = [core.exec(a)?.[0], core.exec(b)?.[0]];
  const says = (w: string) => `"${i ? w.toLowerCase() : 'not'}"`;
  if (x && !y && !near?.test(b)) return [`${says(x)} is gone`];
  if (y && !x && !near?.test(a)) return [`${says(y)} is new`];
  return [];
});

/* ---------------- comparing ---------------- */

const COMMON = new Set('a an the to of in on at by for from and or but is are was were be been do does did not no never it its this that these those you your we our us i me my he she they them his her their with as so if will would can could may might must should have has had only please than'.split(' '));
const topic = (s: string) => new Set((s.toLowerCase().match(/\p{L}+/gu) ?? []).filter((w) => !COMMON.has(w) && !COUNT.includes(w)).map((w) => (w.length > 4 ? w.replace(/(?:ing|ed|es|s)$/, '') : w)));
const alike = (a: Set<string>, b: Set<string>) => { const least = Math.min(a.size, b.size); return least ? [...a].filter((w) => b.has(w)).length / least : 0; };

export function step(before: string, after: string): Compared {
  const was = sentences(before), now = sentences(after);
  const a = was.map(topic), b = now.map(topic);
  const best = (x: Set<string>, list: Set<string>[]) => list.reduce((top, y, i) => { const score = alike(x, y); return score > top.score ? { i, score } : top; }, { i: -1, score: 0.49 }).i;
  // Which sentences belong together: one can become two, and two can become one.
  const group = was.map((_, i) => i);
  const into = now.map((_, j) => best(b[j], a));
  was.forEach((_, i) => {
    if (into.includes(i)) return;
    const j = best(a[i], b);
    if (j < 0) return;
    if (into[j] < 0) into[j] = i; else { const [keep, drop] = [group[into[j]], group[i]]; group.forEach((g, k) => { if (g === drop) group[k] = keep; }); }
  });
  const out: Compared = { changed: [], gone: [], added: now.filter((_, j) => into[j] < 0) };
  for (const g of new Set(group)) {
    const old = was.filter((_, i) => group[i] === g).join(' ');
    const fresh = now.filter((_, j) => into[j] >= 0 && group[into[j]] === g).join(' ');
    if (!fresh) { out.gone.push(...was.filter((_, i) => group[i] === g)); continue; }
    const [x, y] = [facts(old), facts(fresh)];
    const lost = without(x, y), extra = without(y, x);
    const says = (list: string[]) => and(list.map((w) => `"${w}"`));
    const why = [
      ...(lost.length && extra.length ? [`${says(lost)} became ${says(extra)}`] : lost.length ? [`${says(lost)} ${lost.length > 1 ? 'are' : 'is'} gone`] : extra.length ? [`${says(extra)} ${extra.length > 1 ? 'are' : 'is'} new`] : []),
      ...small(old, fresh),
    ];
    if (why.length) out.changed.push({ was: old, now: fresh, why });
  }
  return out;
}

export function follow(all: Step[]): Followed {
  const list = all.filter((s) => s.text.trim());
  const steps = list.slice(1).map((s, i) => step(list[i].text, s.text));
  return { people: list.map((s, i) => s.who.trim() || `Person ${i + 1}`), steps, whole: step(list[0]?.text ?? '', list[list.length - 1]?.text ?? ''), first: steps.findIndex(differs) };
}

/** A message for the last person, with the first version of what changed. */
export const noteForLast = (f: Followed): string => [
  `${f.people[f.people.length - 1]}: some of this changed on its way to you. ${f.people[0]} said:`,
  ...f.whole.changed.map((c) => `- ${c.was}`), ...f.whole.gone.map((s) => `- ${s}`),
  'Please go by these words.',
].join('\n');
