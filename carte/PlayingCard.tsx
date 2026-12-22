import React from 'react';
import { cardName, MATTA, rankOf, suitOf, type Card } from './deck';
import type { CardSkin } from './skin';
import { drawBack } from './art/back';
import { drawFigure } from './art/figures';
import { drawPips } from './art/pips';

interface Props {
  card: Card | null; // null = covered: whoever draws a back does not hold the card
  skin: CardSkin;
  label?: string;
}

const STAR = 'M0 -8 L2.3 -2.6 L8 -2.2 L3.6 1.5 L5 7.2 L0 4.1 L-5 7.2 L-3.6 1.5 L-8 -2.2 L-2.3 -2.6Z';

function face(card: Card, { colors: k, line, corners }: CardSkin): React.ReactNode {
  const suit = suitOf(card);
  const rank = rankOf(card);
  const figure = rank > 7;
  // The corner marks take their room from the picture
  const scale = corners ? 0.8 : figure ? 0.95 : 0.92;
  const mark = (
    <text x="6" y="21" fontFamily="var(--font-sans), sans-serif" fontWeight="800" fontSize="23" fill={k.ink}>
      {figure ? '½' : rank}
    </text>
  );
  return (
    <>
      <g
        transform={`translate(50 ${corners ? 85 : 83}) scale(${scale}) translate(-50 -83)`}
        stroke={line ? k.ink : undefined}
        strokeWidth={line || undefined}
        strokeLinejoin="round"
      >
        {figure ? drawFigure(suit, rank, k) : drawPips(suit, rank, k)}
      </g>
      {corners && (
        <>
          {mark}
          <g transform="rotate(180 50 83)">{mark}</g>
          {card === MATTA && <path data-star="" d={STAR} transform="translate(28 13) scale(.85)" fill={k.red} />}
        </>
      )}
    </>
  );
}

/** A card face up, or its back. It takes the width it is given and keeps the 100×166 shape. */
export const PlayingCard: React.FC<Props> = React.memo(({ card, skin, label }) => {
  const own = skin.replace?.(card ?? 'back') ?? null;
  return (
    <svg viewBox="0 0 100 166" role="img" aria-label={label ?? (card ? cardName(card) : 'Carta coperta')} className="playing-card">
      <rect x=".5" y=".5" width="99" height="165" rx="7" fill={skin.colors.paper} stroke={skin.colors.edge} />
      {typeof own === 'string' ? (
        <image href={own} width="100" height="166" preserveAspectRatio="xMidYMid slice" />
      ) : (
        own ?? (card ? face(card, skin) : drawBack(skin.colors))
      )}
    </svg>
  );
});
