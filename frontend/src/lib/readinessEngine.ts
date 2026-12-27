/**
 * TRACE readiness engine.
 *
 * Everything here is deterministic and runs in the browser. The same graph
 * always produces the same score, the same blockers and the same blast radius.
 * Each function returns the evidence behind its answer, so the UI can show
 * the working rather than just the result.
 */
import {
  TraceNode,
  TraceEdge,
  ReadinessResult,
  ReadinessDimension,
  DimensionCheck,
  Blocker,
  Contradiction,
  EstimationResult,
} from '../types/trace';

/* ------------------------------------------------------------------ */
/* 1. Ambiguity detection                                              */
/* ------------------------------------------------------------------ */

export interface AmbiguityFix {
  /** What the user picks, in plain English. */
  label: string;
  /** Text that replaces the vague phrase in the description. */
  replacement: string;
  /** Text that replaces the vague phrase in the title. */
  titleReplacement: string;
  /** Used instead of `replacement` when the vague word was plural ("users"). */
  plural?: string;
  /** Testable acceptance criterion added to the requirement. */
  criterion: string;
}

export interface AmbiguityPattern {
  id: string;
  regex: RegExp;
  reason: string;
  fix: string;
  /** One-click rewrites. Empty when no rewrite would read well: the person writes their own. */
  fixes: AmbiguityFix[];
  /** Skip this check when the text already contains this, e.g. a time figure. */
  unless?: RegExp;
}

const HAS_TIME = /\d+\s*(?:ms|milliseconds?|s|secs?|seconds?|mins?|minutes?|h|hours?|days?)\b/i;

export const AMBIGUITY_PATTERNS: AmbiguityPattern[] = [
  {
    id: 'latency',
    regex: /\b(?:in\s+)?(real[\s-]time|instantaneous(?:ly)?|zero latency)\b/i,
    reason: 'Speed is not defined',
    fix: 'Say how fast, in milliseconds, minutes or hours.',
    fixes: [
      {
        label: 'Within 500 ms (event stream)',
        replacement: 'with under 500 ms latency',
        titleReplacement: 'Sub-Second',
        criterion: 'Given the trigger happens, when the system responds, then the result is available within 500 ms (p95).',
      },
      {
        label: 'Within 60 minutes (hourly batch)',
        replacement: 'every 60 minutes',
        titleReplacement: 'Hourly',
        criterion: 'Given the trigger happens, when the hourly batch runs, then the result is available within 60 minutes.',
      },
      {
        label: 'Within 24 hours (nightly batch)',
        replacement: 'every 24 hours',
        titleReplacement: 'Daily',
        criterion: 'Given the trigger happens, when the nightly batch runs, then the result is available within 24 hours.',
      },
    ],
  },
  {
    id: 'subjective',
    regex: /\b(seamless(?:ly)?|frictionless|intuitive(?:ly)?)\b/i,
    reason: 'Quality word that cannot be tested',
    fix: 'Replace it with a contract or behaviour a test can check.',
    fixes: [
      {
        label: 'Documented REST contract',
        replacement: 'through a documented OpenAPI 3.0 contract',
        titleReplacement: 'Contract-Tested',
        criterion: 'Given a request that violates the OpenAPI schema, when it is sent, then it is rejected with a 4xx and a validation message.',
      },
      {
        label: 'Single sign-on',
        replacement: 'through single sign-on (OAuth 2.0 / OIDC)',
        titleReplacement: 'SSO-Based',
        criterion: 'Given a signed-in user, when they open the linked tool, then no second login is requested.',
      },
      {
        label: 'Guaranteed-delivery events',
        replacement: 'through events with guaranteed delivery and retry',
        titleReplacement: 'Event-Driven',
        criterion: 'Given the receiver is down, when an event is sent, then it is retried until delivered or moved to a dead-letter queue.',
      },
    ],
  },
  {
    id: 'capacity',
    regex: /\b(as much as needed|huge scale|all data|unlimited)\b/i,
    reason: 'Capacity has no limit',
    fix: 'Give a number: requests per second, GB per day, or replicas.',
    fixes: [
      {
        label: 'Up to 5,000 requests/sec',
        replacement: 'up to 5,000 requests per second',
        titleReplacement: 'Rate-Limited',
        criterion: 'Given 5,000 requests per second, when load is sustained for 10 minutes, then p95 latency stays under 300 ms.',
      },
      {
        label: 'Up to 50 GB/day',
        replacement: 'up to 50 GB of data per day',
        titleReplacement: 'Bounded',
        criterion: 'Given 50 GB of new data in a day, when ingestion runs, then it completes inside the daily window.',
      },
      {
        label: 'Up to 8 replicas',
        replacement: 'on up to 8 replicas',
        titleReplacement: 'Capped',
        criterion: 'Given peak load, when autoscaling triggers, then no more than 8 replicas are created.',
      },
    ],
  },
  {
    id: 'mechanism',
    regex: /\b(smart|intelligent|ai[\s-]powered)\b/i,
    reason: 'How it decides is not stated',
    fix: 'Say whether it uses fixed rules, a trained model, or a human check.',
    fixes: [
      {
        label: 'Fixed, inspectable rules',
        replacement: 'rule-based',
        titleReplacement: 'Rule-Based',
        criterion: 'Given the same inputs, when the rules run twice, then they return the same result and list the rules that fired.',
      },
      {
        label: 'Trained statistical model',
        replacement: 'model-based (XGBoost)',
        titleReplacement: 'Model-Based',
        criterion: 'Given the holdout set, when the model is evaluated, then precision is at least 0.80.',
      },
      {
        label: 'LLM with human approval',
        replacement: 'LLM-assisted, human-approved',
        titleReplacement: 'Human-Approved',
        criterion: 'Given an LLM draft, when it is shown, then nothing is sent until a named person approves it.',
      },
    ],
  },
  {
    id: 'actor',
    // "Users" on its own is normal English. "Every user" hides which role is meant.
    regex: /\b(stakeholders?|someone|(?<=\b(?:every|all|any|each)\s)users?)\b(?!\s+(?:ids?|names?|accounts?|records?|roles?|data)\b)/i,
    reason: 'It is unclear who this is for',
    fix: 'Name the role.',
    fixes: [
      {
        label: 'Customer',
        replacement: 'customer',
        plural: 'customers',
        titleReplacement: 'Customer',
        criterion: 'Given someone who is not signed in as a customer, when they try this, then access is denied.',
      },
      {
        label: 'Support agent',
        replacement: 'support agent',
        plural: 'support agents',
        titleReplacement: 'Support Agent',
        criterion: 'Given someone without the support agent role, when they try this, then access is denied.',
      },
      {
        label: 'Workspace admin',
        replacement: 'workspace admin',
        plural: 'workspace admins',
        titleReplacement: 'Workspace Admin',
        criterion: 'Given someone without the workspace admin role, when they try this, then access is denied.',
      },
    ],
  },
  {
    id: 'speed-adverb',
    regex: /\b(quickly|rapidly|promptly|as soon as possible|asap|(?:in|within) a timely (?:manner|fashion)|(?:in|within) a reasonable (?:amount of )?time)\b/i,
    reason: 'Speed is not defined',
    fix: 'Say how fast, in seconds, minutes or hours.',
    unless: HAS_TIME,
    fixes: [
      ['Within 2 seconds', 'within 2 seconds'],
      ['Within 1 minute', 'within 1 minute'],
      ['Within 1 hour', 'within 1 hour'],
    ].map(([label, text]) => ({
      label,
      replacement: text,
      titleReplacement: text,
      criterion: `Given normal load, when this runs, then it finishes ${text} for 95 of every 100 attempts.`,
    })),
  },
  {
    id: 'speed-adjective',
    regex: /\b(fast|faster|responsive|snappy|low[\s-]latency|(?<!in a |within a )timely|(?<!in a |within a )reasonable (?:amount of )?time)\b/i,
    reason: 'Speed is not defined',
    fix: 'Say what must finish, and in how many seconds.',
    unless: HAS_TIME,
    fixes: [],
  },
  {
    id: 'ease',
    regex: /\b(easy|easily|simple(?!\s+(?:interest|majority|mail|storage|queue|object)\b)|user[\s-]friendly|effortless(?:ly)?)\b/i,
    reason: 'Ease of use cannot be tested as written',
    fix: 'Say what a first-time person can finish without help, and in how many steps or minutes.',
    fixes: [],
  },
  {
    id: 'quality',
    regex: /\b(scalable|robust|secure|reliable|flexible|efficient|modern|high[\s-]quality|performant|delightful|engaging|relevant|graceful(?:ly)?|world[\s-]class|best[\s-]in[\s-]class|state[\s-]of[\s-]the[\s-]art|clean(?!\s+(?:up|install|room)\b|-))\b/i,
    reason: 'Quality word with no measure',
    fix: 'Say what would prove it: a load figure, an uptime target or a named security standard.',
    fixes: [],
  },
  {
    id: 'open-ended',
    regex: /\b(etc|and so on|as appropriate|as needed|if possible|where possible|various|several|a large number of|large numbers of|a lot of|lots of|(?<!-|how |as )many(?!-))\b/i,
    reason: 'The scope is left open',
    fix: 'List every case, or give a number.',
    fixes: [],
  },
  {
    id: 'placeholder',
    regex: /(\[[^\]]+\])/,
    reason: 'A blank still has to be filled in',
    fix: 'Agree the figure or name with your team, then replace the [brackets].',
    fixes: [],
  },
];

