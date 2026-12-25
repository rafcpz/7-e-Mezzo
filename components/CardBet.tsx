// The bet with the app's cards. It is made once, after seeing the own card and together with the first move:
// «Carta» and «Sto» take the amount on the keys, the two smaller ones the whole pot. The same on both phones.
import React, { useState } from 'react';
import { formatEuro } from '../balances';
import { haptic } from '../haptics';
import { betValue, isPlayable, maximumBet, minimumBet } from '../tavolo/bet';
import { BetAmount, BetKeys, NO_BANCO, PadKey } from './BetPad';
import { BurnKey } from './BurnKey';
import { Button } from './Button';

export type FirstMove = 'card' | 'stand';

interface Props {
  card: React.ReactNode; // the own card
  hint?: string;         // how to look at it, where it is covered
  ante: number;
  pot: number;
  allInDisabled: boolean;
  sound: boolean;
  disabled?: boolean; // the last tap is still on its way, or it could not go
  onPlay: (cents: number, move: FirstMove) => void;
  onBurn?: () => void; // the card is a 4 that can be burned
  burnHint?: string;   // how to reach that key, in the place of `hint`
}

const MOVES = [['card', 'Carta', 'Carta e banco'], ['stand', 'Sto', 'Bene banco']] as const;

/** Give it the hand's id as `key`: a new hand starts with an empty bet. */
export const CardBet: React.FC<Props> = ({ card, hint, ante, pot, allInDisabled, sound, disabled = false, onPlay, onBurn, burnHint }) => {
  const [bet, setBet] = useState('');
  const most = maximumBet(ante, pot, !allInDisabled);
  const current = betValue(bet);
  const ready = isPlayable(current, ante, pot, most);
  const canBurnNow = onBurn !== undefined && current === 0;
  const said = canBurnNow && burnHint ? burnHint : hint;
  const play = (euros: number, move: FirstMove) => {
    haptic(14, sound);
    onPlay(Math.round(euros * 100), move);
  };
  return (
    <section aria-labelledby="mossa" className="card-bet flex flex-col gap-2">
      <div className="flex gap-3.5 rounded-2xl bg-felt-deep p-2 pr-3.5 pl-2.5 inset-shadow-outline-gold">
        <div className="card-own shrink-0">{card}</div>
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <h2 id="mossa" className="text-center font-display text-figure leading-tight font-bold text-white"><span className="sr-only">Tocca a te! </span>Quanto punti?</h2>
          {said && <p className="text-center text-note leading-tight text-felt-soft">{said}</p>}
          <div className="mt-1 flex min-h-[44px] items-center justify-end gap-2">
            {canBurnNow && (
              <BurnKey variant="secondary" size="sm" className="mr-auto min-w-0 px-2.5!" sound={sound} disabled={disabled} onBurn={onBurn} />
            )}
            <BetAmount bet={bet} onBet={setBet} />
          </div>
        </div>
      </div>
      <BetKeys bet={bet} onBet={setBet} ante={ante} pot={pot} allInDisabled={allInDisabled} sound={sound} banco={false} />
      <div className="grid grid-cols-2 gap-2">
        {MOVES.map(([move, name]) => (
          <Button key={move} className="move-btn flex-col" disabled={disabled || !ready} onClick={() => play(current, move)}>
            <span className="text-lg">{name}</span>
            <small className="text-sm leading-tight font-normal">{ready ? `punti ${formatEuro(current)}` : `almeno ${formatEuro(minimumBet(ante, pot))}`}</small>
          </Button>
        ))}
        {MOVES.map(([move, , name]) => (
          <PadKey key={move} className="pad-key-small" disabled={disabled || most < pot} note={most < pot ? NO_BANCO : `punti ${formatEuro(pot)}`} onClick={() => play(pot, move)}>
            {name}
          </PadKey>
        ))}
      </div>
    </section>
  );
};
