import { describe, it, expect, vi } from 'vitest';
import worker, { Env } from './index';

const ITEMS = [{ id: 'REQ-001', title: 'Fast page', description: 'The page must be fast.' }];
const good = { id: 'REQ-001', quote: 'must be fast', problem: 'No figure.', question: 'How fast?', suggestion: 'The page must load within [2] seconds.' };

const call = (path: string, body: unknown, env: Env = {}, init: RequestInit = {}) =>
  worker.fetch(new Request(`https://trace.test${path}`, {
    method: 'POST', headers: { origin: 'https://trace.test' }, body: JSON.stringify(body), ...init,
  }), env);
const ai = (response: unknown) => ({ run: vi.fn(async () => ({ response })) });

describe('AI review', () => {
  it.each([['object', (x: unknown) => x], ['string', JSON.stringify]])('returns findings when the model answers with an %s', async (_, wrap) => {
    const res = await call('/api/review', { items: ITEMS }, { AI: ai(wrap({ findings: [good] })) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ findings: [good] });
  });

  it('drops findings with an invented id or quote', async () => {
    const findings = [{ ...good, id: 'REQ-999' }, { ...good, quote: 'must be blue' }, { ...good, quote: ' ' }, null, good];
    const res = await call('/api/review', { items: ITEMS }, { AI: ai({ findings }) });
    expect((await res.json()).findings).toEqual([good]);
  });

  it('drops requirements the model calls clear, and accepts a quote wrapped in quote marks', async () => {
    const findings = [{ ...good, clear: true }, { ...good, clear: false, quote: '"must be fast."' }];
    const res = await call('/api/review', { items: ITEMS }, { AI: ai({ findings }) });
    expect((await res.json()).findings).toHaveLength(1);
  });

  it('reads JSON wrapped in other text, and asks once without a response format', async () => {
    const AI = ai('Here you go:\n```json\n' + JSON.stringify({ findings: [good] }) + '\n```');
    const res = await call('/api/review', { items: ITEMS }, { AI });
    expect((await res.json()).findings).toEqual([good]);
    expect(AI.run).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(AI.run.mock.calls)).not.toContain('response_format');
  });

  it('says no problems only when every requirement was judged clear', async () => {
    const status = async (findings: unknown[]) => (await call('/api/review', { items: ITEMS }, { AI: ai({ findings }) })).status;
    expect(await status([{ ...good, clear: true }])).toBe(200);
    expect(await status([])).toBe(502);
    expect(await status([{ ...good, clear: false, quote: 'not in the text' }])).toBe(502);
  });

  it('sends only the id, title and description', async () => {
    const AI = ai({ findings: [] });
    await call('/api/review', { items: [{ ...ITEMS[0], owner: 'Private Name' }] }, { AI });
    expect(JSON.stringify(AI.run.mock.calls)).not.toContain('Private Name');
  });

  it.each([[{ items: [] }], [{ items: Array(26).fill(ITEMS[0]) }], [{ items: [{ ...ITEMS[0], description: 'x'.repeat(601) }] }], [null]])(
    'refuses bad input without calling the model', async (body) => {
      const AI = ai({ findings: [] });
      expect((await call('/api/review', body, { AI })).status).toBe(400);
      expect(AI.run).not.toHaveBeenCalled();
    }
  );

  it('explains itself when AI is missing, limited, failing or answering nonsense', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const limited = { limit: async () => ({ success: false }) };
    const broken = { run: async () => { throw new Error('4006: allowance used'); } };
    const statuses = await Promise.all([
      call('/api/review', { items: ITEMS }),
      call('/api/review', { items: ITEMS }, { AI: ai({}), REVIEW_LIMIT: limited }),
      call('/api/review', { items: ITEMS }, { AI: broken }),
      call('/api/review', { items: ITEMS }, { AI: ai('not json') }),
    ].map(async (p) => { const r = await p; expect((await r.json()).error).toBeTruthy(); return r.status; }));
    expect(statuses).toEqual([503, 429, 502, 502]);
    quiet.mockRestore();
  });
});

describe('analytics', () => {
  it('counts a known event', async () => {
    const EVENTS = { writeDataPoint: vi.fn() };
    expect((await call('/api/event', { name: 'import_finished', detail: 'compose' }, { EVENTS })).status).toBe(204);
    expect(EVENTS.writeDataPoint).toHaveBeenCalledWith({ indexes: ['import_finished'], blobs: ['import_finished', 'compose'] });
  });
  it.each([{ name: 'import_finished', detail: 'my secret plan' }, { name: 'toString', detail: 'x' }, { name: 'visit' }])('refuses %o', async (body) => {
    const EVENTS = { writeDataPoint: vi.fn() };
    expect((await call('/api/event', body, { EVENTS })).status).toBe(400);
    expect(EVENTS.writeDataPoint).not.toHaveBeenCalled();
  });
});

it('refuses other sites, other methods and other paths', async () => {
  expect((await call('/api/event', {}, {}, { headers: { origin: 'https://evil.test' } })).status).toBe(403);
  expect((await call('/api/event', {}, {}, { method: 'GET', body: undefined })).status).toBe(405);
  expect((await call('/api/other', {})).status).toBe(404);
});
