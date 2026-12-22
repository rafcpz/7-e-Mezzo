import React, { useLayoutEffect, useRef, useState } from 'react';
import { GameState } from '../types';
import { formatEuro, toCurrency } from '../balances';
import { canChangeSeats, giroLimitReached, isAllInAllowed, seatedPlayers } from '../gameState';
import { haptic } from '../haptics';
import { betValue, isAtLeastMinimum, minimumBet } from '../tavolo/bet';
import { BetPad } from './BetPad';

const chip = 'shrink-0 min-h-[44px] rounded-full px-3 py-2 text-sm font-semibold bg-porcelain text-ink aria-pressed:bg-gold';

interface Props {
  game: GameState;
  challengerId: string;
  bet: string;
  error: string | null;
  proposal?: string | null;   // "<Nome> propone 0,50 €": a gold pill in the place of the bet's label
  onUseProposal?: (() => void) | null; // the field holds something else: "Usa" writes the proposed amount
  locked?: boolean;           // the amount has just changed by itself: no hand can be played yet
  sound: boolean;             // haptic feedback follows the sound setting
  onChallenger: (id: string) => void;
  onBet: (value: string) => void;
  onCollect: () => void;
  onPlay: (winner: 'player' | 'dealer') => void;
  onCloseBank: () => void;
  onSeatChanges: () => void;
}

