import { formatAmountInput, parseAmount, toCurrency, validateAmount } from '../balances';
import { isAllInAllowed } from '../gameState';
import type { GameState } from '../types';

/** What the bet field's text is worth: 0 while it is empty or not a number. */
export function betValue(bet: string): number {
  const value = parseAmount(bet);
  return Number.isNaN(value) ? 0 : value;
}

/** The bet field's text plus a coin, written with the Italian comma. An empty or invalid field counts as 0. */
export const addToBet = (bet: string, euros: number): string => formatAmountInput(betValue(bet) + euros);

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

/** Whether a bet can be played as it is: from the smallest one allowed up to `most` (`maximumBet`). */
export const isPlayable = (bet: number, ante: number, pot: number, most: number): boolean =>
  bet > 0 && isAtLeastMinimum(bet, ante, pot) && !isAboveMaximum(bet, most);

/** «Banco!», however the amount was put together: it is worth a fanfare. */
export const isWholePot = (cents: number, pot: number): boolean => cents > 0 && cents === Math.round(pot * 100);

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
