import React from 'react';
import { ReadinessResult } from '../types/trace';
import { Network, LayoutGrid, Wand2, Zap, ClipboardCheck, UploadCloud, RotateCcw, Activity } from 'lucide-react';

export type SpatialMode = 'LANDING' | 'CANVAS' | 'AMBIGUITY' | 'BLAST_RADIUS' | 'CERTIFICATION';

interface TraceHeaderProps {
  activeMode: SpatialMode;
  onSelectMode: (mode: SpatialMode) => void;
  readiness: ReadinessResult;
  nodeCount: number;
  edgeCount: number;
  onOpenIngest: () => void;
  hasSimulatedFailures: boolean;
  onResetFailures: () => void;
}

export const NAV_ITEMS: Array<{ id: SpatialMode; label: string; icon: React.ElementType }> = [
  { id: 'LANDING', label: 'Overview', icon: LayoutGrid },
  { id: 'CANVAS', label: 'Map', icon: Network },
  { id: 'AMBIGUITY', label: 'Clarify', icon: Wand2 },
  { id: 'BLAST_RADIUS', label: 'Impact', icon: Zap },
  { id: 'CERTIFICATION', label: 'Launch', icon: ClipboardCheck },
];

export const TraceHeader: React.FC<TraceHeaderProps> = ({
  activeMode,
  onSelectMode,
  readiness,
  nodeCount,
  edgeCount,
  onOpenIngest,
  hasSimulatedFailures,
  onResetFailures,
}) => {
  const ready = readiness.is_ready;
  return (
    <header className="fixed top-0 inset-x-0 z-50 h-14 bg-[#070b16] border-b border-slate-800 px-3 sm:px-5 flex items-center gap-3 text-slate-100 select-none">
      <button onClick={() => onSelectMode('LANDING')} className="flex items-center gap-2 shrink-0 cursor-pointer" title="Overview">
        <div className="w-7 h-7 rounded-[3px] bg-sky-500/10 border border-sky-400/40 flex items-center justify-center text-sky-400">
          <Activity className="w-4 h-4" />
        </div>
        <span className="font-mono font-bold text-sm tracking-wide text-white">TRACE</span>
      </button>

      <button
        onClick={() => onSelectMode('CERTIFICATION')}
        className={`flex sm:hidden md:flex items-center gap-2 px-2.5 py-1 rounded-[3px] border text-xs font-mono shrink-0 cursor-pointer ${
          ready ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/40' : 'bg-rose-950/30 text-rose-300 border-rose-500/40'
        }`}
        title="Open the score breakdown"
      >
        <span className={`w-2 h-2 rounded-full ${ready ? 'bg-emerald-400' : 'bg-rose-400'}`} />
        <span>{ready ? 'Ready' : 'Blocked'}</span>
        <span className="text-slate-500">·</span>
        <span className="text-slate-200">{readiness.total_score.toFixed(1)}/100</span>
      </button>
      <span className="hidden xl:inline text-xs font-mono text-slate-500 shrink-0">
        {nodeCount} items · {edgeCount} links
      </span>

      {/* A tab bar at the bottom on phones, where five labels do not fit beside the logo. */}
      <nav aria-label="Main" className="fixed bottom-0 inset-x-0 h-14 grid grid-cols-5 bg-[#070b16] border-t border-slate-800 sm:static sm:flex-1 sm:min-w-0 sm:flex sm:items-center sm:justify-center sm:border-0 sm:bg-transparent">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeMode === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectMode(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`h-full sm:px-2.5 md:px-3.5 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-medium border-t-2 sm:border-t-0 sm:border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                isActive ? 'border-sky-400 text-sky-300 bg-sky-950/20 font-semibold' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span>{item.label}</span>
              {item.id === 'BLAST_RADIUS' && hasSimulatedFailures && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
        {hasSimulatedFailures && (
          <button
            onClick={onResetFailures}
            className="flex items-center gap-1 px-2 py-1.5 rounded-[3px] bg-rose-950/40 border border-rose-500/50 text-rose-300 hover:bg-rose-900/50 text-xs cursor-pointer"
            title="Clear simulated outages"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Clear outage</span>
          </button>
        )}
        <button
          onClick={onOpenIngest}
          aria-label="Import"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[3px] bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
        >
          <UploadCloud className="w-3.5 h-3.5 stroke-[2.5]" />
          <span className="hidden sm:inline">Import</span>
        </button>
      </div>
    </header>
  );
};
