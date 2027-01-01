import React, { useState, useMemo, useEffect, useRef } from 'react';
import { TraceNode, TraceEdge, ReadinessResult, VersionSnapshot, Contradiction } from './types/trace';
import { INITIAL_NODES, INITIAL_EDGES } from './data/phoenixData';
import { evaluateReadiness, resolveConflict, dismissConflict, draftTestFor, replaceRequirements, nextFixes, NextFix } from './lib/readinessEngine';
import { ImportResult, importSource, mergeImport } from './lib/parsers';
import { KEY, loadProject, saveProject, writeProject, downloadFile, fileName } from './lib/project';
import { originals } from './lib/markup';
import { AiFinding } from './lib/aiReview';
import { Use } from './lib/intake';
import { Decision, looksLikeMeeting, toImport } from './lib/meeting';
import { track } from './lib/events';
import { TraceHeader, SpatialMode } from './components/TraceHeader';
import { OverviewPage } from './components/OverviewPage';
import { ClashPage } from './components/ClashPage';
import { MeetingPage } from './components/MeetingPage';
import { FollowPage } from './components/FollowPage';
import { WritePage } from './components/WritePage';
import { PlainPage } from './components/PlainPage';
import { MemoryPage } from './components/MemoryPage';
import { SystemsCanvasMode } from './components/modes/SystemsCanvasMode';
import { BlastRadiusMode } from './components/modes/BlastRadiusMode';
import { ExecutiveCertificationMode, Tab } from './components/modes/ExecutiveCertificationMode';
import { IngestModal } from './components/IngestModal';
import { NodeInspectorSheet } from './components/NodeInspectorSheet';
import { Intro } from './components/Intro';
import { Toaster, toast } from 'sonner';

const PHOENIX_TITLE = 'Project Phoenix: renewal-risk alerts';
const INITIAL_SCORE = evaluateReadiness(INITIAL_NODES, new Set(), INITIAL_EDGES).total_score;

let damagedSave = '';
const SAVED = loadProject((text) => { damagedSave = text; });

