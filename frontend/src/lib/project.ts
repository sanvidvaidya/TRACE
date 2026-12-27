/**
 * Saving and loading a project. Everything stays on the visitor's machine:
 * either in this browser's local storage or in a file they download.
 */
import { TraceNode, TraceEdge, VersionSnapshot, NodeType } from '../types/trace';

export interface SavedProject {
  title: string;
  nodes: TraceNode[];
  edges: TraceEdge[];
  history: VersionSnapshot[];
}

const KEY = 'trace.project';
const FORMAT = 1;
/** Each change-log entry holds a full copy of the graph, so only recent ones are kept. */
const MAX_HISTORY = 15;

const NODE_TYPES: Record<NodeType, true> = {
  BUSINESS_OUTCOME: true, PROBLEM: true, STAKEHOLDER: true, GOAL: true, REQUIREMENT: true, DATA_SOURCE: true,
  SYSTEM_COMPONENT: true, WORKFLOW_STEP: true, TEST_CASE: true, QUESTION: true, ASSUMPTION: true, DECISION: true,
};

const isText = (v: unknown): v is string => typeof v === 'string';
const isList = (v: unknown) => v == null || (Array.isArray(v) && v.every(isText));

function isNode(v: any): v is TraceNode {
  return !!v && isText(v.id) && isText(v.title) && isText(v.description) && Object.hasOwn(NODE_TYPES, v.node_type)
    && isList(v.acceptance_criteria) && isList(v.metadata?.accepted_terms) && isList(v.metadata?.not_conflicting);
}
const isEdge = (v: any): v is TraceEdge =>
  !!v && isText(v.source_id) && isText(v.target_id) && isText(v.relation) && typeof v.confidence === 'number';

export function writeProject(p: SavedProject): string {
  return JSON.stringify({ trace_project: FORMAT, ...p, history: p.history.slice(0, MAX_HISTORY) });
}

/** Reads a saved project, or throws with a message a person can act on. */
export function readProject(text: string): SavedProject {
  const raw = JSON.parse(text);
  if (raw?.trace_project !== FORMAT) throw new Error('This is not a TRACE project file, or it comes from a newer version.');
  if (!Array.isArray(raw.nodes) || !raw.nodes.every(isNode) || !Array.isArray(raw.edges) || !raw.edges.every(isEdge))
    throw new Error('This TRACE project file is damaged.');
  const history = (Array.isArray(raw.history) ? raw.history : []).filter(
    (h: any) => h && isText(h.id) && isText(h.title) && isText(h.timestamp) && typeof h.score === 'number'
      && Array.isArray(h.nodes) && h.nodes.every(isNode) && Array.isArray(h.edges) && h.edges.every(isEdge)
  );
  return { title: isText(raw.title) ? raw.title : 'Saved project', nodes: raw.nodes, edges: raw.edges, history };
}

/**
 * True when the save is only the sample as first loaded. Test results are not in the
 * change log, so the graph itself is compared, not just the number of entries.
 */
export function isUntouchedSample(p: SavedProject): boolean {
  const [first] = p.history;
  return p.history.length === 1 && first.id === 'h-0'
    && JSON.stringify([p.nodes, p.edges]) === JSON.stringify([first.nodes, first.edges]);
}

export function loadProject(): SavedProject | null {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return null;
    const p = readProject(text);
    return isUntouchedSample(p) ? null : p; // Show today's sample, not an old copy of it.
  } catch {
    return null; // Storage blocked, or an unreadable save: start fresh.
  }
}

/** Returns false when the browser refused, e.g. private mode or a full disk quota. */
export function saveProject(p: SavedProject): boolean {
  try {
    localStorage.setItem(KEY, writeProject(p));
    return true;
  } catch {
    return false;
  }
}

export function downloadFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fileName = (title: string, ext: string) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'project'}.${ext}`;
