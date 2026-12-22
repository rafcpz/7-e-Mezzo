import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { GameState } from '../types';
import { formatAmountInput, formatEuro, parseAmount, toCurrency } from '../balances';
import { canChangeSeats, giroLimitReached, isAllInAllowed, seatedPlayers } from '../gameState';
import { haptic } from '../haptics';
import { coinImage, noteImage, paintCoins } from '../tavolo/coinArt';
import { addToBet, isAtLeastMinimum, minimumBet, pieceLabel, piecesFor } from '../tavolo/bet';

// Coins from 5c to 2 €, then the 5 € and 10 € banknotes. 5c and 10c stay locked
// until the bet reaches the minimum (the ante): you can then refine it to 25c, 30c...
const BET_COINS = [5, 10, 20, 50, 100, 200] as const;
const BET_NOTES = [500, 1000] as const;
const SMALL_COINS: readonly number[] = [5, 10];

const chip = 'shrink-0 min-h-[44px] rounded-full px-3 py-2 text-sm font-semibold bg-porcelain text-ink aria-pressed:bg-gold';
// Tighter on 360px phones, where the four would not fit on one row
const quick = 'min-h-[44px] rounded-full px-3 max-[374px]:px-2 text-sm font-semibold bg-porcelain text-ink disabled:opacity-35';

interface Props {
  game: GameState;
  challengerId: string;
  bet: string;
  error: string | null;
  proposal?: string | null;   // "<Nome> propone 0,50 €": takes the place of the bet's label
  locked?: boolean;           // the amount has just changed by itself: no hand can be played yet
  sound: boolean;             // haptic feedback follows the sound setting
  onChallenger: (id: string) => void;
  onBet: (value: string) => void;
  onCollect: () => void;
  onPlay: (winner: 'player' | 'dealer') => void;
  onCloseBank: () => void;
  onSeatChanges: () => void;
}

