/**
 * Clashes. The AI only reads who asked, who for, and the words they used for the day.
 * Working out the date and finding what collides is done here, by plain rules.
 */
import { alike, and, bytes, Decision, isText, isTurn, realQuote, Turn } from './meeting';

/** One meeting, chat or email. `said` is the day it happened, as YYYY-MM-DD. */
export interface Talk { label: string; said: string; turns: Turn[] }
export interface Request {
  id: number; line: number; from: string;
  /** Empty when nobody was named. */
  to: string;
  what: string;
  /** Null when no exact day was given. */
  day: string | null;
  when: string; quote: string; source: string; at: number | null;
  /** The word that does not say what finished looks like. */
  unclear: string;
  /** The day is TRACE's suggestion, not something anybody agreed to. */
  suggested?: boolean;
  /** What was answered when a clash about the wording was settled, after the quote. */
  settled?: string;
  /** The day this person gave before they changed it. */
  before?: { day: string; quote: string; source: string; line: number };
}
export interface Difference { about: string; versions: { id: number; says: string }[] }
export type Clash = { key: string; ids: number[] } & (
  | { kind: 'day'; who: string; day: string }
  | { kind: 'versions'; about: string; versions: Difference['versions'] }
  | { kind: 'unclear'; word: string });

export const MAX_TALKS = 10;

/* ---------------- days ---------------- */

export const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'twenty-first', 'twenty-second', 'twenty-third', 'twenty-fourth', 'twenty-fifth', 'twenty-sixth', 'twenty-seventh', 'twenty-eighth', 'twenty-ninth', 'thirtieth', 'thirty-first'];
export const COUNT = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const MONTH = `(${MONTHS.map((m) => (m.length > 4 ? `${m.slice(0, 3)}(?:${m.slice(3)})?` : m)).join('|')})`;

