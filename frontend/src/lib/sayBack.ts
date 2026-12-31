/**
 * Say it back. The request and the answer travel inside the link itself, after the #, which browsers do not send to
 * any server. So TRACE stores nothing, and anybody holding the link can read it.
 */
import { COUNT, DAYS, MONTHS } from './clashes';
import { alike, isText } from './meeting';

export interface Say { text: string; from: string; to: string; heard?: string }
const MAX = 600;

const tidy = (s: Say): Say => ({ text: s.text.trim().slice(0, MAX), from: s.from.trim().slice(0, 40), to: s.to.trim().slice(0, 40), ...(s.heard?.trim() ? { heard: s.heard.trim().slice(0, MAX) } : {}) });

export function sayLink(page: string, say: Say): string {
  const bytes = new TextEncoder().encode(JSON.stringify(tidy(say)));
  return `${page}#say=${btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

/** Null for anything that is not a whole, readable link. */
export function readSay(hash: string): Say | null {
  const code = /^#say=([\w-]+)=*$/.exec(hash)?.[1];
  if (!code) return null;
  try {
    const raw = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const s = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
    return isText(s?.text) && isText(s.from) && isText(s.to) && (s.heard === undefined || isText(s.heard)) ? tidy(s) : null;
  } catch { return null; }
}

const DATE = new RegExp(`\\b(${DAYS.join('|')})\\s+(\\d{1,2})\\s+(${MONTHS.join('|')})\\b`, 'gi');
/** Days and numbers in the request that the answer leaves out. A prompt to look again, not proof of a misunderstanding. */
export function notMentioned(text: string, heard: string): string[] {
  const said = heard.toLowerCase();
  const out: string[] = [];
  const rest = text.replace(DATE, (all, name: string, n: string, month: string) => {
    const near = new RegExp(`\\b${name}\\b|\\b${n}(?:st|nd|rd|th)\\b|\\b${n}\\s+${month.slice(0, 3)}|\\b${month.slice(0, 3)}[a-z]*\\s+${n}\\b`, 'i');
    if (!near.test(said)) out.push(all);
    return ' ';
  });
  const value = (w: string) => (COUNT.includes(w) ? String(COUNT.indexOf(w) + 1) : w);
  const words = new Set(alike(heard).split(' ').map(value));
  // "One" is usually not a number: "the new one", "one of them".
  for (const w of rest.match(/[\p{L}\p{N}]+/gu) ?? []) if (/^\d+$/.test(value(w.toLowerCase())) && w.toLowerCase() !== 'one' && !words.has(value(w.toLowerCase())) && !out.includes(w)) out.push(w);
  return out;
}
