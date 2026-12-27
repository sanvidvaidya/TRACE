import React, { useMemo, useState } from 'react';
import { UploadCloud, X, RotateCcw, FileText, AlertTriangle } from 'lucide-react';
import { detectKind, importSource, ImportResult, SourceKind } from '../lib/parsers';
import { SAMPLES } from '../lib/samples';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onImport: (result: ImportResult, mode: 'merge' | 'replace') => void;
  onResetPhoenix: () => void;
}

const KIND_LABEL: Record<SourceKind, string> = {
  requirements: 'Plain-English requirements',
  openapi: 'OpenAPI / Swagger',
  compose: 'Docker Compose',
  kubernetes: 'Kubernetes YAML',
  terraform: 'Terraform (HCL or JSON)',
  trace: 'Saved TRACE project',
};

const TYPE_LABEL: Record<string, string> = {
  REQUIREMENT: 'requirements', SYSTEM_COMPONENT: 'components', DATA_SOURCE: 'data sources', PROBLEM: 'problems',
};

export const IngestModal: React.FC<Props> = ({ isOpen, onClose, onImport, onResetPhoenix }) => {
  const [text, setText] = useState('');
  const [override, setOverride] = useState<SourceKind | 'auto'>('auto');
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');

  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    try {
      const kind = override === 'auto' ? detectKind(text) : override;
      return { result: importSource(text, kind), error: null as string | null };
    } catch (e: any) {
      return { result: null, error: e?.message || 'Could not read this file.' };
    }
  }, [text, override]);

  if (!isOpen) return null;

  const counts: Record<string, number> = {};
  parsed?.result?.nodes.forEach((n) => { counts[n.node_type] = (counts[n.node_type] || 0) + 1; });
  const canApply = !!parsed?.result && parsed.result.nodes.length > 0;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const limit = file.name.endsWith('.json') ? 5 : 0.5; // Saved projects carry their change log.
    if (file.size > limit * 1024 * 1024) { alert(`Please use a file under ${limit * 1024} KB.`); return; }
    const reader = new FileReader();
    reader.onload = (ev) => setText(String(ev.target?.result || ''));
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 overflow-y-auto" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Import a file" className="w-full max-w-3xl bg-[#070b16] border border-slate-700 rounded-[4px] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Import your own project</h2>
            <p className="text-xs text-slate-400 mt-0.5">Paste a requirements doc or an infrastructure file. It is read in your browser, not uploaded.</p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <div className="text-[11px] font-mono uppercase text-slate-500 mb-1.5">Try a sample</div>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLES.map((s) => (
                <button key={s.id} onClick={() => { setText(s.text); setOverride('auto'); }} title={s.hint}
                  className="px-2.5 py-1 rounded-[3px] bg-slate-900 border border-slate-700 hover:border-sky-400/60 text-xs text-slate-200 cursor-pointer">
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Paste here. For requirements, write one per line, or use a bullet list.\nAdd "Given ..., when ..., then ..." lines under a requirement for acceptance criteria, and "Owner: Team" for an owner.'}
            className="w-full h-56 p-3 rounded-[3px] bg-slate-950 border border-slate-800 focus:border-sky-500 outline-none font-mono text-xs text-slate-200 resize-y"
            spellCheck={false}
          />

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] bg-slate-900 border border-slate-700 text-slate-300 cursor-pointer hover:border-slate-500">
              <FileText className="w-3.5 h-3.5" />Choose file
              <input type="file" accept=".txt,.md,.yaml,.yml,.json,.tf" className="hidden" onChange={handleFile} />
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-400">
              Read as
              <select value={override} onChange={(e) => setOverride(e.target.value as any)} className="bg-slate-900 border border-slate-700 rounded-[3px] px-1.5 py-1 text-slate-200">
                <option value="auto">Detect automatically</option>
                {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <div className="inline-flex border border-slate-700 rounded-[3px] overflow-hidden">
              {(['replace', 'merge'] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={`px-2.5 py-1 cursor-pointer ${mode === m ? 'bg-slate-700 text-white' : 'text-slate-400'}`}>
                  {m === 'replace' ? 'Start a new project' : 'Add to current project'}
                </button>
              ))}
            </div>
          </div>

          {parsed && (
            <div className={`p-3 rounded-[3px] border text-xs ${parsed.error || !canApply ? 'bg-amber-950/20 border-amber-500/40' : 'bg-slate-900 border-slate-700'}`}>
              {parsed.error ? (
                <div className="flex items-start gap-2 text-amber-200"><AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />Could not read this as {override === 'auto' ? 'any supported format' : KIND_LABEL[override]}: {parsed.error}</div>
              ) : parsed.result && (
                <div className="space-y-1.5">
                  <div className="text-slate-300">
                    Read as <strong className="text-white">{KIND_LABEL[parsed.result.kind]}</strong>. Found{' '}
                    {Object.entries(counts).map(([t, c], i, arr) => (
                      <span key={t}><strong className="text-white">{c}</strong> {TYPE_LABEL[t] || t.toLowerCase()}{i < arr.length - 1 ? ', ' : ''}</span>
                    ))}
                    {parsed.result.nodes.length === 0 && 'nothing'} and <strong className="text-white">{parsed.result.edges.length}</strong> links.
                  </div>
                  {parsed.result.nodes.slice(0, 6).map((n) => (
                    <div key={n.id} className="font-mono text-[11px] text-slate-400 truncate">{n.id} · {n.title}</div>
                  ))}
                  {parsed.result.nodes.length > 6 && <div className="text-[11px] text-slate-500">and {parsed.result.nodes.length - 6} more</div>}
                  {parsed.result.warnings.map((w, i) => <div key={i} className="text-amber-200">{w}</div>)}
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            Supported: plain-English requirements, OpenAPI 3 / Swagger, Docker Compose, Kubernetes YAML, Terraform, and TRACE projects you downloaded.
            When you add infrastructure to requirements, TRACE links them where a requirement names a component, and marks those links as inferred.
          </p>
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between gap-2">
          <button onClick={onResetPhoenix} className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"><RotateCcw className="w-3.5 h-3.5" />Back to the Phoenix sample</button>
          <button disabled={!canApply} onClick={() => parsed?.result && onImport(parsed.result, mode)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[3px] bg-sky-500 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs font-bold cursor-pointer">
            <UploadCloud className="w-3.5 h-3.5" />Build the graph
          </button>
        </div>
      </div>
    </div>
  );
};
