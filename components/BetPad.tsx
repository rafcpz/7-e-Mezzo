import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatAmountInput, formatEuro, toCurrency } from '../balances';
import { haptic } from '../haptics';
import { coinImage, coinsPainted, noteImage, paintCoins } from '../tavolo/coinArt';
import { addToBet, betValue, isAboveMaximum, isAtLeastMinimum, maximumBet, minimumBet } from '../tavolo/bet';

// What builds a bet: the same amount and keys on the dealer's screen (HandControls), on the challenger's own
// phone (ProposalPanel) and with the app's cards (CardBet). They hold no amount: `bet` is its text.

// Coins from 5c to 2 €. 5c and 10c stay locked until the bet reaches the minimum (the ante): it can then be
// refined to 25c, 30c... The banknotes come out only when the bet can hold one.
const BET_COINS = [5, 10, 20, 50, 100, 200] as const;
const BET_NOTES = [500, 1000] as const;
const SMALL_COINS: readonly number[] = [5, 10];

function buttonFaces(): Record<number, string> {
  const faces: Record<number, string> = {};
  for (const d of BET_COINS) faces[d] = coinImage(d, 104);
  for (const d of BET_NOTES) faces[d] = noteImage(d, 148);
  return faces;
}

interface BetProps {
  bet: string;
  onBet: (value: string) => void;
}

/** The amount, with a × beside it that takes it back to nothing. */
export const BetAmount: React.FC<BetProps & { className?: string }> = ({ bet, onBet, className = '' }) => {
  const amount = formatEuro(betValue(bet));
  return (
    <div className={`flex shrink-0 items-center gap-0.5 ${className}`}>
      {betValue(bet) > 0 && (
        <button type="button" aria-label="Azzera la puntata" onClick={() => onBet('')} className="-my-1 grid h-11 w-11 place-items-center rounded-xl text-felt-soft">
          <X size={20} />
        </button>
      )}
      <span data-testid="bet-amount" className="whitespace-nowrap font-display text-figure-lg max-[374px]:text-[28px] leading-none font-bold text-white tabular-nums">{amount}</span>
      <span aria-live="polite" aria-atomic="true" className="sr-only">Puntata {amount}</span>
    </div>
  );
};

/** A dark key with what it does and, under it, how much that is or why it cannot be. */
export const PadKey: React.FC<{ note: string; chosen?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode; className?: string }> = ({ note, chosen = false, disabled, onClick, children, className = '' }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`pad-key min-w-0 rounded-2xl bg-felt-dark px-0.5 leading-tight text-white disabled:text-felt-faint ${chosen ? 'inset-shadow-outline-gold' : 'inset-shadow-hairline'} ${className}`}
  >
    <span className="block whitespace-nowrap text-body font-bold max-[374px]:text-sm">{children}</span>
    {' '}
    <span className="block whitespace-nowrap text-note opacity-90 tabular-nums">{note}</span>
  </button>
);

/** What a key that bets the whole pot says when it cannot. */
export const NO_BANCO = 'dal 2° giro';

interface KeysProps extends BetProps {
  ante: number;
  pot: number;
  allInDisabled: boolean;
  sound: boolean;             // haptic feedback follows the sound setting
  banco?: boolean;            // with «Banco!»: the app's cards have their own keys for it
}

export const BetKeys: React.FC<KeysProps> = ({ bet, onBet, ante, pot, allInDisabled, sound, banco = true }) => {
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

  const current = betValue(bet);
  const minBet = minimumBet(ante, pot);
  const most = maximumBet(ante, pot, !allInDisabled);
  const lessAnte = Math.max(0, toCurrency(pot - ante));
  const smallUnlocked = isAtLeastMinimum(current, ante, pot);
  const notes = BET_NOTES.filter(d => !isAboveMaximum(d / 100, most));
  const key = (d: number, note: boolean) => {
    const locked = SMALL_COINS.includes(d) && !smallUnlocked;
    return (
      <button
        key={d}
        type="button"
        aria-label={`Aggiungi ${formatEuro(d / 100)}`}
        title={locked ? `Si sblocca dalla puntata minima di ${formatEuro(minBet)}` : undefined}
        disabled={locked || isAboveMaximum(current + d / 100, most)}
        onClick={() => { tap(8); onBet(addToBet(bet, d / 100)); }}
        className="pad-coin grid min-w-0 flex-1 place-items-center disabled:opacity-40"
      >
        {faces[d] && <img alt="" src={faces[d]} className={`max-w-full object-contain ${note ? '' : 'aspect-square'} drop-shadow-[0_3px_3px_rgba(0,0,0,.45)]`} />}
      </button>
    );
  };
  const quick = (name: React.ReactNode, value: number, note: string, disabled: boolean) => (
    <PadKey note={note} disabled={disabled} chosen={!disabled && current > 0 && !isAboveMaximum(current, value) && !isAboveMaximum(value, current)} onClick={() => { tap(6); onBet(formatAmountInput(value)); }}>
      {name}
    </PadKey>
  );

  return (
    <>
      {/* With the banknotes too they take the page's margins, so that all stay on one row: a second one would
          change the table's shape */}
      <div className={`flex justify-between ${notes.length ? '-mx-2 gap-0.5' : ''}`}>
        {BET_COINS.map(d => key(d, false))}
        {notes.map(d => key(d, true))}
      </div>
      <div className={`grid gap-2 ${banco ? 'grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)]' : 'grid-cols-2'}`}>
        {quick('Imposta', ante, formatEuro(ante), pot < ante)}
        {quick(`Banco − ${formatEuro(ante)}`, lessAnte, formatEuro(lessAnte), lessAnte < minBet)}
        {banco && quick('Banco!', pot, most < pot ? NO_BANCO : formatEuro(pot), most < pot)}
      </div>
    </>
  );
};
