// The cards of one side, side by side; when there are many they overlap and then shrink, so that the
// corner with the value always shows. Used by the central phone and by the players' own.
import React from 'react';
import { isCard, type Card } from '../carte/deck';
import { PlayingCard } from '../carte/PlayingCard';
import type { CardSkin } from '../carte/skin';

interface Props {
  cards: (Card | null)[]; // null = covered
  handId: string | null;
  skin: CardSkin;
  width: number; // of a card, when there is room
  gap: number; // between two cards when there is room; negative = they always overlap
  /** Takes the place of the first card: the central phone's own, seen only while it is pressed. */
  cover?: React.ReactNode;
}

// What must be seen of a covered-over card, as a part of its width: the mark in the corner takes 23/100
const SHOWN = 0.32;

export const CardRow: React.FC<Props> = ({ cards, handId, skin, width, gap, cover }) => {
  const others = Math.max(1, cards.length - 1);
  return (
    <div className="card-row" style={{ ['--w' as string]: `min(${width}px, 100cqw / ${1 + SHOWN * (cards.length - 1)})` }}>
      <div className="flex" style={{ ['--next' as string]: `min(${gap}px, (100cqw - var(--w)) / ${others} - var(--w))` }}>
        {cards.length === 0 && <span aria-hidden="true" className="card-place" />}
        {cards.map((card, i) => (
          // The covered card keeps its place when it is turned over
          <span key={`${handId}-${i}`} className="card-slot" style={{ ['--i' as string]: i }}>
            {i === 0 && cover ? cover : <span key={card ?? 'coperta'} className={i === 0 && isCard(card) ? 'card-turned' : undefined}><PlayingCard card={card} skin={skin} /></span>}
          </span>
        ))}
      </div>
    </div>
  );
};