export const HandControls: React.FC<Props> = ({ game, challengerId, bet, error, proposal, locked = false, sound, onChallenger, onBet, onCollect, onPlay, onCloseBank, onSeatChanges }) => {
  const [showField, setShowField] = useState(false);
  const [faces, setFaces] = useState<Record<number, string>>({});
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

  // The coin faces are painted once the fonts are in
  useEffect(() => {
    let alive = true;
    paintCoins().then(() => {
      if (!alive) return;
      const next: Record<number, string> = {};
      for (const d of BET_COINS) next[d] = coinImage(d, 104);
      for (const d of BET_NOTES) next[d] = noteImage(d, 148);
      setFaces(next);
    });
    return () => { alive = false; };
  }, []);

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
  const amount = parseAmount(bet);
  const current = Number.isNaN(amount) ? 0 : amount;
  const allInDisabled = !isAllInAllowed(game);
  const limitReached = giroLimitReached(game);
  const tooLittle = game.pot < game.ante;
  const pieceOfPot = Math.max(0, toCurrency(game.pot - game.ante));
  const minBet = minimumBet(game.ante, game.pot);
  const smallUnlocked = isAtLeastMinimum(current, game.ante, game.pot);
  const canAdd = (euros: number) => !hasError && toCurrency(current + euros) <= game.pot + 0.001;
  // A challenger who already played in this giro can't play again, and the bet must reach the minimum
  const alreadyPlayed = !!challengerId && game.playersPlayedThisRound.includes(challengerId);
  const canPlayHand = !!challengerId && !alreadyPlayed && current > 0 && smallUnlocked && !hasError;
  const pieces = current > 0 && Number.isFinite(current) ? piecesFor(current * 100).map(pieceLabel).join(' + ') : '';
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

      <div>
        <div className="flex justify-between items-baseline gap-2 text-sm text-felt-text mb-1">
          {proposal ? (
            <span role="status" data-testid="proposal-notice" className="min-w-0 flex font-semibold text-gold">
              <span className="truncate">{proposal.slice(0, nameEnd)}</span>
              <span className="shrink-0 whitespace-pre">{proposal.slice(nameEnd)}</span>
            </span>
          ) : (
            <span className="min-w-0 truncate">
              Puntata
              {pieces && <span className="ml-1.5 text-xs text-felt-text tabular-nums">{pieces}</span>}
            </span>
          )}
          <button
            onClick={() => onBet('')}
            aria-label={`Puntata ${formatEuro(current)}, tocca per azzerare`}
            className="shrink-0 whitespace-nowrap font-display text-[22px] font-bold text-white tabular-nums"
          >
            {formatEuro(current)}
          </button>
        </div>
        <span aria-live="polite" aria-atomic="true" className="sr-only">Puntata {formatEuro(current)}</span>
        <div className="flex gap-1.5 items-center flex-wrap">
          {BET_COINS.map(d => {
            const locked = SMALL_COINS.includes(d) && !smallUnlocked;
            return (
              <button
                key={d}
                aria-label={`Aggiungi ${formatEuro(d / 100)}`}
                title={locked ? `Si sblocca dalla puntata minima di ${formatEuro(minBet)}` : undefined}
                disabled={locked || !canAdd(d / 100)}
                onClick={() => { tap(8); onBet(addToBet(bet, d / 100)); }}
                className="w-[44px] h-[44px] shrink-0 rounded-full grid place-items-center disabled:opacity-35"
              >
                {faces[d] && <img alt="" src={faces[d]} width={44} height={44} className="drop-shadow-[0_3px_3px_rgba(0,0,0,.45)]" />}
              </button>
            );
          })}
          {BET_NOTES.map(d => (
            <button
              key={d}
              aria-label={`Aggiungi ${formatEuro(d / 100)}`}
              disabled={!canAdd(d / 100)}
              onClick={() => { tap(8); onBet(addToBet(bet, d / 100)); }}
              className="h-[44px] shrink-0 grid place-items-center disabled:opacity-35"
            >
              {faces[d] && <img alt="" src={faces[d]} className="h-[32px] w-auto drop-shadow-[0_3px_3px_rgba(0,0,0,.45)]" />}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 flex-wrap mt-1.5">
          <button className={quick} disabled={tooLittle || hasError} onClick={() => { tap(6); onBet(formatAmountInput(game.ante)); }}>
            Imposta
          </button>
          <button className={quick} disabled={pieceOfPot <= 0 || hasError} onClick={() => { tap(6); onBet(formatAmountInput(pieceOfPot)); }}>
            Banco − imposta
          </button>
          <button
            className={quick}
            disabled={allInDisabled || hasError}
            title={allInDisabled ? 'Non disponibile al primo giro del mazziere' : 'Punta tutto il piatto'}
            onClick={() => { tap(6); onBet(formatAmountInput(game.pot)); }}
          >
            Tutto
          </button>
          <button className={quick} aria-expanded={showField} onClick={() => setShowField(s => !s)}>
            Altro
          </button>
        </div>
        {tooLittle && !hasError && (
          <p className="text-xs text-felt-text mt-1">Il piatto è meno dell'imposta: si può puntare solo il piatto.</p>
        )}
        {showField && (
          <input
            type="text"
            inputMode="decimal"
            value={bet}
            onChange={e => onBet(e.target.value)}
            placeholder="0,00"
            aria-label="Puntata in euro"
            className={`mt-1.5 w-full min-h-[44px] rounded-xl bg-black/30 px-3 text-lg text-white tabular-nums outline-none ${hasError ? 'ring-2 ring-loss' : 'focus:ring-2 focus:ring-gold'}`}
          />
        )}
        {error && (
          <p role="alert" className="text-loss text-sm mt-1 font-medium flex items-center gap-1">
            <AlertTriangle size={14} /> {error}
          </p>
        )}
      </div>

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
        disabled={hasError || locked}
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
