import { looksLikeMeeting } from '../lib/meeting';
import React, { useMemo, useState } from 'react';
import { UploadCloud, X, RotateCcw, FileText, AlertTriangle } from 'lucide-react';
import { detectKind, importSource, ImportResult, SourceKind } from '../lib/parsers';
import { SAMPLES } from '../lib/samples';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onImport: (result: ImportResult, mode: 'merge' | 'replace') => void;
  onMeeting: (text: string) => void;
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

export const IngestModal: React.FC<Props> = ({ isOpen, onClose, onImport, onMeeting, onResetPhoenix }) => {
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
    <div className="fixed inset-0 z-[60] bg-ink/40 flex items-start sm:items-center justify-center p-3 overflow-y-auto" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Import a file" className="w-full max-w-3xl bg-sheet border border-rule rounded-sm shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-rule flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">Import your own project</h2>
            <p className="text-sm text-ink-3 mt-0.5">Paste a requirements doc or an infrastructure file. It is read in your browser, not uploaded.</p>
          </div>
          <button onClick={onClose} className="p-1 text-ink-3 hover:text-ink cursor-pointer" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <div className="text-[13px] text-ink-3 mb-1.5">Try a sample</div>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLES.map((s) => (
                <button key={s.id} onClick={() => { setText(s.text); setOverride('auto'); }} title={s.hint}
                  className="px-2.5 py-1 rounded-sm bg-sheet border border-rule hover:border-ink text-sm text-ink cursor-pointer">
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Paste here. For requirements, write one per line, or use a bullet list.\nAdd "Given ..., when ..., then ..." lines under a requirement for acceptance criteria, and "Owner: Team" for an owner.'}
            className="w-full h-56 p-3 rounded-sm bg-sheet border border-rule focus:border-ink outline-none text-sm text-ink resize-y"
            spellCheck={false}
          />

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-sheet border border-rule text-ink-2 cursor-pointer hover:border-ink-3">
              <FileText className="w-3.5 h-3.5" />Choose file
              <input type="file" accept=".txt,.md,.yaml,.yml,.json,.tf,.vtt,.srt" className="hidden" onChange={handleFile} />
            </label>
            <label className="inline-flex items-center gap-1.5 text-ink-3">
              Read as
              <select value={override} onChange={(e) => setOverride(e.target.value as any)} className="bg-sheet border border-rule rounded-sm px-1.5 py-1 text-ink">
                <option value="auto">Detect automatically</option>
                {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <div className="inline-flex border border-rule rounded-sm overflow-hidden">
              {(['replace', 'merge'] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={`px-2.5 py-1 cursor-pointer ${mode === m ? 'bg-ink text-sheet' : 'text-ink-3'}`}>
                  {m === 'replace' ? 'Start a new project' : 'Add to current project'}
                </button>
              ))}
            </div>
          </div>

          {override === 'auto' && looksLikeMeeting(text) ? (
            <div className="p-3 rounded-sm border border-rule bg-sheet text-sm flex flex-wrap items-center justify-between gap-3">
              <span className="text-ink-2">This looks like a meeting, not a plan. TRACE can show who heard what.</span>
              <button onClick={() => { onMeeting(text); setText(''); }} className="px-3 py-1.5 rounded-sm bg-ink text-sheet font-semibold cursor-pointer">Open as a meeting</button>
            </div>
          ) : parsed && (
            <div className={`p-3 rounded-sm border text-sm ${parsed.error || !canApply ? 'bg-marker/30 border-warn' : 'bg-sheet border-rule'}`}>
              {parsed.error ? (
                <div className="flex items-start gap-2 text-warn"><AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />Could not read this as {override === 'auto' ? 'any supported format' : KIND_LABEL[override]}: {parsed.error}</div>
              ) : parsed.result && (
                <div className="space-y-1.5">
                  <div className="text-ink-2">
                    Read as <strong className="text-ink">{KIND_LABEL[parsed.result.kind]}</strong>. Found{' '}
                    {Object.entries(counts).map(([t, c], i, arr) => (
                      <span key={t}><strong className="text-ink">{c}</strong> {TYPE_LABEL[t] || t.toLowerCase()}{i < arr.length - 1 ? ', ' : ''}</span>
                    ))}
                    {parsed.result.nodes.length === 0 && 'nothing'} and <strong className="text-ink">{parsed.result.edges.length}</strong> links.
                  </div>
                  {parsed.result.nodes.slice(0, 6).map((n) => (
                    <div key={n.id} className=" text-[13px] text-ink-3 truncate">{n.id} {n.title}</div>
                  ))}
                  {parsed.result.nodes.length > 6 && <div className="text-[13px] text-ink-3">and {parsed.result.nodes.length - 6} more</div>}
                  {parsed.result.warnings.map((w, i) => <div key={i} className="text-warn">{w}</div>)}
                </div>
              )}
            </div>
          )}

          <p className="text-[13px] text-ink-3">
            Supported: plain-English requirements, OpenAPI 3 / Swagger, Docker Compose, Kubernetes YAML, Terraform, and TRACE projects you downloaded.
            When you add infrastructure to requirements, TRACE links them where a requirement names a component, and marks those links as inferred.
          </p>
        </div>

        <div className="px-5 py-3 border-t border-rule flex items-center justify-between gap-2">
          <button onClick={onResetPhoenix} className="inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink cursor-pointer"><RotateCcw className="w-3.5 h-3.5" />Back to the Phoenix sample</button>
          <button disabled={!canApply} onClick={() => parsed?.result && onImport(parsed.result, mode)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-ink hover:bg-ink-2 disabled:opacity-40 disabled:cursor-not-allowed text-sheet text-sm font-bold cursor-pointer">
            <UploadCloud className="w-3.5 h-3.5" />Build the graph
          </button>
        </div>
      </div>
    </div>
  );
};