export type AuditIssueKind = 'PATTERN' | 'NO_CRITERIA' | 'PLACEHOLDER_CRITERIA' | 'NO_OWNER';

const FILLER = /\b(tbd|tbc|todo|lorem|ipsum|foo|bar|baz|xxx+|placeholder|it works|works (?:as expected|correctly|properly|fine)|as expected|expected (?:result|outcome|behaviou?r))\b|\[[^\]]*\]/i;
const realWords = (s: string) => (s.match(/[a-z]{3,}|\d+/gi) || []).filter((w) => !/^(?:the|and|then|when|given|that|this|with)$/i.test(w));

/** True when a tester could not run this: blanks, filler, or "Given x, when y, then z". */
export function isPlaceholderCriterion(ac: string): boolean {
  if (FILLER.test(ac)) return true;
  const m = /given\s+(.+?),?\s+when\s+(.+?),?\s+then\s+(.+)$/i.exec(ac);
  if (!m) return realWords(ac).length < 3;
  return !realWords(m[1]).length || !realWords(m[2]).length || realWords(m[3]).length < 2;
}

export interface AuditIssue {
  kind: AuditIssueKind;
  patternId?: string;
  /** The exact words that triggered the issue, if any. */
  match?: string;
  reason: string;
  fix: string;
  fixes: AmbiguityFix[];
}

export function auditRequirement(req: TraceNode): {
  isAmbiguous: boolean;
  notes: string[];
  remediations: string[];
  issues: AuditIssue[];
} {
  const issues: AuditIssue[] = [];
  const text = `${req.title} ${req.description}`;

  const accepted: string[] = req.metadata?.accepted_terms || [];
  for (const pat of AMBIGUITY_PATTERNS) {
    if (accepted.includes(pat.id) || pat.unless?.test(text)) continue;
    const match = pat.regex.exec(text);
    if (match) {
      issues.push({
        kind: 'PATTERN',
        patternId: pat.id,
        match: match[1] ?? match[0],
        reason: pat.reason,
        fix: pat.fix,
        fixes: pat.fixes,
      });
    }
  }

  if ((req.acceptance_criteria || []).length === 0) {
    issues.push({
      kind: 'NO_CRITERIA',
      reason: 'No acceptance criteria',
      fix: 'Add at least one Given / When / Then condition a test can check.',
      fixes: [
        {
          label: 'Happy path',
          replacement: '',
          titleReplacement: '',
          criterion: `Given [a starting point], when [someone does something], then [what they see or what is saved].`,
        },
        {
          label: 'Bad input',
          replacement: '',
          titleReplacement: '',
          criterion: `Given missing or invalid input, when "${req.title}" runs, then a clear validation error is shown and nothing changes.`,
        },
      ],
    });
  }

  const weak = (req.acceptance_criteria || []).filter(isPlaceholderCriterion);
  if (weak.length && weak.length === (req.acceptance_criteria || []).length) {
    issues.push({
      kind: 'PLACEHOLDER_CRITERIA',
      match: weak[0].length > 60 ? `${weak[0].slice(0, 57)}...` : weak[0],
      reason: 'No acceptance criterion a tester could run',
      fix: 'Say the starting point, the action and the exact result to look for.',
      fixes: [],
    });
  }

  if (!req.owner) {
    issues.push({
      kind: 'NO_OWNER',
      reason: 'Nobody owns it',
      fix: 'Assign a team that answers questions about this requirement.',
      fixes: ['Customer Success', 'Data Platform Engineering', 'Product Management'].map((team) => ({
        label: team,
        replacement: team,
        titleReplacement: '',
        criterion: '',
      })),
    });
  }

  return {
    isAmbiguous: issues.length > 0,
    notes: issues.map((i) => (i.match ? `${i.reason} ('${i.match}')` : i.reason)),
    remediations: issues.map((i) => i.fix),
    issues,
  };
}

