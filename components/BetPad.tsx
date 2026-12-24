import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { formatAmountInput, formatEuro, toCurrency } from '../balances';
import { haptic } from '../haptics';
import { coinImage, coinsPainted, noteImage, paintCoins } from '../tavolo/coinArt';
import { NOTE_MM } from '../tavolo/coinPhysics';
import { addToBet, betValue, isAboveMaximum, isAtLeastMinimum, maximumBet, minimumBet, pieceLabel, piecesFor } from '../tavolo/bet';

// The keys that build a bet: the dealer's screen (HandControls) and the challenger's own phone
// (ProposalPanel) use the same ones. It holds no amount: `bet` is the text of the bet field.

// Coins from 5c to 2 €, then the 5 € and 10 € banknotes. 5c and 10c stay locked
// until the bet reaches the minimum (the ante): you can then refine it to 25c, 30c...
const BET_COINS = [5, 10, 20, 50, 100, 200] as const;
const BET_NOTES = [500, 1000] as const;
const SMALL_COINS: readonly number[] = [5, 10];
const NOTE_HEIGHT = 32;

// All four on one row wherever the controls are at least 300px wide, also beside the table on a phone held sideways:
// a second row would change the table's shape (--keys in index.css)
const quick = 'min-h-[44px] min-w-[44px] rounded-full px-1.5 @min-[316px]:px-2 @min-[332px]:px-2.5 @min-[348px]:px-3 text-sm font-semibold bg-porcelain text-ink disabled:opacity-40';

function buttonFaces(): Record<number, string> {
  const faces: Record<number, string> = {};
  for (const d of BET_COINS) faces[d] = coinImage(d, 104);
  for (const d of BET_NOTES) faces[d] = noteImage(d, 148);
  return faces;
}

interface Props {
  bet: string;
  onBet: (value: string) => void;
  error: string | null;
  ante: number;
  pot: number;
  allInDisabled: boolean;
  sound: boolean;             // haptic feedback follows the sound setting
  notice?: React.ReactNode;   // stays mounted at the start of that row (it may hold a live region)...
  noticed?: boolean;          // ...and takes the place of "Puntata" and its pieces while it says something
  collapsed?: boolean;        // the bet is settled: no keys, and the amount is not a button
  action?: React.ReactNode;   // beside the settled amount: «Modifica»
  // Whether "Altro" is open, when the caller must keep it while this component is not on screen
  field?: [boolean, React.Dispatch<React.SetStateAction<boolean>>];
}

export const BetPad: React.FC<Props> = ({ bet, onBet, error, ante, pot, allInDisabled, sound, notice, noticed = false, collapsed = false, action, field }) => {
  const ownField = useState(false);
  const [showField, setShowField] = field ?? ownField;
  // Already painted (the plate paints them too): no blank buttons for a frame
  const [faces, setFaces] = useState<Record<number, string>>(() => (coinsPainted() ? buttonFaces() : {}));
  const tap = (ms: number) => haptic(ms, sound);

  // The coin faces are painted once the fonts are in
  useEffect(() => {
    let alive = true;
    paintCoins().then(() => {
      if (alive) setFaces(buttonFaces());
    });
    return () => { alive = false; };
  }, []);

  const hasError = !!error;
  const current = betValue(bet);
  const tooLittle = pot < ante;
  const pieceOfPot = Math.max(0, toCurrency(pot - ante));
  const minBet = minimumBet(ante, pot);
  const most = maximumBet(ante, pot, !allInDisabled);
  const smallUnlocked = isAtLeastMinimum(current, ante, pot);
  const canAdd = (euros: number) => !hasError && !isAboveMaximum(current + euros, most);
  const pieces = current > 0 && Number.isFinite(current) ? piecesFor(current * 100).map(pieceLabel).join(' + ') : '';

  return (
    <div>
      <div className={`flex gap-2 text-sm text-felt-text mb-1 ${collapsed ? 'flex-wrap items-center' : 'justify-between items-baseline'}`}>
        {notice}
        {!noticed && (
          <span className="min-w-0 truncate">
            Puntata
            {pieces && <span className="ml-1.5 text-xs text-felt-text tabular-nums">{pieces}</span>}
          </span>
        )}
        {collapsed ? (
          // The amount and «Modifica» go to a second row together when they do not fit beside the notice
          <div className="flex flex-1 items-center justify-between gap-3">
            <span className="whitespace-nowrap font-display text-figure-lg leading-none font-bold text-white tabular-nums">
              <span className="sr-only">Puntata </span>
              <span data-testid="bet-amount">{formatEuro(current)}</span>
            </span>
            {action}
          </div>
        ) : (
          <button
            data-testid="bet-amount"
            onClick={() => onBet('')}
            aria-label={`Puntata ${formatEuro(current)}, tocca per azzerare`}
            // Drawn small: the tap may also fall on the room above and below it
            className="relative shrink-0 whitespace-nowrap font-display text-figure font-bold text-white tabular-nums after:absolute after:inset-x-0 after:-top-2.5 after:-bottom-1 after:content-['']"
          >
            {formatEuro(current)}
          </button>
        )}
      </div>
      <span aria-live="polite" aria-atomic="true" className="sr-only">Puntata {formatEuro(current)}</span>
      {!collapsed && <>
      <div className="flex gap-1.5 items-center flex-wrap">
        {BET_COINS.map(d => {
          const coinLocked = SMALL_COINS.includes(d) && !smallUnlocked;
          return (
            <button
              key={d}
              aria-label={`Aggiungi ${formatEuro(d / 100)}`}
              title={coinLocked ? `Si sblocca dalla puntata minima di ${formatEuro(minBet)}` : undefined}
              disabled={coinLocked || !canAdd(d / 100)}
              onClick={() => { tap(8); onBet(addToBet(bet, d / 100)); }}
              className="w-[44px] h-[44px] shrink-0 rounded-full grid place-items-center disabled:opacity-40"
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
            // The note's width before its face is painted, so nothing below moves when it is
            style={{ width: Math.round((NOTE_HEIGHT * NOTE_MM[d].w) / NOTE_MM[d].h) }}
            className="h-[44px] shrink-0 grid place-items-center disabled:opacity-40"
          >
            {faces[d] && <img alt="" src={faces[d]} className="h-[32px] w-auto drop-shadow-[0_3px_3px_rgba(0,0,0,.45)]" />}
          </button>
        ))}
      </div>
      <div className="@container flex gap-1.5 flex-wrap mt-1.5">
        <button className={quick} disabled={tooLittle || hasError} onClick={() => { tap(6); onBet(formatAmountInput(ante)); }}>
          Imposta
        </button>
        <button className={quick} disabled={pieceOfPot < minBet || hasError} onClick={() => { tap(6); onBet(formatAmountInput(pieceOfPot)); }}>
          Banco − imposta
        </button>
        <button
          className={quick}
          disabled={most < pot || hasError}
          title={most < pot ? 'Non disponibile al primo giro del mazziere' : 'Punta tutto il piatto'}
          onClick={() => { tap(6); onBet(formatAmountInput(pot)); }}
        >
          Banco!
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
      </>}
      {error && (
        <p role="alert" className="text-loss text-sm mt-1 font-medium flex items-center gap-1">
          <AlertTriangle size={14} /> {error}
        </p>
      )}
    </div>
  );
};
