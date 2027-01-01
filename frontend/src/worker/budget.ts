/**
 * One counter for the whole site, so one visitor cannot use up the AI reviews for everyone,
 * and the site never goes past Cloudflare's free 10,000 units ("neurons") a day.
 */
export const SITE_DAY = 9000;
export const VISITOR_DAY = 3000;

/** The models, with their listed price for one token in and one token out. */
export const LLAMA = { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', in: 0.026668, out: 0.204805 };
export const GEMMA = { id: '@cf/google/gemma-4-26b-a4b-it', in: 0.009091, out: 0.027273 };

/** Speech to text, with the listed price of one minute. Only the second can tell voices apart. */
export const WHISPER = { id: '@cf/openai/whisper-large-v3-turbo', minute: 46.63 };
export const NOVA = { id: '@cf/deepgram/nova-3', minute: 472.73 };

/** The most a review can cost. */
export const mostItCanCost = (input: string, maxTokens: number, model = LLAMA) =>
  Math.ceil((new TextEncoder().encode(input).length / 3) * model.in + maxTokens * model.out);

interface Storage {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  deleteAll(): Promise<void>;
  setAlarm(at: number): Promise<void>;
}
interface State { storage: Storage; blockConcurrencyWhile<T>(run: () => Promise<T>): Promise<T> }
interface Day { date: string; salt: string; total: number; visitors: Record<string, number> }

export class Budget {
  private state: State;
  constructor(state: State) { this.state = state; }

  async fetch(request: Request): Promise<Response> {
    const { visitor, cost } = (await request.json()) as { visitor: string; cost: number };
    // One at a time, so reviews that arrive together are all counted.
    return Response.json({ over: await this.state.blockConcurrencyWhile(() => this.spend(visitor, cost)) });
  }

  private async spend(visitor: string, cost: number): Promise<'visitor' | 'site' | null> {
    const now = new Date();
    const date = now.toISOString().slice(0, 10);
    let day = (await this.state.storage.get('day')) as Day | undefined;
    if (day?.date !== date) {
      day = { date, salt: crypto.randomUUID(), total: 0, visitors: {} };
      await this.state.storage.setAlarm(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    }
    // The address is scrambled with that day's random salt, and the count is wiped at midnight UTC.
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(day.salt + visitor));
    const who = [...new Uint8Array(hash).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');

    const used = day.visitors[who] || 0;
    const over = cost > 0 && used + cost > VISITOR_DAY ? 'visitor' : cost > 0 && day.total + cost > SITE_DAY ? 'site' : null;
    if (!over) {
      // A cost below zero gives back what an answer did not use, perhaps just after midnight.
      day.visitors[who] = Math.max(0, used + cost);
      day.total = Math.max(0, day.total + cost);
      await this.state.storage.put('day', day);
    }
    return over;
  }

  async alarm(): Promise<void> {
    await this.state.storage.deleteAll();
  }
}
