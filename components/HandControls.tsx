import React from 'react';
import { Pencil } from 'lucide-react';
import { GameState } from '../types';
import { formatEuro, toCurrency } from '../balances';
import { canChangeSeats, giroLimitReached, isAllInAllowed, seatedPlayers } from '../gameState';
import { haptic } from '../haptics';
import { betValue, isPlayable, maximumBet, minimumBet } from '../tavolo/bet';
import { holdsAmount } from '../sync/proposalFill';
import { BetAmount, BetKeys } from './BetPad';
import { Button } from './Button';

/**
 * What the screen does with a proposed bet. 'pad': the keys are out (no proposal, or the dealer has an
 * amount of their own). 'settled': the proposal wrote the bet and the keys are away. 'editing': the
 * dealer has asked for them back with «Modifica», and no hand is played until they are done.
 */
export type BetMode = 'pad' | 'settled' | 'editing';

interface Props {
  game: GameState;
  challengerId: string;
  meId: string | null;        // the player this phone belongs to
  bet: string;
  error: string | null;
  message: string | null;     // said for a few seconds: what «Annulla» undid, or that your name is on another phone
  proposal?: { name: string; amountCents: number } | null;
  mode?: BetMode;
  onUseProposal?: (() => void) | null; // the bet is something else: "Usa" writes the proposed amount
  onEdit: () => void;         // «Modifica»
  onEditDone: () => void;     // «Fatto»
  onEditCancel: () => void;   // «Lascia com'era»
  locked?: boolean;           // the amount has just changed by itself: no hand can be played yet
  sound: boolean;             // haptic feedback follows the sound setting
  onBet: (value: string) => void;
  onCollect: () => void;
  onPlay: (winner: 'player' | 'dealer') => void;
  onCloseBank: () => void;
  onFreeBank: () => void;     // «Banco senza pagare»
  onSeatChanges: () => void;
}

/** Between two banks: the antes, and who comes and goes. */
export const AnteControls: React.FC<Pick<Props, 'game' | 'meId' | 'message' | 'sound' | 'onCollect' | 'onSeatChanges'> & { disabled?: boolean; bare?: boolean }> = ({ message, meId, disabled, bare = false, game, sound, onCollect, onSeatChanges }) => (
  <>
    {!bare && (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
        {message && <p role="status" className="rounded-xl bg-black/60 px-3 py-1.5 text-sm leading-5 text-white text-balance">{message}</p>}
        <h2 className="max-w-full font-display text-[28px] leading-tight font-bold text-white text-balance break-words">
          {game.currentDealerId === meId ? 'Sei tu la matta' : `${game.players.find(p => p.id === game.currentDealerId)?.name} è la matta`}
        </h2>
        <p className="text-lead leading-snug text-balance">Ognuno mette {formatEuro(game.ante)} nel piatto, anche la matta.</p>
      </div>
    )}
    <Button size="lg" className="move-btn w-full" disabled={disabled} onClick={() => { haptic(10, sound); onCollect(); }}>
      Raccogli le imposte · {formatEuro(toCurrency(seatedPlayers(game.players).length * game.ante))}
    </Button>
    {canChangeSeats(game) && (
      <Button variant="quiet" className="self-center" disabled={disabled} onClick={() => { haptic(6, sound); onSeatChanges(); }}>
        Chi entra, chi esce?
      </Button>
    )}
  </>
);

