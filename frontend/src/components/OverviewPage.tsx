import React, { useState } from 'react';
import { TraceNode, TraceEdge, ReadinessResult } from '../types/trace';
import { SpatialMode } from './TraceHeader';
import { auditRequirement, detectConflicts, nextFixes, NextFix } from '../lib/readinessEngine';
import { ArrowRight, Lock, CheckCircle2, Wand2, Zap, ClipboardCheck, UploadCloud, ExternalLink, Download } from 'lucide-react';

interface Props {
  nodes: TraceNode[];
  edges: TraceEdge[];
  readiness: ReadinessResult;
  projectTitle: string;
  onSelectMode: (m: SpatialMode) => void;
  onOpenIngest: () => void;
  onPastePlan: (text: string) => string | null;
  onFix: (f: NextFix) => void;
  onDownload: () => void;
  isSample: boolean;
  /** False when the browser refuses to store anything, e.g. in private mode, or another tab has saved since. */
  isSaved: boolean;
}

const REPO = 'https://github.com/sanvidvaidya/TRACE';
const file = (p: string) => `${REPO}/blob/main/${p}`;

export const OverviewPage: React.FC<Props> = ({ nodes, edges, readiness, projectTitle, onSelectMode, onOpenIngest, onPastePlan, onFix, onDownload, isSample, isSaved }) => {
  const [plan, setPlan] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const fixes = nextFixes(nodes, readiness);
  const check = () => {
    const error = onPastePlan(plan);
    setProblem(error);
    if (!error) {
      setPlan('');
      requestAnimationFrame(() => document.getElementById('verdict')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  };
  const reqs = nodes.filter((n) => n.node_type === 'REQUIREMENT');
  const vague = reqs.filter((r) => auditRequirement(r).isAmbiguous).length;
  const conflicts = detectConflicts(reqs).length;
  const count = (t: string) => nodes.filter((n) => n.node_type === t).length;

  const steps = [
    { icon: Wand2, mode: 'AMBIGUITY' as SpatialMode, title: 'Fix a vague requirement', body: 'REQ-002 says "real-time" and asks for fully automatic outreach, while REQ-003 says a person must approve. Pick a fix and watch the score move.' },
    { icon: Zap, mode: 'BLAST_RADIUS' as SpatialMode, title: 'Break something', body: 'Knock out the Risk Scoring Service and follow the failure hop by hop, up to the business outcome it puts at risk.' },
    { icon: ClipboardCheck, mode: 'CERTIFICATION' as SpatialMode, title: 'Try to launch', body: 'See exactly how the score is calculated, and why a decent score can still be blocked. Draft the missing tests, then record their results to unblock it.' },
  ];

  return (
    <div className="max-w-5xl mx-auto pb-20 pt-10 space-y-14">
      {/* Hero */}
      <section className="space-y-5">
        <div className="text-[11px] font-mono uppercase tracking-wider text-sky-400">Working prototype · runs in your browser</div>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.1] max-w-3xl">
          Find the gaps in a product plan before anyone writes code.
        </h1>
        <p className="text-base text-slate-300 leading-relaxed max-w-2xl">
          Paste your requirements. TRACE flags the vague, conflicting and untested ones, shows what breaks if one piece fails, and tells you whether you are ready and why.
        </p>
        <form onSubmit={(e) => { e.preventDefault(); check(); }} className="max-w-3xl space-y-2">
          <label htmlFor="plan" className="text-sm font-semibold text-white">Your plan</label>
          <textarea id="plan" rows={5} value={plan} onChange={(e) => { setPlan(e.target.value); setProblem(null); }} aria-describedby="plan-note"
            placeholder={'- The checkout must show a receipt within 3 seconds\n- Order history should load quickly for every user\n- Refunds over $500 must be manually approved'}
            className="w-full p-3 rounded-[4px] bg-slate-950 border border-slate-700 focus:border-sky-500 outline-none text-sm text-slate-100 placeholder:text-slate-500 resize-y" />
          {problem && <p role="alert" className="text-xs text-amber-300">{problem}</p>}
          <p id="plan-note" className="text-xs text-slate-400">One requirement per line. It is read in your browser, not uploaded.</p>
        </form>
        <div className="flex flex-wrap gap-2.5">
          <button onClick={check} disabled={!plan.trim()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[3px] bg-sky-500 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-sm font-bold cursor-pointer">
            Check my plan <ArrowRight className="w-4 h-4" />
          </button>
          <button onClick={onOpenIngest} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[3px] bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 text-sm font-semibold cursor-pointer">
            <UploadCloud className="w-4 h-4" /> Import a file or try a sample
          </button>
        </div>
      </section>

      {/* Live status */}
      <section id="verdict" className="scroll-mt-20 grid md:grid-cols-[1.1fr_1fr] gap-4">
        <button onClick={() => onSelectMode('CERTIFICATION')} className={`text-left p-5 rounded-[4px] border cursor-pointer ${readiness.is_ready ? 'bg-emerald-950/20 border-emerald-500/40' : 'bg-rose-950/20 border-rose-500/40'}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">Loaded now: {projectTitle}</div>
          <div className="flex items-end gap-4 mt-2">
            <div className="text-5xl font-extrabold font-mono text-white">{readiness.total_score.toFixed(1)}</div>
            <div className={`mb-1.5 inline-flex items-center gap-1.5 text-sm font-bold ${readiness.is_ready ? 'text-emerald-300' : 'text-rose-300'}`}>
              {readiness.is_ready ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}{readiness.is_ready ? 'Ready' : 'Blocked'}
            </div>
          </div>
          <ul className="mt-3 space-y-1 text-xs text-slate-300">
            {readiness.is_ready ? <li>Every blocking rule passes.</li> : readiness.blocker_details.map((b) => <li key={b.id}>• {b.message}</li>)}
          </ul>
          <div className="mt-3 text-[11px] text-sky-400 font-mono">See the working →</div>
        </button>
        <div className="grid grid-cols-3 gap-2">
          {[
            ['Requirements', reqs.length], ['Need clarifying', vague], ['Conflicts', conflicts],
            ['Components', count('SYSTEM_COMPONENT')], ['Data sources', count('DATA_SOURCE')], ['Links', edges.length],
          ].map(([label, value]) => (
            <div key={label as string} className="p-3 rounded-[4px] bg-[#070b16] border border-slate-800">
              <div className="text-2xl font-mono font-bold text-white">{value}</div>
              <div className="text-[10px] uppercase font-mono text-slate-500 leading-tight">{label}</div>
            </div>
          ))}
          <p className="col-span-3 text-[11px] text-slate-500">Every number on this page is calculated from the loaded graph. Change the project and they change.</p>
        </div>
      </section>

      {/* What to fix first */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-white">{fixes.length ? 'Fix these first' : 'Nothing left to fix'}</h2>
          <button onClick={onDownload} className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"><Download className="w-3.5 h-3.5" />Download this project</button>
        </div>
        {fixes.slice(0, 3).map((f) => (
          <button key={f.id} onClick={() => onFix(f)} className="w-full text-left p-4 rounded-[4px] bg-[#070b16] border border-slate-800 hover:border-sky-400/50 flex items-center justify-between gap-4 cursor-pointer">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-white">{f.title}</span>
              <span className="block text-xs text-slate-400 mt-0.5">{f.why}</span>
            </span>
            <span className={`shrink-0 text-xs ${f.blocks ? 'text-rose-300' : 'text-slate-400'}`}>{f.blocks ? 'Blocks launch' : `+${f.points} points`}</span>
          </button>
        ))}
        <p className="text-xs text-slate-400">
          {fixes.length > 3 && `${fixes.length - 3} more after these. `}
          {isSaved ? 'Your work is saved in this browser only. Download it to keep a copy or share it.' : 'TRACE cannot save your work in this tab. Download it before you close the page.'}
        </p>
      </section>

      {/* Walkthrough */}
      {isSample && <section className="space-y-4">
        <h2 className="text-lg font-bold text-white">Three things to try (about three minutes)</h2>
        <div className="grid md:grid-cols-3 gap-3">
          {steps.map((s, i) => (
            <button key={s.title} onClick={() => onSelectMode(s.mode)} className="text-left p-4 rounded-[4px] bg-[#070b16] border border-slate-800 hover:border-sky-400/50 cursor-pointer space-y-2">
              <div className="flex items-center gap-2 text-sky-400"><span className="font-mono text-xs text-slate-500">{i + 1}</span><s.icon className="w-4 h-4" /></div>
              <div className="text-sm font-bold text-white">{s.title}</div>
              <p className="text-xs text-slate-400 leading-relaxed">{s.body}</p>
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400">
          The sample is Project Phoenix: a made-up plan to warn customer success managers when an account looks likely to cancel. It has 3 requirements, 2 components, 3 data sources and 1 test, and it hides three real problems.
        </p>
      </section>}

      {/* Honesty */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="p-5 rounded-[4px] bg-[#070b16] border border-slate-800 space-y-3">
          <h2 className="text-base font-bold text-white">What it really does</h2>
          <ul className="text-xs text-slate-300 space-y-2 leading-relaxed">
            <li>• Reads plain-English requirements, OpenAPI, Docker Compose, Kubernetes and Terraform files into one typed graph, in the browser.</li>
            <li>• Flags vague wording, missing acceptance criteria, missing owners and contradicting requirements, using fixed rules you can read. An optional AI review gives a second opinion.</li>
            <li>• Traces failures through the graph with a breadth-first search that respects which way each link points.</li>
            <li>• Scores readiness across 8 weighted checks and applies 7 hard blocking rules, showing every item that passed or failed.</li>
            <li>• In the repo, a Python check runs in CI and fails the build when a mapped file changes without its tests.</li>
          </ul>
        </div>
        <div className="p-5 rounded-[4px] bg-[#070b16] border border-slate-800 space-y-3">
          <h2 className="text-base font-bold text-white">What it does not do (yet)</h2>
          <ul className="text-xs text-slate-300 space-y-2 leading-relaxed">
            <li>• The rules are keyword patterns, so they can miss vague phrasing. The AI review can catch more, but it can be wrong, so it never changes the score.</li>
            <li>• It does not store your plan. It can count anonymous events such as "a plan was imported", with no plan text, cookies or IP addresses. That counting is switched off right now.</li>
            <li>• It checks how a plan is written, not whether the idea makes sense. A silly but precise plan with recorded passes can still be Ready.</li>
            <li>• It does not run your tests or watch live traffic. Test results are recorded by hand.</li>
            <li>• The weights are my judgement, not an industry standard. They are written down with a reason for each, so you can disagree with them.</li>
            <li>• Links between requirements and infrastructure are guessed from matching names, shown dashed, and need a person to confirm them.</li>
          </ul>
        </div>
      </section>

      {/* Author note */}
      <section className="p-5 rounded-[4px] bg-slate-900/60 border border-slate-800 space-y-2 max-w-3xl">
        <h2 className="text-base font-bold text-white">Why I built this</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          I'm Sanvid. I work in product marketing and I'm moving into product management. On launches I kept seeing the same thing: a plan that looked fine in a review,
          then a slip because one requirement meant two different things to two teams, or because nobody knew a feature depended on a data feed that wasn't ready.
          TRACE is my attempt to make those gaps visible early. I built it with AI coding tools. My part was deciding what it should check, how it should score,
          and how to prove each claim. It's a prototype and I'm still changing it.
        </p>
      </section>

      {/* Verify */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Check it yourself</h2>
        <p className="text-xs text-slate-400">Each claim on this page points to the code behind it.</p>
        <div className="grid sm:grid-cols-2 gap-2">
          {[
            ['Scoring, blockers, vague-wording rules and outage search', 'frontend/src/lib/readinessEngine.ts'],
            ['Browser importers for requirements, OpenAPI, Compose, Kubernetes, Terraform', 'frontend/src/lib/parsers.ts'],
            ['Tests that pin the sample numbers on this page', 'frontend/src/lib/engine.test.ts'],
            ['The sample project data', 'frontend/src/data/phoenixData.json'],
            ['Drift check that compares changed files with the approved profile', 'trace_drift.py'],
            ['CI job that blocks architecture drift', '.github/workflows/trace-drift-check.yml'],
          ].map(([label, path]) => (
            <a key={path} href={file(path)} target="_blank" rel="noreferrer" className="p-3 rounded-[3px] bg-[#070b16] border border-slate-800 hover:border-slate-600 text-xs flex items-start justify-between gap-2">
              <span><span className="text-slate-200">{label}</span><br /><code className="text-[11px] text-slate-500">{path}</code></span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
            </a>
          ))}
        </div>
        <a href={`${REPO}/actions`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300">See the latest CI runs <ExternalLink className="w-3 h-3" /></a>
      </section>
    </div>
  );
};
