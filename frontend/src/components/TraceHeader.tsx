import React from 'react';
import { TraceMark } from './TraceMark';
import { Users, Network, House, Zap, ClipboardCheck, RotateCcw } from 'lucide-react';

export type SpatialMode = 'LANDING' | 'MEETING' | 'CANVAS' | 'BLAST_RADIUS' | 'CERTIFICATION';

interface TraceHeaderProps {
  activeMode: SpatialMode;
  onSelectMode: (mode: SpatialMode) => void;
  isReady: boolean;
  /** Open problems that block launch. */
  left: number;
  /** The made-up plan, before the visitor has changed anything. Its problems are not theirs. */
  untouched: boolean;
  hasSimulatedFailures: boolean;
  onResetFailures: () => void;
}

export const NAV_ITEMS: Array<{ id: SpatialMode; label: string; icon: React.ElementType }> = [
  { id: 'LANDING', label: 'Home', icon: House },
  { id: 'MEETING', label: 'Notes', icon: Users },
  { id: 'CANVAS', label: 'Map', icon: Network },
  { id: 'BLAST_RADIUS', label: 'Impact', icon: Zap },
  { id: 'CERTIFICATION', label: 'Launch', icon: ClipboardCheck },
];

export const TraceHeader: React.FC<TraceHeaderProps> = ({ activeMode, onSelectMode, isReady, left, untouched, hasSimulatedFailures, onResetFailures }) => (
  <header className="fixed top-0 inset-x-0 z-50 h-14 bg-desk border-b border-rule px-4 sm:px-6 lg:px-8 flex items-center gap-4 sm:gap-8">
    <button onClick={() => onSelectMode('LANDING')} aria-label="TRACE, go to the home page" title={isReady ? 'Gap closed: this plan is ready' : 'Gap open: this plan still has problems'} className="shrink-0 inline-flex items-center gap-2 font-bold text-lg tracking-[-0.01em] cursor-pointer">
      <TraceMark closed={isReady} className="h-6 w-auto overflow-visible" />TRACE
    </button>

    {/* A tab bar at the bottom on phones. */}
    <nav aria-label="Main" className="fixed bottom-0 inset-x-0 h-15 grid grid-cols-5 bg-sheet border-t border-rule sm:static sm:h-full sm:flex sm:gap-1 sm:border-0 sm:bg-transparent">
      {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
        const on = activeMode === id;
        return (
          <React.Fragment key={id}>
          {id === 'CANVAS' && <span className="hidden lg:inline self-center ml-3 pl-4 border-l border-rule-strong text-sm text-ink-3">Your plan</span>}
          <button onClick={() => onSelectMode(id)} aria-current={on ? 'page' : undefined}
            className={`h-full sm:px-3 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-sm sm:text-base border-t-2 sm:border-t-0 sm:border-b-2 cursor-pointer ${on ? 'border-ink text-ink font-semibold' : 'border-transparent text-ink-3 hover:text-ink'}`}>
            <Icon className="w-5 h-5 sm:hidden" />
            <span>{label}</span>
            {id === 'BLAST_RADIUS' && hasSimulatedFailures && <span className="w-1.5 h-1.5 rounded-full bg-red" />}
          </button>
          </React.Fragment>
        );
      })}
    </nav>

    <div className="flex items-center gap-3 ml-auto text-base">
      {hasSimulatedFailures && (
        <button onClick={onResetFailures} title="Repair everything you broke" className="inline-flex items-center gap-1.5 text-red hover:underline underline-offset-4 cursor-pointer"><RotateCcw className="w-4 h-4" /><span className="hidden sm:inline">Repair everything</span></button>
      )}
      {/* The score is about the plan, so it stays away from letters and meetings. */}
      {activeMode !== 'MEETING' && !(untouched && activeMode === 'LANDING') && <button onClick={() => onSelectMode('CERTIFICATION')} title="Open the score breakdown" className={`font-semibold cursor-pointer hover:underline underline-offset-4 ${isReady ? 'text-ok' : untouched ? 'text-ink-2' : 'text-red'}`}>
        {isReady ? 'Ready to launch' : left ? <>{untouched && 'Sample: '}{left} to fix<span className="hidden sm:inline"> before launch</span></> : 'Blocked'}
      </button>}
    </div>
  </header>
);
