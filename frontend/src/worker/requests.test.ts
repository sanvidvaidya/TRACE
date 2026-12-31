import { describe, it, expect, vi } from 'vitest';
import worker, { Env } from './index';
import { MAX_BYTES } from '../lib/meeting';

const A = { turns: [{ who: 'Anita', text: 'Sam, the demo by Tuesday.' }] };
const B = { turns: [{ who: 'Ravi', text: 'Sam, better search by Tuesday.' }] };
const call = (body: unknown, env: Env) =>
  worker.fetch(new Request('https://trace.test/api/requests', { method: 'POST', headers: { origin: 'https://trace.test' }, body: JSON.stringify(body) }), env);
const ai = (response: unknown) => ({ run: vi.fn(async (_m: string, _i: any) => ({ response })) });

describe('reading requests', () => {
  it('numbers the lines across every conversation', async () => {
    const AI = ai({ entries: [] });
    expect(await (await call({ talks: [A, B] }, { AI })).json()).toEqual({ entries: [] });
    expect(AI.run.mock.calls[0][1].messages[1].content).toBe('--- Conversation 1 ---\n1 Anita: Sam, the demo by Tuesday.\n--- Conversation 2 ---\n2 Ravi: Sam, better search by Tuesday.');
  });
  it.each([[null], [{ talks: [] }], [{ talks: [{ turns: [] }] }], [{ talks: [{ turns: [{ who: '', text: 'x' }] }] }], [{ talks: Array(11).fill(A) }], [{ talks: [{ turns: [{ who: 'A', text: 'x'.repeat(MAX_BYTES) }] }] }]])(
    'refuses bad input without calling the model', async (body) => {
      const AI = ai({ entries: [] });
      expect((await call(body, { AI })).status).toBe(400);
      expect(AI.run).not.toHaveBeenCalled();
    });
  it('costs nothing once the budget is used, and says when the AI is off', async () => {
    const AI = ai({ entries: [] });
    const BUDGET = { idFromName: () => 1, get: () => ({ fetch: async () => Response.json({ over: 'site' }) }) };
    expect((await call({ talks: [A] }, { AI, BUDGET })).status).toBe(429);
    expect(AI.run).not.toHaveBeenCalled();
    expect((await call({ talks: [A] }, {})).status).toBe(503);
  });
});
