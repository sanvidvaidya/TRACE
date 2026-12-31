/**
 * Meetings. Reads a transcript in the browser, checks what the AI says about it
 * against the words that were really said, and turns settled decisions into requirements.
 */
import { TraceNode } from '../types/trace';
import { ImportResult } from './parsers';
import { shortTitle } from './readinessEngine';

/** One person talking, until somebody else does. Times are seconds from the start. */
export interface Turn { who: string; text: string; at: number | null; end: number | null }
export interface Person { name: string; role: string }
export interface Transcript { turns: Turn[]; people: Person[] }

export type Kind = 'same' | 'question' | 'none' | 'different';
export interface Answer { who: string; line: number; kind: Exclude<Kind, 'none'>; quote: string; heard: string }
export interface Decision { id: number; line: number; at: number | null; who: string; quote: string; text: string; answers: Answer[]; owner?: string; source?: string; settled?: string }
export interface Task { line: number; who: string; quote: string; text: string }
export interface Meeting {
  decisions: Decision[];
  tasks: Task[];
  /** Entries left out because they did not match the transcript. */
  dropped: number;
  /** Set when the AI ran out of room: nothing from this line on was read. */
  stoppedAt?: number;
}

/** About an hour of talk. The model reads 24,000 tokens at most, and the answer needs 4,000 of them. */
export const MAX_BYTES = 54_000;
export const UNNAMED = 'Unnamed voice';
const MAX_DECISIONS = 20;

/* ---------------- reading ---------------- */

