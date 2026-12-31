import React, { useState } from 'react';
import { TraceNode, TraceEdge, ReadinessResult, VersionSnapshot } from '../types/trace';
import { SpatialMode } from './TraceHeader';
import { MarkedPlan, PlanActions } from './MarkedPlan';
import { nextFixes, NextFix } from '../lib/readinessEngine';
import { ArrowRight, CheckCircle2, ExternalLink } from 'lucide-react';

interface Props extends PlanActions {
  nodes: TraceNode[];
  edges: TraceEdge[];
  readiness: ReadinessResult;
  projectTitle: string;
  history: VersionSnapshot[];
  focus: { id?: string };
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
const QUIET = 'px-3.5 py-2 rounded-sm border border-rule hover:border-ink bg-sheet text-[15px] font-medium cursor-pointer';
const MAIN = 'px-3.5 py-2 rounded-sm bg-ink hover:bg-ink-2 disabled:opacity-40 disabled:cursor-not-allowed text-sheet text-[15px] font-semibold cursor-pointer';

export const OverviewPage: React.FC<Props> = ({ nodes, readiness, projectTitle, history, focus, onSelectMode, onOpenIngest, onPastePlan, onFix, onDownload, isSample, isSaved, ...planActions }) => {
  const [pasting, setPasting] = useState(false);
  const [plan, setPlan] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const fixes = nextFixes(nodes, readiness);
  const blocking = fixes.filter((f) => f.blocks);
  const rest = fixes.filter((f) => !f.blocks);
  const listed = showAll ? fixes : blocking.length ? blocking : rest.slice(0, 3);

  const openPaste = () => {
    setPasting(true);
    requestAnimationFrame(() => document.getElementById('plan')?.focus());
  };
  const check = () => {
    const error = onPastePlan(plan);
    setProblem(error);
    if (error) return;
    setPlan('');
    setPasting(false);
    requestAnimationFrame(() => document.getElementById('sheet')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <div className="max-w-6xl mx-auto pb-20 pt-9 sm:pt-12 space-y-14">
      <div className="space-y-8">
        <div className="grid lg:grid-cols-[1.25fr_1fr] gap-x-12 gap-y-4 items-end">
          <h1 className="text-[34px] sm:text-5xl font-bold leading-[1.06]">Find the gaps in a product plan before anyone writes code</h1>
          <p className="text-[17px] leading-relaxed text-ink-2">
            TRACE reads a plan the way a careful editor would. It marks what is vague, what contradicts and what nobody can test.
            {isSample ? ' Try it on the made-up plan below, or paste your own.' : ''}
          </p>
        </div>

        {pasting && (
          <form onSubmit={(e) => { e.preventDefault(); check(); }} className="bg-sheet border border-ink p-5 sm:p-8 space-y-3">
            <label htmlFor="plan" className="block text-lg font-semibold">Paste your plan</label>
            <textarea id="plan" rows={8} value={plan} onChange={(e) => { setPlan(e.target.value); setProblem(null); }} aria-describedby="plan-note"
              placeholder={'- The checkout must show a receipt within 3 seconds\n- Order history should load quickly for every user\n- Refunds over $500 must be manually approved'}
              className="w-full p-4 bg-well border border-rule focus:border-ink outline-none font-copy text-[17px] leading-relaxed placeholder:text-ink-3 resize-y" />
            {problem && <p role="alert" className="text-[15px] text-red">{problem}</p>}
            <p id="plan-note" className="text-sm text-ink-3">One requirement per line. It is read in your browser, not uploaded. It replaces the plan below, which stays in the change log on the Launch page.</p>
            <div className="flex gap-2">
              <button type="submit" disabled={!plan.trim()} className={MAIN}>Mark it up</button>
              <button type="button" onClick={() => setPasting(false)} className={QUIET}>Cancel</button>
            </div>
          </form>
        )}

        <MarkedPlan nodes={nodes} history={history} projectTitle={projectTitle} focus={focus} {...planActions}
          actions={<>
            <button onClick={openPaste} className={MAIN}>Paste your own plan</button>
            <button onClick={onOpenIngest} className={QUIET}>Import a file</button>
            <button onClick={onDownload} className={QUIET}>Download</button>
          </>} />
      </div>

      <section aria-labelledby="todo" className="grid lg:grid-cols-[1fr_1.6fr] gap-x-12 gap-y-5">
        <div className="space-y-3">
          <h2 id="todo" className="text-3xl font-bold leading-tight">
            {readiness.is_ready ? 'This plan is ready to launch' : !blocking.length ? `Blocked: ${readiness.blocker_details[0]?.message}` : `${blocking.length} thing${blocking.length === 1 ? ' stands' : 's stand'} between this plan and launch`}
          </h2>
          <p className="text-[15px] text-ink-2 leading-relaxed">
            {readiness.is_ready ? 'Every blocking rule passes, and every requirement has a test recorded as passed.' : 'Settle these in any order. The list is worked out again after every change.'}{' '}
            <button onClick={() => onSelectMode('CERTIFICATION')} className="underline underline-offset-4 decoration-line hover:decoration-ink cursor-pointer">See how it is scored</button>
          </p>
          <p className="text-sm text-ink-3">{isSaved ? 'Your work is saved in this browser only. Download it to keep a copy or share it.' : 'TRACE cannot save your work in this tab. Download it before you close the page.'}</p>
        </div>
        <div>
          <ul className="border-t border-rule-strong">
            {listed.map((f) => (
              <li key={f.id} className="border-b border-rule">
                <button onClick={() => onFix(f)} className="group w-full text-left py-3.5 flex items-start gap-3.5 cursor-pointer">
                  <span aria-hidden="true" className={`mt-1 w-4 h-4 shrink-0 border-2 rounded-[2px] ${f.blocks ? 'border-red' : 'border-ink-3'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold group-hover:underline underline-offset-4">{f.title}</span>
                    <span className="block text-[15px] text-ink-2 mt-0.5">{f.why}</span>
                  </span>
                  {!f.blocks && <span className="shrink-0 text-sm text-ink-3 mt-0.5">adds {f.points} points</span>}
                </button>
              </li>
            ))}
            {!fixes.length && <li className="py-3.5 inline-flex items-center gap-2 text-ok"><CheckCircle2 className="w-5 h-5" />Nothing left to fix.</li>}
          </ul>
          {fixes.length > listed.length && <button onClick={() => setShowAll(true)} className="mt-3 text-[15px] underline underline-offset-4 decoration-line hover:decoration-ink cursor-pointer">Show {fixes.length - listed.length} more that would raise the score</button>}
        </div>
      </section>

      {isSample && (
        <section aria-label="What to try next" className="grid md:grid-cols-2 gap-4">
          {([
            ['BLAST_RADIUS', 'Break something', 'Knock out the Risk Scoring Service and watch the failure spread across the map to the business outcome it puts at risk.'],
            ['CERTIFICATION', 'Try to launch', 'See why a plan with a decent score can still be blocked. Draft the missing tests, then record their results.'],
          ] as Array<[SpatialMode, string, string]>).map(([mode, title, text]) => (
            <button key={mode} onClick={() => onSelectMode(mode)} className="group text-left p-6 bg-sheet border border-rule hover:border-ink cursor-pointer">
              <span className="flex items-center justify-between text-xl font-semibold">{title}<ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" /></span>
              <span className="block text-[15px] text-ink-2 leading-relaxed mt-1.5">{text}</span>
            </button>
          ))}
        </section>
      )}

      {/* Honesty */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="p-5 rounded-sm bg-sheet border border-rule space-y-3">
          <h2 className="text-xl font-semibold text-ink">What it really does</h2>
          <ul className="text-[15px] text-ink-2 space-y-2 leading-relaxed list-disc pl-5 marker:text-line">
            <li>Reads plain-English requirements, OpenAPI, Docker Compose, Kubernetes and Terraform files into one typed graph, in the browser.</li>
            <li>Flags vague wording, missing acceptance criteria, missing owners and contradicting requirements, using fixed rules you can read. An optional AI review gives a second opinion.</li>
            <li>Traces failures through the graph with a breadth-first search that respects which way each link points.</li>
            <li>Scores readiness across 8 weighted checks and applies 7 hard blocking rules, showing every item that passed or failed.</li>
            <li>In the repo, a Python check runs in CI and fails the build when a mapped file changes without its tests.</li>
          </ul>
        </div>
        <div className="p-5 rounded-sm bg-sheet border border-rule space-y-3">
          <h2 className="text-xl font-semibold text-ink">What it does not do (yet)</h2>
          <ul className="text-[15px] text-ink-2 space-y-2 leading-relaxed list-disc pl-5 marker:text-line">
            <li>The rules are keyword patterns, so they can miss vague phrasing. The AI review can catch more, but it can be wrong, so it never changes the score.</li>
            <li>It does not store your plan. It can count anonymous events such as "a plan was imported", with no plan text, cookies or IP addresses. That counting is switched off right now.</li>
            <li>It checks how a plan is written, not whether the idea makes sense. A silly but precise plan with recorded passes can still be Ready.</li>
            <li>It does not run your tests or watch live traffic. Test results are recorded by hand.</li>
            <li>The weights are my judgement, not an industry standard. They are written down with a reason for each, so you can disagree with them.</li>
            <li>Links between requirements and infrastructure are guessed from matching names, shown dashed, and need a person to confirm them.</li>
          </ul>
        </div>
      </section>

      {/* Author note */}
      <section className="p-5 rounded-sm bg-well border border-rule space-y-2 max-w-3xl">
        <h2 className="text-xl font-semibold text-ink">Why I built this</h2>
        <p className="text-[15px] text-ink-2 leading-relaxed">
          I'm Sanvid. I work in product marketing and I'm moving into product management. On launches I kept seeing the same thing: a plan that looked fine in a review,
          then a slip because one requirement meant two different things to two teams, or because nobody knew a feature depended on a data feed that wasn't ready.
          TRACE is my attempt to make those gaps visible early. I built it with AI coding tools. My part was deciding what it should check, how it should score,
          and how to prove each claim. It's a prototype and I'm still changing it.
        </p>
      </section>

      {/* Verify */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">Check it yourself</h2>
        <p className="text-sm text-ink-3">Each claim on this page points to the code behind it.</p>
        <div className="grid sm:grid-cols-2 gap-2">
          {[
            ['Scoring, blockers, vague-wording rules and outage search', 'frontend/src/lib/readinessEngine.ts'],
            ['Browser importers for requirements, OpenAPI, Compose, Kubernetes, Terraform', 'frontend/src/lib/parsers.ts'],
            ['Tests that pin the sample numbers on this page', 'frontend/src/lib/engine.test.ts'],
            ['The sample project data', 'frontend/src/data/phoenixData.json'],
            ['Drift check that compares changed files with the approved profile', 'trace_drift.py'],
            ['CI job that blocks architecture drift', '.github/workflows/trace-drift-check.yml'],
          ].map(([label, path]) => (
            <a key={path} href={file(path)} target="_blank" rel="noreferrer" className="p-3 rounded-sm bg-sheet border border-rule hover:border-ink-3 text-sm flex items-start justify-between gap-2">
              <span><span className="text-ink">{label}</span><br /><span className="text-sm text-ink-3 break-all">{path}</span></span>
              <ExternalLink className="w-3.5 h-3.5 text-ink-3 shrink-0 mt-0.5" />
            </a>
          ))}
        </div>
        <a href={`${REPO}/actions`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-ink hover:text-ink">See the latest CI runs <ExternalLink className="w-3 h-3" /></a>
      </section>
    </div>
  );
};
