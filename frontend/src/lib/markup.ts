/** What the marked-up plan draws: which words to highlight, and what has changed since the plan was loaded. */
import { TraceNode, VersionSnapshot } from '../types/trace';
import { AMBIGUITY_PATTERNS, AuditIssue, detectConflicts, wording } from './readinessEngine';

/** One problem in the editor's words. */
export const noteText = (issue: AuditIssue) =>
  issue.kind === 'PATTERN' ? `"${issue.match}": ${issue.reason.charAt(0).toLowerCase()}${issue.reason.slice(1)}` : issue.reason;

export interface Mark {
  start: number;
  end: number;
  patternId: string;
}

/** Every vague phrase in one piece of a requirement's text. Uses the same rules, and exceptions, as the score. */
export function findMarks(req: TraceNode, text: string): Mark[] {
  const whole = wording(req);
  const accepted: string[] = req.metadata?.accepted_terms || [];
  const marks: Mark[] = [];
  for (const p of AMBIGUITY_PATTERNS) {
    if (accepted.includes(p.id) || p.unless?.test(whole)) continue;
    for (const m of text.matchAll(new RegExp(p.regex.source, 'gi'))) {
      const word = m[1] ?? m[0];
      const start = m.index + m[0].lastIndexOf(word);
      marks.push({ start, end: start + word.length, patternId: p.id });
    }
  }
  marks.sort((a, b) => a.start - b.start || b.end - a.end);
  return marks.filter((m, i) => !marks.slice(0, i).some((x) => x.end > m.start));
}

export interface Change {
  text: string;
  kind: 'same' | 'cut' | 'added';
}

/** What was cut and what was added, in whole phrases. Joining everything but the cuts gives back `after` exactly. */
export function wordDiff(before: string, after: string): Change[] {
  const a = before.match(/\s+|[^\s]+/g) || [];
  const b = after.match(/\s+|[^\s]+/g) || [];
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);

  const out: Change[] = [];
  const add = (text: string, kind: Change['kind']) => {
    const last = out[out.length - 1];
    if (last?.kind === kind) last.text += text;
    else out.push({ text, kind });
  };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { add(a[i], 'same'); i++; j++; }
    else if (i < a.length && (j >= b.length || len[i + 1][j] >= len[i][j + 1])) add(a[i++], 'cut');
    else add(b[j++], 'added');
  }
  return readable(out);
}

/** Two rewrites with only a word between them read better as one: old words struck out together, then the new ones. */
function readable(parts: Change[]): Change[] {
  const small = (c: Change) => c.kind === 'same' && c.text.trim().split(/\s+/).length <= 1;
  const out: Change[] = [];
  let cut = '', added = '';
  const flush = () => {
    if (cut) out.push({ text: cut, kind: 'cut' });
    if (added) out.push({ text: added, kind: 'added' });
    cut = added = '';
  };
  parts.forEach((c, i) => {
    if (c.kind === 'cut') cut += c.text;
    else if (c.kind === 'added') added += c.text;
    else if (small(c) && i > 0 && i < parts.length - 1) { cut += c.text; added += c.text; }
    else { flush(); out.push(c); }
  });
  flush();
  return out;
}

const STARTS_FRESH = /^(?:Imported (?!.* into the current project$)|Loaded |Reset )/;

/** This plan as it was loaded, or the oldest version still kept. Newest entry first. */
export function firstVersion(history: VersionSnapshot[], title: string): VersionSnapshot | undefined {
  let first: VersionSnapshot | undefined;
  for (const h of history) {
    if (h.projectTitle && h.projectTitle !== title) break;
    first = h;
    if (STARTS_FRESH.test(h.title)) break;
  }
  return first;
}

export function originals(history: VersionSnapshot[], title: string): Map<string, TraceNode> {
  return new Map((firstVersion(history, title)?.nodes || []).filter((n) => n.node_type === 'REQUIREMENT').map((n) => [n.id, n]));
}

/** The first free number. One that a removed requirement had stays taken, or the new one would show as an edit of it. */
export function nextRequirementId(nodes: TraceNode[], history: VersionSnapshot[], title: string): string {
  const taken = new Set([...nodes.map((n) => n.id), ...originals(history, title).keys()]);
  const id = (n: number) => `REQ-${String(n).padStart(3, '0')}`;
  let n = 1;
  while (taken.has(id(n))) n++;
  return id(n);
}

/** What a person did to get here, counted from the change log. Leaves out anything that did not happen. */
export function whatChanged(history: VersionSnapshot[], title: string, nodes: TraceNode[], score: number): string[] {
  const first = firstVersion(history, title);
  if (!first) return [];
  const before = originals(history, title);
  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const passed = (list: TraceNode[]) => list.filter((n) => n.node_type === 'TEST_CASE' && n.test_status === 'PASSED').length;
  const count = (n: number, one: string, many: string) => (n > 0 ? [`${n} ${n === 1 ? one : many}`] : []);
  const same = (a: TraceNode, b: TraceNode) => a.description === b.description && a.owner === b.owner && (a.acceptance_criteria || []).join('\n') === (b.acceptance_criteria || []).join('\n');
  return [
    ...count(detectConflicts([...before.values()]).length - detectConflicts(reqs).length, 'contradiction settled', 'contradictions settled'),
    ...count(reqs.filter((r) => before.has(r.id) && !same(r, before.get(r.id)!)).length, 'requirement changed', 'requirements changed'),
    ...count(reqs.filter((r) => !before.has(r.id)).length, 'requirement added', 'requirements added'),
    ...count(passed(nodes) - passed(first.nodes), 'more test recorded as passed', 'more tests recorded as passed'),
    ...(first.score !== score ? [`Score from ${first.score.toFixed(1)} to ${score.toFixed(1)}`] : []),
  ];
}
