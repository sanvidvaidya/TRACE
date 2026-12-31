import React, { useEffect, useRef, useState } from 'react';
import { ReadinessResult, TraceNode } from '../types/trace';
import { drawPlan, pictureContent, toPng } from '../lib/picture';
import { fileName } from '../lib/project';
import { toast } from 'sonner';

const BUTTON = 'px-3.5 py-2 rounded-sm border text-[15px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

/** A preview of the plan as one picture, with ways to take it away. */
export const PlanPicture: React.FC<{ nodes: TraceNode[]; readiness: ReadinessResult; title: string; onClose: () => void }> = ({ nodes, readiness, title, onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picture, setPicture] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    let url = '';
    let gone = false;
    drawPlan(pictureContent(nodes, readiness, title)).then(toPng).then((blob) => {
      if (gone) return;
      url = URL.createObjectURL(blob);
      setPicture({ url, file: new File([blob], fileName(title, 'png'), { type: 'image/png' }) });
    }).catch(() => setFailed(true));
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, []);

  const copy = () => {
    if (!picture) return;
    Promise.resolve().then(() => navigator.clipboard.write([new ClipboardItem({ 'image/png': picture.file })]))
      .then(() => toast.success('Picture copied'), () => toast.error('Your browser blocked copying. Download it instead.'));
  };
  const canShare = !!picture && !!navigator.canShare?.({ files: [picture.file] });

  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }} aria-labelledby="picture-title"
      className="m-auto w-[min(760px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] bg-sheet text-ink border border-rule backdrop:bg-ink/40">
      <div className="p-5 sm:p-6 space-y-4">
        <div>
          <h2 id="picture-title" className="text-xl font-bold">Your plan, on one page</h2>
          <p className="text-[15px] text-ink-2 mt-1">Made in your browser, not uploaded. It shows the words of your plan, so check who you send it to.</p>
        </div>
        {failed ? <p role="alert" className="text-red">Your browser could not make the picture.</p>
          : picture ? <img src={picture.url} alt={`${title}, marked up with its score and notes`} className="block mx-auto max-w-full max-h-[56dvh] border border-rule" />
          : <p className="text-ink-3 py-20 text-center">Drawing…</p>}
        <div className="flex flex-wrap gap-2">
          <a href={picture?.url} download={picture?.file.name} aria-disabled={!picture} className={`${BUTTON} bg-ink border-ink text-sheet font-semibold ${picture ? '' : 'opacity-40 pointer-events-none'}`}>Download</a>
          <button onClick={copy} disabled={!picture} className={`${BUTTON} border-rule hover:border-ink`}>Copy</button>
          {canShare && <button onClick={() => navigator.share({ files: [picture!.file] }).catch(() => {})} className={`${BUTTON} border-rule hover:border-ink`}>Share</button>}
          <button onClick={() => dialog.current?.close()} className={`${BUTTON} border-rule hover:border-ink ml-auto`}>Close</button>
        </div>
      </div>
    </dialog>
  );
};
