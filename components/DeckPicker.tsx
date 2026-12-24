import React from 'react';
import { Check } from 'lucide-react';
import type { Card } from '../carte/deck';
import { PlayingCard } from '../carte/PlayingCard';
import { skinOf } from '../carte/skin';
import { CARD_SKINS } from '../settings';
import { Sheet } from './Sheet';

interface Props {
  chosen: string;
  onChoose: (id: string) => void;
  onClose: () => void;
}

// The same three for every deck, and never a card of the hand: the back, a four and a figure, where the land shows
const SAMPLE: (Card | null)[] = [null, 'denari-4', 'spade-9'];

/** How this phone draws the app's cards. Downloaded when it opens, on both the central phone and the players'. */
export const DeckPicker: React.FC<Props> = ({ chosen, onChoose, onClose }) => (
  <Sheet title="Mazzo" onClose={onClose}>
    <p className="px-5 pb-3 text-sm text-felt-soft shrink-0">Cambia solo su questo telefono: gli altri scelgono il loro.</p>
    <ul className="min-h-0 flex-1 overflow-y-auto flex flex-col gap-2 px-5 pb-4">
      {CARD_SKINS.map(({ id, name }) => (
        <li key={id}>
          <button
            type="button"
            aria-pressed={id === chosen}
            aria-label={name}
            className="w-full rounded-xl bg-black/25 px-4 py-2 flex items-center gap-3 text-left font-display text-lg text-white inset-shadow-hairline"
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
  </Sheet>
);

export default DeckPicker;
