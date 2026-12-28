/** Shared by the page and the worker: what is sent for an AI review, and what is accepted back. */
export interface ReviewItem {
  id: string;
  title: string;
  description: string;
}

export interface AiFinding {
  id: string;
  /** Words copied from the requirement that caused the finding. */
  quote: string;
  problem: string;
  question: string;
  suggestion: string;
}

export const MAX_ITEMS = 25;
export const MAX_CHARS = 600;
/** Longest text accepted per field. Small, because anyone can call the endpoint and the answer is paid for by length. */
const LIMITS = { id: 80, title: 120, description: MAX_CHARS };

export function isReviewItem(v: any): v is ReviewItem {
  return !!v && Object.entries(LIMITS).every(([k, max]) => typeof v[k] === 'string' && v[k].length <= max) && !!v.id && !!v.description;
}

/** Ignores case, spacing, and quote marks or a full stop the model wraps around its quote. */
const flat = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim().replace(/^["'“‘]+|["'”’.]+$/g, '');

/**
 * Keeps only findings that point at a real requirement and quote words that
 * are really in it. A model can invent both, so neither is taken on trust.
 */
export function cleanFindings(raw: any, items: ReviewItem[]): AiFinding[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const list: any[] = Array.isArray(raw?.findings) ? raw.findings : [];
  return list
    .filter((f) => {
      if (!f || f.clear === true || !['id', 'quote', 'problem', 'question', 'suggestion'].every((k) => typeof f[k] === 'string')) return false;
      const item = byId.get(f.id);
      return !!item && !!flat(f.quote) && !!f.problem.trim() && flat(`${item.title} ${item.description}`).includes(flat(f.quote));
    })
    .slice(0, MAX_ITEMS)
    .map((f) => ({
      id: f.id,
      quote: f.quote.slice(0, 200),
      problem: f.problem.slice(0, 300),
      question: f.question.slice(0, 300),
      suggestion: f.suggestion.slice(0, MAX_CHARS),
    }));
}

/** What is sent for one requirement. Titles repeat the start of the text, so a long one is cut. */
export const toReviewItem = ({ id, title, description }: ReviewItem): ReviewItem => ({ id, title: title.slice(0, LIMITS.title), description });

export interface Review {
  findings: AiFinding[];
  /** Requirements the AI gave no usable answer for. */
  unchecked?: string[];
}

/** Asks the site's own worker for a review. Throws with a message to show the person. */
export async function requestReview(items: ReviewItem[]): Promise<Review> {
  let res: Response;
  try {
    res = await fetch('/api/review', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items }),
    });
  } catch {
    throw new Error('Could not reach the AI review. Check your connection and try again.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body?.findings)) throw new Error(body?.error || 'The AI review is not available right now.');
  return body;
}
