import React, { useState } from 'react';
import { TraceNode, TraceEdge, ReadinessResult, VersionSnapshot } from '../types/trace';
import { SpatialMode } from './TraceHeader';
import { MAIN, QUIET } from './CopyNote';
import { Use } from '../lib/intake';
import { Door, Doors } from './Doors';
import { DropBox } from './DropBox';
import { OpeningStory } from './OpeningStory';
import { ReadyScene, SpreadScene, TuesdayScene } from './ScrollScenes';
import { TraceMark } from './TraceMark';
import { MarkedPlan, PlanActions } from './MarkedPlan';
import { PlanPicture } from './PlanPicture';
import { firstVersion } from '../lib/markup';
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
  onOpenNotes: (door: Exclude<Door, 'plan'>) => void;
  onPastePlan: (text: string) => string | null;
  onUse: (use: Use, text: string) => string | null;
  onFix: (f: NextFix) => void;
  onDownload: () => void;
  isSample: boolean;
  /** False when the browser refuses to store anything, e.g. in private mode, or another tab has saved since. */
  isSaved: boolean;
}

const REPO = 'https://github.com/sanvidvaidya/TRACE';
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
const file = (p: string) => `${REPO}/blob/main/${p}`;

const Fold: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <details className="border-t border-rule-strong last:border-b">
    <summary className="py-3.5 text-lg font-semibold cursor-pointer hover:underline underline-offset-4">{title}</summary>
    <div className="pb-6 space-y-3 max-w-4xl">{children}</div>
  </details>
);

/** A failure on its way through the map. */
const SpreadArt = () => (
  <svg viewBox="0 0 220 80" className="h-20 w-auto mb-5" aria-hidden="true" fill="var(--color-sheet)" stroke="var(--color-rule-strong)" strokeWidth="1.5">
    <path d="M40 63H76M122 63H158" fill="none" stroke="var(--color-line)" />
    <path d="M40 17H76M122 17H158M99 28V52" fill="none" stroke="var(--color-red)" strokeWidth="2" />
    <rect x="1" y="6" width="40" height="22" /><rect x="1" y="52" width="40" height="22" /><rect x="158" y="52" width="46" height="22" />
    <g stroke="var(--color-red)" strokeWidth="2"><rect x="76" y="52" width="46" height="22" fill="var(--color-red-wash)" /><rect x="158" y="6" width="46" height="22" fill="var(--color-red-wash)" /><rect x="1" y="6" width="40" height="22" fill="var(--color-red-wash)" /><rect x="76" y="6" width="46" height="22" fill="var(--color-red)" /></g>
  </svg>
);

