/**
 * In-browser importers. Each one turns a source file into TRACE nodes and
 * edges.
 */
import { parse as parseYaml, parseAllDocuments } from 'yaml';
import { TraceNode, TraceEdge, NodeType } from '../types/trace';
import { shortTitle, STORY } from './readinessEngine';
import { readProject, SavedProject } from './project';

export type SourceKind = 'requirements' | 'openapi' | 'compose' | 'kubernetes' | 'terraform' | 'trace';

export interface ImportResult {
  kind: SourceKind;
  title: string;
  nodes: TraceNode[];
  edges: TraceEdge[];
  warnings: string[];
  /** Saved projects only: the change log that came with the file. */
  history?: SavedProject['history'];
}

const safeId = (prefix: string, raw: string) =>
  `${prefix}-${raw.replace(/[^a-zA-Z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')}`.toUpperCase();

function node(id: string, node_type: NodeType, title: string, description: string, extra: Partial<TraceNode> = {}): TraceNode {
  return {
    id,
    node_type,
    title,
    description: String(description), // YAML turns an unquoted 2024 into a number.
    epistemic_status: 'SOURCE_FACT',
    validation_status: 'PROPOSED_BY_AI',
    confidence: 1,
    ...extra,
  };
}

const edge = (source_id: string, relation: string, target_id: string, confidence = 1): TraceEdge => ({ source_id, relation, target_id, confidence });

/* ---------------- detection ---------------- */

export function detectKind(text: string): SourceKind {
  const t = text.trim();
  let obj: any = null;
  try { obj = JSON.parse(t); } catch { /* not JSON */ }
  if (!obj) {
    try {
      const docs = parseAllDocuments(t).map((d) => d.toJS());
      obj = docs.length > 1 ? docs : docs[0];
    } catch { /* not YAML */ }
  }
  const first = Array.isArray(obj) ? obj[0] : obj;
  if (first && typeof first === 'object') {
    if (first.trace_project) return 'trace';
    if (first.openapi || first.swagger) return 'openapi';
    if (first.apiVersion && first.kind) return 'kubernetes';
    if (first.services && typeof first.services === 'object') return 'compose';
    if (first.resource || first.resource_changes || first.planned_values?.root_module || first.values?.root_module) return 'terraform';
  }
  if (/^\s*resource\s+"[^"]+"\s+"[^"]+"/m.test(t)) return 'terraform';
  return 'requirements';
}

export function importSource(text: string, kind: SourceKind = detectKind(text)): ImportResult {
  switch (kind) {
    case 'trace': {
      const p = readProject(text);
      return { kind: 'trace', title: p.title, nodes: p.nodes, edges: p.edges, warnings: [], history: p.history };
    }
    case 'openapi': return importOpenApi(text);
    case 'compose': return importCompose(text);
    case 'kubernetes': return importKubernetes(text);
    case 'terraform': return importTerraform(text);
    default: return importRequirements(text);
  }
}

function loadObject(text: string): any {
  try { return JSON.parse(text); } catch { /* fall through */ }
  return parseYaml(text);
}

/* ---------------- plain-English requirements ---------------- */

const REQ_VERB = /\b(shall|must|should|will need to|needs to|has to)\b/i;
const AC_LINE = /^(?:[-*•]\s*)?(?:ac\s*\d*[:.)-]\s*)?(given\b.+)/i;

/** What a sentence offers when nobody wrote "must": "Customers can pay by card." */
const OFFERS = /\b(can|will|allows?|lets?|enables?|able to)\b/i;

