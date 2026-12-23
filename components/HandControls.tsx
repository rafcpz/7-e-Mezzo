import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import { GameState } from '../types';
import { formatEuro, toCurrency } from '../balances';
import { canChangeSeats, giroLimitReached, isAllInAllowed, seatedPlayers } from '../gameState';
import { haptic } from '../haptics';
import { betValue, isAtLeastMinimum, minimumHint } from '../tavolo/bet';
import { holdsAmount } from '../sync/proposalFill';
import { BetPad } from './BetPad';

/**
 * What the screen does with a proposed bet. 'pad': the keys are out (no proposal, or the dealer has an
 * amount of their own). 'settled': the proposal wrote the bet and the keys are away. 'editing': the
 * dealer has asked for them back with «Modifica», and no hand is played until they are done.
 */
export type BetMode = 'pad' | 'settled' | 'editing';

interface Props {
  game: GameState;
  challengerId: string;
  bet: string;
  error: string | null;
  message: string | null;     // said for a few seconds: what «Annulla» undid, or that your name is on another phone
  proposal?: { name: string; amountCents: number } | null; // a gold pill in the place of the bet's label
  mode?: BetMode;
  mine?: boolean;             // the challenger is whoever holds this phone
  onUseProposal?: (() => void) | null; // the field holds something else: "Usa" writes the proposed amount
  onEdit: () => void;         // «Modifica»
  onEditDone: () => void;     // «Fatto»
  onEditCancel: () => void;   // «Lascia com'era»
  locked?: boolean;           // the amount has just changed by itself: no hand can be played yet
  sound: boolean;             // haptic feedback follows the sound setting
  onBet: (value: string) => void;
  onCollect: () => void;
  onPlay: (winner: 'player' | 'dealer') => void;
  onCloseBank: () => void;
  onSeatChanges: () => void;
}

// Over the empty room above what it sits in: it moves nothing and covers nothing
const MessageAbove: React.FC<{ children: string }> = ({ children }) => (
  <p role="status" className="absolute inset-x-0 bottom-full mb-2 mx-auto w-fit max-w-full rounded-xl bg-black/60 px-3 py-1.5 text-center text-sm leading-5 text-white text-balance">
    {children}
  </p>
);

/** Between two banks: the antes, and who comes and goes. */
export const AnteControls: React.FC<Pick<Props, 'game' | 'sound' | 'onCollect' | 'onSeatChanges'> & { message: string | null; disabled?: boolean }> = ({ message, disabled, game, sound, onCollect, onSeatChanges }) => (
  <>
    <div className="relative">
      {message && <MessageAbove>{message}</MessageAbove>}
      <button
        disabled={disabled}
        onClick={() => { haptic(10, sound); onCollect(); }}
        className="w-full min-h-[60px] rounded-2xl bg-porcelain text-ink text-lg font-bold"
      >
        Raccogli le puntate ({formatEuro(toCurrency(seatedPlayers(game.players).length * game.ante))})
      </button>
    </div>
    {canChangeSeats(game) && (
      <button
        disabled={disabled}
        onClick={() => { haptic(6, sound); onSeatChanges(); }}
        className="w-full min-h-[48px] rounded-2xl text-base font-semibold text-white shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25)]"
      >
        Chi entra, chi esce?
      </button>
    )}
  </>
);

