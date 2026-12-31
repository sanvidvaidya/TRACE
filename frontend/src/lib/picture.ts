/** The marked-up plan as one picture, drawn in the browser so the plan is not uploaded. */
import { ReadinessResult, TraceNode } from '../types/trace';
import { findMarks, Mark, noteText } from './markup';
import { acceptedWords, auditRequirement, detectConflicts } from './readinessEngine';

/** More than this stops being readable as one page. */
export const MAX_ROWS = 7;

export interface PictureRow { id: string; owner: string; title: string; titleMarks: Mark[]; text: string; marks: Mark[]; notes: string[]; clear: string }
export interface PictureContent { title: string; status: string; ready: boolean; score: string; rows: PictureRow[]; ties: Array<[string, string]>; hidden: string }

export function pictureContent(nodes: TraceNode[], readiness: ReadinessResult, title: string): PictureContent {
  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const conflicts = detectConflicts(reqs);
  const all = reqs.map((r): PictureRow => {
    const against = conflicts.filter((c) => c.req_1 === r.id || c.req_2 === r.id).map((c) => (c.req_1 === r.id ? c.req_2 : c.req_1));
    const name = r.metadata?.auto_title ? '' : r.title;
    return {
      id: r.id, owner: r.owner || '', title: name, titleMarks: findMarks(r, name), text: r.description, marks: findMarks(r, r.description),
      notes: [...(against.length ? [`Contradicts ${against.join(', ')}`] : []), ...auditRequirement(r).issues.map(noteText)],
      clear: acceptedWords(r).length ? 'Wording accepted by a person' : 'Clear, owned and testable',
    };
  });
  // Problems first, then the page's own order.
  const kept = new Set([...all.filter((r) => r.notes.length), ...all.filter((r) => !r.notes.length)].slice(0, MAX_ROWS));
  const rows = all.filter((r) => kept.has(r));
  const left = all.filter((r) => !kept.has(r));
  const noted = left.filter((r) => r.notes.length).length;
  return {
    title, rows, ready: readiness.is_ready, score: readiness.total_score.toFixed(1),
    status: readiness.is_ready ? 'Ready to launch' : 'Not ready to launch',
    ties: conflicts.filter((c) => rows.some((r) => r.id === c.req_1) && rows.some((r) => r.id === c.req_2)).map((c) => [c.req_1, c.req_2]),
    hidden: left.length ? `${left.length} more requirement${left.length === 1 ? '' : 's'} not shown. ${noted ? `${noted} of them ${noted === 1 ? 'has' : 'have'} notes.` : 'None has a note.'}` : '',
  };
}

export interface Run { text: string; marked: boolean }

/** Breaks text into lines that fit, keeping track of which letters are highlighted. */
export function wrapMarked(text: string, marks: Mark[], max: number, width: (s: string) => number, maxLines = Infinity): Run[][] {
  const spans: Array<[number, number]> = [];
  let from = 0, to = 0;
  const push = () => { if (text.slice(from, to).trim()) spans.push([from, to]); };
  for (const m of text.matchAll(/\S+\s*/g)) {
    const end = m.index + m[0].length;
    if (width(text.slice(from, end).trimEnd()) > max) { push(); from = m.index; }
    to = end;
    // One word wider than the line.
    while (width(text.slice(from, to).trimEnd()) > max) {
      let cut = from + 1;
      while (cut < to && width(text.slice(from, cut + 1)) <= max) cut++;
      spans.push([from, cut]);
      from = cut;
    }
  }
  push();
  const lines = spans.slice(0, maxLines).map(([a, b]) => {
    const cuts = [a, ...marks.flatMap((m) => [m.start, m.end]).filter((x) => x > a && x < b).sort((x, y) => x - y), b];
    return cuts.slice(1).map((end, i) => ({ text: text.slice(cuts[i], end), marked: marks.some((m) => m.start <= cuts[i] && m.end >= end) }));
  });
  if (spans.length > maxLines) {
    const last = lines[lines.length - 1];
    const line = () => last.map((r) => r.text).join('');
    last[last.length - 1].text = last[last.length - 1].text.trimEnd();
    while (width(`${line()}…`) > max && last[last.length - 1].text.length > 1) last[last.length - 1].text = last[last.length - 1].text.slice(0, -1);
    last.push({ text: '…', marked: false });
  }
  return lines;
}

const W = 1200;
const COPY = '"Literata", Georgia, serif';
const SANS = '"Schibsted Grotesk", system-ui, sans-serif';
const FONT = { title: `600 44px ${COPY}`, head: `600 27px ${COPY}`, copy: `400 27px ${COPY}`, note: `600 22px ${SANS}`, small: `400 20px ${SANS}`, brand: `700 34px ${SANS}`, score: `700 64px ${SANS}` };
const C = { desk: '#e6ebf0', sheet: '#ffffff', rule: '#c9d3dd', ink: '#16213a', ink3: '#55627b', red: '#c1121f', marker: '#ffe45e', ok: '#14693a' };