/** Apply one fix to a requirement and return the rewritten copy. */
export function applyAuditFix(req: TraceNode, issue: AuditIssue, fix: AmbiguityFix): TraceNode {
  const next: TraceNode = { ...req, acceptance_criteria: [...(req.acceptance_criteria || [])] };

  if (issue.kind === 'PATTERN' && issue.patternId) {
    const pat = AMBIGUITY_PATTERNS.find((p) => p.id === issue.patternId)!;
    const global = new RegExp(pat.regex.source, 'gi');
    next.description = tidy(
      req.description.replace(global, (word) => {
        const text = fix.plural && /s$/i.test(word) ? fix.plural : fix.replacement;
        return /^[A-Z]/.test(word) ? text.charAt(0).toUpperCase() + text.slice(1) : text;
      })
    );
    // Imported titles are cut from the description, so cut them again instead of patching words in.
    next.title = req.metadata?.auto_title ? shortTitle(next.description) : tidy(req.title.replace(global, fix.titleReplacement));
  }
  if (issue.kind === 'NO_OWNER') {
    next.owner = fix.replacement;
  }
  if (fix.criterion && !next.acceptance_criteria!.includes(fix.criterion)) {
    next.acceptance_criteria!.push(fix.criterion);
  }
  next.validation_status = 'VALIDATED_BY_HUMAN';
  next.is_ambiguous = auditRequirement(next).isAmbiguous;
  return next;
}

/** A person decided this wording is clear enough here. The check stays off for this requirement only. */
export function acceptTerm(req: TraceNode, patternId: string): TraceNode {
  const accepted: string[] = req.metadata?.accepted_terms || [];
  return { ...req, metadata: { ...req.metadata, accepted_terms: [...new Set([...accepted, patternId])] } };
}

/** "As a shopper, I want to save my cart so that I can pay later" */
export const STORY = /^as an?\s+(.+?),?\s+I\s+(?:want|need|would like|should be able|can)(?:\s+to)?\s+(.+?)(?:,?\s+so\s+(?:that\s+)?.+)?$/i;

/** First few words of a requirement, without "The system must". */
export function shortTitle(body: string): string {
  const story = STORY.exec(body);
  const core = (story ? story[2] : body).replace(/^(?:the\s+)?(?:system|app|platform|service)\s+(?:shall|must|should|will need to|needs to|has to|will)\s+/i, '');
  const words = core.split(/\s+/);
  let short = words.slice(0, 7).join(' ').replace(/[.,;:]$/, '');
  if (words.length > 7) short += '…';
  return short.charAt(0).toUpperCase() + short.slice(1);
}

function tidy(s: string): string {
  return s.replace(/\s{2,}/g, ' ').replace(/\s+([.,;])/g, '$1').trim();
}

/* ------------------------------------------------------------------ */
/* 2. Conflict detection                                               */
/* ------------------------------------------------------------------ */

const AUTO_TERMS = /\b(automatic|automatically|autonomous|autonomously|direct outreach|without (?:human )?review)\b/i;
const MANUAL_TERMS = /\b(manual approval|manually (?:reviewed|approved)|human sign-off|must approve|must be approved by|human review)\b/i;
/** "must not need manual approval" removes a gate, it does not add one. */
const NO_GATE = /\b(?:no|not|never|without)\b(?:\s+\w+){0,2}\s+(?:manual approval|human sign-off|human review)\b/gi;
/** "nothing is sent without human review" is a gate, despite the "without". */
const DOUBLE_NEGATIVE = /\b(?:no|not|never|nothing)\b[^.]*\bwithout\b[^.]*\b(?:approval|review|sign-off)\b/i;

function stance(n: TraceNode): { auto: boolean; manual: boolean } {
  const text = `${n.title} ${n.description}`;
  if (DOUBLE_NEGATIVE.test(text)) return { auto: false, manual: true };
  return { auto: AUTO_TERMS.test(text), manual: MANUAL_TERMS.test(text.replace(NO_GATE, ' ')) };
}

const SUBJECT_STOP = new Set(
  ('about action actions after also approval approve approved automatic automatically autonomous autonomously before being ' +
   'between cannot delay direct each every from have human into manual manually mandatory must need needs only other over ' +
   'person real review reviewed shall should sign system that their them then these they this time trigger triggering ' +
   'under until when where which will with within without').split(' ')
);

/** Words that say what a requirement is about, reduced to a rough stem. */
function subjects(n: TraceNode): Set<string> {
  const words = `${n.title} ${n.description}`.toLowerCase().split(/[^a-z]+/);
  return new Set(words.filter((w) => w.length >= 4 && !SUBJECT_STOP.has(w)).map((w) => w.replace(/(?:ies|es|s|ing|ed)$/, '')));
}

export const CONFLICT_OPTIONS = [
  'Human-in-the-loop: the system drafts, a person approves before anything is sent.',
  'Human-on-the-loop: the system acts, a person watches a live audit feed and can roll back.',
  'Confidence tiers: the system acts alone above 92% model confidence, a person reviews the rest.',
];

