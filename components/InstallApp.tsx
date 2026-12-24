import React, { useState, useSyncExternalStore } from 'react';
import { Check, Download, Share, SquarePlus } from 'lucide-react';
import { installer } from '../install/install';
import { Button } from './Button';
import { Sheet } from './Sheet';

const noSubscription = () => () => {};
const step = 'flex items-start gap-3 rounded-xl bg-black/25 px-4 py-3';

/** iPhones and iPads: no page may ask, so here is where to tap. */
const Steps: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Sheet title="Installa l'app" onClose={onClose}>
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
  </Sheet>
);

/** «Installa l'app», only where it can be done. */
export const InstallApp: React.FC = () => {
  const way = useSyncExternalStore(installer?.subscribe ?? noSubscription, () => installer?.way() ?? null);
  const [open, setOpen] = useState(false);
  if (way === null) return null;
  return (
    <div className="mt-3 text-center">
      <Button
        variant="quiet"
        className="gap-2"
        aria-haspopup={way === 'steps' ? 'dialog' : undefined}
        onClick={() => { if (way === 'steps') setOpen(true); else void installer?.prompt(); }}
      >
        <Download size={18} aria-hidden="true" />
        Installa l'app
      </Button>
      {open && <Steps onClose={() => setOpen(false)} />}
    </div>
  );
};