const newId = () => `h-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const stamp = () => new Date().toTimeString().slice(0, 5);

export const App: React.FC = () => {
  const [activeMode, setActiveMode] = useState<SpatialMode>('LANDING');
  const [nodes, setNodes] = useState<TraceNode[]>(SAVED?.nodes ?? INITIAL_NODES);
  const [edges, setEdges] = useState<TraceEdge[]>(SAVED?.edges ?? INITIAL_EDGES);
  const [projectTitle, setProjectTitle] = useState<string>(SAVED?.title ?? PHOENIX_TITLE);
  const [selectedNode, setSelectedNode] = useState<TraceNode | null>(null);
  const [simulatedFailures, setSimulatedFailures] = useState<Set<string>>(new Set());
  const [isIngestOpen, setIsIngestOpen] = useState(false);
  const [focus, setFocus] = useState<{ id?: string; tab?: Tab }>({});
  const [meetingView, setMeetingView] = useState<'heard' | 'wants' | 'decided' | 'plain' | 'follow' | 'write'>('heard');
  const [openWeek, setOpenWeek] = useState(0);
  const [letter, setLetter] = useState<{ text: string } | null>(null);
  const [message, setMessage] = useState<{ text: string } | null>(null);
  const [meetingText, setMeetingText] = useState<{ text: string } | null>(null);
  const [aiFindings, setAiFindings] = useState<AiFinding[] | null>(null);
  const [isSaved, setIsSaved] = useState(true);
  const [history, setHistory] = useState<VersionSnapshot[]>(SAVED?.history.length ? SAVED.history : [
    { id: 'h-0', projectTitle: PHOENIX_TITLE, title: 'Loaded Project Phoenix sample', timestamp: stamp(), nodesCount: INITIAL_NODES.length, score: INITIAL_SCORE, nodes: INITIAL_NODES, edges: INITIAL_EDGES },
  ]);

  const readiness: ReadinessResult = useMemo(
    () => evaluateReadiness(nodes, simulatedFailures, edges),
    [nodes, simulatedFailures, edges]
  );

  const loaded = useRef(history);
  const otherTab = useRef(false);
  useEffect(() => {
    // Every change adds to the log, so an unchanged log means there is nothing new to save.
    if (history !== loaded.current) setIsSaved(!otherTab.current && saveProject({ title: projectTitle, nodes, edges, history }));
  }, [projectTitle, nodes, edges, history]);

  useEffect(() => {
    // Two open tabs would overwrite each other's work, so the one that did not save last stops saving.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY || otherTab.current) return;
      otherTab.current = true;
      setIsSaved(false);
      toast.warning('This project was changed in another tab.', { duration: Infinity, description: 'This tab no longer saves. Reload it to carry on with the newer version, or download this one first.' });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    track('visit', SAVED ? 'returning' : 'new');
    if (damagedSave)
      toast.error('Your saved project could not be opened.', {
        duration: Infinity, description: 'You are seeing the sample. Your next change replaces the damaged save, so download it first if you need it.',
        action: { label: 'Download', onClick: () => downloadFile('damaged-save.trace.json', damagedSave, 'application/json') },
      });
  }, []);

  const wasReady = useRef(readiness.is_ready);
  useEffect(() => {
    if (readiness.is_ready && !wasReady.current) track('reached_ready', projectTitle === PHOENIX_TITLE ? 'sample' : 'own');
    // The verdict sits at the top of the Launch page, above the test that has just been recorded.
    if (readiness.is_ready && !wasReady.current && activeMode === 'CERTIFICATION') window.scrollTo({ top: 0, behavior: 'smooth' });
    wasReady.current = readiness.is_ready;
  }, [readiness.is_ready, projectTitle, activeMode]);

  const goTo = (mode: SpatialMode) => {
    setFocus({});
    setActiveMode(mode);
    window.scrollTo(0, 0);
  };

  const handleFix = (f: Pick<NextFix, 'where' | 'nodeId'>) => {
    // Already on the plan: keep the scroll position and glide to the note.
    if (!(f.where === 'CLARIFY' && activeMode === 'LANDING')) goTo(({ CLARIFY: 'LANDING', TESTS: 'CERTIFICATION', MAP: 'CANVAS', IMPACT: 'BLAST_RADIUS' } as const)[f.where]);
    setFocus({ id: f.nodeId, tab: f.where === 'TESTS' ? 'TESTS' : undefined });
    if (f.where === 'MAP') setSelectedNode(nodes.find((n) => n.id === f.nodeId) || null);
  };

  /** Apply a change, recalculate the score and record it in the change log. */
  const commit = (nextNodes: TraceNode[], nextEdges: TraceEdge[], label: string, title = projectTitle, failures = simulatedFailures, imported: VersionSnapshot[] = []) => {
    const before = readiness.total_score;
    const after = evaluateReadiness(nextNodes, failures, nextEdges);
    setProjectTitle(title);
    setNodes(nextNodes);
    setEdges(nextEdges);
    setSimulatedFailures(failures);
    setHistory((h) => [
      { id: newId(), projectTitle: title, title: label, timestamp: stamp(), nodesCount: nextNodes.length, score: after.total_score, nodes: nextNodes, edges: nextEdges },
      ...h.slice(0, 1), // Your last version stays first in line, so an import never pushes it out of the saved log.
      ...imported.filter((i) => !h.some((x) => x.id === i.id)),
      ...h.slice(1),
    ]);
    if (selectedNode) setSelectedNode(nextNodes.find((n) => n.id === selectedNode.id) || null);
    const delta = Math.round((after.total_score - before) * 10) / 10;
    const left = nextFixes(nextNodes, after).filter((f) => f.blocks).length;
    const status = after.is_ready ? 'Ready to launch' : left ? `${left} to fix before launch` : 'Blocked';
    toast.success(label, {
      // A different project's score is not a "before" worth comparing with.
      description: title !== projectTitle ? `Score ${after.total_score}. ${status}.` : `Score ${before} → ${after.total_score} (${delta >= 0 ? '+' : ''}${delta}). ${status}.`,
    });
  };

  const commitRequirements = (updates: Record<string, TraceNode>, label: string) => {
    const { nodes: next, edges: links, reset, removed } = replaceRequirements(nodes, edges, updates);
    commit(next, links, [
      label,
      ...(reset.length ? [`${reset.join(', ')} set back to "not run"`] : []),
      ...(removed.length ? [`${removed.join(', ')} removed, because nothing is left for it to check`] : []),
    ].join('. '));
  };

  const handleUpdateRequirement = (updated: TraceNode, label: string, how: 'suggestion' | 'own_words' | 'accepted') => {
    track('fix_applied', how);
    commitRequirements({ [updated.id]: updated }, label);
  };

  const handleUpdateNode = (updated: TraceNode, label: string) =>
    commit(nodes.map((n) => (n.id === updated.id ? updated : n)), edges, label);

  const handleAddRequirement = (req: TraceNode) => commit([...nodes, req], edges, `Added ${req.id}`);

  const handleDeleteRequirement = (id: string) => {
    const gone = new Set([id, ...nodes.filter((n) => n.node_type === 'TEST_CASE' && n.requirement_id === id).map((n) => n.id)]);
    commit(nodes.filter((n) => !gone.has(n.id)), edges.filter((e) => !gone.has(e.source_id) && !gone.has(e.target_id)), `Removed ${id}`);
  };

  const handleDismissConflict = (c: Contradiction) => {
    track('fix_applied', 'conflict');
    commit(dismissConflict(nodes, c), edges, `${c.req_1} and ${c.req_2} marked as not conflicting`);
  };

  const handleResolveConflict = (conflict: Contradiction, optionIndex: number) => {
    track('fix_applied', 'conflict');
    commitRequirements(resolveConflict(nodes, conflict, optionIndex), `Resolved ${conflict.req_1} vs ${conflict.req_2}`);
  };

  const handleDraftTest = (reqId: string) => {
    const req = nodes.find((n) => n.id === reqId);
    if (!req) return;
    const draft = draftTestFor(req, new Set(nodes.map((n) => n.id)));
    if (!draft) {
      toast.error(`${reqId} has no acceptance criteria to draft a test from. Fix it on the Home page first.`);
      return;
    }
    track('fix_applied', 'test_drafted');
    commit([...nodes, draft.test], [...edges, draft.edge], `Drafted ${draft.test.id} for ${reqId}`);
  };

  const handleUpdateTestStatus = (testId: string, status: 'PASSED' | 'FAILED' | 'PENDING') => {
    if ((nodes.find((n) => n.id === testId)?.test_status || 'PENDING') === status) return;
    commit(nodes.map((n) => (n.id === testId ? { ...n, test_status: status } : n)), edges, `${testId} recorded as ${status === 'PENDING' ? 'not run' : status.toLowerCase()}`);
  };

  const handleToggleSimulatedFailure = (nodeId: string) => {
    setSimulatedFailures((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleResetFailures = () => {
    setSimulatedFailures(new Set());
    toast.info('Everything you broke is repaired.');
  };

  const handleRestore = (snap: VersionSnapshot) => {
    setAiFindings(null);
    commit(snap.nodes, snap.edges, `Restored: ${snap.title.replace(/^(?:Restored: )+/, '')}`, snap.projectTitle, new Set());
  };

  const handlePromoteValidation = (nodeId: string) => {
    commit(nodes.map((n) => (n.id === nodeId ? { ...n, validation_status: 'VALIDATED_BY_HUMAN' as const } : n)), edges, `${nodeId} marked as checked by a person`);
  };

  const handleSelectConnectedNode = (nodeId: string) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (target) setSelectedNode(target);
  };

  const handleImport = (result: ImportResult, mode: 'merge' | 'replace') => {
    const merged = mergeImport({ nodes, edges }, result, mode, mode === 'merge' ? originals(history, projectTitle).keys() : []);
    track('import_finished', result.kind);
    setAiFindings(null);
    commit(merged.nodes, merged.edges, `Imported "${result.title}"${mode === 'merge' ? ' into the current project' : ''}`, mode === 'replace' ? result.title : projectTitle, new Set(), mode === 'replace' ? result.history : []);
    result.warnings.forEach((w) => toast.warning(w, { duration: 15000 }));
    if (merged.inferred.length)
      toast.info(`${merged.inferred.length} link${merged.inferred.length > 1 ? 's' : ''} inferred from matching names`, {
        description: 'Shown as dashed lines on the map. Check them before trusting them.',
      });
    setIsIngestOpen(false);
    goTo('LANDING');
  };

  /** A transcript was pasted where a plan belongs. */
  const openMeeting = (text: string) => {
    setMeetingView('heard');
    setMeetingText({ text }); // A new object, so the same text pasted twice opens twice.
    setIsIngestOpen(false);
    goTo('MEETING');
  };

  /** Decisions start a plan of their own when only the sample is open, and join the plan otherwise. */
  const handleAddDecisions = (decisions: Decision[]) => {
    const sample = projectTitle === PHOENIX_TITLE;
    const title = sample ? 'Meeting decisions' : projectTitle;
    const merged = mergeImport({ nodes, edges }, toImport(decisions, title), sample ? 'replace' : 'merge', originals(history, title).keys());
    setAiFindings(null);
    commit(merged.nodes, merged.edges, `Added ${decisions.length === 1 ? 'a decision' : `${decisions.length} decisions`} from a meeting`, title, sample ? new Set() : simulatedFailures);
  };

  const handlePastePlan = (text: string): string | null => {
    if (looksLikeMeeting(text)) { openMeeting(text); return null; }
    track('import_started', 'paste');
    try {
      const result = importSource(text);
      if (!result.nodes.length) return result.warnings[0] || 'TRACE could not find anything to check in that text.';
      handleImport(result, 'replace');
      return null;
    } catch (e) {
      return `Could not read that: ${e instanceof Error ? e.message : 'unknown format'}`;
    }
  };

  /** From "Drop anything here" to the tool the visitor chose. */
  const handleUse = (use: Use, text: string): string | null => {
    if (use === 'plan') return handlePastePlan(text);
    if (use === 'heard') { openMeeting(text); return null; }
    (use === 'plain' ? setLetter : setMessage)({ text });
    setMeetingView(use);
    goTo('MEETING');
    return null;
  };

  const openIngest = () => {
    track('import_started', 'dialog');
    setIsIngestOpen(true);
  };

  const handleDownload = () => {
    track('project_downloaded', 'file');
    downloadFile(fileName(projectTitle, 'trace.json'), writeProject({ title: projectTitle, nodes, edges, history }), 'application/json');
  };

  const handleResetPhoenix = () => {
    setAiFindings(null);
    setIsIngestOpen(false);
    commit(INITIAL_NODES, INITIAL_EDGES, 'Reset to the Project Phoenix sample', PHOENIX_TITLE, new Set());
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Intro ready={readiness.is_ready} />
      <Toaster position="bottom-right" mobileOffset={{ bottom: 72 }} theme="light" richColors />

      <TraceHeader
        activeMode={activeMode}
        onSelectMode={goTo}
        isReady={readiness.is_ready}
        left={nextFixes(nodes, readiness).filter((f) => f.blocks).length}
        untouched={projectTitle === PHOENIX_TITLE && history.length <= 1}
        hasSimulatedFailures={simulatedFailures.size > 0}
        onResetFailures={handleResetFailures}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-16 sm:pb-0">
        {activeMode === 'LANDING' && (
          <OverviewPage
            nodes={nodes}
            edges={edges}
            readiness={readiness}
            projectTitle={projectTitle}
            onSelectMode={goTo}
            onOpenIngest={openIngest}
            onOpenNotes={(door) => { setMeetingView(door === 'week' ? 'wants' : door); if (door === 'week') setOpenWeek(openWeek + 1); goTo('MEETING'); }}
            onPastePlan={handlePastePlan}
            onUse={handleUse}
            onFix={handleFix}
            onDownload={handleDownload}
            isSample={projectTitle === PHOENIX_TITLE}
            isSaved={isSaved}
            history={history}
            focus={focus}
            onUpdateRequirement={handleUpdateRequirement}
            onResolveConflict={handleResolveConflict}
            onAddRequirement={handleAddRequirement}
            onDeleteRequirement={handleDeleteRequirement}
            onDismissConflict={handleDismissConflict}
            aiFindings={aiFindings}
            onAiFindings={setAiFindings}
          />
        )}

        {/* Kept while another page is open, so going to look at the plan does not lose the meeting. */}
        <div hidden={activeMode !== 'MEETING'}>
          <div className="max-w-6xl mx-auto pt-5 flex flex-wrap gap-x-10 gap-y-4">
            {([['A meeting or chat', [['heard', 'Who heard what'], ['wants', 'Who wants what'], ['decided', 'Who decided that?']]], ['A letter or message', [['plain', 'In plain words'], ['follow', 'Who changed it?'], ['write', 'Before you send']]]] as const).map(([group, views]) => <div key={group} role="group" aria-label={group}>
              <p className="text-sm text-ink-3">{group}</p>
              <div className="flex flex-wrap gap-2 mt-1.5">{views.map(([view, label]) => (
              <button key={label} onClick={() => setMeetingView(view)} aria-pressed={meetingView === view} className={`px-3.5 py-2 rounded-sm border text-base font-medium cursor-pointer ${meetingView === view ? 'bg-marker border-ink' : 'bg-sheet border-rule hover:border-ink'}`}>{label}</button>
              ))}</div>
            </div>)}
          </div>
          <div hidden={meetingView !== 'heard'}><MeetingPage incoming={meetingText} nodes={nodes} onAdd={handleAddDecisions} onRemove={handleDeleteRequirement} onOpenPlan={() => goTo('LANDING')} /></div>
          <div hidden={meetingView !== 'wants'}><ClashPage nodes={nodes} onAdd={handleAddDecisions} onOpenPlan={() => goTo('LANDING')} openWeek={openWeek} /></div>
          <div hidden={meetingView !== 'plain'}><PlainPage incoming={letter} /></div>
          <div hidden={meetingView !== 'follow'}><FollowPage /></div>
          <div hidden={meetingView !== 'write'}><WritePage incoming={message} /></div>
          {meetingView === 'decided' && <MemoryPage nodes={nodes} before={originals(history, projectTitle)} title={projectTitle} onOpen={(id) => { goTo('LANDING'); setFocus({ id }); }} />}
        </div>

        {activeMode === 'CANVAS' && (
          <SystemsCanvasMode
            nodes={nodes}
            edges={edges}
            selectedNode={selectedNode}
            onSelectNode={setSelectedNode}
            projectTitle={projectTitle}
            simulatedFailures={simulatedFailures}
          />
        )}

        {activeMode === 'BLAST_RADIUS' && (
          <BlastRadiusMode
            nodes={nodes}
            edges={edges}
            onSelectNode={setSelectedNode}
            simulatedFailures={simulatedFailures}
            onToggleSimulatedFailure={handleToggleSimulatedFailure}
          />
        )}

        {activeMode === 'CERTIFICATION' && (
          <ExecutiveCertificationMode
            nodes={nodes}
            edges={edges}
            readiness={readiness}
            projectTitle={projectTitle}
            onUpdateTestStatus={handleUpdateTestStatus}
            onDraftTest={handleDraftTest}
            onSelectMode={goTo}
            onFix={handleFix}
            initialTab={focus.tab}
            history={history}
            onRestore={handleRestore}
          />
        )}
      </main>

      <NodeInspectorSheet
        node={selectedNode}
        onClose={() => setSelectedNode(null)}
        edges={edges}
        allNodes={nodes}
        onPromoteValidation={handlePromoteValidation}
        onSelectConnectedNode={handleSelectConnectedNode}
        onUpdateNode={handleUpdateNode}
      />

      <IngestModal
        isOpen={isIngestOpen}
        onClose={() => setIsIngestOpen(false)}
        onImport={handleImport}
        onMeeting={openMeeting}
        onResetPhoenix={handleResetPhoenix}
      />
    </div>
  );
};

export default App;