const UNIT_SECONDS: Array<[RegExp, number]> = [
  [/^(?:ms|milli)/i, 0.001], [/^s/i, 1], [/^mo/i, 2_629_800], [/^mi/i, 60], [/^h/i, 3600], [/^d/i, 86_400], [/^w/i, 604_800], [/^y/i, 31_557_600],
];
const DURATION = /(\d+(?:\.\d+)?)[\s-]*(ms|milliseconds?|s|secs?|seconds?|mins?|minutes?|h|hrs?|hours?|days?|weeks?|months?|years?)\b/i;
const DELETES = /\b(?:delet|eras|purg|destroy|remov)\w*/i;
const KEEPS = /\b(?:keep|kept|retain\w*|retention|archiv\w*|stor(?:e|ed|es|ing))\b/i;
const CEILING = /\b(?:at most|no more than|no longer than|up to|maximum|max)\b/i;
const FINISH_BY = /\b(?:within|under|in|less than|at most|no more than|below)\s+(?=\d)/i;
const NO_ACCOUNT = /\b(?:guests?\b|anonymous(?:ly)?\b|without\s+(?:\w+\s+){0,2}(?:account|log(?:ging)?[\s-]?in|sign(?:ing)?[\s-]?(?:in|up)|regist\w+))/i;
const NEEDS_ACCOUNT = /\b(?:must|shall|needs? to|has to|have to|required to)\s+(?:first\s+)?(?:create|have|register|sign|log|open)\b.*?\b(?:account|in|up|regist\w*)\b|\bregister(?:ed)?\s+before\b|\b(?:login|registration|account)\s+is\s+required\b/i;
const NOT = /\b(?:must|shall|should|can|may|will)\s*not\b|\bcannot\b|\bnever\b/i;
const RULE_WORDS = new Set(['second', 'minute', 'hour', 'day', 'week', 'month', 'year', 'keep', 'kept', 'retain', 'delet', 'remov', 'eras', 'purg', 'stor', 'archiv', 'least', 'most', 'more', 'than', 'account', 'creat', 'register', 'guest', 'every', 'never', 'anonymou']);

interface Duration { text: string; seconds: number }
function durationOf(text: string): Duration | null {
  const m = DURATION.exec(text);
  if (!m) return null;
  const unit = UNIT_SECONDS.find(([re]) => re.test(m[2]))!;
  return { text: m[0], seconds: Number(m[1]) * unit[1] };
}

/** How long data must stay (min) or may stay (max). */
function retention(text: string): { min?: Duration; max?: Duration } | null {
  const d = durationOf(text);
  if (!d) return null;
  if (KEEPS.test(text)) return CEILING.test(text) ? { max: d } : { min: d };
  return DELETES.test(text) ? { max: d } : null;
}

const overlap = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w));
const topic = (n: TraceNode) => new Set([...subjects({ ...n, title: '' })].filter((w) => !RULE_WORDS.has(w)));

type Found = Pick<Contradiction, 'kind' | 'title' | 'description' | 'options' | 'prompt'> & { auto_req?: string; manual_req?: string };

/** The first kind of contradiction found between two requirements, if any. */
/** "must sign in to check out": is checking out also what the open requirement allows? */
function sameGatedAction(closed: string, open: string): boolean {
  const actions = [...closed.matchAll(/\b(?:to|before|for)\s+([a-z]{3,})/gi)].map((m) => m[1].toLowerCase().replace(/ing$/, ''));
  const words: string[] = open.toLowerCase().match(/[a-z]+/g) || [];
  return actions.some((a) => words.some((w) => w === a || w.replace(/ing$/, '') === a));
}

function compare(ra: TraceNode, rb: TraceNode): Found | null {
  const sa = stance(ra);
  const sb = stance(rb);
  const pair = sa.auto && sb.manual ? [ra, rb] : sb.auto && sa.manual ? [rb, ra] : null;
  if (pair && overlap(subjects(ra), subjects(rb)).length) {
    return {
      kind: 'AUTONOMY', auto_req: pair[0].id, manual_req: pair[1].id,
      title: 'Full automation vs. a mandatory human gate',
      description: `${pair[0].id} asks the system to act on its own. ${pair[1].id} says a person must approve first. Both mention the same thing, so both cannot be true as written.`,
      prompt: 'Pick the operating model. TRACE rewrites the requirements to match:',
      options: CONFLICT_OPTIONS,
    };
  }

  const a = ra.description;
  const b = rb.description;
  const ta = topic(ra);
  const tb = topic(rb);
  const shared = overlap(ta, tb);
  const alike = shared.length / Math.max(1, new Set([...ta, ...tb]).size);
  const da = durationOf(a);
  const db = durationOf(b);
  const pickOne = da && db ? [`Use "${da.text}" from ${ra.id} in both.`, `Use "${db.text}" from ${rb.id} in both.`] : [];
  const choose = 'Pick the figure that is right. TRACE puts it in both requirements:';

  const ka = retention(a);
  const kb = retention(b);
  if (ka && kb && shared.length) {
    const clash = (x: typeof ka, y: typeof ka) => !!(x.max && y.min && x.max.seconds < y.min.seconds);
    if (clash(ka, kb) || clash(kb, ka)) {
      return {
        kind: 'RETENTION', title: 'Deleted before it may be deleted',
        description: `${ra.id} says "${da!.text}" and ${rb.id} says "${db!.text}" for the same data (${shared.slice(0, 3).join(', ')}). One deletes it while the other still needs it.`,
        prompt: choose, options: pickOne,
      };
    }
  }

  if (!ka && !kb && da && db && da.seconds !== db.seconds && FINISH_BY.test(a) && FINISH_BY.test(b) && alike >= 0.5) {
    return {
      kind: 'LIMIT', title: 'Two different time limits',
      description: `${ra.id} says "${da.text}" and ${rb.id} says "${db.text}" for what looks like the same thing. A tester would not know which one to check.`,
      prompt: choose, options: pickOne,
    };
  }

  const open = NO_ACCOUNT.test(a) ? ra : NO_ACCOUNT.test(b) ? rb : null;
  const closed = open === ra ? rb : ra;
  if (open && !NO_ACCOUNT.test(closed.description) && NEEDS_ACCOUNT.test(closed.description)
    && (sameGatedAction(closed.description, open.description) || /\b(?:every|all|each|any)\b/i.test(closed.description))) {
    return {
      kind: 'ACCESS', title: 'No account needed vs. an account required',
      description: `${open.id} lets people in without an account. ${closed.id} says they must have one.`,
      prompt: 'Only you know which is right. Open one of the two above and edit it.', options: [],
    };
  }

  if (NOT.test(a) !== NOT.test(b) && shared.length >= 2 && alike >= 0.75) {
    return {
      kind: 'OPPOSITE', title: 'One says do it, the other says never',
      description: `${ra.id} and ${rb.id} describe almost the same thing, but one of them forbids it.`,
      prompt: 'Only you know which is right. Open one of the two above and edit it.', options: [],
    };
  }
  return null;
}

