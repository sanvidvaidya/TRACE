import React, { useState, useMemo } from 'react';
import { TraceNode, TraceEdge, ReadinessResult, VersionSnapshot, Contradiction } from './types/trace';
import { INITIAL_NODES, INITIAL_EDGES } from './data/phoenixData';
import { evaluateReadiness, resolveConflict, draftTestFor } from './lib/readinessEngine';
import { ImportResult, mergeImport } from './lib/parsers';
import { TraceHeader, SpatialMode } from './components/TraceHeader';
import { OverviewPage } from './components/OverviewPage';
import { SystemsCanvasMode } from './components/modes/SystemsCanvasMode';
import { AmbiguityRadarMode } from './components/modes/AmbiguityRadarMode';
import { BlastRadiusMode } from './components/modes/BlastRadiusMode';
import { ExecutiveCertificationMode } from './components/modes/ExecutiveCertificationMode';
import { IngestModal } from './components/IngestModal';
import { NodeInspectorSheet } from './components/NodeInspectorSheet';
import { Toaster, toast } from 'sonner';

const PHOENIX_TITLE = 'Project Phoenix: renewal-risk alerts';
const INITIAL_SCORE = evaluateReadiness(INITIAL_NODES, new Set(), INITIAL_EDGES).total_score;

const stamp = () => new Date().toTimeString().slice(0, 5);

