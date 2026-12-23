import React from 'react';
import { Check, X } from 'lucide-react';
import { Player } from '../types';

interface Props {
  players: Player[];          // the people who are seated
  meId: string | null;
  taken: string[];            // the players other phones hold
  onChoose: (playerId: string | null) => void;
  onClose: () => void;
}

const row = 'w-full min-h-[48px] rounded-xl bg-black/25 px-4 py-2 flex items-center justify-between gap-3 text-left font-display text-lg text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.12)] disabled:cursor-default disabled:bg-black/10 disabled:text-felt-muted';

// «Io sono»: the phone that runs the table belongs to one of the players too
export const WhoAmI: React.FC<Props> = ({ players, meId, taken, onChoose, onClose }) => (
  <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose}>
    <div
      role="dialog"
      aria-label="Chi sei?"
      className="w-full max-w-[440px] max-h-[calc(100dvh-24px)] sm:max-h-[80vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-felt-deep text-felt-text shadow-2xl"
      onClick={e => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-5 pt-4 pb-1 shrink-0">
        <h3 className="font-display text-xl text-white">Chi sei?</h3>
        <button onClick={onClose} aria-label="Chiudi" className="min-w-[44px] min-h-[44px] grid place-items-center text-felt-soft"><X size={20} /></button>
      </div>
      <p className="px-5 pb-3 text-sm text-felt-soft shrink-0">Per giocare anche tu da questo telefono.</p>
      <ul className="min-h-0 flex-1 overflow-y-auto flex flex-col gap-2 px-5 pb-4">
        {players.map(p => {
          const held = taken.includes(p.id);
          return (
            <li key={p.id}>
              <button type="button" className={row} disabled={held} aria-pressed={p.id === meId} onClick={() => onChoose(p.id)}>
                <span className="min-w-0">
                  <span className="block truncate">{p.name}</span>
                  {held && <span className="block font-sans text-sm">già su un altro telefono</span>}
                </span>
                {p.id === meId && <Check size={18} aria-hidden="true" className="shrink-0 text-gold" />}
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" className={row} aria-pressed={meId === null} onClick={() => onChoose(null)}>
            <span>
              <span className="block">Nessuno</span>
              <span className="block font-sans text-sm text-felt-muted">questo telefono fa solo il tavolo</span>
            </span>
            {meId === null && <Check size={18} aria-hidden="true" className="shrink-0 text-gold" />}
          </button>
        </li>
      </ul>
    </div>
  </div>
);
