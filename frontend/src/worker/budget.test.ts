import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Budget, SITE_DAY, VISITOR_DAY } from './budget';
import worker, { Env } from './index';

/** Storage that behaves like the real one for the few calls used. */
function fakeState() {
  const data = new Map<string, unknown>();
  let alarm: number | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  return {
    data,
    blockConcurrencyWhile: <T,>(run: () => Promise<T>): Promise<T> => { const p = queue.then(run); queue = p; return p; },
    storage: {
      get: async (k: string) => data.get(k), put: async (k: string, v: unknown) => { data.set(k, v); },
      deleteAll: async () => { data.clear(); },
      getAlarm: async () => alarm, setAlarm: async (t: number) => { alarm = t; },
    },
  };
}
const spend = async (b: Budget, visitor: string, cost: number) =>
  (await (await b.fetch(new Request('https://budget/', { method: 'POST', body: JSON.stringify({ visitor, cost }) }))).json()).over;

describe('the daily AI allowance', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-31T23:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });

  it('stops one visitor at their share while others carry on', async () => {
    const b = new Budget(fakeState());
    expect(await spend(b, '1.1.1.1', VISITOR_DAY)).toBe(null);
    expect(await spend(b, '1.1.1.1', 1)).toBe('visitor');
    expect(await spend(b, '2.2.2.2', 1)).toBe(null);
  });
  it('stops everyone at the site total, and a refused review costs nothing', async () => {
    const b = new Budget(fakeState());
    for (let i = 0; i < SITE_DAY / VISITOR_DAY; i++) expect(await spend(b, `v${i}`, VISITOR_DAY - 1)).toBe(null);
    expect(await spend(b, 'new', 1000)).toBe('site');
    expect(await spend(b, 'new', 1)).toBe(null);
  });
  it('starts again after midnight UTC, and wipes what it kept', async () => {
    const state = fakeState();
    const b = new Budget(state);
    await spend(b, '1.1.1.1', VISITOR_DAY);
    expect(await state.storage.getAlarm()).toBe(Date.UTC(2027, 0, 1));
    vi.setSystemTime(new Date('2027-01-01T00:00:01Z'));
    expect(await spend(b, '1.1.1.1', 1)).toBe(null);
    await b.alarm();
    expect(state.data.size).toBe(0);
  });
  it('counts reviews that arrive at the same moment', async () => {
    const b = new Budget(fakeState());
    const all = await Promise.all(Array.from({ length: 6 }, () => spend(b, '1.1.1.1', 1000)));
    expect(all.filter((over) => over === null)).toHaveLength(3);
  });
  it('never keeps the address itself', async () => {
    const state = fakeState();
    await spend(new Budget(state), '203.0.113.9', 5);
    expect(JSON.stringify([...state.data])).not.toContain('203.0.113.9');
  });
  it('is asked before the model runs, and explains a refusal', async () => {
    const AI = { run: vi.fn(async () => ({ response: { findings: [] } })) };
    const ask = async (over: string) => {
      const BUDGET = { idFromName: () => 'id', get: () => ({ fetch: async () => Response.json({ over }) }) };
      const res = await worker.fetch(new Request('https://trace.test/api/review', { method: 'POST', headers: { origin: 'https://trace.test' },
        body: JSON.stringify({ items: [{ id: 'R', title: 'Fast', description: 'Must be fast.' }] }) }), { AI, BUDGET } as unknown as Env);
      return [res.status, (await res.json()).error];
    };
    expect(await ask('visitor')).toEqual([429, expect.stringContaining('your share')]);
    expect(await ask('site')).toEqual([429, expect.stringContaining('used up')]);
    expect(AI.run).not.toHaveBeenCalled();
  });
});

describe('giving back what was not used', () => {
  const messages = { turns: [{ who: 'A', text: 'We ship on Friday.' }, { who: 'B', text: 'Good.' }] };
  const read = async (response: unknown, usage?: unknown) => {
    const costs: number[] = [];
    const BUDGET = { idFromName: () => 1, get: () => ({ fetch: async (_u: string, i: RequestInit) => { costs.push(JSON.parse(i.body as string).cost); return Response.json({ over: null }); } }) };
    const AI = { run: async () => ({ response, usage }) as any };
    const res = await worker.fetch(new Request('https://trace.test/api/meeting', { method: 'POST', headers: { origin: 'https://trace.test' }, body: JSON.stringify(messages) }), { AI, BUDGET });
    return { costs, body: await res.json() };
  };
  it('returns the difference, and nothing when the size is unknown', async () => {
    const { costs } = await read('{"entries": []}', { prompt_tokens: 100, completion_tokens: 10 });
    expect(costs).toHaveLength(2);
    expect(costs[0] + costs[1]).toBe(Math.ceil(100 * 0.026668 + 10 * 0.204805));
    expect((await read('{"entries": []}')).costs).toHaveLength(1);
  });
  it('never goes below zero', async () => {
    const b = new Budget(fakeState());
    await spend(b, 'v', 100); await spend(b, 'v', -500);
    expect(await spend(b, 'v', VISITOR_DAY)).toBeNull();
    expect(await spend(b, 'v', 1)).toBe('visitor');
  });
  it('does not call a whole answer with a stray comma cut off', async () => {
    expect((await read('{"entries": [{"type": "decision", "id": 1},]}')).body).toEqual({ entries: [{ type: 'decision', id: 1 }] });
    expect((await read('```json\n{"entries": [{"type": "decision", "id": 1},]}\n```')).body).toEqual({ entries: [{ type: 'decision', id: 1 }] });
    expect((await read('{"entries": [{"type": "decision", "id": 1}, {"type": "de')).body).toEqual({ entries: [{ type: 'decision', id: 1 }], cut: true });
  });
});
