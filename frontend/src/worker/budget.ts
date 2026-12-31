/**
 * One counter for the whole site, so one visitor cannot use up the AI reviews for everyone,
 * and the site never goes past Cloudflare's free 10,000 units ("neurons") a day.
 */
export const SITE_DAY = 9000;
export const VISITOR_DAY = 3000;

/** The most a review can cost, at the model's listed price for tokens in and out. */
export const mostItCanCost = (input: string, maxTokens: number) =>
  Math.ceil((new TextEncoder().encode(input).length / 3) * 0.026668 + maxTokens * 0.204805);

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
    const over = used + cost > VISITOR_DAY ? 'visitor' : day.total + cost > SITE_DAY ? 'site' : null;
    if (!over) {
      day.visitors[who] = used + cost;
      day.total += cost;
      await this.state.storage.put('day', day);
    }
    return over;
  }

  async alarm(): Promise<void> {
    await this.state.storage.deleteAll();
  }
}
