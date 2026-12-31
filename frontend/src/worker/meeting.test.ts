import { describe, it, expect, vi } from 'vitest';
import worker, { Env } from './index';
import { MAX_BYTES } from '../lib/meeting';
import { SITE_DAY, VISITOR_DAY, mostItCanCost } from './budget';

const TURNS = [{ who: 'Priya', text: 'Alerts go out within 24 hours.' }, { who: 'Tom', text: 'Real-time, got it.' }];
const entry = { type: 'decision', id: 1, line: 1, quote: 'within 24 hours', text: 'Alerts go out within 24 hours.' };
const call = (body: unknown, env: Env) =>
  worker.fetch(new Request('https://trace.test/api/meeting', { method: 'POST', headers: { origin: 'https://trace.test' }, body: JSON.stringify(body) }), env);
const ai = (response: unknown) => ({ run: vi.fn(async (_model: string, _input: any) => ({ response })) });

describe('reading a meeting', () => {
  it('sends numbered lines and who has the final say, and returns the entries', async () => {
    const AI = ai(JSON.stringify({ entries: [entry] }));
    const res = await call({ turns: TURNS, final: 'Priya' }, { AI });
    expect(await res.json()).toEqual({ entries: [entry] });
    const { messages } = AI.run.mock.calls[0][1];
    expect(messages[1].content).toContain('1 Priya: Alerts go out within 24 hours.\n2 Tom: Real-time, got it.');
    expect(messages[1].content).toContain('Priya has the final say');
  });
  it('keeps the complete entries of an answer that was cut off, and says so', async () => {
    const res = await call({ turns: TURNS, final: '' }, { AI: ai(`{"entries": [${JSON.stringify(entry)}, {"type": "different", "id": 1, "wh`) });
    expect(await res.json()).toEqual({ entries: [entry], cut: true });
  });
  it('accepts an answer with no decisions, but not one it cannot read', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await (await call({ turns: TURNS, final: '' }, { AI: ai({ entries: [] }) })).json()).toEqual({ entries: [] });
    const bad = await call({ turns: TURNS, final: '' }, { AI: ai('Sorry, no.') });
    expect(bad.status).toBe(502);
    expect((await bad.json()).error).not.toContain('rule checks');
    quiet.mockRestore();
  });
  it.each([
    [null], [{ turns: [] }], [{ turns: [TURNS[0]] }], [{ turns: [...TURNS, { who: '', text: 'x' }] }], [{ turns: [...TURNS, { who: 'Tom', text: 5 }] }],
    [{ turns: TURNS, final: 'Somebody else' }], [{ turns: [...TURNS, { who: 'Tom', text: 'x'.repeat(MAX_BYTES) }] }],
  ])('refuses bad input without calling the model', async (body) => {
    const AI = ai({ entries: [] });
    expect((await call(body, { AI })).status).toBe(400);
    expect(AI.run).not.toHaveBeenCalled();
  });
  it('is refused, and costs nothing, once the budget is used', async () => {
    const AI = ai({ entries: [] });
    const BUDGET = { idFromName: () => 1, get: () => ({ fetch: async () => Response.json({ over: 'site' }) }) };
    const res = await call({ turns: TURNS, final: '' }, { AI, BUDGET });
    expect(res.status).toBe(429);
    expect(AI.run).not.toHaveBeenCalled();
  });
  it('leaves room for the longest meeting in one visitor’s day, and never in one go for the site', async () => {
    const most = mostItCanCost('x'.repeat(MAX_BYTES + 4000), 4000);
    expect(most * 2).toBeLessThanOrEqual(VISITOR_DAY);
    expect(most * 6).toBeLessThanOrEqual(SITE_DAY);
  });
});
