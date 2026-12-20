import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { GameState } from '../types';
import { formatAmountInput, formatEuro, parseAmount, toCurrency } from '../balances';
import { coinImage, paintCoins } from '../tavolo/coinArt';
import { addToBet } from '../tavolo/bet';

const BET_COINS = [20, 50, 100, 200] as const;

const chip = 'min-h-[44px] rounded-full px-4 py-2.5 text-base font-semibold bg-porcelain text-ink aria-pressed:bg-gold disabled:bg-white/10 disabled:text-white/45';
const quick = 'min-h-[44px] rounded-full px-3.5 text-sm font-semibold bg-porcelain text-ink disabled:opacity-35';

interface Props {
  game: GameState;
  challengerId: string;
  bet: string;
  error: string | null;
  onChallenger: (id: string) => void;
  onBet: (value: string) => void;
  onCollect: () => void;
  onPlay: (winner: 'player' | 'dealer') => void;
  onCloseBank: () => void;
}

export const HandControls: React.FC<Props> = ({ game, challengerId, bet, error, onChallenger, onBet, onCollect, onPlay, onCloseBank }) => {
  const [showField, setShowField] = useState(false);
  const [faces, setFaces] = useState<Record<number, string>>({});

  // The coin faces are painted once the fonts are in
  useEffect(() => {
    let alive = true;
    paintCoins().then(() => {
      if (alive) setFaces(Object.fromEntries(BET_COINS.map(d => [d, coinImage(d, 104)])));
    });
    return () => { alive = false; };
  }, []);

  if (!game.roundActive) {
    return (
      <div className="mt-auto pt-3">
        <button onClick={onCollect} className="w-full min-h-[64px] rounded-2xl bg-porcelain text-ink text-lg font-bold">
          Raccogli le puntate ({formatEuro(toCurrency(game.players.length * game.ante))})
        </button>
      </div>
    );
  }

  const challenger = game.players.find(p => p.id === challengerId);
  const challengers = game.players.filter(p => p.id !== game.currentDealerId);
  const hasError = !!error;
  const amount = parseAmount(bet);
  const current = Number.isNaN(amount) ? 0 : amount;
  const allInDisabled = game.gameRound === 1;
  const tooLittle = game.pot < game.ante;
  const pieceOfPot = Math.max(0, toCurrency(game.pot - game.ante));
  // A challenger who already played in this giro can't play again
  const canPlayHand = !!challengerId && !game.playersPlayedThisRound.includes(challengerId) && !!bet && !hasError;

  return (
    <div className="mt-auto pt-3 flex flex-col gap-3">
      <div>
        <div className="text-sm text-[#B5D3BF] mb-1.5">Chi gioca</div>
        <div className="flex flex-wrap gap-2">
          {challengers.map(p => {
            const done = game.playersPlayedThisRound.includes(p.id);
            return (
              <button key={p.id} className={chip} aria-pressed={challengerId === p.id} disabled={done} onClick={() => onChallenger(p.id)}>
                {p.name}{done ? ' ✓' : ''}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex justify-between items-baseline text-sm text-[#B5D3BF] mb-1.5">
          <span>Puntata</span>
          <button
            onClick={() => onBet('')}
            aria-label={`Puntata ${formatEuro(current)}, tocca per azzerare`}
            className="font-display text-[22px] font-bold text-white tabular-nums"
          >
            {formatEuro(current)}
          </button>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          {BET_COINS.map(d => (
            <button
              key={d}
              aria-label={`Aggiungi ${formatEuro(d / 100)}`}
              disabled={hasError || toCurrency(current + d / 100) > game.pot + 0.001}
              onClick={() => onBet(addToBet(bet, d / 100))}
              className="w-[52px] h-[52px] shrink-0 rounded-full grid place-items-center disabled:opacity-35"
            >
              {faces[d] && <img alt="" src={faces[d]} width={52} height={52} className="drop-shadow-[0_3px_3px_rgba(0,0,0,.45)]" />}
            </button>
          ))}
        </div>
        <div className="flex gap-2 flex-wrap mt-2">
          <button className={quick} disabled={tooLittle || hasError} onClick={() => onBet(formatAmountInput(game.ante))}>
            Ante
          </button>
          <button className={quick} disabled={tooLittle || hasError} onClick={() => onBet(formatAmountInput(pieceOfPot))}>
            Piatto − ante
          </button>
          <button
            className={quick}
            disabled={allInDisabled || hasError}
            title={allInDisabled ? 'Non disponibile al primo giro del mazziere' : 'Punta tutto il piatto'}
            onClick={() => onBet(formatAmountInput(game.pot))}
          >
            Tutto
          </button>
          <button className={quick} aria-expanded={showField} onClick={() => setShowField(s => !s)}>
            Altro
          </button>
        </div>
        {showField && (
          <input
            type="text"
            inputMode="decimal"
            value={bet}
            onChange={e => onBet(e.target.value)}
            placeholder="0,00"
            aria-label="Puntata in euro"
            className={`mt-2 w-full min-h-[44px] rounded-xl bg-black/30 px-3 text-lg text-white tabular-nums outline-none ${hasError ? 'ring-2 ring-loss' : 'focus:ring-2 focus:ring-gold'}`}
          />
        )}
        {error && (
          <p role="alert" className="text-loss text-sm mt-1.5 font-medium flex items-center gap-1">
            <AlertTriangle size={14} /> {error}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={() => onPlay('dealer')}
          disabled={!canPlayHand}
          className="min-h-[64px] rounded-2xl bg-porcelain text-ink font-bold text-lg flex flex-col items-center justify-center disabled:opacity-40"
        >
          Vince il banco<small className="font-medium text-[13px] opacity-80">paga nel piatto</small>
        </button>
        <button
          onClick={() => onPlay('player')}
          disabled={!canPlayHand}
          className="min-h-[64px] rounded-2xl bg-[#0E2E1D] text-white font-bold text-lg flex flex-col items-center justify-center shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25)] disabled:opacity-40"
        >
          <span className="truncate max-w-full px-1">Vince {challenger ? challenger.name : 'lo sfidante'}</span>
          <small className="font-medium text-[13px] opacity-80">prende dal piatto</small>
        </button>
      </div>

      <button
        onClick={onCloseBank}
        disabled={hasError}
        className="self-center text-[15px] font-medium text-[#CFE5D6] underline underline-offset-4 p-1.5 disabled:opacity-50"
      >
        Chiudi banco e passa il mazzo
      </button>
    </div>
  );
};