export const HandControls: React.FC<Props> = ({ game, challengerId, bet, error, message, proposal, mode = 'pad', mine = false, onUseProposal, onEdit, onEditDone, onEditCancel, locked = false, sound, onBet, onCollect, onPlay, onCloseBank, onSeatChanges }) => {
  // Kept here: a typed field left open is still open after the next antes, though BetPad was not there
  const betField = useState(false);
  const tap = (ms: number) => haptic(ms, sound);

  if (!game.roundActive) {
    return (
      <div data-typing={betField[0] || undefined} className="hand-controls mt-auto flex flex-col justify-center">
        <AnteControls message={message} game={game} sound={sound} onCollect={onCollect} onSeatChanges={onSeatChanges} />
      </div>
    );
  }

  const challenger = game.players.find(p => p.id === challengerId);
  const hasError = !!error;
  const current = betValue(bet);
  const limitReached = giroLimitReached(game);
  const smallUnlocked = isAtLeastMinimum(current, game.ante, game.pot);
  // A challenger who already played in this giro can't play again, and the bet must reach the minimum
  const alreadyPlayed = !!challengerId && game.playersPlayedThisRound.includes(challengerId);
  const betReady = !!challengerId && !alreadyPlayed && current > 0 && smallUnlocked && !hasError;
  const editing = !!proposal && mode === 'editing';
  const settled = !!proposal && mode === 'settled';
  const canPlayHand = betReady && !editing;
  const myTurn = mine && !alreadyPlayed && !proposal;
  const proposedAmount = proposal ? formatEuro(proposal.amountCents / 100) : '';
  // Settled on the proposed amount, the big figure beside the notice already says it
  const saidBeside = settled && holdsAmount(bet, proposal.amountCents);
  // The stake shown on the outcome buttons, when the bet is a valid amount
  const stake = current > 0 && !hasError ? formatEuro(current) : '';
  const playHint = betReady
    ? (editing ? 'Premi «Fatto» per giocare la mano' : null)
    : hasError
    ? null
    : !challengerId
      ? 'Tocca il posto di chi gioca'
      : alreadyPlayed
        ? 'Questo giocatore ha già giocato in questo giro'
        : minimumHint(current, game.ante, game.pot);

  // Always mounted, so that screen readers announce the proposal (or your turn) when it arrives;
  // empty, the pill takes no room
  // The message takes the label's place, unless a proposal is there: then it goes above it when the
  // keys are away, and in place of the hint when they are out
  const labelNote = proposal ? null : message;
  const hintNote = proposal && !settled ? message : null;
  const notice = (<>
    {labelNote && (
      <span role="status" className="min-w-0 self-center rounded-lg bg-black/60 px-2 text-xs leading-4 text-white text-balance line-clamp-2">{labelNote}</span>
    )}
    <span className={proposal || (myTurn && !labelNote) ? 'min-w-0 flex items-center rounded-full bg-gold px-2.5 py-0.5 font-semibold text-ink' : 'sr-only'}>
      <span role="status" className="min-w-0 flex">
        {myTurn && 'Tocca a te'}
        {proposal && (
          // A long name is cut short, never what follows it
          <span data-testid="proposal-notice" className="min-w-0 flex">
            <span className="truncate">{proposal.name}</span>
            <span className="shrink-0 whitespace-pre">
              {saidBeside ? <>{' propone'}<span className="sr-only">{` ${proposedAmount}`}</span></> : ` propone ${proposedAmount}`}
            </span>
          </span>
        )}
      </span>
      {proposal && onUseProposal && (
        // 44px to the finger, no taller than the pill to the row. Above the keys below, which a
        // disabled one's opacity would paint over it; still under the coins' canvas (z 5)
        <button
          type="button"
          onClick={() => { tap(6); onUseProposal(); }}
          className="relative z-[1] -my-3 -mr-2.5 ml-1 shrink-0 min-h-[44px] min-w-[44px] grid place-items-center"
        >
          <span className="rounded-full bg-ink px-2 text-xs leading-5 text-porcelain">Usa</span>
        </button>
      )}
    </span>
  </>);

  return (
    <div data-typing={betField[0] || undefined} className="hand-controls mt-auto flex flex-col justify-center">
      <div className="relative">
        {settled && message && <MessageAbove>{message}</MessageAbove>}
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
          noticed={!!proposal || myTurn || !!labelNote}
          collapsed={settled}
          action={
            <button
              type="button"
              onClick={() => { tap(6); onEdit(); }}
              className="min-h-[44px] shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 text-[15px] font-bold text-felt-text shadow-[inset_0_0_0_1.5px_var(--color-felt-soft)]"
            >
              <Pencil size={15} aria-hidden="true" /> Modifica
            </button>
          }
        />
      </div>

      {editing && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => { tap(10); onEditDone(); }}
            disabled={!betReady}
            className="flex-1 min-w-0 min-h-[48px] rounded-2xl bg-gold px-3 font-bold text-ink truncate disabled:opacity-40"
          >
            {holdsAmount(bet, proposal.amountCents) ? 'Fatto' : `Fatto · avvisa ${proposal.name}`}
          </button>
          <button
            type="button"
            onClick={() => { tap(6); onEditCancel(); }}
            className="shrink-0 min-h-[48px] rounded-2xl px-3 text-sm font-semibold text-white shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25)]"
          >
            Lascia com'era
          </button>
        </div>
      )}

      {/* Past the giro limit the line gives its room to the big "Chiudi banco" button, the move to make */}
      {hintNote && <p role="status" className="text-xs font-semibold text-white text-center -mb-1">{hintNote}</p>}
      {playHint && !limitReached && !hintNote && <p className="text-xs text-felt-text text-center -mb-1">{playHint}</p>}
      {/* With the keys out it stays at the bottom: the hint that comes and goes moves nothing */}
      {/* Neither outcome is the one to press: they look the same */}
      <div className={`grid grid-cols-2 gap-2.5 ${settled ? '' : 'mt-auto'}`}>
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
          className="outcome-btn rounded-2xl bg-porcelain text-ink font-bold text-[17px] leading-tight flex flex-col items-center justify-center disabled:opacity-40"
        >
          <span className="truncate max-w-full px-1">{mine ? 'Vinci tu' : `Vince ${challenger ? challenger.name : 'lo sfidante'}`}</span>
          <small className="font-semibold text-[12px] opacity-80">{stake ? `−${stake} dal piatto` : 'prende dal piatto'}</small>
        </button>
      </div>

      {/* While the bet is being changed the link gives its room to «Fatto», unless it is the move to make */}
      {(!editing || limitReached) && <button
        onClick={() => { tap(6); onCloseBank(); }}
        disabled={hasError}
        className={limitReached
          ? 'w-full min-h-[52px] rounded-2xl bg-porcelain text-ink text-base font-bold leading-tight flex flex-col items-center justify-center disabled:opacity-50'
          : 'close-link self-center min-h-[44px] px-4 text-sm font-medium text-felt-text underline underline-offset-4 disabled:opacity-50'}
      >
        Chiudi banco e passa il mazzo
        {limitReached && <small className="font-semibold text-[12px] opacity-80">{game.rules.giriPerDealer}° giro finito</small>}
      </button>}
    </div>
  );
};
