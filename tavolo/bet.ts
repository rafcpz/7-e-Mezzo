import { formatAmountInput, formatEuro, isApproximatelyZero, parseAmount, toCurrency, validateAmount } from '../balances';
import { isAllInAllowed } from '../gameState';
import type { GameState } from '../types';
import { toCoins, type Denom } from './coinPhysics';

/** What the bet field's text is worth: 0 while it is empty or not a number. */
export function betValue(bet: string): number {
  const value = parseAmount(bet);
  return Number.isNaN(value) ? 0 : value;
}

/** The bet field's text plus a coin, written with the Italian comma. An empty or invalid field counts as 0. */
export const addToBet = (bet: string, euros: number): string => formatAmountInput(betValue(bet) + euros);

/** Why this text can't be the bet, as shown under the field; null when it can, or nothing is typed yet.
    `most` is the largest bet allowed (`maximumBet`). */
export function betError(bet: string, pot: number, most = pot): string | null {
  const invalid = validateAmount(bet);
  if (invalid) return invalid;
  const amount = betValue(bet);
  // A small tolerance for a typed "all in"
  if (amount > pot && !isApproximatelyZero(amount - pot)) return 'La puntata non può superare il piatto!';
  return most < pot && isAboveMaximum(amount, most) ? `Al primo giro si punta al massimo ${formatEuro(most)}` : null;
}

/** The smallest bet allowed: the ante, or the whole pot when the pot is lower than the ante. */
export const minimumBet = (ante: number, pot: number): number => toCurrency(Math.min(ante, pot));

/** The largest bet allowed: the whole pot, or the pot less the ante while «Banco!» is forbidden (the dealer's
    first giro). Never below the minimum bet, or a low pot would leave nobody able to play. */
export const maximumBet = (ante: number, pot: number, allInAllowed: boolean): number =>
  allInAllowed ? pot : Math.max(minimumBet(ante, pot), toCurrency(pot - ante));

/** Whether a bet goes over the largest one allowed, compared in whole cents. */
export const isAboveMaximum = (bet: number, most: number): boolean => Math.round(bet * 100) > Math.round(most * 100);

/** Whether a bet has reached the minimum (with float tolerance): from here 5 and 10 cent coins unlock. */
export const isAtLeastMinimum = (bet: number, ante: number, pot: number): boolean => bet + 0.001 >= minimumBet(ante, pot);

/** What to say while the bet is below the minimum (`bet` is its value, 0 while empty); null once it is not. */
export function minimumHint(bet: number, ante: number, pot: number): string | null {
  const reached = isAtLeastMinimum(bet, ante, pot);
  if (bet > 0 && reached) return null;
  const hint = `Punta almeno ${formatEuro(minimumBet(ante, pot))}`;
  return bet <= 0 && !reached ? `${hint}: poi si sbloccano anche 5c e 10c` : hint;
}

/** The coins and banknotes a bet is made of, e.g. 25c → [20, 5]. */
export const piecesFor = (cents: number): Denom[] => toCoins(Math.round(cents), Infinity);

/** Short label of a piece: "20c", "1 €", "5 €". */
export const pieceLabel = (d: Denom): string => (d >= 100 ? `${d / 100} €` : `${d}c`);

export const isCents = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0;

/** Whether this bet from a phone is allowed: the selected challenger's own, within the table's limits. */
export function isValidBet(playerId: string, amountCents: number, state: GameState, challengerId: string): boolean {
  if (!state.roundActive || playerId !== challengerId || playerId === state.currentDealerId) return false;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.away || state.playersPlayedThisRound.includes(playerId)) return false;
  if (!isCents(amountCents) || validateAmount(formatAmountInput(amountCents / 100)) !== null) return false;
  return isAtLeastMinimum(amountCents / 100, state.ante, state.pot)
    && !isAboveMaximum(amountCents / 100, maximumBet(state.ante, state.pot, isAllInAllowed(state)));
}
