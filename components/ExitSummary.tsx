import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';
import { Evening, type EveningProps } from './Evening';
import { Sheet } from './Sheet';

interface Props extends EveningProps {
  onCancel: () => void;
  onExit: () => void;
}

/** «Classifica», while the game goes on. */
export const Standings: React.FC<Omit<Props, 'onCancel' | 'onExit'> & { onClose: () => void }> = ({ onClose, ...evening }) => (
  <Sheet title="Classifica" closeLabel="Chiudi la classifica" onClose={onClose}>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-5">
      <Evening {...evening} />
    </div>
  </Sheet>
);

/** Before closing the evening: because someone asked to, or, with `over`, because the game has come to its end. */
export const ExitSummary: React.FC<Props> = ({ onCancel, onExit, ...evening }) => {
  const title = evening.over ? 'Partita finita' : 'Riepilogo della serata';
  return (
    <Sheet title={title} bare centered onClose={onCancel}>
      <div className="p-5 sm:p-6 flex flex-col min-h-0 flex-1">
        <h3 className="font-display text-xl text-white mb-3 text-center shrink-0">{title}</h3>
        {/* One scroll area for standings, pot, statistics and copy, so the dialog always fits the screen */}
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] mb-3 space-y-3">
          <Evening {...evening} />
          <p className="flex items-start gap-2 text-felt-muted text-sm">
            <AlertTriangle size={16} className="text-loss shrink-0 mt-0.5" />
            <span>Se chiudi la serata, il piatto e lo storico verranno cancellati.</span>
          </p>
        </div>
      </div>
      <div className="flex gap-2 p-2 bg-black/20 shrink-0">
        <Button size="sm" className="flex-1" data-autofocus onClick={onCancel}>Continua a giocare</Button>
        <Button variant="danger" size="sm" className="flex-1" onClick={onExit}>Chiudi la serata</Button>
      </div>
    </Sheet>
  );
};
