/** What happens after somebody asked: silence, a moved day, or one more request. Plain rules, no AI. */
import { askers, Clash, dayName, joinTalks, nextFree, Request, Talk } from './clashes';
import { alike, and } from './meeting';

export interface Quiet { request: Request; why: 'silent' | 'absent' }

/** Requests with no sign that the person heard them. Speaking afterwards is not a yes, only a sign that they were there. */
export function quietOnes(requests: Request[], talks: Talk[]): Quiet[] {
  const lines = joinTalks(talks);
  return requests.flatMap((request): Quiet[] => {
    const asked = lines[request.line];
    if (!request.to || !asked) return [];
    const theirs = lines.flatMap((l, i) => (l.talk === asked.talk && l.who === request.to ? [i] : []));
    return theirs.some((i) => i > request.line) ? [] : [{ request, why: theirs.length ? 'silent' : 'absent' }];
  });
}
export const noteForQuiet = (r: Request) => `${r.to}: ${r.from} asked you for this: ${r.what}${r.day ? `, by ${dayName(r.day)}` : ''}. I could not find your answer. Are you doing it${r.day ? ', and does the day work' : ''}?`;

export interface Change { request: Request; from: NonNullable<Request['before']>; missed: string[] }

/** Days that moved, with the people who spoke where the old day was given and not where the new one was. */
export function changes(requests: Request[], talks: Talk[]): Change[] {
  const lines = joinTalks(talks);
  return requests.flatMap((request): Change[] => {
    const from = request.before;
    if (!from || !request.day || from.day === request.day || !lines[request.line]) return [];
    const spoke = (line: number) => talks[lines[line].talk].turns.map((t) => t.who);
    const now = spoke(request.line);
    const old = [...new Set([...spoke(from.line), request.to])];
    return [{ request, from, missed: old.filter((p) => p && p !== request.from && !now.includes(p)) }];
  });
}
export const noteForChange = (c: Change) => `${and(c.missed)}: ${c.request.what} is now due ${dayName(c.request.day!)}, not ${dayName(c.from.day)}.`;

/** What a person already has on a day, and the first working day from then on with nothing TRACE knows of. */
export function room(requests: Request[], who: string, day: string): { there: Request[]; free: string } {
  return { there: requests.filter((r) => r.to === who && r.day === day), free: nextFree(requests, who, day, true) };
}

/** Once a clash is settled, the people who still have the old answer need to hear it. `after` has the answers in it. */
export function noteAfter(c: Clash, requests: Request[], after: Request[], answer: string): string {
  const pick = (list: Request[]) => c.ids.flatMap((id) => list.filter((r) => r.id === id));
  const mine = pick(requests);
  if (c.kind === 'versions') {
    return c.versions.filter((v) => alike(v.says) !== alike(answer))
      .map((v) => `${mine.find((r) => r.id === v.id)?.to || 'Everyone'}: this has changed. For ${c.about}, the answer is "${answer}", not "${v.says}".`).join('\n');
  }
  if (c.kind === 'unclear') return `${mine[0].to || 'Everyone'}: for ${mine[0].what}, "${c.word}" means: ${answer}.`;
  const first = mine.find((r) => String(r.id) === answer)!;
  return [`${and([...askers(c, requests), c.who])}: ${first.what} comes first, by ${dayName(c.day)}.`, 'Suggested for the rest:',
    ...pick(after).filter((r) => r.id !== first.id).map((r) => `- ${r.what}: ${dayName(r.day!)}`), 'Does that work for everyone?'].join('\n');
}
