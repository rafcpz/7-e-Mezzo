import React from 'react';
import { Check, X } from 'lucide-react';
import type { Card } from '../carte/deck';
import { PlayingCard } from '../carte/PlayingCard';
import { skinOf } from '../carte/skin';
import { CARD_SKINS } from '../settings';

interface Props {
  chosen: string;
  onChoose: (id: string) => void;
  onClose: () => void;
}

// The same three for every deck, and never a card of the hand: the back, a four and a figure, where the land shows
const SAMPLE: (Card | null)[] = [null, 'denari-4', 'spade-9'];

/** How this phone draws the app's cards. Downloaded when it opens, on both the central phone and the players'. */
export const DeckPicker: React.FC<Props> = ({ chosen, onChoose, onClose }) => (
  <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center font-sans" onClick={onClose}>
    <div
      role="dialog"
      aria-label="Mazzo"
      className="w-full max-w-[440px] max-h-[calc(100dvh-24px)] sm:max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-felt-deep text-felt-text shadow-2xl"
      onClick={e => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-5 pt-4 pb-1 shrink-0">
        <h3 className="font-display text-xl text-white">Mazzo</h3>
        <button type="button" onClick={onClose} aria-label="Chiudi" className="min-w-[44px] min-h-[44px] grid place-items-center text-felt-soft"><X size={20} /></button>
      </div>
      <p className="px-5 pb-3 text-sm text-felt-soft shrink-0">Cambia solo su questo telefono: gli altri scelgono il loro.</p>
      <ul className="min-h-0 flex-1 overflow-y-auto flex flex-col gap-2 px-5 pb-4">
        {CARD_SKINS.map(({ id, name }) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={id === chosen}
              aria-label={name}
              className="w-full rounded-xl bg-black/25 px-4 py-2 flex items-center gap-3 text-left font-display text-lg text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.12)]"
              onClick={() => { onChoose(id); onClose(); }}
            >
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {id === chosen && <Check size={18} aria-hidden="true" className="shrink-0 text-gold" />}
              <span aria-hidden="true" className="flex shrink-0 gap-1.5">
                {SAMPLE.map(card => <span key={card ?? 'dorso'} className="block w-[46px]"><PlayingCard card={card} skin={skinOf(id)} /></span>)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  </div>
);

export default DeckPicker;
