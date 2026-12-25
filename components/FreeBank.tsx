// «Banco senza pagare», with a real deck: the dealer dealt without showing that the last card is not the
// redda, and somebody noticed. Who called it, then how it ended: nothing is written before that.
import React, { useState } from 'react';
import { formatEuro } from '../balances';
import type { Player } from '../types';
import { Button } from './Button';
import { Sheet } from './Sheet';

interface Props {
  players: Player[]; // who is seated, in table order
  dealerId: string | null;
  pot: number;
  onDone: (challengerId: string, winner: 'player' | 'dealer') => void;
  onClose: () => void;
}

export const FreeBank: React.FC<Props> = ({ players, dealerId, pot, onDone, onClose }) => {
  const [callerId, setCallerId] = useState<string | null>(null);
  const caller = players.find(p => p.id === callerId)?.name;
  const dealer = players.find(p => p.id === dealerId)?.name;
  const outcome = (winner: 'player' | 'dealer', title: string, note: string) => (
    <Button className="move-btn min-w-0 flex-col px-1!" disabled={!callerId} onClick={() => callerId && onDone(callerId, winner)}>
      <span className="max-w-full truncate text-lg max-[374px]:text-base">{title}</span>
      <small className="max-w-full truncate text-sm leading-tight font-normal">{note}</small>
    </Button>
  );
  return (
    <Sheet title="Banco senza pagare" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p className="text-body leading-snug text-felt-soft">{dealer} non ha mostrato l'ultima carta: chi se n'è accorto gioca tutto il piatto senza rischiare.</p>
        <h4 id="chi-chiama" className="mt-3 text-lead font-bold text-white">Chi l'ha chiamato?</h4>
        <div role="group" aria-labelledby="chi-chiama" className="mt-2 flex flex-wrap gap-2">
          {players.filter(p => p.id !== dealerId).map(p => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === callerId}
              onClick={() => setCallerId(p.id)}
              className={`min-h-[44px] max-w-full min-w-[44px] truncate rounded-full px-4 text-body font-semibold ${p.id === callerId ? 'bg-gold text-ink' : 'bg-black/35 text-felt-text hover:bg-black/50'}`}
            >
              {p.name}
            </button>
          ))}
        </div>
        {/* The same places as in a hand: the dealer on the left */}
        <div className="mt-5 grid grid-cols-2 gap-2">
          {outcome('dealer', `Vince ${dealer}`, caller ? `${caller} non paga` : 'scegli chi ha chiamato')}
          {outcome('player', `Vince ${caller ?? 'chi chiama'}`, `prende ${formatEuro(pot)}`)}
        </div>
      </div>
    </Sheet>
  );
};