export const HandControls: React.FC<Props> = ({ game, challengerId, meId, bet, error, message, proposal, mode = 'pad', onUseProposal, onEdit, onEditDone, onEditCancel, locked = false, sound, onBet, onCollect, onPlay, onCloseBank, onFreeBank, onSeatChanges }) => {
  const tap = (ms: number) => haptic(ms, sound);

  if (!game.roundActive) {
    return (
      <div className="hand-controls mt-auto flex flex-col justify-center">
        <AnteControls message={message} meId={meId} game={game} sound={sound} onCollect={onCollect} onSeatChanges={onSeatChanges} />
      </div>
    );
  }

  const nameOf = (id: string | null) => game.players.find(p => p.id === id)?.name ?? '';
  const challenger = nameOf(challengerId);
  const mine = !!meId && challengerId === meId;
  const current = betValue(bet);
  const limitReached = giroLimitReached(game);
  // A challenger who already played in this giro can't play again
  const canBet = !!challengerId && !game.playersPlayedThisRound.includes(challengerId);
  const betReady = canBet && isPlayable(current, game.ante, game.pot, maximumBet(game.ante, game.pot, isAllInAllowed(game)));
  const editing = !!proposal && mode === 'editing';
  const settled = !!proposal && mode === 'settled';
  const stake = formatEuro(current);

  const offered = proposal && onUseProposal; // beside another amount
  const proposed = proposal && formatEuro(proposal.amountCents / 100);
  // For the eyes: the live region below says it. A long name is cut short, never what follows it
  const notice = proposal && (
    <span className={offered ? 'flex min-w-0 max-w-full items-center rounded-full bg-gold px-2.5 py-0.5 text-sm font-semibold text-ink max-[374px]:px-2 max-[374px]:text-note [@media(max-height:560px)]:px-2 [@media(max-height:560px)]:text-note' : 'flex max-w-full text-lead font-semibold text-white'}>
      <span data-testid="proposal-notice" aria-hidden="true" className="flex min-w-0">
        <span className="truncate">{proposal.name}</span>
        <span className="shrink-0 whitespace-pre">{offered ? ` propone ${proposed}` : ' punta'}</span>
      </span>
      {offered && (
        // 44px to the finger, no taller than the pill to the row
        <button
          type="button"
          onClick={() => { tap(6); offered(); }}
          className="relative z-[1] -my-3 -mr-2.5 ml-1 grid min-h-[44px] min-w-[44px] shrink-0 place-items-center"
        >
          <span className="rounded-full bg-ink px-2 text-xs leading-5 text-porcelain">Usa</span>
        </button>
      )}
    </span>
  );
  // Above a proposal beside another amount there is room for two small lines only
  const said = error
    ? <p role="alert" className="text-sm font-semibold text-loss">{error}</p>
    : message && <p role="status" className={`line-clamp-2 w-fit text-white ${offered ? 'text-tag leading-3 font-semibold' : 'rounded-lg bg-black/60 px-2 py-0.5 text-sm leading-4 text-balance'}`}>{message}</p>;
  const question = !challengerId
    ? 'Tocca il posto di chi gioca'
    : mine
      ? <>Tocca a te!<span className="block font-sans text-base leading-tight font-semibold">{current > 0 ? 'La tua puntata' : 'Quanto punti?'}</span></>
      : current > 0 ? `${challenger} punta` : `Quanto punta ${challenger}?`;

  const outcome = (winner: 'dealer' | 'player') => {
    const id = winner === 'dealer' ? game.currentDealerId : challengerId;
    const note = editing ? 'prima premi «Fatto»'
      : betReady ? (winner === 'dealer' ? `${stake} nel piatto` : `prende ${stake}`)
      : winner === 'dealer' ? 'la matta' : `almeno ${formatEuro(minimumBet(game.ante, game.pot))}`;
    return (
      <Button data-testid={winner === 'dealer' ? 'dealer-wins' : 'challenger-wins'} className="move-btn flex-col px-1!" onClick={() => { tap(14); onPlay(winner); }} disabled={!betReady || editing || locked}>
        <span className="max-w-full truncate text-lg max-[374px]:text-base">{id && id === meId ? 'Vinci tu' : `Vince ${nameOf(id) || 'chi gioca'}`}</span>
        <small className="text-sm leading-tight font-normal">{note}</small>
      </Button>
    );
  };

  const freeBank = game.rules.freeBank === true && !editing;
  return (
    <div className="hand-controls mt-auto flex flex-col">
      {/* Always mounted, so that screen readers announce the proposal, or your turn, when it comes */}
      <span role="status" className="sr-only">{proposal ? `${proposal.name} ${offered ? 'propone' : 'punta'} ${proposed}` : mine ? 'Tocca a te!' : ''}</span>
      {settled ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1">
          {/* Its room is kept: nothing moves when it comes */}
          <div className="flex min-h-[20px] items-end">{said}</div>
          {notice}
          <p className="font-display text-[54px] leading-tight font-bold text-white tabular-nums [@media(max-height:560px)]:text-figure-lg">
            <span className="sr-only">Puntata </span>
            <span data-testid="bet-amount">{stake}</span>
          </p>
          <button type="button" className="flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-base font-bold text-gold-text" onClick={() => { tap(6); onEdit(); }}>
            <Pencil size={18} aria-hidden="true" /> Modifica
          </button>
        </div>
      ) : (
        <>
          <div className="pad-head flex items-center justify-between gap-2">
            <div className={`flex min-w-0 flex-col items-start ${offered ? 'justify-end self-stretch' : ''}`}>
              {offered && said}
              {offered && notice}
              {!offered && (said || (
                <h2 className={`line-clamp-2 font-display leading-[1.08] font-bold text-white break-words ${mine ? 'text-2xl' : 'text-figure'} max-[374px]:text-xl [@media(max-height:560px)]:text-xl`}>{question}</h2>
              ))}
            </div>
            <BetAmount bet={bet} onBet={onBet} />
          </div>
          <BetKeys bet={bet} onBet={onBet} ante={game.ante} pot={game.pot} allInDisabled={!isAllInAllowed(game)} sound={sound} />
        </>
      )}

      {/* Neither outcome is the one to press: they look the same */}
      <div className="mt-auto grid grid-cols-2 gap-2">
        {outcome('dealer')}
        {outcome('player')}
      </div>

      {editing && (
        <div className="flex gap-2">
          <Button size="sm" className="flex-1" onClick={() => { tap(10); onEditDone(); }} disabled={!betReady}>
            <span className="min-w-0 truncate">{holdsAmount(bet, proposal.amountCents) ? 'Fatto' : `Fatto · avvisa ${proposal.name}`}</span>
          </Button>
          <Button variant="secondary" size="sm" className="shrink-0" onClick={() => { tap(6); onEditCancel(); }}>
            Lascia com'era
          </Button>
        </div>
      )}
      {/* While the bet is being changed the link gives its room to «Fatto», unless it is the move to make */}
      {(limitReached || !editing) && (
        <div className="flex items-center justify-center">
          {limitReached ? (
            <Button className="min-w-0 flex-1 flex-col px-2!" onClick={() => { tap(6); onCloseBank(); }}>
              {freeBank ? 'Chiudi banco' : 'Chiudi banco e passa la matta'}
              <small className="text-xs leading-tight font-semibold opacity-80">{game.rules.giriPerDealer}° giro finito</small>
            </Button>
          ) : (
            <Button variant="quiet" className={freeBank ? 'px-2! max-[374px]:text-note' : ''} onClick={() => { tap(6); onCloseBank(); }}>
              {freeBank ? 'Chiudi banco' : 'Chiudi banco e passa la matta'}
            </Button>
          )}
          {freeBank && <Button variant="quiet" className="px-2! max-[374px]:text-note" onClick={() => { tap(6); onFreeBank(); }}>Banco senza pagare</Button>}
        </div>
      )}
    </div>
  );
};