export function detectConflicts(requirements: TraceNode[]): Contradiction[] {
  const conflicts: Contradiction[] = [];
  for (let i = 0; i < requirements.length; i++) {
    for (let j = i + 1; j < requirements.length; j++) {
      const ra = requirements[i];
      const rb = requirements[j];
      const dismissed: string[] = [...(ra.metadata?.not_conflicting || []), ...(rb.metadata?.not_conflicting || [])];
      if (dismissed.includes(ra.id) || dismissed.includes(rb.id)) continue;
      const found = compare(ra, rb);
      if (found) conflicts.push({ id: `CONF-${ra.id}-${rb.id}`, req_1: ra.id, req_2: rb.id, ...found });
    }
  }
  return conflicts;
}

/** A person decided these two can both be true. Recorded on the first requirement. */
export function dismissConflict(nodes: TraceNode[], c: Contradiction): TraceNode[] {
  return nodes.map((n) =>
    n.id === c.req_1
      ? { ...n, metadata: { ...n.metadata, not_conflicting: [...(n.metadata?.not_conflicting || []), c.req_2] } }
      : n
  );
}

function stripAuto(s: string): string {
  return tidy(
    s
      .replace(/\bautomatically trigger\b/gi, 'draft')
      .replace(/\bwithout delay\b/gi, '')
      .replace(new RegExp(AUTO_TERMS.source, 'gi'), '')
  );
}

/**
 * Resolve a conflict by rewriting the requirements involved.
 * Returns the updated requirements keyed by id.
 */
