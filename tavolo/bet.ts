import { formatAmountInput, parseAmount, toCurrency } from '../balances';
import { toCoins, type Denom } from './coinPhysics';

/** The bet field's text plus a coin, written with the Italian comma. An empty or invalid field counts as 0. */
export function addToBet(bet: string, euros: number): string {
  const current = parseAmount(bet);
  return formatAmountInput((Number.isNaN(current) ? 0 : current) + euros);
}

/** The smallest bet allowed: the ante, or the whole pot when the pot is lower than the ante. */
export const minimumBet = (ante: number, pot: number): number => toCurrency(Math.min(ante, pot));

/** Whether a bet has reached the minimum (with float tolerance): from here 5 and 10 cent coins unlock. */
export const isAtLeastMinimum = (bet: number, ante: number, pot: number): boolean => bet + 0.001 >= minimumBet(ante, pot);

/** The coins and banknotes a bet is made of, e.g. 25c → [20, 5]. */
export const piecesFor = (cents: number): Denom[] => toCoins(Math.round(cents), Infinity);

/** Short label of a piece: "20c", "1 €", "5 €". */
export const pieceLabel = (d: Denom): string => (d >= 100 ? `${d / 100} €` : `${d}c`);
