/**
 * In-browser importers. Each one turns a source file into TRACE nodes and
 * edges. They mirror the Python importers in trace_ingest.py so the website
 * and the backend read files the same way.
 */
import { parse as parseYaml, parseAllDocuments } from 'yaml';
import { TraceNode, TraceEdge, NodeType } from '../types/trace';
import { shortTitle, STORY } from './readinessEngine';
import { readProject } from './project';

export type SourceKind = 'requirements' | 'openapi' | 'compose' | 'kubernetes' | 'terraform' | 'trace';

export interface ImportResult {
  kind: SourceKind;
  title: string;
  nodes: TraceNode[];
  edges: TraceEdge[];
  warnings: string[];
}

const safeId = (prefix: string, raw: string) =>
  `${prefix}-${raw.replace(/[^a-zA-Z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')}`.slice(0, 48).toUpperCase();

function node(id: string, node_type: NodeType, title: string, description: string, extra: Partial<TraceNode> = {}): TraceNode {
  return {
    id,
    node_type,
    title,
    description,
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
    if (first.resource || first.resource_changes || first.values?.root_module) return 'terraform';
  }
  if (/^\s*resource\s+"[^"]+"\s+"[^"]+"/m.test(t)) return 'terraform';
  return 'requirements';
}

export function importSource(text: string, kind: SourceKind = detectKind(text)): ImportResult {
  switch (kind) {
    case 'trace': {
      const p = readProject(text);
      return { kind: 'trace', title: p.title, nodes: p.nodes, edges: p.edges, warnings: [] };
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

/** Splits a paragraph holding several rules, so each one is judged on its own. */
function sentences(line: string): string[] {
  const parts = line.split(/(?<=[a-z0-9)][.!?])\s+(?=[A-Z])/);
  if (parts.filter((p) => REQ_VERB.test(p) || STORY.test(p) || OFFERS.test(p)).length < 2 || AC_LINE.test(line)) return [line];
  return parts;
}

export function importRequirements(text: string): ImportResult {
  const numbered = text.split(/\r?\n/).flatMap((l, i) => sentences(l.trim()).map((part) => ({ part, line: i + 1 })));
  const lines = numbered.map((l) => l.part);
  const lineOf = (index: number) => numbered[index].line;
  const nodes: TraceNode[] = [];
  const edges: TraceEdge[] = [];
  const warnings: string[] = [];
  let title = 'Your plan';
  let current: TraceNode | null = null;
  let problem: TraceNode | null = null;
  let n = 0;
  // Many real plans are plain bullet lists. If nothing says "must" or "should",
  // read each bullet or numbered line as a requirement and say so.
  const bare = (l: string) => l.replace(/^(?:[-*•]|\d+[.)])\s*/, '').replace(/^(?:REQ[-\s]?\d+\s*[:.-]\s*)/i, '');
  const isRule = (l: string) => REQ_VERB.test(l) || STORY.test(bare(l));
  const anyVerb = lines.some((l) => isRule(l) && !AC_LINE.test(l));
  const isBullet = (l: string) => /^(?:[-*•]|\d+[.)])\s+\S+\s+\S+/.test(l);

  // With no rule words and no bullets, fall back to sentences that offer something.
  const prose = !anyVerb && !lines.some(isBullet);
  let inCriteria = false;

  for (const [index, raw] of lines.entries()) {
    if (!raw) { inCriteria = false; continue; }
    if (/^(?:#+\s*|\*\*)?acceptance criteria\s*:?(?:\*\*)?\s*:?$/i.test(raw)) { inCriteria = !!current; continue; }
    if (inCriteria && current && isBullet(raw)) { current.acceptance_criteria!.push(bare(raw)); continue; }
    inCriteria = false;
    const heading = /^#+\s*(.+)$/.exec(raw);
    if (heading && !nodes.length && title === 'Your plan') { title = heading[1]; continue; }

    const prob = /^(?:problem|why)\s*[:-]\s*(.+)$/i.exec(raw);
    if (prob) {
      problem = node('PRB-001', 'PROBLEM', prob[1].slice(0, 70), prob[1], { metadata: { business_impact: prob[1] } });
      nodes.push(problem);
      continue;
    }

    const ac = AC_LINE.exec(raw);
    if (ac && current) { current.acceptance_criteria!.push(ac[1]); continue; }

    const owner = /^(?:[-*•]\s*)?owner\s*[:-]\s*(.+)$/i.exec(raw);
    if (owner && current) { current.owner = owner[1]; continue; }

    const prio = /^(?:[-*•]\s*)?priority\s*[:-]\s*(critical|high|medium|low)/i.exec(raw);
    if (prio && current) { current.priority = prio[1].toUpperCase() as any; continue; }

    const body = bare(raw);
    if (isRule(body) || (!anyVerb && isBullet(raw)) || (prose && OFFERS.test(body))) {
      n++;
      const id = `REQ-${String(n).padStart(3, '0')}`;
      current = node(id, 'REQUIREMENT', shortTitle(body), body, {
        metadata: { auto_title: true },
        acceptance_criteria: [],
        priority: /\bmust\b|\bshall\b/i.test(body) ? 'HIGH' : 'MEDIUM',
        owner: null,
        source_reference: `Line ${lineOf(index)}`,
        raw_source_text: raw,
      });
      nodes.push(current);
      if (problem) edges.push(edge(id, 'ADDRESSES', problem.id));
    }
  }

  if (!nodes.some((x) => x.node_type === 'REQUIREMENT'))
    warnings.push('No requirements found. TRACE looks for "must", "shall", "should" or "needs to", user stories ("As a shopper, I want..."), or a bulleted or numbered list.');
  else if (!anyVerb)
    warnings.push(`No line says "must" or "should", so each ${prose ? 'sentence with "can" or "will"' : 'bullet'} was read as a requirement. Check that is what you meant.`);
  return { kind: 'requirements', title, nodes, edges, warnings };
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
      const id = safeId('API', opId);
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
        if (!nodes.has(did)) nodes.set(did, node(did, 'DATA_SOURCE', `${name} schema`, `Data model "${name}" defined in the API spec`, { system_of_record: title, is_confirmed: true }));
        edges.push(edge(id, m === 'get' ? 'READS_FROM' : 'WRITES_TO', did));
      }
      for (const sec of op.security || spec.security || []) {
        for (const scheme of Object.keys(sec)) {
          const rid = safeId('REQ-SEC', scheme);
          if (!nodes.has(rid)) nodes.set(rid, node(rid, 'REQUIREMENT', `Enforce ${scheme} authentication`, `Calls must authenticate with ${scheme}.`, { priority: 'HIGH', acceptance_criteria: [`Given a request without ${scheme} credentials, when it is sent, then it is rejected with 401.`], owner: 'API owner' }));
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
  for (const [name, conf] of Object.entries<any>(services)) imageOf[name] = conf?.image || '';

  for (const [name, conf] of Object.entries<any>(services)) {
    const image = conf?.image || 'local build';
    const id = idFor(name, image);
    if (id.startsWith('DATA')) {
      nodes.push(node(id, 'DATA_SOURCE', name, `Container "${name}" running ${image}`, { system_of_record: image, is_confirmed: true }));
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

export function importKubernetes(text: string): ImportResult {
  const docs: any[] = parseAllDocuments(text).map((d) => d.toJS()).filter((d) => d && typeof d === 'object');
  const nodes: TraceNode[] = [];
  const edges: TraceEdge[] = [];
  const bySelector = new Map<string, string>();
  const byLabel = new Map<string, string>();

  for (const d of docs) {
    const kind = d.kind || 'Resource';
    const name = d.metadata?.name || 'unnamed';
    const id = safeId('K8S', `${kind}-${name}`);
    const isConfig = kind === 'ConfigMap' || kind === 'Secret';
    nodes.push(node(id, isConfig ? 'DATA_SOURCE' : 'SYSTEM_COMPONENT', `${kind}: ${name}`, `Kubernetes ${kind} in namespace "${d.metadata?.namespace || 'default'}"`,
      isConfig ? { system_of_record: 'Kubernetes', is_confirmed: true, contains_pii: kind === 'Secret' ? true : undefined } : { layer: kind === 'Service' || kind === 'Ingress' ? 'Network' : 'Workload', lifecycle_state: 'DECLARED' }));
    if (kind === 'Service') for (const [k, v] of Object.entries(d.spec?.selector || {})) bySelector.set(`${k}=${v}`, id);
    if (['Deployment', 'StatefulSet', 'DaemonSet'].includes(kind)) {
      for (const [k, v] of Object.entries(d.spec?.template?.metadata?.labels || {})) byLabel.set(`${k}=${v}`, id);
      const containers = d.spec?.template?.spec?.containers || [];
      for (const c of containers) {
        for (const env of c.envFrom || []) {
          const ref = env.configMapRef?.name ? `ConfigMap-${env.configMapRef.name}` : env.secretRef?.name ? `Secret-${env.secretRef.name}` : null;
          if (ref) edges.push(edge(id, 'DEPENDS_ON', safeId('K8S', ref)));
        }
      }
    }
  }
  for (const [sel, svc] of bySelector) if (byLabel.has(sel)) edges.push(edge(svc, 'DEPENDS_ON', byLabel.get(sel)!));
  const ids = new Set(nodes.map((x) => x.id));
  const kept = edges.filter((e) => ids.has(e.target_id));
  const warnings = nodes.length ? [] : ['No Kubernetes resources found.'];
  return { kind: 'kubernetes', title: 'Kubernetes manifests', nodes, edges: kept, warnings };
}

/* ---------------- Terraform (HCL or JSON) ---------------- */

export function importTerraform(text: string): ImportResult {
  const nodes: TraceNode[] = [];
  const edges: TraceEdge[] = [];
  const layerOf = (type: string) =>
    /rds|db|sql|dynamo/.test(type) ? 'Data' : /s3|bucket|storage/.test(type) ? 'Storage' : /lambda|function|instance|ecs|eks|container/.test(type) ? 'Compute' : /lb|gateway|route|cdn|cloudfront/.test(type) ? 'Network' : 'Infrastructure';
  const add = (type: string, name: string) => {
    const addr = `${type}.${name}`;
    const id = safeId('TF', addr);
    const isData = /rds|db|sql|dynamo|s3|bucket/.test(type);
    nodes.push(node(id, isData ? 'DATA_SOURCE' : 'SYSTEM_COMPONENT', addr, `Terraform resource ${addr}`,
      isData ? { system_of_record: type, is_confirmed: true } : { layer: layerOf(type), lifecycle_state: 'DECLARED' }));
    return id;
  };

  let obj: any = null;
  try { obj = JSON.parse(text); } catch { /* HCL */ }
  if (obj?.resource) {
    for (const [type, inst] of Object.entries<any>(obj.resource)) for (const [name, body] of Object.entries<any>(inst)) {
      const id = add(type, name);
      for (const dep of body?.depends_on || []) edges.push(edge(id, 'DEPENDS_ON', safeId('TF', dep)));
    }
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
  const warnings = nodes.length ? [] : ['No resource blocks found in this Terraform file.'];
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
 */
export function mergeImport(
  current: { nodes: TraceNode[]; edges: TraceEdge[] },
  incoming: ImportResult,
  mode: 'merge' | 'replace'
): { nodes: TraceNode[]; edges: TraceEdge[]; inferred: TraceEdge[] } {
  const baseNodes = mode === 'replace' ? [] : current.nodes;
  const baseEdges = mode === 'replace' ? [] : current.edges;
  const taken = new Set(baseNodes.map((n) => n.id));

  // Renumber clashing ids from the incoming file.
  const rename = new Map<string, string>();
  for (const n of incoming.nodes) {
    if (!taken.has(n.id)) { taken.add(n.id); continue; }
    const m = /^(.*?)(\d+)$/.exec(n.id);
    let i = m ? parseInt(m[2], 10) : 1;
    const prefix = m ? m[1] : `${n.id}-`;
    let id: string;
    do { i++; id = `${prefix}${String(i).padStart(3, '0')}`; } while (taken.has(id));
    taken.add(id);
    rename.set(n.id, id);
  }
  const r = (id: string) => rename.get(id) || id;
  const newNodes = incoming.nodes.map((n) => ({ ...n, id: r(n.id), requirement_id: n.requirement_id ? r(n.requirement_id) : n.requirement_id }));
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