export function resolveConflict(
  nodes: TraceNode[],
  conflict: Contradiction,
  optionIndex: number
): Record<string, TraceNode> {
  if (conflict.kind === 'RETENTION' || conflict.kind === 'LIMIT') {
    const [keep, change] = (optionIndex === 0 ? [conflict.req_1, conflict.req_2] : [conflict.req_2, conflict.req_1])
      .map((id) => nodes.find((n) => n.id === id)!);
    const right = durationOf(keep.description)!.text;
    const wrong = durationOf(change.description)!.text;
    const swap = (t: string) => t.split(wrong).join(right);
    const description = swap(change.description);
    return {
      [change.id]: {
        ...change, description,
        title: change.metadata?.auto_title ? shortTitle(description) : swap(change.title),
        acceptance_criteria: (change.acceptance_criteria || []).map(swap),
        validation_status: 'VALIDATED_BY_HUMAN',
      },
    };
  }
  if (conflict.kind !== 'AUTONOMY') return {};
  const auto = nodes.find((n) => n.id === conflict.auto_req)!;
  const manual = nodes.find((n) => n.id === conflict.manual_req)!;
  const out: Record<string, TraceNode> = {};
  const addAC = (n: TraceNode, c: string): TraceNode => ({
    ...n,
    acceptance_criteria: [...(n.acceptance_criteria || []).filter((x) => x !== c), c],
    validation_status: 'VALIDATED_BY_HUMAN',
  });

  if (optionIndex === 0) {
    out[auto.id] = addAC(
      {
        ...auto,
        title: tidy(auto.title.replace(new RegExp(AUTO_TERMS.source, 'gi'), 'Approved')),
        description: `${stripAuto(auto.description).replace(/\.$/, '')}. Nothing is sent until the accountable person approves it.`,
      },
      'Given a drafted action, when no approval is recorded, then nothing happens.'
    );
  } else if (optionIndex === 1) {
    out[manual.id] = addAC(
      {
        ...manual,
        title: 'Human Oversight with Rollback',
        description: 'Every automated action is written to a live audit feed that the accountable person can review and roll back within 24 hours.',
      },
      'Given an automated action, when it is sent, then it appears in the audit feed within 1 minute with a working rollback.'
    );
  } else {
    out[auto.id] = addAC(
      {
        ...auto,
        title: tidy(auto.title.replace(new RegExp(AUTO_TERMS.source, 'gi'), 'Confidence-Tiered')),
        description: `${stripAuto(auto.description).replace(/\.$/, '')}, sending on its own only when model confidence is above 92%.`,
      },
      'Given model confidence of 92% or below, when an action is proposed, then it is routed for approval instead of sent.'
    );
    out[manual.id] = addAC(
      {
        ...manual,
        title: 'Approval Gate for Low-Confidence Actions',
        description: 'Any action proposed at 92% model confidence or below must be approved by the accountable person before it is sent.',
      },
      'Given a low-confidence action, when it is approved, then the approver and time are logged.'
    );
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 3. Impact propagation (blast radius)                                */
/* ------------------------------------------------------------------ */

/**
 * Which way a failure travels along each relation.
 *
 *   'reverse'  A -[rel]-> B means A needs B. If B fails, A is affected.
 *   'forward'  A -[rel]-> B means B needs A. If A fails, B is affected.
 *   'none'     the relation carries no failure (e.g. CONFLICTS_WITH).
 */
export const PROPAGATION: Record<string, 'forward' | 'reverse' | 'none'> = {
  DEPENDS_ON: 'reverse',
  IMPLEMENTED_BY: 'reverse',
  FOUNDED_ON: 'reverse',
  READS_FROM: 'reverse',
  WRITES_TO: 'reverse',
  VALIDATED_BY: 'forward',
  JUSTIFIES: 'forward',
  SUPPORTS: 'forward',
  ADDRESSES: 'none',
  EXPERIENCED_BY: 'none',
  CONFLICTS_WITH: 'none',
  CLARIFIED_BY: 'none',
};

export interface ImpactHop {
  hop: number;
  nodeId: string;
  /** The node it was reached from and the relation that carried it. */
  via?: { from: string; relation: string };
}

export function simulateFailureImpact(
  failedNodeId: string,
  nodes: TraceNode[],
  edges: TraceEdge[]
): {
  hops: ImpactHop[];
  affectedNodeIds: string[];
  affectedRequirements: TraceNode[];
  affectedComponents: TraceNode[];
  affectedWorkflows: TraceNode[];
  affectedTests: TraceNode[];
  affectedOutcomes: TraceNode[];
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
} {
  // Build "who is affected if X fails" adjacency once: O(E).
  const downstream = new Map<string, Array<{ to: string; relation: string }>>();
  const push = (from: string, to: string, relation: string) => {
    if (!downstream.has(from)) downstream.set(from, []);
    downstream.get(from)!.push({ to, relation });
  };
  for (const e of edges) {
    const dir = PROPAGATION[e.relation] ?? 'none';
    if (dir === 'reverse') push(e.target_id, e.source_id, e.relation);
    if (dir === 'forward') push(e.source_id, e.target_id, e.relation);
  }

  // Breadth-first search: each node is visited once, so hop = shortest distance.
  const hops: ImpactHop[] = [{ hop: 0, nodeId: failedNodeId }];
  const seen = new Set<string>([failedNodeId]);
  let frontier = [failedNodeId];
  let depth = 0;
  while (frontier.length) {
    depth++;
    const next: string[] = [];
    for (const id of frontier) {
      for (const { to, relation } of downstream.get(id) || []) {
        if (seen.has(to)) continue;
        seen.add(to);
        next.push(to);
        hops.push({ hop: depth, nodeId: to, via: { from: id, relation } });
      }
    }
    frontier = next;
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const affected = hops.map((h) => nodeMap.get(h.nodeId)).filter((n): n is TraceNode => !!n);
  const ofType = (t: string) => affected.filter((n) => n.node_type === t && n.id !== failedNodeId);

  const affectedRequirements = ofType('REQUIREMENT');
  const affectedComponents = ofType('SYSTEM_COMPONENT');
  const affectedWorkflows = ofType('WORKFLOW_STEP');
  const affectedTests = ofType('TEST_CASE');
  const affectedOutcomes = [...ofType('GOAL'), ...ofType('BUSINESS_OUTCOME')];

  let severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';
  if (affectedOutcomes.some((n) => n.node_type === 'BUSINESS_OUTCOME') || affectedRequirements.length > 2 || affectedComponents.length > 1) {
    severity = 'CRITICAL';
  } else if (affectedRequirements.length > 0) {
    severity = 'HIGH';
  } else if (affectedWorkflows.length > 0) {
    severity = 'MEDIUM';
  }

  return {
    hops,
    affectedNodeIds: hops.map((h) => h.nodeId),
    affectedRequirements,
    affectedComponents,
    affectedWorkflows,
    affectedTests,
    affectedOutcomes,
    severity,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Readiness score                                                  */
/* ------------------------------------------------------------------ */

export const DIMENSION_SPECS: Array<{
  key: string;
  weight: number;
  types: string[];
  rule: string;
  rationale: string;
}> = [
  {
    key: 'Problem Clarity', weight: 0.15, types: ['PROBLEM'],
    rule: 'A problem passes if it states its business impact or is described in more than 30 characters.',
    rationale: 'If the problem is fuzzy, every later decision is a guess.',
  },
  {
    key: 'Stakeholder Alignment', weight: 0.1, types: ['STAKEHOLDER'],
    rule: 'A stakeholder passes if it has an owner or a department.',
    rationale: 'Someone has to answer questions and sign off.',
  },
  {
    key: 'Requirement Precision', weight: 0.2, types: ['REQUIREMENT'],
    rule: 'A requirement passes if no vague-wording check fires, it has acceptance criteria and it has an owner.',
    rationale: 'Highest weight: a vague requirement becomes vague code, and fixing it after launch costs the most.',
  },
  {
    key: 'Data Readiness', weight: 0.15, types: ['DATA_SOURCE'],
    rule: 'A data source passes if access is confirmed and its system of record is known.',
    rationale: 'Most delays in data products come from data that turns out to be unreachable.',
  },
  {
    key: 'Workflow Precision', weight: 0.1, types: ['WORKFLOW_STEP'],
    rule: 'A workflow step passes if it names both who does it and which system it runs on.',
    rationale: 'A step with no actor or system cannot be built or tested.',
  },
  {
    key: 'Architecture Bounds', weight: 0.1, types: ['SYSTEM_COMPONENT'],
    rule: 'A component passes if it has a layer and a lifecycle state.',
    rationale: 'Unbounded components are where scope creep hides.',
  },
  {
    key: 'Testability Coverage', weight: 0.1, types: ['REQUIREMENT'],
    rule: 'A requirement passes if at least one linked test is recorded as passed. A drafted test that was never run does not count.',
    rationale: 'Untested requirements are promises nobody checks.',
  },
  {
    key: 'Governance & Security', weight: 0.1, types: ['DATA_SOURCE'],
    rule: 'A data source passes if it is marked as containing personal data or not.',
    rationale: 'Personal data needs a decision before it is copied anywhere.',
  },
];

export const BLOCKER_RULES = [
  { id: 'precision', rule: 'Requirement Precision below 60%' },
  { id: 'data', rule: 'Data Readiness below 60%' },
  { id: 'tests', rule: 'Any requirement without a test that passed' },
  { id: 'conflicts', rule: 'Any unresolved conflict between requirements' },
  { id: 'outage', rule: 'Any simulated outage that reaches a requirement' },
  { id: 'failed-tests', rule: 'Any test recorded as failed' },
  { id: 'scope', rule: 'No requirements in the project' },
];

/** Tests for each requirement, whether joined by id or by a VALIDATED_BY link. */
function linkedTests(tests: TraceNode[], edges: TraceEdge[]): Map<string, TraceNode[]> {
  const byId = new Map(tests.map((t) => [t.id, t]));
  const out = new Map<string, TraceNode[]>();
  const add = (req: string, t?: TraceNode) => { if (t) out.set(req, [...(out.get(req) || []), t]); };
  tests.forEach((t) => t.requirement_id && add(t.requirement_id, t));
  edges.forEach((e) => { if (e.relation === 'VALIDATED_BY') add(e.source_id, byId.get(e.target_id)); });
  return out;
}

export function evaluateReadiness(
  nodes: TraceNode[],
  disabledNodeIds?: Set<string>,
  edges: TraceEdge[] = []
): ReadinessResult {
  const failed = disabledNodeIds || new Set<string>();

  // During a simulated outage, everything in the blast radius fails its check.
  const impacted = new Set<string>();
  for (const id of failed) {
    simulateFailureImpact(id, nodes, edges).affectedNodeIds.forEach((x) => impacted.add(x));
  }

  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const tests = nodes.filter((n) => n.node_type === 'TEST_CASE');
  const testsOf = linkedTests(tests, edges);

  const check = (key: string, n: TraceNode): { passed: boolean; reason: string } => {
    switch (key) {
      case 'Problem Clarity':
        return n.metadata?.business_impact
          ? { passed: true, reason: 'Business impact stated' }
          : n.description.length > 30
            ? { passed: true, reason: 'Described in detail' }
            : { passed: false, reason: 'No business impact and a one-line description' };
      case 'Stakeholder Alignment':
        return n.owner || n.metadata?.department
          ? { passed: true, reason: `Owner: ${n.owner || n.metadata?.department}` }
          : { passed: false, reason: 'No owner or department' };
      case 'Requirement Precision': {
        const a = auditRequirement(n);
        return a.isAmbiguous ? { passed: false, reason: a.notes.join('; ') } : { passed: true, reason: 'Specific, owned and testable' };
      }
      case 'Data Readiness':
        return n.is_confirmed && n.system_of_record && n.system_of_record !== 'Unknown'
          ? { passed: true, reason: `Confirmed in ${n.system_of_record}` }
          : { passed: false, reason: n.is_confirmed ? 'System of record unknown' : 'Access not confirmed' };
      case 'Workflow Precision':
        return n.actor_id && n.system_id
          ? { passed: true, reason: `${n.actor_id} on ${n.system_id}` }
          : { passed: false, reason: 'Missing actor or system' };
      case 'Architecture Bounds':
        return n.layer && n.lifecycle_state
          ? { passed: true, reason: `${n.layer}, ${n.lifecycle_state}` }
          : { passed: false, reason: !n.layer ? 'No layer' : 'No lifecycle state' };
      case 'Testability Coverage':
        {
        const linked = testsOf.get(n.id) || [];
        if (linked.some((t) => t.test_status === 'PASSED')) return { passed: true, reason: 'Has a test that passed' };
        if (!linked.length) return { passed: false, reason: 'No linked test' };
        return { passed: false, reason: linked.some((t) => t.test_status === 'FAILED') ? 'Its test failed' : 'Its test has not been run' };
      }
      case 'Governance & Security':
        return n.contains_pii !== undefined && n.contains_pii !== null
          ? { passed: true, reason: n.contains_pii ? 'Marked: contains personal data' : 'Marked: no personal data' }
          : { passed: false, reason: 'Personal data not classified' };
    }
    return { passed: false, reason: '' };
  };

  const dimensions: Record<string, ReadinessDimension> = {};
  for (const spec of DIMENSION_SPECS) {
    const items = nodes.filter((n) => spec.types.includes(n.node_type));
    const checks: DimensionCheck[] = items.map((n) => {
      if (impacted.has(n.id)) return { id: n.id, title: n.title, passed: false, reason: 'In the blast radius of a simulated outage' };
      const r = check(spec.key, n);
      return { id: n.id, title: n.title, ...r };
    });
    const passed = checks.filter((c) => c.passed).length;
    const score = items.length ? passed / items.length : 0;
    dimensions[spec.key] = {
      score: Math.round(score * 100) / 100,
      weight: spec.weight,
      assessed: items.length > 0,
      notes: items.length ? `${passed} of ${items.length} pass` : 'Not assessed',
      rule: spec.rule,
      rationale: spec.rationale,
      checks,
    };
  }

  // A check with nothing to check says nothing about the plan, so its weight is
  // shared among the checks that were assessed. Exact fractions, rounded once.
  const assessed = DIMENSION_SPECS.filter((spec) => dimensions[spec.key].assessed);
  const assessed_weight = assessed.reduce((acc, spec) => acc + spec.weight, 0);
  const exact = assessed.reduce((acc, spec) => {
    const { checks } = dimensions[spec.key];
    return acc + (checks.filter((c) => c.passed).length / checks.length) * spec.weight;
  }, 0);
  const total_score = assessed_weight ? Math.round((exact / assessed_weight) * 1000) / 10 : 0;
  const not_assessed = DIMENSION_SPECS.filter((spec) => !dimensions[spec.key].assessed).map((spec) => spec.key);

  const frac = (k: string) => {
    const d = dimensions[k];
    return d.checks.length ? d.checks.filter((c) => c.passed).length / d.checks.length : 1;
  };

  const blocker_details: Blocker[] = [];
  if (!reqs.length)
    blocker_details.push({ id: 'scope', rule: BLOCKER_RULES[6].rule, message: 'No requirements yet, so there is no plan to judge. Import or add some.' });
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  if (frac('Requirement Precision') < 0.6)
    blocker_details.push({ id: 'precision', rule: BLOCKER_RULES[0].rule, message: `Requirement precision is ${pct(frac('Requirement Precision'))}. Fix vague or untestable requirements first.` });
  if (frac('Data Readiness') < 0.6)
    blocker_details.push({ id: 'data', rule: BLOCKER_RULES[1].rule, message: `Only ${pct(frac('Data Readiness'))} of data sources are confirmed.` });
  if (frac('Testability Coverage') < 1) {
    const d = dimensions['Testability Coverage'];
    blocker_details.push({ id: 'tests', rule: BLOCKER_RULES[2].rule, message: `${d.checks.filter((c) => c.passed).length} of ${d.checks.length} requirements have a test that passed.` });
  }
  const conflicts = detectConflicts(reqs);
  if (conflicts.length)
    blocker_details.push({ id: 'conflicts', rule: BLOCKER_RULES[3].rule, message: `${conflicts.length} unresolved conflict${conflicts.length > 1 ? 's' : ''}: ${conflicts.map((c) => `${c.req_1} vs ${c.req_2}`).join(', ')}.` });
  const hitReqs = reqs.filter((r) => impacted.has(r.id));
  if (hitReqs.length)
    blocker_details.push({ id: 'outage', rule: BLOCKER_RULES[4].rule, message: `The simulated outage breaks ${hitReqs.length} requirement${hitReqs.length > 1 ? 's' : ''}: ${hitReqs.map((r) => r.id).join(', ')}.` });

  const failedTests = tests.filter((t) => t.test_status === 'FAILED');
  if (failedTests.length)
    blocker_details.push({ id: 'failed-tests', rule: BLOCKER_RULES[5].rule, message: `${failedTests.length} test${failedTests.length > 1 ? 's' : ''} failed: ${failedTests.map((t) => t.id).join(', ')}.` });

  const passedTests = tests.filter((t) => t.test_status === 'PASSED').length;

  return {
    total_score,
    pass_rate: tests.length ? Math.round((passedTests / tests.length) * 100) : 0,
    blockers: blocker_details.map((b) => b.message),
    blocker_details,
    is_ready: blocker_details.length === 0,
    dimensions,
    not_assessed,
    assessed_weight,
  };
}

/* ------------------------------------------------------------------ */
/* 5. Test drafting                                                    */
/* ------------------------------------------------------------------ */

/** Draft a test case from a requirement's first usable acceptance criterion. It counts only once it has been run and passed. */
export function draftTestFor(req: TraceNode, existingIds: Set<string>): { test: TraceNode; edge: TraceEdge } | null {
  const ac = (req.acceptance_criteria || []).find((c) => !isPlaceholderCriterion(c));
  if (!ac) return null;
  const m = /given\s+(.+?),\s*when\s+(.+?),\s*then\s+(.+?)\.?$/i.exec(ac);
  let n = 1;
  while (existingIds.has(`TEST-${String(n).padStart(3, '0')}`)) n++;
  const id = `TEST-${String(n).padStart(3, '0')}`;
  return {
    test: {
      id,
      node_type: 'TEST_CASE',
      title: `Verify: ${req.title}`,
      description: `Drafted from one of ${req.id}'s acceptance criteria.`,
      epistemic_status: 'INFERENCE',
      validation_status: 'PROPOSED_BY_AI',
      confidence: 1,
      requirement_id: req.id,
      given: m ? m[1] : `the situation ${req.id} covers`,
      when: m ? m[2] : 'the system acts',
      then: m ? m[3] : ac,
      is_automated: false,
      test_status: 'PENDING',
    },
    edge: { source_id: req.id, relation: 'VALIDATED_BY', target_id: id, confidence: 1 },
  };
}

/* ------------------------------------------------------------------ */
/* 6. Effort estimate (kept for the memo)                              */
/* ------------------------------------------------------------------ */

export function calculateEstimation(
  requirements: TraceNode[],
  components: TraceNode[],
  velocity: number = 22
): EstimationResult {
  let totalPoints = 0;
  requirements.forEach((r) => {
    let pts = 3 + (r.acceptance_criteria || []).length * 2;
    if (r.priority === 'CRITICAL') pts += 3;
    totalPoints += pts;
  });
  const sprints = Math.max(1, Math.ceil(totalPoints / velocity));
  return {
    total_story_points: totalPoints,
    estimated_sprints: sprints,
    estimated_calendar_weeks: sprints * 2,
    monthly_infra_cost: components.reduce((acc, c) => acc + (c.monthly_infra_cost || 0), 0),
  };
}

/* ------------------------------------------------------------------ */
/* 7. What to fix first                                                */
/* ------------------------------------------------------------------ */

export interface NextFix {
  id: string;
  title: string;
  why: string;
  /** Where in the app this gets fixed. */
  where: 'CLARIFY' | 'TESTS' | 'MAP';
  nodeId?: string;
  blocks: boolean;
  /** Points the score gains when this is fixed. */
  points: number;
}

/** Every open problem, the ones that block launch first, then by points gained. */
export function nextFixes(nodes: TraceNode[], readiness: ReadinessResult): NextFix[] {
  const blocking = new Set(readiness.blocker_details.map((b) => b.id));
  const gain = (key: string) => {
    const d = readiness.dimensions[key];
    return d.assessed ? Math.round((d.weight / d.checks.length / readiness.assessed_weight) * 1000) / 10 : 0;
  };
  const failing = (key: string) => readiness.dimensions[key].checks.filter((c) => !c.passed);
  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const out: NextFix[] = [];

  for (const c of detectConflicts(reqs))
    out.push({ id: c.id, title: `Settle ${c.req_1} vs ${c.req_2}`, why: c.description, where: 'CLARIFY', nodeId: c.req_1, blocks: true, points: 0 });
  for (const t of nodes.filter((n) => n.node_type === 'TEST_CASE' && n.test_status === 'FAILED'))
    out.push({ id: `failed-${t.id}`, title: `Fix what ${t.id} found`, why: `"${t.title}" is recorded as failed.`, where: 'TESTS', nodeId: t.id, blocks: true, points: 0 });
  for (const c of failing('Requirement Precision'))
    out.push({ id: `clear-${c.id}`, title: `Make ${c.id} testable`, why: `${c.title}: ${c.reason}.`, where: 'CLARIFY', nodeId: c.id, blocks: blocking.has('precision'), points: gain('Requirement Precision') });
  for (const c of failing('Testability Coverage'))
    if (c.reason !== 'Its test failed') out.push({ id: `test-${c.id}`, title: c.reason === 'No linked test' ? `Add a test for ${c.id}` : `Run the test for ${c.id}`, why: `${c.title}: ${c.reason.toLowerCase()}.`, where: 'TESTS', nodeId: c.id, blocks: blocking.has('tests'), points: gain('Testability Coverage') });
  for (const c of failing('Data Readiness'))
    out.push({ id: `data-${c.id}`, title: `Confirm access to ${c.title}`, why: `${c.reason}.`, where: 'MAP', nodeId: c.id, blocks: blocking.has('data'), points: gain('Data Readiness') });
  for (const c of failing('Governance & Security'))
    out.push({ id: `pii-${c.id}`, title: `Say whether ${c.title} holds personal data`, why: `${c.reason}.`, where: 'MAP', nodeId: c.id, blocks: false, points: gain('Governance & Security') });

  // Conflicts and failed tests come first: each one blocks launch on its own.
  const alone = (f: NextFix) => Number(f.blocks && f.points === 0);
  return out.sort((a, b) => Number(b.blocks) - Number(a.blocks) || alone(b) - alone(a) || b.points - a.points);
}

/** Items with no links at all: often forgotten scope or missing wiring. */
export function findUnlinked(nodes: TraceNode[], edges: TraceEdge[]): TraceNode[] {
  const linked = new Set<string>();
  edges.forEach((e) => { linked.add(e.source_id); linked.add(e.target_id); });
  nodes.forEach((n) => { if (n.requirement_id) { linked.add(n.id); linked.add(n.requirement_id); } });
  return nodes.filter((n) => !linked.has(n.id));
}
