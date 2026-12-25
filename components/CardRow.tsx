// The cards of one side, side by side; when there are many they overlap and then shrink, so that the
// corner with the value always shows. Used by the central phone and by the players' own.
import React, { useEffect, useState } from 'react';
import { isCard, type Card } from '../carte/deck';
import { PlayingCard } from '../carte/PlayingCard';
import type { CardSkin } from '../carte/skin';

interface Props {
  cards: (Card | null)[]; // null = covered
  handId: string | null;
  skin: CardSkin;
  width: string; // of a card, when there is room (CSS)
  gap: number; // between two cards when there is room; negative = they always overlap
  /** A first card that comes face up was never covered: it does not turn over. */
  bare?: boolean;
  /** Takes the place of the first card: the central phone's own, seen only while it is pressed. */
  cover?: React.ReactNode;
}

// What must be seen of a covered-over card, as a part of its width: the mark in the corner takes 23/100
const SHOWN = 0.32;
const GONE_MS = 400; // a little more than `card-out` in index.css

/** The cards of the hand that has just ended, while they leave; `null` at any other time. */
function useLeaving(handId: string | null, cards: (Card | null)[]): (Card | null)[] | null {
  const [last, setLast] = useState({ handId, cards });
  const [leaving, setLeaving] = useState<(Card | null)[] | null>(null);
  if (last.handId !== handId || last.cards !== cards) {
    setLast({ handId, cards });
    if (last.handId !== handId && last.cards.length > 0) setLeaving(last.cards);
  }
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), GONE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  return leaving;
}

export const CardRow: React.FC<Props> = ({ cards, handId, skin, width, gap, cover, bare = false }) => {
  // The array is new at every render of the parent: what counts is what it holds
  const held = cards.join();
  const leaving = useLeaving(handId, React.useMemo(() => cards, [held, cards.length]));
  // Said once for each first card: what comes after must not turn it
  const [last, setLast] = useState({ handId, held, cards, bare });
  if (last.handId !== handId || last.held !== held) {
    const same = last.handId === handId;
    const [first] = cards;
    // It was already on show beside a card that is gone, or it is the one that was there
    const shown = same && !!first && last.cards.slice(1).includes(first);
    setLast({ handId, held, cards, bare: same && last.cards[0] === first ? last.bare : bare || shown });
  }
  return (
    <div className="card-row">
      {leaving && <Line cards={leaving} handId="" skin={skin} width={width} gap={gap} gone />}
      <Line cards={cards} handId={handId} skin={skin} width={width} gap={gap} cover={cover} bare={last.bare} />
    </div>
  );
};

const Line: React.FC<Props & { gone?: boolean }> = ({ cards, handId, skin, width, gap, cover, bare, gone }) => {
  const others = Math.max(1, cards.length - 1);
  const w = `min(${width}, 100cqw / ${1 + SHOWN * (cards.length - 1)})`;
  return (
    <div
      aria-hidden={gone}
      className={gone ? 'card-gone flex' : 'flex'}
      style={{ ['--w' as string]: w, ['--next' as string]: `min(${gap}px, (100cqw - ${w}) / ${others} - ${w})` }}
    >
      {cards.length === 0 && <span aria-hidden="true" className="card-place" />}
      {cards.map((card, i) => (
        // The covered card keeps its place when it is turned over
        <span key={`${handId}-${i}`} className="card-slot">
          {i === 0 && cover
            ? cover
            : <span key={card ?? 'coperta'} className={i === 0 && !bare && isCard(card) ? 'card-turned' : 'block'}><PlayingCard card={card} skin={skin} /></span>}
        </span>
      ))}
    </div>
  );
};