export const App: React.FC = () => {
  const [activeMode, setActiveMode] = useState<SpatialMode>('LANDING');
  const [nodes, setNodes] = useState<TraceNode[]>(INITIAL_NODES);
  const [edges, setEdges] = useState<TraceEdge[]>(INITIAL_EDGES);
  const [projectTitle, setProjectTitle] = useState<string>(PHOENIX_TITLE);
  const [selectedNode, setSelectedNode] = useState<TraceNode | null>(null);
  const [simulatedFailures, setSimulatedFailures] = useState<Set<string>>(new Set());
  const [isIngestOpen, setIsIngestOpen] = useState(false);
  const [history, setHistory] = useState<VersionSnapshot[]>([
    { id: 'h-0', title: 'Loaded Project Phoenix sample', timestamp: stamp(), nodesCount: INITIAL_NODES.length, score: INITIAL_SCORE, nodes: INITIAL_NODES, edges: INITIAL_EDGES },
  ]);

  const readiness: ReadinessResult = useMemo(
    () => evaluateReadiness(nodes, simulatedFailures, edges),
    [nodes, simulatedFailures, edges]
  );

  /** Apply a change, recalculate the score and record it in the change log. */
  const commit = (nextNodes: TraceNode[], nextEdges: TraceEdge[], label: string) => {
    const before = readiness.total_score;
    const after = evaluateReadiness(nextNodes, simulatedFailures, nextEdges);
    setNodes(nextNodes);
    setEdges(nextEdges);
    setHistory((h) => [
      { id: `h-${h.length}`, title: label, timestamp: stamp(), nodesCount: nextNodes.length, score: after.total_score, nodes: nextNodes, edges: nextEdges },
      ...h,
    ]);
    if (selectedNode) setSelectedNode(nextNodes.find((n) => n.id === selectedNode.id) || null);
    const delta = Math.round((after.total_score - before) * 10) / 10;
    const status = after.is_ready ? 'Ready to launch' : `${after.blocker_details.length} blocker${after.blocker_details.length === 1 ? '' : 's'} left`;
    toast.success(label, {
      description: `Score ${before} → ${after.total_score} (${delta >= 0 ? '+' : ''}${delta}). ${status}.`,
    });
  };

  const handleUpdateRequirement = (updated: TraceNode, label: string) => {
    commit(nodes.map((n) => (n.id === updated.id ? updated : n)), edges, label);
  };

  const handleResolveConflict = (conflict: Contradiction, optionIndex: number) => {
    const updates = resolveConflict(nodes, conflict, optionIndex);
    commit(nodes.map((n) => updates[n.id] || n), edges, `Resolved ${conflict.req_1} vs ${conflict.req_2}`);
  };

  const handleDraftTest = (reqId: string) => {
    const req = nodes.find((n) => n.id === reqId);
    if (!req) return;
    const draft = draftTestFor(req, new Set(nodes.map((n) => n.id)));
    if (!draft) {
      toast.error(`${reqId} has no acceptance criteria to draft a test from. Fix it on the Clarify tab first.`);
      return;
    }
    commit([...nodes, draft.test], [...edges, draft.edge], `Drafted ${draft.test.id} for ${reqId}`);
  };

  const handleUpdateTestStatus = (testId: string, status: 'PASSED' | 'FAILED' | 'PENDING') => {
    setNodes((prev) => prev.map((n) => (n.id === testId ? { ...n, test_status: status } : n)));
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
    toast.info('Simulated outages cleared.');
  };

  const handleRestore = (snap: VersionSnapshot) => {
    setNodes(snap.nodes);
    setEdges(snap.edges);
    setSimulatedFailures(new Set());
    toast.info(`Restored: ${snap.title}`);
  };

  const handlePromoteValidation = (nodeId: string) => {
    const next = nodes.map((n) => (n.id === nodeId ? { ...n, validation_status: 'VALIDATED_BY_HUMAN' as const } : n));
    setNodes(next);
    setSelectedNode(next.find((n) => n.id === nodeId) || null);
    toast.success(`${nodeId} marked as checked by a person.`);
  };

  const handleSelectConnectedNode = (nodeId: string) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (target) setSelectedNode(target);
  };

  const handleImport = (result: ImportResult, mode: 'merge' | 'replace') => {
    const merged = mergeImport({ nodes, edges }, result, mode);
    setSimulatedFailures(new Set());
    if (mode === 'replace') setProjectTitle(result.title);
    commit(merged.nodes, merged.edges, `Imported ${result.title}${mode === 'merge' ? ' into the current project' : ''}`);
    if (merged.inferred.length)
      toast.info(`${merged.inferred.length} link${merged.inferred.length > 1 ? 's' : ''} inferred from matching names`, {
        description: 'Shown as dashed lines on the map. Check them before trusting them.',
      });
    setIsIngestOpen(false);
    setActiveMode('CANVAS');
  };

  const handleResetPhoenix = () => {
    setNodes(INITIAL_NODES);
    setEdges(INITIAL_EDGES);
    setProjectTitle(PHOENIX_TITLE);
    setSimulatedFailures(new Set());
    setIsIngestOpen(false);
    setHistory((h) => [
      { id: `h-${h.length}`, title: 'Reset to the Project Phoenix sample', timestamp: stamp(), nodesCount: INITIAL_NODES.length, score: INITIAL_SCORE, nodes: INITIAL_NODES, edges: INITIAL_EDGES },
      ...h,
    ]);
    toast.info('Back to the Project Phoenix sample.');
  };

  return (
    <div className="min-h-screen bg-[#091124] text-slate-100 flex flex-col font-sans selection:bg-sky-500/20 selection:text-sky-200">
      <Toaster position="bottom-right" theme="dark" richColors />

      <TraceHeader
        activeMode={activeMode}
        onSelectMode={setActiveMode}
        readiness={readiness}
        nodeCount={nodes.length}
        edgeCount={edges.length}
        onOpenIngest={() => setIsIngestOpen(true)}
        hasSimulatedFailures={simulatedFailures.size > 0}
        onResetFailures={handleResetFailures}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-14">
        {activeMode === 'LANDING' && (
          <OverviewPage
            nodes={nodes}
            edges={edges}
            readiness={readiness}
            projectTitle={projectTitle}
            onSelectMode={setActiveMode}
            onOpenIngest={() => setIsIngestOpen(true)}
          />
        )}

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

        {activeMode === 'AMBIGUITY' && (
          <AmbiguityRadarMode
            nodes={nodes}
            onSelectNode={setSelectedNode}
            onUpdateRequirement={handleUpdateRequirement}
            onResolveConflict={handleResolveConflict}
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
            onSelectMode={setActiveMode}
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
      />

      <IngestModal
        isOpen={isIngestOpen}
        onClose={() => setIsIngestOpen(false)}
        onImport={handleImport}
        onResetPhoenix={handleResetPhoenix}
      />
    </div>
  );
};

export default App;
