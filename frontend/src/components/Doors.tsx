import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Use } from '../lib/intake';
import { DropBox } from './DropBox';

export type Door = 'plan' | 'week' | 'heard' | 'plain' | 'follow' | 'write';

const DOORS: { door: Door; title: string; text: string; action: string; example: React.ReactNode }[] = [
  { door: 'plan', title: 'A plan', text: 'See which words two teams would read differently, before anyone builds.', action: 'Check a plan',
    example: <>Alert customers <del className="cut">in real-time</del> <ins className="added">within 24 hours</ins></> },
  { door: 'heard', title: 'A meeting or chat', text: 'See who left with a different idea of what was agreed.', action: 'Check a meeting',
    example: <>Ana heard <span className="mark">Monday</span>. Ben heard <span className="mark">Friday</span>.</> },
  { door: 'plain', title: 'A letter that is hard to read', text: 'Take a photo. Get it in plain words, in your language.', action: 'Explain a letter',
    example: <><del className="cut">Kindly refrain from eating</del> <ins className="added">Do not eat</ins></> },
  { door: 'follow', title: 'A message people passed on', text: 'See at which step a number, a day or a "not" changed.', action: 'Follow a message',
    example: <>Twice a day <ins className="added">became</ins> <span className="mark">daily</span></> },
  { door: 'write', title: 'A message to send', text: 'Catch what people could misread, then send it in their language.', action: 'Check a message',
    example: <><span className="mark">Next Friday</span>: the 8th or the 15th?</> },
];

/** What TRACE is for, in one screen: five things to bring, each with one line of what comes back. */
export const Doors: React.FC<{ onOpen: (door: Door) => void; onUse: (use: Use, text: string) => string | null }> = ({ onOpen, onUse }) => (
  <section aria-labelledby="purpose" className="pt-9 sm:pt-14">
    <h1 id="purpose" className="text-[36px] sm:text-6xl font-bold leading-[1.04] max-w-[17ch]">Find out what people really understood</h1>
    <p className="text-[17px] sm:text-xl leading-relaxed text-ink-2 mt-4 max-w-[56ch]">The same words can mean different things to different people. TRACE shows you where, and helps you fix it.</p>
    <DropBox onUse={onUse} />
    <h2 className="text-xl sm:text-2xl font-bold mt-10 sm:mt-14">Or start with what you have, and see an example</h2>
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mt-4">
      {DOORS.map((d) => (
        <button key={d.door} onClick={() => onOpen(d.door)} className="group text-left bg-sheet border border-rule hover:border-ink p-5 sm:p-6 flex flex-col cursor-pointer">
          <span className="text-xl sm:text-2xl font-bold leading-tight">{d.title}</span>
          <span className="text-[15px] sm:text-base leading-relaxed text-ink-2 mt-1.5">{d.text}</span>
          <span className="font-copy text-lg sm:text-xl leading-snug mt-4 md:mt-6 mb-5">{d.example}</span>
          <span className="mt-auto inline-flex items-center gap-1.5 font-semibold underline underline-offset-4 decoration-line group-hover:decoration-ink">{d.action}<ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" /></span>
        </button>
      ))}
    </div>
  </section>
);
