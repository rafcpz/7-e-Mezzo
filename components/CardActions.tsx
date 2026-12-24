// What a player can do in their phase: the bet, then «Carta» or «Sto». The same on both phones.
import React, { useState } from 'react';
import { formatEuro } from '../balances';
import { haptic } from '../haptics';
import { betError, betValue, isAboveMaximum, isAtLeastMinimum, maximumBet, minimumBet } from '../tavolo/bet';
import { BetPad } from './BetPad';
import { Button } from './Button';

interface Props {
  phase: 'bet' | 'cards';
  ante: number;
  pot: number;
  allInDisabled: boolean;
  sound: boolean;
  disabled?: boolean; // the last tap is still on its way, or it could not go
  onBet: (cents: number) => void;
  onCard: () => void;
  onStand: () => void;
}

/** Give it the hand's id as `key`: a new hand starts with an empty bet. */
export const CardActions: React.FC<Props> = ({ phase, ante, pot, allInDisabled, sound, disabled = false, onBet, onCard, onStand }) => {
  const [bet, setBet] = useState('');
  const field = useState(false);
  if (phase === 'cards') {
    return (
      <section aria-labelledby="mossa" className="card-actions flex flex-col gap-2.5">
        <h2 id="mossa" className="text-center font-display text-2xl leading-tight text-white">Un'altra carta?</h2>
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" size="lg" className="bg-felt-dark shadow-key" disabled={disabled} onClick={() => { haptic(14, sound); onCard(); }}>
            Carta
          </Button>
          <Button size="lg" className="shadow-key" disabled={disabled} onClick={() => { haptic(14, sound); onStand(); }}>
            Sto
          </Button>
        </div>
      </section>
    );
  }
  const most = maximumBet(ante, pot, !allInDisabled);
  const error = betError(bet, pot, most);
  const current = betValue(bet);
  // In whole cents: `betError` lets a hair more than the pot through, which here nobody would clamp
  const cents = Math.round(current * 100);
  const ready = !error && current > 0 && !isAboveMaximum(current, most) && isAtLeastMinimum(current, ante, pot);
  return (
    <section aria-labelledby="mossa" data-typing={field[0] || undefined} className="card-actions flex flex-col gap-2">
      <h2 id="mossa" className="text-center font-display text-xl leading-tight text-white">Tocca a te: quanto punti?</h2>
      <BetPad bet={bet} onBet={setBet} error={error} ante={ante} pot={pot} allInDisabled={allInDisabled} sound={sound} field={field} />
      <Button disabled={disabled || !ready} onClick={() => { haptic(14, sound); onBet(cents); }}>
        {ready ? `Punta ${formatEuro(current)}` : error || current >= minimumBet(ante, pot) ? 'Punta' : `Punta almeno ${formatEuro(minimumBet(ante, pot))}`}
      </Button>
    </section>
  );
};