export const OverviewPage: React.FC<Props> = ({ nodes, readiness, projectTitle, history, focus, onSelectMode, onOpenIngest, onOpenNotes, onPastePlan, onUse, onFix, onDownload, isSample, isSaved, ...planActions }) => {
  // Only for someone new to the page. Decided once, so the page never jumps while they are working on the plan.
  const [firstVisit] = useState(history.length <= 1 && !focus.id);
  const story = firstVisit && isSample;
  // A different plan gets a fresh page, so nothing half-edited carries over from the last one.
  const loaded = firstVersion(history, projectTitle)?.id;
  const [atStart] = useState(loaded);
  const [picturing, setPicturing] = useState(false);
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
    requestAnimationFrame(() => jump('sheet'));
  };

  return (
    <div className={`max-w-6xl mx-auto pb-20 space-y-14 ${story ? '' : 'pt-9 sm:pt-12'}`}>
      {!story && <DropBox onUse={onUse} />}
      {story && <OpeningStory actions={<>
        <button onClick={() => jump('drop')} className={MAIN}>Try your own words</button>
        <button onClick={() => jump('sheet')} className={QUIET}>See a plan marked up</button>
      </>} />}
      {story && <Doors onUse={onUse} onOpen={(d) => (d === 'plan' ? jump('sheet') : onOpenNotes(d))} />}
      {story && <TuesdayScene action={<button onClick={() => onOpenNotes('week')} className={MAIN}>Settle this week yourself</button>} />}
      <div className="space-y-8">
        {story ? (
          <div className="max-w-2xl">
            <h2 className="text-3xl sm:text-4xl font-bold leading-tight">Now try it on a whole plan</h2>
            <p className="text-lg leading-relaxed text-ink-2 mt-2">This one is made up, and everything on it works. Press a fix in the margin, or paste a plan of your own.</p>
          </div>
        ) : (
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight">The plan, marked up</h1>
        )}

        {pasting && (
          <form onSubmit={(e) => { e.preventDefault(); check(); }} className="bg-sheet border border-ink p-5 sm:p-8 space-y-3">
            <label htmlFor="plan" className="block text-lg font-semibold">Paste your plan</label>
            <textarea id="plan" rows={8} value={plan} onChange={(e) => { setPlan(e.target.value); setProblem(null); }} aria-describedby="plan-note"
              placeholder={'- The checkout must show a receipt within 3 seconds\n- Order history should load quickly for every user\n- Refunds over $500 must be manually approved'}
              className="w-full p-4 bg-well border border-rule focus:border-ink outline-none font-copy text-lg leading-relaxed placeholder:text-ink-3 resize-y" />
            {problem && <p role="alert" className="text-base text-red">{problem}</p>}
            <p id="plan-note" className="text-sm text-ink-3">One requirement per line. It is read in your browser, not uploaded. It replaces the plan below, which stays in the change log on the Launch page.</p>
            <div className="flex gap-2">
              <button type="submit" disabled={!plan.trim()} className={MAIN}>Mark it up</button>
              <button type="button" onClick={() => setPasting(false)} className={QUIET}>Cancel</button>
            </div>
          </form>
        )}

        <MarkedPlan key={loaded} arriving={loaded !== atStart} nodes={nodes} history={history} projectTitle={projectTitle} focus={focus} {...planActions}
          actions={<>
            <button onClick={openPaste} className={MAIN}>Paste your own plan</button>
            <button onClick={onOpenIngest} className={QUIET}>Import a file</button>
            <button onClick={onDownload} className={QUIET}>Download</button>
            <button onClick={() => setPicturing(true)} className={QUIET}>Get a picture</button>
          </>} />
        {picturing && <PlanPicture nodes={nodes} readiness={readiness} title={projectTitle} onClose={() => setPicturing(false)} />}
      </div>

      <section aria-labelledby="todo" className="grid lg:grid-cols-[1fr_1.6fr] gap-x-12 gap-y-5">
        <div className="space-y-3">
          <h2 id="todo" className="text-3xl font-bold leading-tight">
            {readiness.is_ready ? 'This plan is ready to launch' : !blocking.length ? `Blocked: ${readiness.blocker_details[0]?.message}` : `${blocking.length} thing${blocking.length === 1 ? ' stands' : 's stand'} between this plan and launch`}
          </h2>
          <p className="text-base text-ink-2 leading-relaxed">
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
                    <span className="block text-base text-ink-2 mt-0.5">{f.why}</span>
                  </span>
                  {!f.blocks && <span className="shrink-0 text-sm text-ink-3 mt-0.5">adds {f.points} points</span>}
                </button>
              </li>
            ))}
            {!fixes.length && <li className="py-3.5 inline-flex items-center gap-2 text-ok"><CheckCircle2 className="w-5 h-5" />Nothing left to fix.</li>}
          </ul>
          {fixes.length > listed.length && <button onClick={() => setShowAll(true)} className="mt-3 text-base underline underline-offset-4 decoration-line hover:decoration-ink cursor-pointer">Show {fixes.length - listed.length} more that would raise the score</button>}
        </div>
      </section>

      {story && <>
        <SpreadScene action={<button onClick={() => onSelectMode('BLAST_RADIUS')} className={MAIN}>Break something yourself</button>} />
        <ReadyScene action={<button onClick={() => onSelectMode('CERTIFICATION')} className={MAIN}>Try to launch the sample</button>} />
      </>}
      {isSample && !story && (
        <section aria-label="What to try next" className="grid md:grid-cols-2 gap-4">
          {([
            ['BLAST_RADIUS', 'Break something', 'Stop the customer risk checker and watch the failure spread across the map to the business outcome it puts at risk.'],
            ['CERTIFICATION', 'Try to launch', 'See why a plan with a decent score can still be blocked. Draft the missing tests, then record their results.'],
          ] as Array<[SpatialMode, string, string]>).map(([mode, title, text]) => (
            <button key={mode} onClick={() => onSelectMode(mode)} className="group text-left p-6 bg-sheet border border-rule hover:border-ink cursor-pointer">
              {mode === 'BLAST_RADIUS' ? <SpreadArt /> : <TraceMark closed={false} className="h-20 w-auto mb-5 overflow-visible" />}
              <span className="flex items-center justify-between text-lg font-semibold">{title}<ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" /></span>
              <span className="block text-base text-ink-2 leading-relaxed mt-1.5">{text}</span>
            </button>
          ))}
        </section>
      )}

      {/* Author note */}
      <section className="p-5 rounded-sm bg-well border border-rule space-y-2 max-w-3xl">
        <h2 className="text-lg font-semibold text-ink">Why I built this</h2>
        <p className="text-base text-ink-2 leading-relaxed">
          I'm Sanvid. I work in product marketing and I'm moving into product management. On launches I kept seeing the same thing: a plan that looked fine in a review,
          then a slip because one requirement meant two different things to two teams, or because nobody knew a feature depended on a data feed that wasn't ready.
          At a company I worked for, engineers got vague requests from the product head, the CEO and the CTO, sometimes all for the same day. So they half-finished all three.
          TRACE is my attempt to make those gaps visible early. I built it with AI coding tools. My part was deciding what it should check, how it should score,
          and how to prove each claim. It's a prototype and I'm still changing it.
        </p>
      </section>

      {/* Honesty */}
      <section aria-labelledby="facts">
        <h2 id="facts" className="text-2xl font-bold">What you can trust it with</h2>
        <p className="text-base text-ink-2 leading-relaxed mt-2 mb-5 max-w-[65ch]">TRACE is a prototype. Its rules can miss things and its AI can be wrong, so it shows you the original words and leaves the decision to you.</p>
        <Fold title="What it really does">
          <ul className="text-base text-ink-2 space-y-2 leading-relaxed list-disc pl-5 marker:text-line">
            <li>Reads plain-English requirements, OpenAPI, Docker Compose, Kubernetes and Terraform files into one typed graph, in the browser.</li>
            <li>Flags vague wording, missing acceptance criteria, missing owners and contradicting requirements, using fixed rules you can read. An optional AI review gives a second opinion.</li>
            <li>Reads meetings and chats, then shows who understood something else, whose requests collide, what nobody answered and which days moved. An AI finds the requests; fixed rules do the rest.</li>
            <li>Reads a photo or any text and puts it into plain words in 63 languages with an AI, keeps the original beside each line, and marks lines where a number, a date or a "not" may be lost.</li>
            <li>Turns photos, PDFs, Word files and short recordings into text you can correct. Telling voices apart in a recording is a trial and often goes wrong.</li>
            <li>Traces failures through the graph with a breadth-first search that respects which way each link points.</li>
            <li>Scores readiness across 8 weighted checks and applies 7 hard blocking rules, showing every item that passed or failed.</li>
            <li>In the repo, a Python check runs in CI and fails the build when a mapped file changes without its tests.</li>
          </ul>
        </Fold>
        <Fold title="What it does not do (yet)">
          <ul className="text-base text-ink-2 space-y-2 leading-relaxed list-disc pl-5 marker:text-line">
            <li>The rules are keyword patterns, so they can miss vague phrasing. The AI review can catch more, but it can be wrong, so it never changes the score.</li>
            <li>It does not store your plan. It can count anonymous events such as "a plan was imported", with no plan text, cookies or IP addresses. That counting is switched off right now.</li>
            <li>It checks how a plan is written, not whether the idea makes sense. A silly but precise plan with recorded passes can still be Ready.</li>
            <li>It does not run your tests or watch live traffic. Test results are recorded by hand.</li>
            <li>The weights are my judgement, not an industry standard. They are written down with a reason for each, so you can disagree with them.</li>
            <li>Links between requirements and infrastructure are guessed from matching names, shown dashed, and need a person to confirm them.</li>
          </ul>
        </Fold>
        <Fold title="Check it yourself">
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
        </Fold>
      </section>
    </div>
  );
};
