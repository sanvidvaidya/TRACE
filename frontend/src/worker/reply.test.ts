import { describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';

const call = (path: string, body: unknown, env: Env) => worker.fetch(new Request(`https://trace.test${path}`, { method: 'POST', headers: { origin: 'https://trace.test' }, body: JSON.stringify(body) }), env);
const ai = (content: unknown) => ({ run: vi.fn(async (_m: string, _i: any) => ({ choices: [{ message: { content } }] })) });

describe('a message in their language', () => {
  it('asks for a translation, not an explanation, and gives the day and month names', async () => {
    const AI = ai('{"entries": []}');
    expect(await (await call('/api/reply', { lines: ['I cannot come on Friday 5 March.'], to: 'hr' }, { AI })).json()).toEqual({ entries: [] });
    const [model, { messages: [system, user] }] = AI.run.mock.calls[0];
    expect(model).toMatch(/gemma/);
    expect(system.content).toMatch(/^You translate a message/);
    expect(user.content).toContain('Names to use, in the form each sentence needs: Friday = petak, March = ožujka.');
  });
  it.each(['ga', 'cy'])('uses the other model for %s', async (to) => {
    const AI = ai('{"entries": []}');
    await call('/api/reply', { lines: ['Hello.'], to }, { AI });
    expect(AI.run.mock.calls[0][0]).toMatch(/llama/);
  });
  it.each(['doi', 'kok', 'sa', 'gn', 'qu', 'gd', 'yo'])('refuses %s, which the AI got wrong', async (to) => {
    const AI = ai('{"entries": []}');
    expect((await call('/api/reply', { lines: ['Hello.'], to }, { AI })).status).toBe(400);
    expect(AI.run).not.toHaveBeenCalled();
  });
  it('says when the AI is off', async () => expect((await call('/api/reply', { lines: ['a'], to: 'es' }, {})).status).toBe(503));
});
