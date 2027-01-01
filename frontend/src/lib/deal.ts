/** What a bill or contract costs, who promises what, and how it ends. Plain rules for English that only pick out sentences. No AI. */

export type DealKind = 'owe' | 'amount' | 'you' | 'they' | 'end' | 'watch';
export interface DealLine { line: number; kind: DealKind; amounts: string[] }

const NUM = '\\d+(?:[.,\\u00a0 ]?\\d{2,3})*';
const AMOUNT = new RegExp(`(?:(?<=\\s)[-−])?(?:[$€£₹¥]|\\b(?:USD|EUR|GBP|INR|CAD|AUD|Rs\\.?))\\s?${NUM}|\\b${NUM}\\s?(?:€|(?:dollars|euros?|pounds|rupees|USD|EUR|GBP|INR|CAD|AUD)\\b)`, 'g');
export const amountsIn = (text: string) => text.match(AMOUNT) ?? [];

/** Paper between two parties, or a bill. "You must not eat" in a hospital letter is neither. */
const CONTRACT = /\b(?:lease|tenancy|tenant|lessee|landlord|agreement|contract|terms (?:and|&) conditions|subscription|loan|borrower|policyholder)\b/i;
const BILL = /\b(?:invoice|bill|amount due|balance due|total due|payment due|statement of account)\b/i;

// shortcut: takes the reader for the tenant, customer or employee; let them choose a side if landlords start using this.
const YOU = 'you|tenants?|lessees?|customers?|clients?|employees?|borrowers?|buyers?|members?|subscribers?|policyholders?|renters?|guests?';
const PARTY = new RegExp(`\\b(?:(${YOU})|we|landlords?|lessors?|owners?|company|employers?|lenders?|bank|sellers?|providers?|suppliers?|insurers?|agency)\\b`, 'gi');
const MUST = /(?:\b|')(?:must|shall|will|ll|agrees? (?:not )?to|(?:is|are) (?:required|obliged|responsible)|(?:has|have) to|may not|cannot)\b/i;
const END = /\b(?:terminat(?:e|es|ed|ion)|cancel(?:s|led|lation)?|notice period|lock-?in period|early exit|move out|vacate|(?:end|leave) (?:this|the) (?:lease|agreement|contract|tenancy|subscription))\b/i;
const WATCH = /\b(?:late (?:fee|charge|payment)|penalt(?:y|ies)|interest (?:of|at|is)|non-?refundable|not refundable|automatic(?:ally)? renew\w*|renew\w* automatically|auto-?renew\w*|reserves? the right|forfeit\w*|without (?:prior )?notice|(?:no|not|won't) refund\w*|(?:prices?|fees?|rent) may (?:go up|rise|increase|change))\b/i;
const DUE = /\b(?:due|payable|owed?|owing|please pay|pay by|outstanding)\b/i;

/** Money or goods that come to the reader. */
const YOURS = new RegExp(`\\b(?:${YOU})\\b(?:'ll| (?:shall|will)) (?:also )?(?:receive|get|be (?:paid|given|entitled|refunded))\\b`, 'i');
const CHARGED = /\b(?:will|shall|may) be (?:charged|billed|debited)|\b(?:will|shall)(?: also)? (?:charge|bill|take (?:a )?payment|pay\b)|\bcharges? shall be (?:borne|paid) by\b/i;
/** Whose promise it is: the last one named before "shall", or the one after "by the". */
function who(text: string): 'you' | 'they' | null {
  const must = MUST.exec(text);
  if (!must) return null;
  if (YOURS.test(text)) return 'they';
  const before = [...text.slice(0, must.index).matchAll(PARTY)].pop();
  const by = before ?? [...(/\bby (?:the )?\w+/i.exec(text.slice(must.index))?.[0] ?? '').matchAll(PARTY)].pop();
  return by ? (by[1] ? 'you' : 'they') : null;
}

export function dealIn(lines: string[]): DealLine[] {
  const all = lines.join('\n');
  if (!CONTRACT.test(all) && !(BILL.test(all) && amountsIn(all).length)) return [];
  return lines.flatMap((text, line): DealLine[] => {
    const amounts = amountsIn(text);
    const party = who(text);
    const theyMay = /\bmay\b(?! not)/i.exec(text);
    const named = theyMay && [...text.slice(0, theyMay.index).matchAll(PARTY)].pop();
    const kind: DealKind | null = END.test(text) ? 'end'
      : WATCH.test(text) || (named && !named[1]) ? 'watch'
      : CHARGED.test(text) && !(party === 'they' && /\bpay\b/i.test(text)) && !YOURS.test(text) ? 'owe'
      : party === 'they' ? 'they'
      : (amounts.length && party === 'you') || DUE.test(text) || /^(?:please )?pay\b/i.test(text) ? 'owe'
      : party ?? (amounts.length ? 'amount' : null);
    return kind ? [{ line, kind, amounts }] : [];
  });
}
