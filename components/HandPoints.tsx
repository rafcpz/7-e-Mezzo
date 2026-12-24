import React from 'react';
import { pointsFigure, SEVEN_AND_A_HALF } from '../carte/score';
import { spokenPoints } from '../carte/words';

/** What a hand is worth: only the figure, as large as the name beside it. */
export const HandPoints: React.FC<{ half: number }> = ({ half }) => {
  const over = half > SEVEN_AND_A_HALF;
  return (
    <span role="img" aria-label={spokenPoints(half)} className={`shrink-0 text-xl leading-tight font-bold ${over ? 'text-loss' : 'text-gold-text'}`}>
      {pointsFigure(half)}{over && <span className="ml-1 text-note">sballato</span>}
    </span>
  );
};
