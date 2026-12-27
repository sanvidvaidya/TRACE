/**
 * The complete list of what TRACE counts. Each event may carry one word from
 * its list, and the server rejects anything else, so plan text cannot leak in.
 */
export const EVENTS = {
  visit: ['new', 'returning'],
  import_started: ['paste', 'dialog'],
  import_finished: ['requirements', 'openapi', 'compose', 'kubernetes', 'terraform', 'trace'],
  fix_applied: ['suggestion', 'own_words', 'conflict', 'accepted', 'test_drafted'],
  reached_ready: ['sample', 'own'],
  memo_taken: ['copied', 'downloaded'],
  project_downloaded: ['file'],
  ai_review: ['finished', 'failed'],
} as const;

export type EventName = keyof typeof EVENTS;

export function isEvent(name: unknown, detail: unknown): name is EventName {
  return typeof name === 'string' && Object.hasOwn(EVENTS, name) && (EVENTS[name as EventName] as readonly unknown[]).includes(detail);
}

/** Counts one event. Never throws, and stays silent when the visitor asked not to be tracked. */
export function track<N extends EventName>(name: N, detail: (typeof EVENTS)[N][number]) {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.doNotTrack === '1' || nav.globalPrivacyControl) return;
  fetch('/api/event', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, detail }),
    keepalive: true,
  }).catch(() => {});
}
