import React from 'react';
import { TraceNode, TraceEdge } from '../types/trace';
import { KIND, linkWords } from '../lib/everyday';
import { X, ArrowRight, Check } from 'lucide-react';

interface NodeInspectorSheetProps {
  node: TraceNode | null;
  onClose: () => void;
  edges: TraceEdge[];
  allNodes: TraceNode[];
  onPromoteValidation: (nodeId: string) => void;
  onSelectConnectedNode: (nodeId: string) => void;
  onUpdateNode: (node: TraceNode, label: string) => void;
}

export const NodeInspectorSheet: React.FC<NodeInspectorSheetProps> = ({
  node,
  onClose,
  edges,
  allNodes,
  onPromoteValidation,
  onSelectConnectedNode,
  onUpdateNode,
}) => {
  if (!node) return null;

  const outgoing = edges.filter((e) => e.source_id === node.id);
  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-md bg-sheet border-l border-rule shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-200 text-sm">
      {/* Header */}
      <div className="p-6 border-b border-rule flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className=" font-bold text-ink text-[15px]">{node.id}</span>
            <span className="px-2 py-0.5 rounded-sm bg-well border border-rule text-[13px] text-ink-2">
              {KIND[node.node_type].name}
            </span>
          </div>
          <h3 className="text-base font-semibold text-ink leading-snug">{node.title}</h3>
          <p className="text-[15px] text-ink-3">{KIND[node.node_type].means}</p>
        </div>

        <button
          onClick={onClose}
          aria-label="Close"
          className="p-1.5 rounded-sm text-ink-3 hover:text-ink hover:bg-well transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        <div className="space-y-1">
          <span className="text-[13px] text-ink-3 font-semibold ">
            What it is
          </span>
          <p className="text-ink-2 text-sm leading-relaxed">{node.description}</p>
        </div>

        {node.node_type === 'DATA_SOURCE' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-ink-2">Does it hold personal data?</div>
              <div className="flex gap-2">
                {([[true, 'Yes'], [false, 'No']] as const).map(([value, label]) => (
                  <button key={label} aria-pressed={node.contains_pii === value}
                    onClick={() => onUpdateNode({ ...node, contains_pii: value }, `${node.title}: ${value ? 'holds' : 'no'} personal data`)}
                    className={`px-3 py-1.5 rounded-sm border cursor-pointer ${node.contains_pii === value ? 'bg-ink border-ink text-sheet font-bold' : 'border-rule text-ink-2 hover:border-ink-3'}`}>{label}</button>
                ))}
              </div>
            </div>
            {!(node.is_confirmed && node.system_of_record && node.system_of_record !== 'Unknown') && (
              <button onClick={() => onUpdateNode({ ...node, is_confirmed: true, system_of_record: !node.system_of_record || node.system_of_record === 'Unknown' ? node.title : node.system_of_record }, `${node.title}: access confirmed`)}
                className="px-3 py-1.5 rounded-sm border border-rule text-ink-2 hover:border-ink-3 cursor-pointer">We have confirmed access to it</button>
            )}
          </div>
        )}

        {/* Epistemic Status Card */}
        <div className="p-4 rounded-sm bg-well border border-rule space-y-2.5">
          <div className="text-[13px] text-ink-3 font-semibold">
            Where this comes from
          </div>

          <div className="flex items-center justify-between">
            <span className="text-ink-3">Kind of statement</span>
            <span className="px-2.5 py-0.5 rounded-sm border border-rule text-ink-2 font-medium text-[13px]">
              {({ SOURCE_FACT: 'Stated in the source', INTERPRETATION: 'Interpretation', INFERENCE: 'Inferred', RECOMMENDATION: 'Recommendation' } as Record<string, string>)[node.epistemic_status] || node.epistemic_status}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-ink-3">Checked by</span>
            <span className={`px-2.5 py-0.5 rounded-sm text-[13px] font-bold border ${
              node.validation_status === 'VALIDATED_BY_HUMAN'
                ? 'bg-ok-wash text-ok border-ok'
                : 'bg-marker/30 text-warn border-warn'
            }`}>
              {({ PROPOSED_BY_AI: 'Not checked yet', VALIDATED_BY_HUMAN: 'A person', CONTESTED: 'Disputed', FLAGGED_AMBIGUOUS: 'Nobody yet, and it is not clear', FLAGGED_CONFLICT: 'Nobody yet, and it contradicts another', REJECTED: 'Rejected' } as Record<string, string>)[node.validation_status] || node.validation_status}
            </span>
          </div>

          {node.validation_status !== 'VALIDATED_BY_HUMAN' && (
            <button
              onClick={() => onPromoteValidation(node.id)}
              className="w-full mt-2 py-2 px-3 rounded-sm bg-ok-wash border border-ok text-ok hover:bg-ok-wash flex items-center justify-center gap-1.5 font-semibold text-sm "
            >
              <Check className="w-3.5 h-3.5" />
              <span>Mark as checked by a person</span>
            </button>
          )}
        </div>

        {/* Acceptance Criteria */}
        {node.acceptance_criteria && node.acceptance_criteria.length > 0 && (
          <div className="space-y-2">
            <span className="text-[13px] text-ink-3 font-semibold ">
              How you will know it works
            </span>
            <div className="space-y-1.5">
              {node.acceptance_criteria.map((ac, idx) => (
                <div key={idx} className="p-2.5 rounded-sm bg-well border border-rule text-sm text-ink-2">
                  {ac}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Connected Outbound & Inbound links */}
        <div className={`space-y-2 ${outgoing.length ? '' : 'hidden'}`}>
          <span className="text-[13px] text-ink-3 font-semibold ">
            Linked to
          </span>
          {outgoing.map((e, idx) => {
            const target = nodeMap.get(e.target_id);
            return (
              <button
                key={idx}
                onClick={() => onSelectConnectedNode(e.target_id)}
                className="w-full p-2.5 rounded-sm bg-well border border-rule hover:border-ink flex items-center justify-between text-left group"
              >
                <div>
                  <span className=" text-ink text-[13px] font-bold">{linkWords(e.relation)}</span>
                  <div className="text-ink text-sm font-semibold truncate max-w-[220px]">
                    {target?.title || e.target_id}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-ink-3 group-hover:text-ink" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