/** A bullet or list number: "- ", "2)", "1.1 The". Not the start of "99.9%", "1.5 seconds" or "-5 degrees". */
const LIST_MARK = /^(?:[*•]\s*|-(?!\d)\s*|\d+[.)](?:\s+|(?=[^\d\s]))|\d+(?:\.\d+)+(?:[.)]\s+|\s+(?=\p{Lu})))/u;
/** The empty or ticked box of a task list, after its bullet. */
const TASK_BOX = /^((?:[-*•]|\d+[.)])\s+)\[[ x]\]\s+/i;
/** "REQ-2:", or "REQ-2 The app". Keeps a part number such as "REQ-1.2" whole. */
const OWN_ID = /^(?:REQ|Req|req)[-\s]?(\d+(?:\.\d+)*)(?:\s*[:.-]\s*|\s+(?=[A-Z]))/;
const reqId = (n: number | string) => `REQ-${String(Number(n)).padStart(3, '0')}`;

/** Splits a paragraph holding several rules, so each one is judged on its own. */
function sentences(line: string): string[] {
  const parts = line.split(/(?<=[a-z0-9)][.!?])\s+(?=[A-Z])/);
  if (parts.filter((p) => REQ_VERB.test(p) || STORY.test(p) || OFFERS.test(p)).length < 2 || AC_LINE.test(line)) return [line];
  return parts;
}

