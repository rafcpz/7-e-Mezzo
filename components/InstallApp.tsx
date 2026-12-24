import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Check, Download, Share, SquarePlus, X } from 'lucide-react';
import { installer } from '../install/install';

const noSubscription = () => () => {};
const step = 'flex items-start gap-3 rounded-xl bg-black/25 px-4 py-3';

/** iPhones and iPads: no page may ask, so here is where to tap. */
const Steps: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Installa l'app"
        className="w-full max-w-[440px] max-h-[calc(100dvh-24px)] sm:max-h-[80vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-felt-deep text-left text-felt-text shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0">
          <h3 className="font-display text-xl text-white">Installa l'app</h3>
          <button autoFocus onClick={onClose} aria-label="Chiudi" className="min-w-[44px] min-h-[44px] grid place-items-center text-felt-soft"><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
          <ol className="flex flex-col gap-2">
            <li className={step}>
              <Share size={22} aria-hidden="true" className="shrink-0 text-gold" />
              <span>Tocca <strong className="text-white">Condividi</strong> nel browser. Se non lo vedi, è nel menu <strong className="text-white">•••</strong></span>
            </li>
            <li className={step}>
              <SquarePlus size={22} aria-hidden="true" className="shrink-0 text-gold" />
              <span>Scorri e scegli <strong className="text-white">Aggiungi alla schermata Home</strong></span>
            </li>
            <li className={step}>
              <Check size={22} aria-hidden="true" className="shrink-0 text-gold" />
              <span>Tocca <strong className="text-white">Aggiungi</strong></span>
            </li>
          </ol>
          <p className="mt-4 text-sm text-felt-soft">
            Poi inizia la partita dall'app: quelle iniziate qui nel browser restano nel browser.
          </p>
        </div>
      </div>
    </div>
  );
};

/** «Installa l'app», only where it can be done. */
export const InstallApp: React.FC = () => {
  const way = useSyncExternalStore(installer?.subscribe ?? noSubscription, () => installer?.way() ?? null);
  const [open, setOpen] = useState(false);
  if (way === null) return null;
  return (
    <div className="mt-3 text-center">
      <button
        type="button"
        aria-haspopup={way === 'steps' ? 'dialog' : undefined}
        className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl font-medium text-felt-text"
        onClick={() => { if (way === 'steps') setOpen(true); else void installer?.prompt(); }}
      >
        <Download size={18} aria-hidden="true" />
        Installa l'app
      </button>
      {open && <Steps onClose={() => setOpen(false)} />}
    </div>
  );
};