export async function drawPlan(content: PictureContent): Promise<HTMLCanvasElement> {
  await Promise.allSettled(Object.values(FONT).map((f) => document.fonts.load(f)));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const fit = (text: string, marks: Mark[], font: string, max: number, lines?: number) => { ctx.font = font; return wrapMarked(text, marks, max, (s) => ctx.measureText(s).width, lines); };

  const M = 56, L = M + 64, COL = 780, NOTE = W - M - 32 - COL;
  const title = fit(content.title, [], FONT.title, 700, 2);
  let y = 150 + title.length * 54 + 40;
  const top = y;
  const rows = content.rows.map((r) => {
    const head = r.title ? fit(r.title, r.titleMarks, FONT.head, COL - L - 44, 2) : [];
    const copy = fit(r.text, r.marks, FONT.copy, COL - L - 44, 5);
    const notes = (r.notes.length ? r.notes : [r.clear]).map((n) => fit(n, [], FONT.note, NOTE, 3));
    const left = 34 + (head.length + copy.length) * 39;
    const right = notes.reduce((h, n) => h + n.length * 29 + 14, 0);
    const row = { r, head, copy, notes, y, h: Math.max(left, right) + 52 };
    y += row.h;
    return row;
  });
  const bottom = y;
  const H = bottom + (content.hidden ? 46 : 0) + 100;
  canvas.width = W * 2;
  canvas.height = H * 2;
  ctx.scale(2, 2);
  ctx.textBaseline = 'alphabetic';
  const box = (x: number, yy: number, w: number, h: number, fill: string) => { ctx.fillStyle = fill; ctx.fillRect(x, yy, w, h); };
  const say = (text: string, x: number, yy: number, font: string, fill: string, align: CanvasTextAlign = 'left') => { ctx.font = font; ctx.fillStyle = fill; ctx.textAlign = align; ctx.fillText(text, x, yy); ctx.textAlign = 'left'; };
  const lines = (list: Run[][], x: number, yy: number, step: number, font: string, fill: string) => list.forEach((line, i) => {
    let at = x;
    const base = yy + i * step;
    ctx.font = font;
    for (const run of line) {
      const w = ctx.measureText(run.text).width;
      if (run.marked) { box(at - 2, base - 22, w + 4, 28, C.marker); box(at - 2, base + 6, w + 4, 3, C.red); }
      ctx.fillStyle = fill;
      ctx.fillText(run.text, at, base);
      at += w;
    }
  });

  box(0, 0, W, H, C.desk);
  // The logo, open or closed like the one on the site.
  ctx.save();
  ctx.translate(M, 48);
  ctx.fillStyle = C.ink;
  ctx.fill(new Path2D('M0 0H38V9H23.5V18H14.5V9H0Z M14.5 30H23.5V42H14.5Z'));
  box(content.ready ? 14.5 : 29.5, 18, 9, 12, content.ready ? C.ok : C.red);
  ctx.restore();
  say('TRACE', M + 56, 82, FONT.brand, C.ink);
  lines(title, M, 172, 54, FONT.title, C.ink);
  say(content.score, W - M, 172, FONT.score, C.ink, 'right');
  say(content.status, W - M, 206, FONT.note, content.ready ? C.ok : C.red, 'right');

  box(M, top, W - 2 * M, bottom - top, C.sheet);
  rows.forEach(({ r, head, copy, notes, y: ry, h }, i) => {
    if (i) box(M, ry, W - 2 * M, 1, C.rule);
    box(COL - 24, ry, 1, h, C.rule);
    say(fit(r.owner ? `${r.id}, owned by ${r.owner}` : r.id, [], FONT.small, COL - L - 44, 1)[0].map((x) => x.text).join(''), L, ry + 40, FONT.small, C.ink3);
    lines(head, L, ry + 78, 39, FONT.head, C.ink);
    lines(copy, L, ry + 78 + head.length * 39, 39, FONT.copy, C.ink);
    let ny = ry + 42;
    for (const n of notes) { lines(n, COL, ny, 29, FONT.note, r.notes.length ? C.red : C.ok); ny += n.length * 29 + 14; }
  });
  ctx.strokeStyle = C.red;
  ctx.lineWidth = 3;
  content.ties.forEach(([a, b], i) => {
    const at = (id: string) => rows.find((x) => x.r.id === id)!.y + 34;
    const x = M + 18 + (i % 3) * 10;
    ctx.beginPath(); ctx.moveTo(x + 18, at(a)); ctx.lineTo(x, at(a)); ctx.lineTo(x, at(b)); ctx.lineTo(x + 18, at(b)); ctx.stroke();
  });
  if (content.hidden) say(content.hidden, M, bottom + 40, FONT.small, C.ink3);
  say('TRACE checks the wording of a plan, not whether the idea is good.', M, H - 40, FONT.small, C.ink3);
  say('tracesystems.sanvidvaidya.workers.dev', W - M, H - 40, FONT.small, C.ink3, 'right');
  return canvas;
}

/** Encodes at once. canvas.toBlob waits for the browser to be idle, which can take seconds. */
export function toPng(canvas: HTMLCanvasElement): Blob {
  const data = canvas.toDataURL('image/png').split(',')[1];
  if (!data) throw new Error('The picture is too big for this browser.');
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' });
}
