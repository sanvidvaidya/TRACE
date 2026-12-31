import { describe, it, expect, vi } from 'vitest';
import worker, { Env } from './index';

const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';
const call = (body: unknown, env: Env) => worker.fetch(new Request('https://trace.test/api/photo', { method: 'POST', headers: { origin: 'https://trace.test' }, body: JSON.stringify(body) }), env);
const ai = (content: unknown) => ({ run: vi.fn(async (_m: string, _i: any) => ({ choices: [{ message: { content } }] })) });

describe('reading a photo', () => {
  it('sends the picture and gives back its words', async () => {
    const AI = ai('Come at 9.\nBring this letter.');
    expect(await (await call({ photo: JPEG }, { AI })).json()).toEqual({ text: 'Come at 9.\nBring this letter.' });
    expect(JSON.stringify(AI.run.mock.calls[0][1].messages)).toContain(JPEG);
  });
  it('says so when there is nothing to read', async () => {
    for (const nothing of ['', '  ', 'NO TEXT', null]) expect((await call({ photo: JPEG }, { AI: ai(nothing) })).status).toBe(422);
  });
  it.each([[null], [{}], [{ photo: 'https://example.com/a.jpg' }], [{ photo: 'data:image/svg+xml;base64,PHN2Zz4=' }], [{ photo: `${JPEG}"` }], [{ photo: JPEG + 'A'.repeat(3_000_000) }]])('refuses anything but a small JPEG', async (body) => {
    const AI = ai('x');
    expect((await call(body, { AI })).status).toBe(400);
    expect(AI.run).not.toHaveBeenCalled();
  });
  it('counts a photo by what it costs, not by the size of the file', async () => {
    let cost = 0;
    const BUDGET = { idFromName: () => 1, get: () => ({ fetch: async (_u: string, i: RequestInit) => { cost = JSON.parse(i.body as string).cost; return Response.json({ over: null }); } }) };
    await call({ photo: JPEG + 'A'.repeat(1_000_000) }, { AI: ai('x'), BUDGET });
    expect(cost).toBeGreaterThan(20);
    expect(cost).toBeLessThan(200);
  });
  it('says when the AI is off', async () => expect((await call({ photo: JPEG }, {})).status).toBe(503));
});
