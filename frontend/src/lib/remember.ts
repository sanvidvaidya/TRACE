/** Finding a decision again by the words in it. A plain word search over the saved plan, no AI. */
import { TraceNode } from '../types/trace';
import { alike } from './meeting';

const ASKING = new Set('a an the and or of to in on at by for from with is are was were be been do does did we i you they he she it our my your us them this that these those what why who when where which how say said decide decided choose chose chosen agree agreed ask asked about must'.split(' '));

export function remember(nodes: TraceNode[], question: string): TraceNode[] {
  const words = [...new Set(alike(question).split(' '))].filter((w) => w && !ASKING.has(w));
  if (!words.length) return [];
  return nodes.filter((n) => n.node_type === 'REQUIREMENT').map((n) => {
    const text = ` ${alike([n.id, n.title, n.description, n.owner, n.source_reference, n.raw_source_text].filter(Boolean).join(' '))}`;
    // "customer" finds "customers", and the other way round.
    return { n, hits: words.filter((w) => text.includes(` ${w.length > 3 ? w.replace(/s$/, '') : w}`)).length };
  }).filter((x) => x.hits).sort((a, b) => b.hits - a.hits).map((x) => x.n);
}
