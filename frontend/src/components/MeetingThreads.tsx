import React, { useLayoutEffect, useRef, useState } from 'react';
import { Decision, Group, groupsFor, initials, Kind } from '../lib/meeting';

const LOOK: Record<Kind, { ink: string; face: string }> = {
  same: { ink: 'var(--color-ok)', face: 'border-ok text-ok bg-ok-wash' },
  question: { ink: 'var(--color-warn)', face: 'border-warn text-warn bg-marker/25' },
  none: { ink: 'var(--color-ink-3)', face: 'border-ink-3 border-dashed text-ink-3 bg-sheet' },
  different: { ink: 'var(--color-red)', face: 'border-red text-red bg-red-wash' },
};
/** In the plan now, but this person has not shown they know. */
const TOLD = { ink: 'var(--color-ink)', face: 'border-ink text-ink bg-sheet' };
/** Said in words too, so nobody has to tell the colours apart. */
export const KIND_SAYS: Record<Kind, string> = { same: 'understood', question: 'asked a question', none: 'never answered', different: 'heard something different' };
export const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

interface Props {
  decision: Decision;
  everyone: string[];
  roles: Map<string, string>;
  /** Once the wording is in the plan, every thread runs to the same line, but only those who understood are green. */
  settled: boolean;
  selected: string;
  onSelect: (name: string) => void;
}

/** One thread from the decision to each person. Threads that end below the dashed line went somewhere else. */
export const MeetingThreads: React.FC<Props> = ({ decision, everyone, roles, settled, selected, onSelect }) => {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [ends, setEnds] = useState<Array<{ name: string; kind: Kind; ink: string; x: number; y: number; r: number }>>([]);
  const groups = groupsFor(decision, everyone);
  const total = groups.reduce((n, g) => n + g.names.length, 0);
  const tall = size.w > 0 && size.w < groups.length * 124;
  const small = tall || total > 7;

  useLayoutEffect(() => {
    const measure = () => {
      const s = stage.current?.getBoundingClientRect();
      if (!s?.width) return; // Another page is open.
      setSize((old) => (old.w === s.width && old.h === s.height ? old : { w: s.width, h: s.height }));
      const next = [...stage.current!.querySelectorAll<HTMLElement>('[data-person]')].map((el) => {
        const b = el.getBoundingClientRect();
        return { name: el.dataset.person!, kind: el.dataset.kind as Kind, ink: el.dataset.ink!, x: b.left - s.left + b.width / 2, y: b.top - s.top + b.height / 2, r: b.width / 2 };
      });
      setEnds((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    document.fonts?.ready.then(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(stage.current!);
    return () => ro.disconnect();
  }, [decision, everyone, settled, tall, small]);

  const step = Math.min(3, 36 / Math.max(1, ends.length));
  const path = (e: (typeof ends)[number], i: number) => {
    if (tall) {
      const x = 4 + (ends.length - 1 - i) * step;
      return e.kind === 'none' ? `M${x} 0V${e.y - e.r - 12}` : `M${x} 0V${e.y - 14}Q${x} ${e.y} ${x + 14} ${e.y}H${e.x}`;
    }
    const x = size.w / 2;
    if (e.kind === 'none') return `M${x} 0C${x} 28 ${e.x - 50} 16 ${e.x - 14} 36`;
    return e.kind === 'different' ? `M${x} 0C${x} 56 ${e.x - 40} 24 ${e.x + 14} 66S${e.x} 100 ${e.x} ${e.y}` : `M${x} 0C${x} 48 ${e.x} 22 ${e.x} ${e.y}`;
  };

  const group = (g: Group) => {
    const kind = settled ? 'same' : g.kind;
    const look = settled && g.kind !== 'same' ? TOLD : LOOK[g.kind];
    return (
      <li key={g.kind + g.heard} className={tall ? '' : 'min-w-0 px-1.5'} style={tall ? { paddingLeft: kind === 'different' ? 74 : 48 } : { flex: `${g.names.length} 1 116px`, paddingTop: kind === 'different' ? 112 : 62 }}>
        <div className={`flex flex-wrap gap-1.5 ${tall ? '' : 'justify-center'}`}>
          {g.names.map((name) => (
            <button key={name} data-person={name} data-kind={kind} data-ink={look.ink} onClick={() => onSelect(name)} aria-pressed={selected === name}
              aria-label={`${name}${roles.get(name) ? `, ${roles.get(name)}` : ''}: ${KIND_SAYS[g.kind]}`}
              className={`relative z-10 shrink-0 rounded-full border-[3px] font-semibold cursor-pointer ${small ? 'w-10 h-10 text-sm' : 'w-12 h-12 text-base'} ${look.face} ${selected === name ? 'ring-2 ring-ink ring-offset-2' : ''}`}>
              {initials(name)}
            </button>
          ))}
        </div>
        <div className={`mt-2 ${tall ? '' : 'text-center'}`}>
          <div className="font-copy text-[17px] leading-snug">{settled && g.kind === 'different' ? <s className="cut">{g.heard}</s> : g.heard}</div>
          <div className="text-sm" style={{ color: look.ink }}>{settled && g.kind !== 'same' ? 'In the note to send' : people(g.names.length)}</div>
          <div className="text-sm text-ink-3">{g.names.join(', ')}</div>
        </div>
      </li>
    );
  };

  return (
    <div ref={stage} className="relative mt-3">
      <svg key={`${decision.id}${settled}${tall}`} width={size.w} height={size.h} className="absolute inset-0 pointer-events-none" aria-hidden="true" fill="none" strokeLinecap="round">
        {!tall && <path d={`M0 86H${size.w}`} stroke="var(--color-line)" strokeWidth={1.5} strokeDasharray="4 5" />}
        {ends.map((e, i) => (
          <path key={e.name} className="tie" style={{ animationDuration: '0.7s', animationDelay: `${i * 0.05}s` }} pathLength={1} d={path(e, i)} stroke={e.ink} strokeWidth={tall ? 1.5 : e.kind === 'different' ? 3 : 2} />
        ))}
      </svg>
      <ul className={tall ? 'space-y-7 pt-8' : 'flex items-start'}>{groups.map(group)}</ul>
    </div>
  );
};