const CLOCK = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}`;
const CUE = new RegExp(String.raw`^(${CLOCK})(?:[.,]\d+)?\s*-->\s*(${CLOCK})`);
const NAME = String.raw`\p{L}[\p{L}\p{M}\d.'’\- ]{0,40}?(?:\s*\([^()]{1,40}\))?`;
const SAYS = new RegExp(String.raw`^(${NAME})\s*:\s+(\S.*)$`, 'u');
/** "[Priya] 09:31:02" or "Priya Shah  0:05", with the words on the lines below. */
const HEAD = new RegExp(String.raw`^\[?(${NAME})\]?\s+[[(]?(${CLOCK})(?:\s*([ap])m)?[\])]?$`, 'iu');
const TIMED = new RegExp(String.raw`^[[(]?(${CLOCK})(?:[.,]\d+)?(?:\s*([ap])m)?[\])]?\s+(\S.*)$`, 'i');
const NOT_A_NAME = /^(?:note|notes|action|actions|action items?|decisions?|to ?do|agenda|summary|date|time|title|topic|subject|attendees|participants|problem|why|owner|priority|given|when|then|and|but|https?|ac \d+)$/i;

const seconds = (clock: string, half?: string) => {
  const [first, ...rest] = clock.split(':').map(Number);
  // With AM or PM the first number is an hour.
  if (half) return ((first % 12) + (/p/i.test(half) ? 12 : 0)) * 3600 + rest[0] * 60 + (rest[1] ?? 0);
  return rest.reduce((sum, part) => sum * 60 + part, first);
};
/** A name is a few words that each start with a capital, where the script has capitals. */
const isName = (raw: string) => {
  const name = raw.replace(/\s*\(.*$/, '').trim();
  return !NOT_A_NAME.test(name) && name.split(/\s+/).length <= 4 && !/(?:^|\s)\p{Ll}{4,}/u.test(name);
};

function read(text: string): { turns: Turn[]; roles: Map<string, string>; named: number; lines: number } {
  const turns: Turn[] = [];
  const roles = new Map<string, string>();
  let at: number | null = null;
  let end: number | null = null;
  let cue = false;
  /** The next words start something new, so they do not belong to the last person by default. */
  let fresh = true;
  let named = 0;
  let lines = 0;
  const cues = /-->/.test(text);
  // Chats can show names in small letters. One counts when it comes back, or when every name is written that way.
  const labels = text.split(/\r?\n/).flatMap((l) => SAYS.exec(TIMED.exec(l.trim())?.[3] ?? l.trim())?.[1] ?? []).filter((l) => !NOT_A_NAME.test(l));
  const small = (l: string) => /^\p{Ll}[\p{Ll}\d.'’-]*$/u.test(l);
  const isWho = (raw: string) => isName(raw) || (small(raw) && !NOT_A_NAME.test(raw) && (labels.every(small) || labels.filter((l) => l === raw).length > 1));

  const start = (raw: string, words: string) => {
    const m = /^(.*?)\s*\(([^()]*)\)$/.exec(raw.trim());
    const who = m ? m[1] : raw.trim();
    if (!roles.get(who)) roles.set(who, m?.[2] || '');
    if (who !== UNNAMED) named++;
    turns.push({ who, text: words.trim(), at, end });
    fresh = false;
  };

  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) { cue = false; if (cues) fresh = true; continue; }
    const c = CUE.exec(line);
    if (c) { at = seconds(c[1]); end = seconds(c[2]); cue = true; fresh = true; continue; }
    if (cues && !cue) continue; // WEBVTT, cue numbers and notes.
    lines++;
    const v = /^<v(?:\.[^\s>]*)?\s+([^>]+)>(.*)$/.exec(line);
    line = (v ? v[2] : line).replace(/<[^>]*>/g, '').trim();
    if (v) { start(v[1], line); continue; }
    if (!cues) {
      const h = HEAD.exec(line);
      if (h && isWho(h[1])) { at = end = seconds(h[2], h[3]); start(h[1], ''); continue; }
      const t = TIMED.exec(line);
      if (t && SAYS.test(t[3])) { at = end = seconds(t[1], t[2]); line = t[3]; }
    }
    const s = SAYS.exec(line);
    if (s && isWho(s[1])) start(s[1], s[2]);
    else if (cues && fresh) start(UNNAMED, line);
    else if (turns.length) turns[turns.length - 1].text += ` ${line}`;
  }
  return { turns, roles, named, lines };
}

export function parseTranscript(text: string, least = 2): Transcript {
  const { turns: all, roles, named } = read(text);
  if (!named) throw new Error('This does not say who is talking, so TRACE cannot tell who heard what. Put a name and a colon before each line, like "Tom: Got it."');
  // A clock time such as 09:31 is counted from the first words instead.
  const zero = !/-->/.test(text) && (all[0].at ?? 0) >= 3600 ? all[0].at! : 0;
  const turns: Turn[] = [];
  for (const t of all) {
    const words = t.text.replace(/\s+/g, ' ').trim();
    if (!words) continue;
    const last = turns[turns.length - 1];
    // Minutes apart is two moments, so each keeps its own time.
    const near = last && (t.at === null || last.end === null || t.at - zero - last.end <= 15);
    if (last?.who === t.who && near && last.text.length + words.length < 400) { last.text += ` ${words}`; last.end = t.end === null ? null : t.end - zero; }
    else turns.push({ who: t.who, text: words, at: t.at === null ? null : t.at - zero, end: t.end === null ? null : t.end - zero });
  }
  const people = [...new Set(turns.map((t) => t.who))].map((name) => ({ name, role: roles.get(name) || '' }));
  if (people.length < least) throw new Error('TRACE needs at least two people talking to compare what they took away.');
  return { turns, people };
}

/** True for a transcript pasted where a plan belongs. */
export function looksLikeMeeting(text: string): boolean {
  if (/^\uFEFF?WEBVTT/.test(text) || CUE.test(text.split(/\r?\n/).find((l) => l.includes('-->')) || '')) return true;
  const { turns, named, lines } = read(text);
  return named >= 4 && named >= lines / 2 && new Set(turns.map((t) => t.who)).size >= 2 && new Set(turns.map((t) => t.who)).size < named;
}

/** What is sent: a line number, a name and the words. */
export const forModel = (turns: Turn[]) => turns.map((t, i) => `${i + 1} ${t.who}: ${t.text}`).join('\n');
export const bytes = (text: string) => new TextEncoder().encode(text).length;
export const clock = (at: number | null) =>
  at === null ? '' : `${at >= 3600 ? `${Math.floor(at / 3600)}:` : ''}${String(Math.floor(at / 60) % 60).padStart(at >= 3600 ? 2 : 1, '0')}:${String(Math.floor(at) % 60).padStart(2, '0')}`;

export function isTurn(v: any): v is Turn {
  return !!v && typeof v.who === 'string' && !!v.who.trim() && v.who.length <= 80 && typeof v.text === 'string' && !!v.text.trim();
}

/* ---------------- checking the AI ---------------- */

const flat = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/^["'“”]+|["'“”.]+$/g, '');
const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

const MAX_QUOTE = 240;
/** The whole sentence around the words from `a` to `b`. Speech without full stops is cut near them instead. */
function sentenceAround(said: string, a: number, b: number): string {
  const stops = [0, ...[...said.matchAll(/[.!?]+\s+/g)].map((m) => m.index + m[0].length), said.length];
  let from = Math.max(...stops.filter((s) => s <= a));
  let to = Math.min(...stops.filter((s) => s >= b));
  if (to - from <= MAX_QUOTE) return said.slice(from, to).trim().replace(/(?<!\.)\.$/, '');
  const spare = Math.max(0, Math.floor((MAX_QUOTE - (b - a)) / 2));
  const cutFrom = a - spare > from;
  const cutTo = b + spare < to;
  if (cutFrom) from = Math.min(a, said.indexOf(' ', a - spare) + 1);
  if (cutTo) to = Math.max(b, said.lastIndexOf(' ', b + spare));
  return `${cutFrom ? '... ' : ''}${said.slice(from, to).trim()}${cutTo ? ' ...' : ''}`;
}

/**
 * The whole sentence that was really said, so a reader sees the proof and not a fragment. The AI sometimes
 * shortens a quote, so it is enough that nearly every word of it, and every number, was said. Otherwise null.
 */
export function realQuote(quote: string, said: string): string | null {
  const q = flat(quote);
  if (!q) return null;
  // Lowercase and straight quotes keep every letter in its place, so positions match the original.
  const at = said.toLowerCase().replace(/[‘’]/g, "'").indexOf(q);
  if (at >= 0 && said.toLowerCase().length === said.length) return sentenceAround(said, at, at + q.length);
  if (flat(said).includes(q)) return quote.trim();
  const words = wordsOf(quote);
  const missing = (text: string) => { const has = new Set(wordsOf(text)); return words.filter((w) => !has.has(w)); };
  const gone = missing(said);
  if (words.length < 3 || gone.length > words.length / 4 || gone.some((w) => /\d/.test(w))) return null;
  const best = said.split(/(?<=[.!?])\s+/).reduce((b, s) => (missing(s).length < missing(b).length ? s : b));
  const start = said.indexOf(best);
  return best.length > MAX_QUOTE ? `${best.slice(0, best.lastIndexOf(' ', MAX_QUOTE))} ...` : sentenceAround(said, start, start + best.length);
}

/** "Mm-hm" shows somebody is listening, not what they understood. */
const NOISE = /^(?:(?:m+|m+h+m*|h+m+|uh|huh|um|ah|oh)\W*)+$/i;

export const isText = (v: unknown): v is string => typeof v === 'string' && !!v.trim();

/**
 * Keeps only what the transcript backs up. The speaker always comes from the transcript,
 * never from the model, and a quote must be in that person's own words.
 */
export function cleanMeeting(entries: unknown, turns: Turn[], cut = false): Omit<Meeting, 'dropped'> & { dropped: number } {
  const list: any[] = Array.isArray(entries) ? entries : [];
  const decisions = new Map<unknown, Decision>();
  const tasks: Task[] = [];
  let dropped = 0;

  /** The turn holding the quote: the one named, or a close neighbour when the model miscounts. */
  const find = (line: unknown, quote: string, ok: (i: number) => boolean) => {
    if (typeof line !== 'number' || !Number.isInteger(line)) return null;
    for (const d of [0, -1, 1, -2, 2, -3, 3]) {
      const i = line - 1 + d;
      const real = turns[i] && ok(i) ? realQuote(quote, turns[i].text) : null;
      if (real) return { line: i, quote: real };
    }
    return null;
  };

  for (const e of list) {
    if (e?.type !== 'decision') continue;
    const at = isText(e.quote) && isText(e.text) ? find(e.line, e.quote, () => true) : null;
    if (!at || decisions.has(e.id) || decisions.size >= MAX_DECISIONS) { dropped++; continue; }
    const { line, quote } = at;
    decisions.set(e.id, { id: decisions.size + 1, line, at: turns[line].at, who: turns[line].who, quote, text: e.text.trim().slice(0, 300), answers: [] });
  }

  for (const e of list) {
    if (e?.type === 'decision') continue;
    if (e?.type === 'task') {
      if (isText(e.owner)) continue; // Somebody took it.
      const at = isText(e.quote) && isText(e.text) ? find(e.line, e.quote, () => true) : null;
      if (!at) dropped++;
      else tasks.push({ ...at, who: turns[at.line].who, text: e.text.trim().slice(0, 200) });
      continue;
    }
    const d = decisions.get(e?.id);
    const kind = ({ agree: 'same', different: 'different', question: 'question' } as const)[e?.type as 'agree'];
    if (!d || !kind || !isText(e.who) || e.who === d.who || !isText(e.quote) || (kind !== 'same' && !isText(e.heard))) { dropped++; continue; }
    const theirs = (i: number) => i > d.line && turns[i].who === e.who;
    const at = find(e.line, e.quote, theirs);
    if (!at || (kind === 'same' && (NOISE.test(e.quote) || NOISE.test(at.quote)))) { dropped++; continue; }
    const { line, quote } = at;
    const answer: Answer = { who: e.who, line, kind, quote, heard: kind === 'same' ? '' : e.heard.trim().slice(0, 80) };
    // The last thing somebody said counts: people correct themselves.
    const before = d.answers.findIndex((a) => a.who === e.who);
    if (before < 0) d.answers.push(answer);
    else if (d.answers[before].line <= line) d.answers[before] = answer;
  }

  const kept = [...decisions.values()];
  // The last decision may be missing answers, and those people would look silent.
  const last = cut ? kept.pop() : undefined;
  kept.sort((a, b) => a.line - b.line);
  return { decisions: kept, tasks, dropped, ...(cut ? { stoppedAt: last?.line ?? 0 } : {}) };
}

/* ---------------- using it ---------------- */

export interface Group { kind: Kind; heard: string; names: string[] }
const ORDER: Record<Kind, number> = { same: 0, question: 1, none: 2, different: 3 };
export const alike = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** People who took away the same thing belong together. Nobody is counted as agreeing without having said so. */
export function groupsFor(d: Decision, everyone: string[]): Group[] {
  const groups = new Map<string, Group>();
  for (const name of everyone) {
    if (name === d.who) continue;
    const a = d.answers.find((x) => x.who === name);
    const kind = a?.kind ?? 'none';
    const key = kind + (a ? alike(a.heard) : '');
    const g = groups.get(key) ?? { kind, heard: kind === 'same' ? 'Got it' : a?.heard ?? 'No answer found', names: [] };
    g.names.push(name);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || b.names.length - a.names.length);
}

export const disagrees = (d: Decision) => d.answers.some((a) => a.kind === 'different');

export const and = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** A message to paste into chat or email. Empty when everyone is known to have understood. */
export function noteFor(d: Decision, everyone: string[]): string {
  const lines = groupsFor(d, everyone).flatMap((g) => ({
    same: [],
    different: [`${and(g.names)}: this is not the same as "${g.heard}".`],
    question: [`${and(g.names)} asked: ${g.heard}`],
    none: [`${and(g.names)}: please confirm you have seen this.`],
  })[g.kind]);
  return lines.length ? [`We decided: ${d.text}`, ...lines].join('\n') : '';
}

/** The requirement a decision became, if it is still in the plan. */
export const requirementFor = (nodes: TraceNode[], d: Decision) =>
  nodes.find((n) => n.node_type === 'REQUIREMENT' && n.metadata?.meeting_line === d.line && [undefined, d.id].includes(n.metadata.meeting_id as number | undefined) && !!n.raw_source_text && d.quote.includes(n.raw_source_text)); // Plans saved earlier hold a shorter quote.

export function toImport(decisions: Decision[], title: string): ImportResult {
  const nodes: TraceNode[] = decisions.map((d, i) => ({
    id: `REQ-${String(i + 1).padStart(3, '0')}`,
    node_type: 'REQUIREMENT',
    title: shortTitle(d.text),
    description: d.text,
    epistemic_status: 'SOURCE_FACT',
    validation_status: 'VALIDATED_BY_HUMAN',
    confidence: 1,
    metadata: { auto_title: true, meeting_line: d.line, meeting_id: d.id, ...(d.settled ? { settled: d.settled } : {}) },
    acceptance_criteria: [],
    priority: /\bmust\b|\bshall\b/i.test(d.text) ? 'HIGH' : 'MEDIUM',
    owner: d.owner || null,
    source_reference: [d.source || 'Meeting', clock(d.at), d.who].filter(Boolean).join(', '),
    raw_source_text: d.quote,
  }));
  return { kind: 'requirements', title, nodes, edges: [], warnings: [] };
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return words.length > 1 ? [...words[0]][0] + [...words[words.length - 1]][0] : [...words[0]].slice(0, 2).join('');
}

/** Asks the site's own worker to read the meeting. Throws with a message to show the person. */
export async function requestMeeting(turns: Turn[], final: string): Promise<Meeting> {
  let res: Response;
  try {
    res = await fetch('/api/meeting', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ turns: turns.map(({ who, text }) => ({ who, text })), final }) });
  } catch {
    throw new Error('Could not reach the AI. Check your connection and try again.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body?.entries)) throw new Error(body?.error || 'The AI is not available right now.');
  // Checked here, against the copy that never left this browser.
  return cleanMeeting(body.entries, turns, !!body.cut);
}

/* ---------------- who was on the call ---------------- */

/** One row of the form. `from` is the name in the transcript, or null for somebody who said nothing. */
export interface Seat { from: string | null; name: string; role: string }

export const seatName = (rows: Seat[], i: number) => rows[i].name.trim() || `Person ${i + 1}`;

/** Compares how many people the visitor says were there with how many the transcript has talking. */
export function matchPeople(rows: Seat[], count: number): { people: string[]; talking: number; problem: string } {
  const people = [...new Set(rows.map((_, i) => seatName(rows, i)))];
  const talking = new Set(rows.flatMap((r, i) => (r.from === null ? [] : [seatName(rows, i)]))).size;
  return {
    people, talking,
    problem: people.length > count ? `You said ${count}, but there are ${talking} people talking. If one person joined twice, give both the same name. If not, press + to add them.` : '',
  };
}

export function renamed(turns: Turn[], rows: Seat[]): Turn[] {
  const names = new Map(rows.flatMap((r, i) => (r.from === null ? [] : [[r.from, seatName(rows, i)] as const])));
  return turns.map((t) => ({ ...t, who: names.get(t.who) ?? t.who }));
}

/** The visitor was there, so what they say about a person beats what the AI says. */
export function correct(d: Decision, fixes: Record<string, 'same' | 'none'>): Decision {
  const answers = d.answers.flatMap((a) => (!fixes[a.who] ? [a] : fixes[a.who] === 'none' ? [] : [{ ...a, kind: 'same' as const, heard: '' }]));
  for (const [who, kind] of Object.entries(fixes))
    if (kind === 'same' && !answers.some((a) => a.who === who)) answers.push({ who, line: d.line, kind, quote: '', heard: '' });
  return { ...d, answers };
}
