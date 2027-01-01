import { describe, expect, it, vi } from 'vitest';
import { toWav } from '../lib/intake';
import worker from './index';

// Cloudflare has this built in. Older versions of Node do not.
(Uint8Array.prototype as any).toBase64 ??= function (this: Uint8Array) { return btoa([...this].map((b) => String.fromCharCode(b)).join('')); };

const call = (path: string, body: BodyInit, AI: unknown, type = 'audio/wav', BUDGET?: unknown) => worker.fetch(new Request(`https://trace.test${path}`, { method: 'POST', headers: { origin: 'https://trace.test', 'content-type': type }, body }), { AI, BUDGET } as any);
const wav = (seconds: number) => toWav([new Float32Array(seconds * 16_000)], seconds).arrayBuffer();
const counter = (costs: number[]) => ({ idFromName: () => 1, get: () => ({ fetch: async (_u: string, i: RequestInit) => { costs.push(JSON.parse(i.body as string).cost); return Response.json({ over: null }); } }) });

describe('recordings', () => {
  it('counts one voice by the minute', async () => {
    const costs: number[] = [], run = vi.fn(async () => ({ text: ' Do not eat. ' }));
    expect(await (await call('/api/listen', await wav(60), { run }, 'audio/wav', counter(costs))).json()).toEqual({ text: 'Do not eat.' });
    expect(costs).toEqual([47]);
  });
  it('tells several voices apart, at their own price', async () => {
    const costs: number[] = [], run = async () => ({ results: { channels: [{ alternatives: [{ words: [{ speaker: 0, word: 'hi' }, { speaker: 1, word: 'yes' }] }] }] } });
    expect(await (await call('/api/listen?voices=many', await wav(60), { run }, 'audio/wav', counter(costs))).json()).toEqual({ text: 'Voice 1: hi\nVoice 2: yes' });
    expect(costs).toEqual([473]);
  });
  it('refuses what is too long, empty or not a recording', async () => {
    const run = vi.fn();
    // Half the samples a second is twice the minutes for the same size.
    const slow = await wav(2);
    new DataView(slow).setUint32(24, 8_000, true);
    for (const [path, body] of [['/api/listen', await wav(301)], ['/api/listen?voices=many', await wav(241)], ['/api/listen', await wav(0)], ['/api/listen', 'x'.repeat(100)], ['/api/listen', slow]] as const) expect((await call(path, body, { run })).status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });
  it('says so when nobody speaks, and when the AI is off', async () => {
    expect((await call('/api/listen', await wav(1), { run: async () => ({ text: '' }) })).status).toBe(422);
    expect((await call('/api/listen', await wav(1), undefined)).status).toBe(503);
  });
});
describe('documents', () => {
  const pdf = 'application/pdf';
  it('gives the words, and says when a file holds only pictures', async () => {
    expect(await (await call('/api/file', '%PDF', { toMarkdown: async () => ({ format: 'markdown', data: '# file.pdf\n## Contents\n### Page 1\nPay 5.' }) }, pdf)).json()).toEqual({ text: 'Pay 5.' });
    expect((await call('/api/file', '%PDF', { toMarkdown: async () => ({ format: 'markdown', data: '# file.pdf\n' }) }, pdf)).status).toBe(422);
  });
  it('refuses other files and big ones', async () => {
    const toMarkdown = vi.fn();
    expect((await call('/api/file', 'x', { toMarkdown }, 'text/html')).status).toBe(400);
    expect((await call('/api/file', new Uint8Array(5 * 1024 * 1024 + 1), { toMarkdown }, pdf)).status).toBe(400);
    expect(toMarkdown).not.toHaveBeenCalled();
  });
  it('does not show what went wrong inside', async () => expect((await call('/api/file', 'x', { toMarkdown: async () => ({ format: 'error', error: 'boom' }) }, pdf)).status).toBeGreaterThanOrEqual(500));
});
