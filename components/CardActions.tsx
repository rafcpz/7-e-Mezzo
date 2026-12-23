// What a player can do in their phase: the bet, then «Carta» or «Sto». The same on both phones.
import React, { useState } from 'react';
import { formatEuro } from '../balances';
import { haptic } from '../haptics';
import { betError, betValue, isAtLeastMinimum, minimumBet } from '../tavolo/bet';
import { BetPad } from './BetPad';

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

const big = 'min-h-[56px] rounded-2xl text-lg font-bold disabled:opacity-40';

/** Give it the hand's id as `key`: a new hand starts with an empty bet. */
export const CardActions: React.FC<Props> = ({ phase, ante, pot, allInDisabled, sound, disabled = false, onBet, onCard, onStand }) => {
  const [bet, setBet] = useState('');
  const field = useState(false);
  if (phase === 'cards') {
    return (
      <section aria-labelledby="mossa" className="card-actions flex flex-col gap-2.5">
        <h2 id="mossa" className="text-center font-display text-2xl leading-tight text-white">Un'altra carta?</h2>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" disabled={disabled} onClick={() => { haptic(14, sound); onCard(); }} className={`${big} bg-felt-dark text-white shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25),0_4px_0_rgba(0,0,0,.35)]`}>
            Carta
          </button>
          <button type="button" disabled={disabled} onClick={() => { haptic(14, sound); onStand(); }} className={`${big} bg-porcelain text-ink shadow-[0_4px_0_rgba(0,0,0,.35)]`}>
            Sto
          </button>
        </div>
      </section>
    );
  }
  const error = betError(bet, pot);
  const current = betValue(bet);
  // In whole cents: `betError` lets a hair more than the pot through, which here nobody would clamp
  const cents = Math.round(current * 100);
  const ready = !error && current > 0 && cents <= Math.round(pot * 100) && isAtLeastMinimum(current, ante, pot);
  return (
    <section aria-labelledby="mossa" data-typing={field[0] || undefined} className="card-actions flex flex-col gap-2">
      <h2 id="mossa" className="text-center font-display text-xl leading-tight text-white">Tocca a te: quanto punti?</h2>
      <BetPad bet={bet} onBet={setBet} error={error} ante={ante} pot={pot} allInDisabled={allInDisabled} sound={sound} field={field} />
      <button
        type="button"
        disabled={disabled || !ready}
        onClick={() => { haptic(14, sound); onBet(cents); }}
        className="min-h-[48px] rounded-2xl bg-porcelain px-3 text-lg font-bold leading-tight text-ink disabled:opacity-40"
      >
        {ready ? `Punta ${formatEuro(current)}` : error || current >= minimumBet(ante, pot) ? 'Punta' : `Punta almeno ${formatEuro(minimumBet(ante, pot))}`}
      </button>
    </section>
  );
};
