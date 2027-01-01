import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Use } from '../lib/intake';
import { LANGUAGE_COUNT, LANGUAGE_LIST } from '../lib/languages';
import { DropBox } from './DropBox';

export type Door = 'plan' | 'week' | 'heard' | 'plain' | 'follow' | 'write';

const DOORS: { door: Door; title: string; text: string; action: string; example: React.ReactNode }[] = [
  { door: 'plan', title: 'A plan', text: 'See which words two teams would read differently, before anyone builds.', action: 'Check a plan',
    example: <>Alert customers <del className="cut">in real-time</del> <ins className="added">within 24 hours</ins></> },
  { door: 'heard', title: 'A meeting or chat', text: 'See who left with a different idea of what was agreed.', action: 'Check a meeting',
    example: <>Ana heard <span className="mark">Monday</span>. Ben heard <span className="mark">Friday</span>.</> },
  { door: 'plain', title: 'A hospital letter or prescription', text: 'Take a photo. Get it in plain words, in your language.', action: 'Explain a letter',
    example: <><del className="cut">Kindly refrain from eating</del> <ins className="added">Do not eat</ins></> },
  { door: 'plain', title: 'A bill, lease or contract', text: 'See what you pay, what you promise and how to get out.', action: 'Check a contract',
    example: <>Leave early: pay <span className="mark">two months' rent</span></> },
  { door: 'follow', title: 'A message people passed on', text: 'See at which step a number, a day or a "not" changed.', action: 'Follow a message',
    example: <>Twice a day <ins className="added">became</ins> <span className="mark">daily</span></> },
  { door: 'write', title: 'A message to send', text: 'Catch what people could misread, then send it in their language.', action: 'Check a message',
    example: <><span className="mark">Next Friday</span>: the 8th or the 15th?</> },
];

/** Every feature in one place, so a visitor can see what there is without opening each tool. */
const CAN: [string, string[]][] = [
  ['Letters and papers', ['Explains hospital letters line by line, beside the original', 'Spells out prescription codes such as BD', 'Sorts bills, leases and contracts into what you pay and promise', 'Saves the dates it finds to your calendar']],
  ['Meetings and chats', ['Shows who heard something different', 'Finds people who want the same day', 'Lists requests nobody answered and days that moved', 'Turns a short recording into words']],
  ['Plans', ['Marks vague words and contradictions', 'Maps what depends on what', 'Shows what stops if one part fails', 'Scores whether it is ready to launch']],
  ['Messages', ['Finds where a passed-on message changed', 'Marks what could be read two ways', 'Translates it, then translates it back to check', 'Lets people say back what they understood']],
];

/** Bring anything, or start from one of five examples, each with one line of what comes back. */
export const Doors: React.FC<{ onOpen: (door: Door) => void; onUse: (use: Use, text: string) => string | null }> = ({ onOpen, onUse }) => (
  <section aria-label="Start here">
    <DropBox onUse={onUse} />
    <h2 className="text-lg sm:text-2xl font-bold mt-10 sm:mt-14">Or start with what you have, and see an example</h2>
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mt-4">
      {DOORS.map((d) => (
        <button key={d.title} onClick={() => onOpen(d.door)} className="group text-left bg-sheet border border-rule hover:border-ink p-5 sm:p-6 flex flex-col cursor-pointer">
          <span className="text-lg sm:text-2xl font-bold leading-tight">{d.title}</span>
          <span className="text-base leading-relaxed text-ink-2 mt-1.5">{d.text}</span>
          <span className="font-copy text-lg leading-snug mt-4 md:mt-6 mb-5">{d.example}</span>
          <span className="mt-auto inline-flex items-center gap-1.5 font-semibold underline underline-offset-4 decoration-line group-hover:decoration-ink">{d.action}<ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" /></span>
        </button>
      ))}
    </div>

    <h2 className="text-2xl font-bold mt-12 sm:mt-16">Everything TRACE can do</h2>
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-7 mt-4">
      {CAN.map(([title, items]) => (
        <div key={title} className="border-t-2 border-ink pt-3">
          <h3 className="text-lg font-semibold">{title}</h3>
          <ul className="mt-2 space-y-2 text-base text-ink-2">{items.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      ))}
    </div>

    <div className="mt-12 sm:mt-16 bg-sheet border border-rule p-5 sm:p-7">
      <h2 className="text-2xl font-bold">Explained in {LANGUAGE_COUNT} languages</h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 mt-3 text-base sm:text-lg">{LANGUAGE_LIST.map(([code, l]) => <li key={code} lang={code} dir="auto" title={l.name}>{l.own}</li>)}</ul>
      <p className="text-base text-ink-2 mt-4 max-w-[65ch]">An AI writes the translations, and no native speaker has checked them yet. The checks on contracts, passed-on messages and unclear words read English only.</p>
    </div>
  </section>
);