const date = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(+date(v)) && iso(date(v)) === v;
export const plus = (day: string, n: number) => { const d = date(day); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const weekday = (day: string) => date(day).getUTCDay();
const monday = (day: string) => plus(day, -((weekday(day) + 6) % 7));
export const dayName = (day: string, style: 'long' | 'short' = 'long') =>
  date(day).toLocaleDateString('en-GB', { weekday: style, day: 'numeric', month: style, timeZone: 'UTC' }).replace(',', '');

/** The date meant by words like "by Tuesday", counted from the day they were said. Null when they do not name one day. */
export function dayFor(words: string, said: string): string | null {
  const text = words.toLowerCase();
  if (/\bweeks? (?:from|after)\b/.test(text)) return null;
  if (/\bday after tomorrow\b/.test(text)) return plus(said, 2);
  const exact = (month: number, day: number) => {
    for (const year of [0, 1]) {
      const d = `${Number(said.slice(0, 4)) + year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (isDay(d) && d >= said) return d;
    }
    return null;
  };
  // Longest first, so "twenty-first" is not read as "first".
  const numbered = [...NTH].reverse().reduce((t, w) => t.replace(new RegExp(`\\b${w}\\b(?=\\s+(?:of\\s+)?${MONTH}\\b)`, 'g'), `${NTH.indexOf(w) + 1}`), text);
  const m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b`).exec(numbered);
  const n = m ? null : new RegExp(`\\b${MONTH}\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\b`).exec(numbered);
  if (m || n) return exact(MONTHS.findIndex((x) => x.startsWith((m ? m[2] : n![1]).slice(0, 3))), Number(m ? m[1] : n![2]));
  const the = /\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(text);
  if (the) {
    const month = Number(said.slice(5, 7)) - 1;
    const here = exact(month, Number(the[1]));
    return here?.slice(0, 7) === said.slice(0, 7) && !/\bnext month\b/.test(text) ? here : exact((month + 1) % 12, Number(the[1]));
  }
  const named = DAYS.filter((d) => new RegExp(`\\b${d}\\b`).test(text));
  if (named.length > 1) return null;
  if (named.length) {
    const target = DAYS.indexOf(named[0]);
    if (/\bnext\b/.test(text)) return plus(monday(said), 7 + ((target + 6) % 7));
    return plus(said, (target - weekday(said) + 7) % 7 || 7);
  }
  if (/\btomorrow\b/.test(text)) return plus(said, 1);
  if (/\b(?:today|tonight|eod|end of (?:the )?day)\b/.test(text)) return said;
  if (/\bend of (?:the )?month\b/.test(text)) { const d = date(said); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); }
  if (/\b(?:end of (?:the |this )?week|this week|eow)\b/.test(text)) return [0, 6].includes(weekday(said)) ? null : plus(monday(said), 4);
  const inDays = /\bin (\d{1,2}|[a-z]+) days?\b/.exec(text);
  const count = inDays ? Number(inDays[1]) || COUNT.indexOf(inDays[1]) + 1 : 0;
  return count ? plus(said, count) : null;
}

/** The working week around a day, plus any other day that has something on it. */
export function week(day: string, busy: string[]): string[] {
  const start = monday(day);
  return [...new Set([...[0, 1, 2, 3, 4].map((n) => plus(start, n)), ...busy.filter((d) => d >= start)])].sort();
}

/* ---------------- checking the AI ---------------- */

/** A call says "Sam Lee" and a chat says "Sam". That is one person, unless there is a second Sam. */
export function oneName(talks: Talk[]): Talk[] {
  const all = [...new Set(talks.flatMap((t) => t.turns.map((x) => x.who)))];
  const full = (who: string) => {
    const longer = all.filter((x) => alike(x).startsWith(`${alike(who)} `));
    return /\s/.test(who.trim()) || longer.length !== 1 ? who : longer[0];
  };
  return talks.map((t) => ({ ...t, turns: t.turns.map((x) => ({ ...x, who: full(x.who) })) }));
}

/** Every line of every conversation, numbered from one end to the other. */
export const joinTalks = (talks: Pick<Talk, 'turns'>[]) => talks.flatMap((t, talk) => t.turns.map((turn) => ({ ...turn, talk })));
export function talksForModel(talks: Pick<Talk, 'turns'>[]): string {
  let line = 0;
  return talks.map((t, i) => [`--- Conversation ${i + 1} ---`, ...t.turns.map((x) => `${++line} ${x.who}: ${x.text}`)].join('\n')).join('\n');
}
export const areTalks = (v: unknown): v is Pick<Talk, 'turns'>[] =>
  Array.isArray(v) && v.length > 0 && v.length <= MAX_TALKS && v.every((t) => Array.isArray(t?.turns) && t.turns.length > 0 && t.turns.every(isTurn));

const PRONOUN = /^(?:you|me|i|we|us|they|them|he|she|him|her|it|someone|somebody|anyone|nobody|unknown|none)$/i;
const has = (text: string, words: string) => ` ${alike(text)} `.includes(` ${alike(words)} `);

export interface Found { requests: Request[]; differs: Difference[]; dropped: number; cut?: boolean }

/** Keeps only what the conversations back up. The person asking and the date never come from the model. */
export function cleanRequests(entries: unknown, talks: Talk[], cut = false): Found {
  const list: any[] = Array.isArray(entries) ? entries : [];
  const lines = joinTalks(talks);
  const speakers = [...new Set(lines.map((l) => l.who))];
  const requests: Request[] = [];
  const kept = new Map<unknown, number>();
  let dropped = 0;

  const person = (name: unknown): string => {
    if (!isText(name) || PRONOUN.test(name.trim())) return '';
    const known = speakers.filter((s) => alike(s) === alike(name));
    const first = known.length ? known : speakers.filter((s) => alike(s).split(' ')[0] === alike(name));
    if (first.length === 1) return first[0];
    return lines.some((l) => has(l.text, name)) ? name.trim().slice(0, 40) : '';
  };

  /** "Finn, the letter goes out Tuesday" names Finn. */
  const opensWith = (text: string, from: string) => {
    const name = /^(?:(?:hi|hey|hello|ok|okay|and|so|morning)\s+)?@?([^,:]{1,40})[,:]/i.exec(text)?.[1];
    const who = person(name);
    return speakers.includes(who) && who !== from ? who : '';
  };

  for (const e of list) {
    if (e?.type !== 'request') continue;
    const near = [0, -1, 1, -2, 2, -3, 3].map((d) => e.line - 1 + d).filter((i) => lines[i]);
    let line = -1;
    let quote: string | null = null;
    if (isText(e.quote) && isText(e.what)) for (const i of near) if ((quote = realQuote(e.quote, lines[i].text))) { line = i; break; }
    if (!quote) { dropped++; continue; }
    const { who: from, talk, at, text } = lines[line];
    const to = person(e.to) || opensWith(text, from);
    if (to === from) { dropped++; continue; }
    const close = near.filter((i) => lines[i].talk === talk);
    const when = isText(e.when) && close.some((i) => has(lines[i].text, e.when)) ? e.when.trim().slice(0, 60) : '';
    const what = e.what.trim().slice(0, 80);
    const day = dayFor(when, talks[talk].said);
    const unclear = isText(e.unclear) && has(text, e.unclear) ? e.unclear.trim().slice(0, 40) : '';
    // Asked again: one request, and the last day they gave counts.
    const same = requests.findIndex((r) => r.from === from && r.to === to && alike(r.what) === alike(what));
    const id = same < 0 ? requests.length + 1 : requests[same].id;
    const next: Request = { id, line, from, to, what, day, when, quote, source: talks[talk].label, at, unclear };
    kept.set(e.id, id);
    if (same < 0) { requests.push(next); continue; }
    const old = requests[same];
    const order = (i: number) => `${talks[lines[i].talk].said} ${String(i).padStart(6, '0')}`;
    const later = order(line) > order(old.line);
    const [now, then] = day && (!old.day || later) ? [next, old] : [old, next];
    const before = then.day && then.day !== now.day ? { day: then.day, quote: then.quote, source: then.source, line: then.line } : now.before ?? then.before;
    requests[same] = { ...now, ...(before ? { before } : {}) };
  }

  const differs = list.flatMap((e): Difference[] => {
    if (e?.type !== 'differs' || !isText(e.about) || !Array.isArray(e.ids) || !Array.isArray(e.says)) return [];
    const versions = e.ids.flatMap((id: unknown, i: number) => (kept.has(id) && isText(e.says[i]) ? [{ id: kept.get(id)!, says: e.says[i].trim().slice(0, 60) }] : []));
    if (new Set(versions.map((v: any) => v.id)).size === versions.length && new Set(versions.map((v: any) => alike(v.says))).size > 1) return [{ about: e.about.trim().slice(0, 60), versions }];
    dropped++;
    return [];
  });
  return { requests, differs, dropped, ...(cut ? { cut } : {}) };
}

/* ---------------- finding and settling ---------------- */

/** One person asking twice is not a clash: they know what they asked for. */
export function clashesIn(requests: Request[], differs: Difference[]): Clash[] {
  const days = new Map<string, Request[]>();
  for (const r of requests) if (r.to && r.day) days.set(`${r.to}|${r.day}`, [...(days.get(`${r.to}|${r.day}`) ?? []), r]);
  const full = [...days.values()]
    .filter((g) => new Set(g.map((r) => r.from)).size > 1 && new Set(g.map((r) => alike(r.what))).size > 1)
    .sort((a, b) => b.length - a.length || a[0].day!.localeCompare(b[0].day!))
    .map((g): Clash => ({ kind: 'day', key: `day ${g.map((r) => r.id)} ${g[0].to} ${g[0].day}`, ids: g.map((r) => r.id), who: g[0].to, day: g[0].day! }));
  const alive = (id: number) => requests.some((r) => r.id === id);
  const versions = differs.filter((d) => d.versions.every((v) => alive(v.id)))
    .map((d): Clash => ({ kind: 'versions', key: `versions ${d.versions.map((v) => v.id)} ${d.about}`, ids: d.versions.map((v) => v.id), ...d }));
  const unclear = requests.filter((r) => r.unclear).map((r): Clash => ({ kind: 'unclear', key: `unclear ${r.id}`, ids: [r.id], word: r.unclear }));
  return [...full, ...versions, ...unclear];
}

/** The first working day after this one, or from it, with nothing on it. */
export function nextFree(requests: Request[], who: string, day: string, from = false): string {
  let next = from ? day : plus(day, 1);
  while ([0, 6].includes(weekday(next)) || requests.some((r) => r.to === who && r.day === next)) next = plus(next, 1);
  return next;
}

/** Answers by clash key: the id that comes first, the version that is right, or what the unclear word means. */
export type Answers = Record<string, string>;

export function applied(requests: Request[], clashes: Clash[], answers: Answers): Request[] {
  let out = requests;
  for (const c of clashes) {
    const answer = answers[c.key];
    if (!answer) continue;
    if (c.kind === 'day') {
      let next = c.day;
      for (const id of c.ids) {
        if (String(id) === answer) continue;
        const day = next = nextFree(out, c.who, next);
        out = out.map((r) => (r.id === id ? { ...r, day, suggested: true } : r));
      }
    } else out = out.map((r) => (c.ids.includes(r.id) ? { ...r, what: `${r.what}: ${answer}`, settled: answer, unclear: c.kind === 'unclear' ? '' : r.unclear } : r));
  }
  return out;
}

export const askers = (c: Clash, requests: Request[]) => [...new Set(requests.filter((r) => c.ids.includes(r.id)).map((r) => r.from))];

const NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
/** The problem in one line, and the question that settles it. */
export function saysClash(c: Clash, requests: Request[]): { title: string; question: string } {
  if (c.kind === 'day') { const n = askers(c, requests).length; return { title: `${NUMBER[n] ?? n} people want ${c.who} on ${DAYS[weekday(c.day)].replace(/^./, (x) => x.toUpperCase())}`, question: 'Which one comes first?' }; }
  if (c.kind === 'versions') return { title: `${NUMBER[c.versions.length] ?? c.versions.length} versions of one thing: ${c.about}`, question: 'Which version is right?' };
  return { title: `Nobody said what "${c.word}" means`, question: `What does "${c.word}" mean here?` };
}

/** One message to everybody who caused the clash, so the person doing the work does not have to choose. */
export function noteForClash(c: Clash, requests: Request[]): string {
  const mine = c.ids.flatMap((id) => requests.filter((r) => r.id === id));
  const to = and(askers(c, requests));
  if (c.kind === 'day') return [`${to}: ${c.who} has ${mine.length} requests for ${dayName(c.day)}.`, ...mine.map((r) => `- ${r.what} (${r.from}: "${r.quote}")`), 'Which one comes first? And when do you need the others?'].join('\n');
  if (c.kind === 'versions') return [`${to}: there are different versions of this: ${c.about}.`, ...mine.map((r) => `- ${r.to || 'The room'} was told: ${c.versions.find((v) => v.id === r.id)!.says} (${r.from}: "${r.quote}")`), 'Which version is right?'].join('\n');
  return `${to}: you said "${mine[0].quote}"\nWhat should be different when it is done? "${c.word}" could mean several things.`;
}

/** So a request can join the plan the same way a meeting decision does. */
export const asDecision = (r: Request): Decision => ({
  id: r.id, line: r.line, at: r.at, who: r.from, quote: r.quote, answers: [], owner: r.to, source: r.source, settled: r.settled,
  text: `${r.to || 'Somebody'} must deliver: ${r.what}${r.day ? `, by ${dayName(r.day)}${r.suggested ? ' (suggested date)' : ''}` : ''}.`,
});

export const tooLong = (talks: Pick<Talk, 'turns'>[], max: number) => bytes(talksForModel(talks)) > max;

export async function requestClashes(talks: Talk[]): Promise<Found> {
  let res: Response;
  try {
    res = await fetch('/api/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ talks: talks.map((t) => ({ turns: t.turns.map(({ who, text }) => ({ who, text })) })) }) });
  } catch {
    throw new Error('Could not reach the AI. Check your connection and try again.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body?.entries)) throw new Error(body?.error || 'The AI is not available right now.');
  return cleanRequests(body.entries, talks, !!body.cut);
}