export const HandControls: React.FC<Props> = ({ game, challengerId, bet, error, proposal, onUseProposal, locked = false, sound, onChallenger, onBet, onCollect, onPlay, onCloseBank, onSeatChanges }) => {
  // Kept here: a typed field left open is still open after the next antes, though BetPad was not there
  const betField = useState(false);
  const tap = (ms: number) => haptic(ms, sound);

  // The names sit on one row that scrolls sideways: keep the selected one in view. Only the row
  // moves (scrollIntoView could also scroll the page).
  const pickerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = pickerRef.current;
    if (!row) return;
    const reveal = () => {
      const picked = row.querySelector('[aria-pressed="true"]');
      if (!picked) return;
      const r = row.getBoundingClientRect();
      const p = picked.getBoundingClientRect();
      const margin = 16;
      if (p.left < r.left + margin) row.scrollLeft += p.left - r.left - margin;
      else if (p.right > r.right - margin) row.scrollLeft += p.right - r.right + margin;
    };
    reveal();
    const observer = new ResizeObserver(reveal); // the phone was turned
    observer.observe(row);
    return () => observer.disconnect();
  }, [challengerId, game.roundActive, game.playersPlayedThisRound]);

  if (!game.roundActive) {
    return (
      <div className="hand-controls mt-auto">
        <button
          onClick={() => { tap(10); onCollect(); }}
          className="w-full min-h-[60px] rounded-2xl bg-porcelain text-ink text-lg font-bold"
        >
          Raccogli le puntate ({formatEuro(toCurrency(seatedPlayers(game.players).length * game.ante))})
        </button>
        {canChangeSeats(game) && (
          <button
            onClick={() => { tap(6); onSeatChanges(); }}
            className="mt-2.5 w-full min-h-[48px] rounded-2xl text-base font-semibold text-white shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25)]"
          >
            Chi entra, chi esce?
          </button>
        )}
      </div>
    );
  }

  const challenger = game.players.find(p => p.id === challengerId);
  // Who already played in this giro is not offered again (their card keeps the tick)
  const challengers = seatedPlayers(game.players).filter(
    p => p.id !== game.currentDealerId && !game.playersPlayedThisRound.includes(p.id),
  );
  const hasError = !!error;
  const current = betValue(bet);
  const limitReached = giroLimitReached(game);
  const minBet = minimumBet(game.ante, game.pot);
  const smallUnlocked = isAtLeastMinimum(current, game.ante, game.pot);
  // A challenger who already played in this giro can't play again, and the bet must reach the minimum
  const alreadyPlayed = !!challengerId && game.playersPlayedThisRound.includes(challengerId);
  const canPlayHand = !!challengerId && !alreadyPlayed && current > 0 && smallUnlocked && !hasError;
  // In the proposal notice a long name is cut short, never the amount that follows it
  const nameEnd = proposal ? proposal.lastIndexOf(' propone ') : -1;
  // The stake shown on the outcome buttons, when the bet is a valid amount
  const stake = current > 0 && !hasError ? formatEuro(current) : '';
  const playHint = canPlayHand || hasError
    ? null
    : !challengerId
      ? 'Scegli chi gioca'
      : alreadyPlayed
        ? 'Questo giocatore ha già giocato in questo giro'
        : current <= 0 && !smallUnlocked
          ? `Punta almeno ${formatEuro(minBet)}: poi si sbloccano anche 5c e 10c`
          : `Punta almeno ${formatEuro(minBet)}`;

  // Always mounted, so that screen readers announce the proposal when it arrives; empty, the pill
  // takes no room
  const notice = (
    <span className={proposal ? 'min-w-0 flex items-center rounded-full bg-gold px-2.5 py-0.5 font-semibold text-ink' : 'sr-only'}>
      <span role="status" className="min-w-0 flex">
        {proposal && (
          <span data-testid="proposal-notice" className="min-w-0 flex">
            <span className="truncate">{proposal.slice(0, nameEnd)}</span>
            <span className="shrink-0 whitespace-pre">{proposal.slice(nameEnd)}</span>
          </span>
        )}
      </span>
      {proposal && onUseProposal && (
        // 44px to the finger, no taller than the pill to the row
        <button
          type="button"
          onClick={() => { tap(6); onUseProposal(); }}
          className="-my-3 -mr-2.5 ml-1 shrink-0 min-h-[44px] min-w-[44px] grid place-items-center"
        >
          <span className="rounded-full bg-ink px-2 text-xs leading-5 text-porcelain">Usa</span>
        </button>
      )}
    </span>
  );

  return (
    <div className="hand-controls mt-auto flex flex-col">
      <div className="flex items-center gap-2">
        <span id="chi-gioca" className="shrink-0 text-sm text-felt-text">Chi gioca</span>
        <div ref={pickerRef} role="group" aria-labelledby="chi-gioca" className="picker min-w-0 flex-1 flex gap-1.5 overflow-x-auto">
          {challengers.map(p => (
            <button
              key={p.id}
              className={chip}
              aria-pressed={challengerId === p.id}
              onClick={() => { tap(6); onChallenger(p.id); }}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <BetPad
        bet={bet}
        onBet={onBet}
        error={error}
        ante={game.ante}
        pot={game.pot}
        allInDisabled={!isAllInAllowed(game)}
        sound={sound}
        field={betField}
        notice={notice}
        noticed={!!proposal}
      />

      {/* Past the giro limit the line gives its room to the big "Chiudi banco" button, the move to make */}
      {playHint && !limitReached && <p className="text-xs text-felt-text text-center -mb-1">{playHint}</p>}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={() => { tap(14); onPlay('dealer'); }}
          disabled={!canPlayHand || locked}
          className="outcome-btn rounded-2xl bg-porcelain text-ink font-bold text-[17px] leading-tight flex flex-col items-center justify-center disabled:opacity-40"
        >
          Vince il banco
          <small className="font-semibold text-[12px] opacity-80">{stake ? `+${stake} nel piatto` : 'paga nel piatto'}</small>
        </button>
        <button
          onClick={() => { tap(14); onPlay('player'); }}
          disabled={!canPlayHand || locked}
          className="outcome-btn rounded-2xl bg-felt-dark text-white font-bold text-[17px] leading-tight flex flex-col items-center justify-center shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25)] disabled:opacity-40"
        >
          <span className="truncate max-w-full px-1">Vince {challenger ? challenger.name : 'lo sfidante'}</span>
          <small className="font-semibold text-[12px] opacity-85">{stake ? `−${stake} dal piatto` : 'prende dal piatto'}</small>
        </button>
      </div>

      <button
        onClick={() => { tap(6); onCloseBank(); }}
        disabled={hasError}
        className={limitReached
          ? 'w-full min-h-[52px] rounded-2xl bg-porcelain text-ink text-base font-bold leading-tight flex flex-col items-center justify-center disabled:opacity-50'
          : 'self-center text-sm font-medium text-felt-text underline underline-offset-4 px-2 py-1 disabled:opacity-50'}
      >
        Chiudi banco e passa il mazzo
        {limitReached && <small className="font-semibold text-[12px] opacity-80">{game.rules.giriPerDealer}° giro finito</small>}
      </button>
    </div>
  );
};