/** The lines after "Given ..." when each step has its own line. */
const STEP = /^(?:[-*•]\s*)?((?:when|then|and|but)\b.+)/i;
/** "Must have", "Should-haves (P1)": names a section, asks for nothing. */
const LABEL = /^(?:must|should|could|won['’]?t|nice)[\s-]+(?:to[\s-]+)?haves?(?:\s+(?:features?|requirements?|items?|stories|scope))?(?:[\s(–-]+p\d\)?)?$/i;
const NOT_PLANNED = /\b(?:out of scope|non[\s-]?goals?|won['’]?t[\s-]+(?:have|do))/i;

export function importRequirements(text: string): ImportResult {
  const numbered = text.split(/\r?\n/).flatMap((l, i) =>
    sentences(l.trim().replace(TASK_BOX, '$1')).map((part) => ({ part, line: i + 1, indent: l.replace(/\t/g, '    ').search(/\S/) })));
  const lines = numbered.map((l) => l.part);
  const nodes: TraceNode[] = [];
  const edges: TraceEdge[] = [];
  let title = 'Your plan';
  let current: TraceNode | null = null;
  let problem: TraceNode | null = null;
  /** The requirement that indented bullets, or bullets after its colon, belong to. */
  let parent: { node: TraceNode; indent: number; colon: boolean } | null = null;
  let n = 0;
  let guessed = 0;
  const skipped: number[] = [];
  const bare = (l: string) => l.replace(LIST_MARK, '').replace(OWN_ID, '');
  /** The number the plan gives this requirement, if it is a plain one. */
  const ownId = (l: string) => { const m = OWN_ID.exec(l.replace(LIST_MARK, '')); return m && /^\d+$/.test(m[1]) ? reqId(m[1]) : null; };
  const written = new Set(lines.map(ownId));
  const used = new Set<string>();
  const isRule = (l: string) => REQ_VERB.test(l) || STORY.test(bare(l));
  const isBullet = (l: string) => /^(?:[-*•]|\d+[.)])\s+\S+\s+\S+/.test(l);
  const isLabel = (l: string) => LABEL.test(bare(l).replace(/^[#*_\s]+|[*_:\s]+$/g, ''))
    || (/^#|:\W*$/.test(l) && NOT_PLANNED.test(l));

  // With no rule words and no bullets, fall back to sentences that offer something.
  const anyVerb = lines.some((l) => isRule(l) && !isLabel(l) && !AC_LINE.test(l) && !/^(?:[-*•]\s*)?then\b/i.test(l));
  const prose = !anyVerb && !lines.some(isBullet);
  let criteria: 'none' | 'empty' | 'filled' = 'none';
  let notPlanned = false;
  let afterGiven = false;

  for (const { part, line, indent } of numbered) {
    const step = afterGiven && STEP.exec(part);
    afterGiven = false;
    if (!part) { if (criteria === 'filled') criteria = 'none'; continue; }
    if (/^(?:#+\s*|\*\*)?acceptance criteria\s*:?(?:\*\*)?\s*:?$/i.test(part)) { criteria = current ? 'empty' : 'none'; continue; }
    if (criteria !== 'none' && current && isBullet(part)) { current.acceptance_criteria!.push(bare(part)); criteria = 'filled'; continue; }
    criteria = 'none';

    const heading = /^#+\s*(.+)$/.exec(part);
    if (heading || isLabel(part)) {
      parent = null;
      notPlanned = NOT_PLANNED.test(part);
      if (isLabel(part)) continue;
      if (!nodes.length && title === 'Your plan') { title = heading![1]; continue; }
      if (!isRule(heading![1]) || /^(?:what|why|how|when|who|where)\b/i.test(heading![1]) || /\bhaves?$/i.test(heading![1])) continue;
    }
    if (notPlanned) { skipped.push(line); continue; }
    const raw = heading ? heading[1] : part;

    const prob = /^(?:problem|why)\s*[:-]\s*(.+)$/i.exec(raw);
    if (prob) {
      problem = node('PRB-001', 'PROBLEM', prob[1].slice(0, 70), prob[1], { metadata: { business_impact: prob[1] } });
      nodes.push(problem);
      continue;
    }

    const ac = AC_LINE.exec(raw);
    if (ac && current) { current.acceptance_criteria!.push(ac[1]); afterGiven = true; continue; }
    if (step && current) {
      const list = current.acceptance_criteria!;
      const given = list[list.length - 1];
      if (/^(?:and|but)\b/i.test(step[1]) || !/\bthen\b/i.test(given)) {
        list[list.length - 1] = `${given.replace(/[,.;]$/, '')}, ${step[1].charAt(0).toLowerCase()}${step[1].slice(1)}`;
        afterGiven = true;
        continue;
      }
    }

    const owner = /^(?:[-*•]\s*)?owner\s*[:-]\s*(.+)$/i.exec(raw);
    if (owner && current) { current.owner = owner[1]; continue; }

    const prio = /^(?:[-*•]\s*)?priority\s*[:-]\s*(critical|high|medium|low)/i.exec(raw);
    if (prio && current) { current.priority = prio[1].toUpperCase() as any; continue; }

    const body = bare(raw);
    const listed = /^(?:[-*•]|\d+[.)])\s+\S/.test(raw);
    const nested = listed && !!parent && (indent > parent.indent || parent.colon);
    if (nested && !isRule(body) && !OFFERS.test(body)) {
      // "The checkout must take:" + "- Visa" is one requirement with its details, not two.
      const p = parent!.node;
      p.description = `${p.description.replace(/[.:]$/, '')}${p.description === bare(p.raw_source_text!) ? ':' : ';'} ${body}`;
      continue;
    }
    if (isRule(body) || isBullet(raw) || (prose && OFFERS.test(body))) {
      if (!isRule(body)) guessed++;
      n++;
      let id = ownId(raw);
      if (!id || used.has(id)) {
        let k = 1;
        while (used.has(reqId(k)) || written.has(reqId(k))) k++;
        id = reqId(k);
      }
      used.add(id);
      current = node(id, 'REQUIREMENT', shortTitle(body), body, {
        metadata: { auto_title: true },
        acceptance_criteria: [],
        priority: /\bmust\b|\bshall\b/i.test(body) ? 'HIGH' : 'MEDIUM',
        owner: null,
        source_reference: `Line ${line}`,
        raw_source_text: raw,
      });
      nodes.push(current);
      if (!nested) parent = { node: current, indent, colon: /:$/.test(body) };
      if (problem) edges.push(edge(id, 'ADDRESSES', problem.id));
      continue;
    }
    if (!listed) parent = null;
    if (/[\p{L}\d]/u.test(raw)) skipped.push(line);
  }

  const notes: string[] = [];
  if (!n)
    notes.push('No requirements found. TRACE looks for "must", "shall", "should" or "needs to", user stories ("As a shopper, I want..."), or a bulleted or numbered list.');
  else {
    if (!anyVerb)
      notes.push(`No line says "must" or "should", so each ${prose ? 'sentence with "can" or "will"' : 'bullet'} was read as a requirement. Check that is what you meant.`);
    else if (guessed)
      notes.push(`${guessed} bullet${guessed > 1 ? 's do' : ' does'} not say "must" or "should" but ${guessed > 1 ? 'were' : 'was'} read as ${guessed > 1 ? 'requirements' : 'a requirement'} too. Remove any that ${guessed > 1 ? 'are' : 'is'} not.`);
    if (skipped.length)
      notes.push(`${skipped.length} line${skipped.length > 1 ? 's were' : ' was'} left out because ${skipped.length > 1 ? 'they do' : 'it does'} not read as a requirement: line ${skipped.slice(0, 8).join(', ')}${skipped.length > 8 ? ' and more' : ''}.`);
  }
  return { kind: 'requirements', title, nodes, edges, warnings: notes.length ? [notes.join(' ')] : [] };
}

/* ---------------- OpenAPI ---------------- */

export function importOpenApi(text: string): ImportResult {
  const spec = loadObject(text) || {};
  const title = `${spec.info?.title || 'API'} ${spec.info?.version ? 'v' + spec.info.version : ''}`.trim();
  const nodes = new Map<string, TraceNode>();
  const edges: TraceEdge[] = [];
  const methods = ['get', 'post', 'put', 'patch', 'delete'];

  for (const [path, item] of Object.entries<any>(spec.paths || {})) {
    for (const m of methods) {
      const op = item?.[m];
      if (!op) continue;
      const opId = op.operationId || `${m}-${path}`;
      let id = safeId('API', opId);
      for (let i = 2; nodes.has(id); i++) id = safeId('API', `${opId}-${i}`); // "/a/{id}" and "/a/id" give the same id.
      nodes.set(id, node(id, 'SYSTEM_COMPONENT', `${m.toUpperCase()} ${path}`, op.summary || op.description || `${m.toUpperCase()} ${path}`, {
        layer: 'API', lifecycle_state: 'DOCUMENTED', metadata: { method: m.toUpperCase(), path },
      }));
      for (const tag of op.tags || []) {
        const sid = safeId('SVC', tag);
        if (!nodes.has(sid)) nodes.set(sid, node(sid, 'SYSTEM_COMPONENT', `${tag} service`, `Service that owns the ${tag} endpoints`, { layer: 'Service', lifecycle_state: 'INFERRED', epistemic_status: 'INFERENCE' }));
        edges.push(edge(id, 'DEPENDS_ON', sid));
      }
      const refs = new Set<string>();
      JSON.stringify([op.parameters, op.requestBody, op.responses]).replace(/"\$ref":"[^"]*\/([^"/]+)"/g, (_, name) => { refs.add(name); return ''; });
      for (const name of refs) {
        const did = safeId('SCHEMA', name);
        if (!nodes.has(did)) nodes.set(did, node(did, 'DATA_SOURCE', `${name} schema`, `Data model "${name}" defined in the API spec`, { system_of_record: title }));
        edges.push(edge(id, m === 'get' ? 'READS_FROM' : 'WRITES_TO', did));
      }
      for (const sec of op.security || spec.security || []) {
        for (const scheme of Object.keys(sec)) {
          const rid = safeId('REQ-SEC', scheme);
          if (!nodes.has(rid)) nodes.set(rid, node(rid, 'REQUIREMENT', `Enforce ${scheme} authentication`, `Calls must authenticate with ${scheme}.`, { priority: 'HIGH', acceptance_criteria: [`Given a request without ${scheme} credentials, when it is sent, then it is rejected with 401.`], epistemic_status: 'INFERENCE' }));
          edges.push(edge(rid, 'IMPLEMENTED_BY', id));
        }
      }
    }
  }
  const warnings = nodes.size ? [] : ['No paths found in this OpenAPI file.'];
  return { kind: 'openapi', title, nodes: [...nodes.values()], edges, warnings };
}

/* ---------------- Docker Compose ---------------- */

const DATA_IMAGES = /(postgres|mysql|mariadb|mongo|redis|elasticsearch|opensearch|kafka|rabbitmq|clickhouse|cassandra|minio)/i;

export function importCompose(text: string): ImportResult {
  const doc = loadObject(text) || {};
  const nodes: TraceNode[] = [];
  const edges: TraceEdge[] = [];
  const idFor = (name: string, image = '') => (DATA_IMAGES.test(image) || DATA_IMAGES.test(name) ? safeId('DATA', name) : safeId('SVC', name));
  const services: Record<string, any> = doc.services || {};
  const imageOf: Record<string, string> = {};
  for (const [name, conf] of Object.entries<any>(services)) imageOf[name] = String(conf?.image || '');

  for (const [name, conf] of Object.entries<any>(services)) {
    const image = String(conf?.image || 'local build');
    const id = idFor(name, image);
    if (id.startsWith('DATA')) {
      nodes.push(node(id, 'DATA_SOURCE', name, `Container "${name}" running ${image}`, { system_of_record: image }));
    } else {
      nodes.push(node(id, 'SYSTEM_COMPONENT', name, `Container "${name}" running ${image}`, { layer: 'Container', lifecycle_state: 'DECLARED', metadata: { image } }));
    }
    let deps = conf?.depends_on || [];
    if (!Array.isArray(deps)) deps = typeof deps === 'string' ? [deps] : Object.keys(deps);
    for (const d of deps) edges.push(edge(id, 'DEPENDS_ON', idFor(d, imageOf[d])));
  }
  const warnings = nodes.length ? [] : ['No services found in this Compose file.'];
  return { kind: 'compose', title: 'Docker Compose stack', nodes, edges, warnings };
}

/* ---------------- Kubernetes ---------------- */

const WORKLOADS = ['Deployment', 'StatefulSet', 'DaemonSet'];

export function importKubernetes(text: string): ImportResult {
  const docs: any[] = parseAllDocuments(text).map((d) => d.toJS()).filter((d) => d && typeof d === 'object');
  const nodes: TraceNode[] = [];
  const edges: TraceEdge[] = [];
  const nsOf = (d: any) => d.metadata?.namespace || '';
  const idOf = (d: any, kind: string, name: string) => safeId('K8S', [nsOf(d), kind, name].filter(Boolean).join('-'));
  const labelsOf = (d: any) => d.spec?.template?.metadata?.labels || {};

  for (const d of docs) {
    const kind = d.kind || 'Resource';
    const name = d.metadata?.name || 'unnamed';
    const id = idOf(d, kind, name);
    const isConfig = kind === 'ConfigMap' || kind === 'Secret';
    nodes.push(node(id, isConfig ? 'DATA_SOURCE' : 'SYSTEM_COMPONENT', `${kind}: ${name}`, `Kubernetes ${kind} in namespace "${nsOf(d) || 'default'}"`,
      isConfig ? { system_of_record: 'Kubernetes' } : { layer: kind === 'Service' || kind === 'Ingress' ? 'Network' : 'Workload', lifecycle_state: 'DECLARED' }));
    if (kind === 'Service') {
      const selector = Object.entries(d.spec?.selector || {});
      for (const w of docs) {
        if (selector.length && nsOf(w) === nsOf(d) && WORKLOADS.includes(w.kind) && selector.every(([k, v]) => labelsOf(w)[k] === v))
          edges.push(edge(id, 'DEPENDS_ON', idOf(w, w.kind, w.metadata?.name || 'unnamed')));
      }
    }
    if (WORKLOADS.includes(kind)) {
      for (const c of d.spec?.template?.spec?.containers || []) {
        for (const env of c.envFrom || []) {
          if (env.configMapRef?.name) edges.push(edge(id, 'DEPENDS_ON', idOf(d, 'ConfigMap', env.configMapRef.name)));
          if (env.secretRef?.name) edges.push(edge(id, 'DEPENDS_ON', idOf(d, 'Secret', env.secretRef.name)));
        }
      }
    }
  }
  const ids = new Set(nodes.map((x) => x.id));
  const kept = edges.filter((e) => ids.has(e.target_id));
  const warnings = nodes.length ? [] : ['No Kubernetes resources found.'];
  return { kind: 'kubernetes', title: 'Kubernetes manifests', nodes, edges: kept, warnings };
}

/* ---------------- Terraform (HCL or JSON) ---------------- */

export function importTerraform(text: string): ImportResult {
  const nodes: TraceNode[] = [];
  const edges: TraceEdge[] = [];
  const warnings: string[] = [];
  const layerOf = (type: string) =>
    /rds|db|sql|dynamo/.test(type) ? 'Data' : /s3|bucket|storage/.test(type) ? 'Storage' : /lambda|function|instance|ecs|eks|container/.test(type) ? 'Compute' : /lb|gateway|route|cdn|cloudfront/.test(type) ? 'Network' : 'Infrastructure';
  const add = (type: string, name: string, addr = `${type}.${name}`) => {
    const id = safeId('TF', addr);
    const isData = /rds|db|sql|dynamo|s3|bucket/.test(type);
    nodes.push(node(id, isData ? 'DATA_SOURCE' : 'SYSTEM_COMPONENT', addr, `Terraform resource ${addr}`,
      isData ? { system_of_record: type } : { layer: layerOf(type), lifecycle_state: 'DECLARED' }));
    return id;
  };

  let obj: any = null;
  try { obj = JSON.parse(text); } catch { /* HCL */ }
  if (obj?.resource) {
    for (const [type, inst] of Object.entries<any>(obj.resource)) for (const [name, body] of Object.entries<any>(inst)) {
      const id = add(type, name);
      for (const dep of body?.depends_on || []) edges.push(edge(id, 'DEPENDS_ON', safeId('TF', dep)));
    }
  } else if (obj) {
    // `terraform show -json`: a plan lists changes, a state lists resources per module.
    const inModule = (m: any): any[] => [...(m?.resources || []), ...(m?.child_modules || []).flatMap(inModule)];
    const found: any[] = (obj.resource_changes || inModule((obj.values || obj.planned_values)?.root_module))
      .filter((r: any) => r.mode !== 'data' && (r.change?.actions || []).join() !== 'delete');
    const base = (addr: string) => addr.replace(/\[[^\]]*\]$/, ''); // depends_on names "web", not "web[0]".
    const added = found.map((r) => ({ r, addr: r.address || `${r.type}.${r.name}`, id: add(r.type, r.name, r.address) }));
    for (const { r, id } of added) for (const dep of r.depends_on || [])
      for (const t of added) if (base(t.addr) === base(dep)) edges.push(edge(id, 'DEPENDS_ON', t.id));
    if (obj.resource_changes && nodes.length) warnings.push('A Terraform plan does not say which resources depend on each other, so no links were read.');
  } else {
    // Light HCL reader: finds resource blocks and the resources each block refers to.
    const blocks = [...text.matchAll(/resource\s+"([^"]+)"\s+"([^"]+)"\s*\{/g)];
    blocks.forEach((b, i) => {
      const id = add(b[1], b[2]);
      const body = text.slice(b.index! + b[0].length, i + 1 < blocks.length ? blocks[i + 1].index : undefined);
      const refs = new Set<string>();
      for (const r of body.matchAll(/\b([a-z][a-z0-9]*_[a-z0-9_]+)\.([a-zA-Z0-9_-]+)\b/g)) refs.add(`${r[1]}.${r[2]}`);
      refs.forEach((ref) => { if (ref !== `${b[1]}.${b[2]}`) edges.push(edge(id, 'DEPENDS_ON', safeId('TF', ref))); });
    });
  }
  const ids = new Set(nodes.map((x) => x.id));
  const kept = edges.filter((e) => ids.has(e.target_id));
  if (!nodes.length) warnings.push('No resource blocks found in this Terraform file.');
  return { kind: 'terraform', title: 'Terraform infrastructure', nodes, edges: kept, warnings };
}

/* ---------------- merging and linking ---------------- */

const STOP = new Set(['service', 'services', 'system', 'data', 'schema', 'container', 'running', 'server', 'api', 'app', 'the', 'and', 'for', 'with', 'local', 'build', 'resource', 'terraform', 'kubernetes', 'deployment']);

function keywords(n: TraceNode): string[] {
  const src = `${n.title} ${n.metadata?.image || ''}`.toLowerCase();
  return [...new Set(src.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w)))];
}

/**
 * Merge an import into the current graph and link requirements to the
 * components and data they mention by name. Inferred links carry
 * confidence 0.6 so they can be shown differently from declared ones.
 * `reserved` ids belong to items that were removed: reusing one would show the new item as an edit of the old.
 */
export function mergeImport(
  current: { nodes: TraceNode[]; edges: TraceEdge[] },
  incoming: ImportResult,
  mode: 'merge' | 'replace',
  reserved: Iterable<string> = []
): { nodes: TraceNode[]; edges: TraceEdge[]; inferred: TraceEdge[] } {
  const baseNodes = mode === 'replace' ? [] : current.nodes;
  const baseEdges = mode === 'replace' ? [] : current.edges;
  const taken = new Set([...baseNodes.map((n) => n.id), ...reserved]);

  // Renumber clashing ids from the incoming file. Links to a repeated id go to its first item.
  const rename = new Map<string, string>();
  const newNodes = incoming.nodes.map((n) => {
    let id = n.id;
    if (taken.has(id)) {
      const m = /^(.*?)(\d+)$/.exec(n.id);
      let i = m ? parseInt(m[2], 10) : 1;
      const prefix = m ? m[1] : `${n.id}-`;
      do { i++; id = `${prefix}${String(i).padStart(3, '0')}`; } while (taken.has(id));
    }
    taken.add(id);
    if (!rename.has(n.id)) rename.set(n.id, id);
    return { ...n, id };
  });
  const r = (id: string) => rename.get(id) || id;
  for (const n of newNodes) if (n.requirement_id) n.requirement_id = r(n.requirement_id);
  const newEdges = incoming.edges.map((e) => ({ ...e, source_id: r(e.source_id), target_id: r(e.target_id) }));

  const nodes = [...baseNodes, ...newNodes];
  const edges = [...baseEdges, ...newEdges];
  const exists = new Set(edges.map((e) => `${e.source_id}|${e.relation}|${e.target_id}`));

  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const targets = nodes.filter((n) => n.node_type === 'SYSTEM_COMPONENT' || n.node_type === 'DATA_SOURCE');
  const inferred: TraceEdge[] = [];
  // A saved project already has the links its owner wants.
  for (const req of incoming.kind === 'trace' && mode === 'replace' ? [] : reqs) {
    const text = `${req.title} ${req.description}`.toLowerCase();
    for (const t of targets) {
      const hit = keywords(t).find((k) => new RegExp(`\\b${k}`).test(text));
      if (!hit) continue;
      const rel = t.node_type === 'DATA_SOURCE' ? 'DEPENDS_ON' : 'IMPLEMENTED_BY';
      const key = `${req.id}|${rel}|${t.id}`;
      if (exists.has(key)) continue;
      exists.add(key);
      const e = { source_id: req.id, relation: rel, target_id: t.id, confidence: 0.6 };
      inferred.push(e);
      edges.push(e);
    }
  }
  return { nodes, edges, inferred };
}
