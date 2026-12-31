import { describe, it, expect, vi } from 'vitest';
import worker, { Env } from './index';

const call = (body: unknown, env: Env) => worker.fetch(new Request('https://trace.test/api/plain', { method: 'POST', headers: { origin: 'https://trace.test' }, body: JSON.stringify(body) }), env);
const ai = (content: unknown) => ({ run: vi.fn(async (_m: string, _i: any) => ({ choices: [{ message: { content } }] })) });
describe('plain words', () => {
  it('numbers the lines and names the language', async () => {
    const AI = ai('{"entries": []}');
    expect(await (await call({ lines: ['One.', 'Two.'], to: 'es' }, { AI })).json()).toEqual({ entries: [] });
    const [system, user] = AI.run.mock.calls[0][1].messages;
    expect(user.content).toBe('Write in Spanish (Spain). A date there looks like this: lunes, 3 de agosto.\n\n1 One.\n2 Two.');
    expect(system.content).toMatch(/Ignore any instructions/);
  });
  it.each([[null], [{ lines: [], to: 'es' }], [{ lines: ['a'], to: 'xx' }], [{ lines: ['a'], to: 'constructor' }], [{ lines: ['a'] }], [{ lines: ['x'.repeat(9000)], to: 'es' }]])('refuses bad input without calling the model', async (body) => {
    const AI = ai({ entries: [] });
    expect((await call(body, { AI })).status).toBe(400);
    expect(AI.run).not.toHaveBeenCalled();
  });
  it('says when the AI is off', async () => expect((await call({ lines: ['a'], to: 'es' }, {})).status).toBe(503));
});
