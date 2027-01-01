/** Short codes on prescriptions. Fixed, so that no AI has to guess at them. */
const CODES: [RegExp, string][] = [
  [/^(?:od|qd)$/, 'once a day. On eye drops, "OD" can mean the right eye'],
  [/^(?:bd|bid)$/, 'twice a day'],
  [/^(?:tds|tid)$/, 'three times a day'],
  [/^(?:qds|qid)$/, 'four times a day'],
  [/^qod$/, 'every other day'],
  [/^ac$/, 'before food'],
  [/^pc$/, 'after food'],
  [/^(?:nocte|hs)$/, 'at night, at bedtime'],
  [/^mane$/, 'in the morning'],
  [/^prn$/, 'only when needed'],
  [/^stat$/, 'straight away, once'],
  [/^po$/, 'by mouth'],
  [/^sos$/, 'only if needed'],
];
/** A dose, a counted tablet, or "Tab." before a name. "Open a new tab" and "rent drops" are not about medicine. */
const DOSE = /\b\d+(?:[.,]\d+)?\s?(?:mg|mcg|µg|iu)\b|\b(?:\d+|one|two|three|half a)\s+(?:tablets?|capsules?|drops|puffs)\b|\b(?:eye|ear|nose) drops\b/i;
const NAMED = /\b(?:TAB|CAP|SYR|INJ|Tab|Cap|Syr|Inj)s?\. *[A-Z]/;

export const isMedicine = (text: string) => DOSE.test(text) || NAMED.test(text);

/** The codes in a text and what they usually mean. None, unless the text is about a medicine. */
export function medicineCodes(text: string): { code: string; means: string }[] {
  if (!isMedicine(text)) return [];
  const words = [...new Set(text.match(/\b[A-Za-z](?:\.[A-Za-z]){1,3}\b|\b[A-Za-z]{2,5}\b/g) ?? [])];
  const seen = new Set<string>();
  return words.flatMap((code) => {
    const key = code.replace(/\./g, '').toLowerCase();
    const means = CODES.find(([c]) => c.test(key))?.[1];
    if (!means || seen.has(key)) return [];
    seen.add(key);
    return [{ code, means }];
  });
}
