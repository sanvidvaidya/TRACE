import React, { useState } from 'react';
import { TraceNode } from '../types/trace';
import { auditRequirement, shortTitle } from '../lib/readinessEngine';
import { Check, Trash2 } from 'lucide-react';

interface Props {
  req: TraceNode;
  /** Wording to start from, e.g. an AI suggestion. Defaults to the current text. */
  draft?: string;
  onSave: (next: TraceNode) => void;
  onCancel: () => void;
  onDelete?: () => void;
}

const FIELD = 'w-full p-2.5 rounded-[3px] bg-slate-950 border border-slate-700 focus:border-sky-500 outline-none text-sm text-slate-100';

/** Free-text editing of one requirement, with the same checks running as you type. */
export const RequirementEditor: React.FC<Props> = ({ req, draft, onSave, onCancel, onDelete }) => {
  const [description, setDescription] = useState(draft ?? req.description);
  const [owner, setOwner] = useState(req.owner || '');
  const [criteria, setCriteria] = useState((req.acceptance_criteria || []).join('\n'));

  const text = description.trim();
  const autoTitle = !!req.metadata?.auto_title;
  const next: TraceNode = {
    ...req,
    description: text,
    title: autoTitle ? shortTitle(text) : req.title,
    owner: owner.trim() || null,
    acceptance_criteria: criteria.split('\n').map((l) => l.trim()).filter(Boolean),
    validation_status: 'VALIDATED_BY_HUMAN',
  };
  const audit = auditRequirement(next);
  next.is_ambiguous = audit.isAmbiguous;

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (text) onSave(next); }}>
      <label className="block space-y-1">
        <span className="text-xs text-slate-400">Requirement</span>
        <textarea autoFocus rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={`${FIELD} resize-y`} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-slate-400">How you will know it works, one per line</span>
        <textarea rows={3} value={criteria} onChange={(e) => setCriteria(e.target.value)} className={`${FIELD} resize-y`}
          placeholder="Given a valid card, when the customer pays, then a receipt is shown within 3 seconds." />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-slate-400">Owner</span>
        <input value={owner} onChange={(e) => setOwner(e.target.value)} className={FIELD} placeholder="Team or person" />
      </label>
      <p aria-live="polite" className={`text-xs ${audit.isAmbiguous ? 'text-amber-300' : 'text-emerald-300'}`}>
        {!text ? 'Write the requirement first.' : audit.isAmbiguous ? `Still open: ${audit.notes.join('; ')}.` : 'Passes every check.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={!text} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[3px] bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer"><Check className="w-3.5 h-3.5" />Save</button>
        <button type="button" onClick={onCancel} className="px-3 py-2 rounded-[3px] border border-slate-700 text-slate-300 hover:border-slate-500 text-xs cursor-pointer">Cancel</button>
        {onDelete && (
          <button type="button" onClick={onDelete} className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 text-slate-400 hover:text-rose-300 text-xs cursor-pointer"><Trash2 className="w-3.5 h-3.5" />Remove</button>
        )}
      </div>
    </form>
  );
};
