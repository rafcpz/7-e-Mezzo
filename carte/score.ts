// How much a hand is worth, always in whole half points (7 and a half = 15), never in decimals.
import { MATTA, rankOf, type Card } from './deck';

export const SEVEN_AND_A_HALF = 15;

// What the matta can be worth, best first: 7 down to 1, then half a point
const MATTA_VALUES = [14, 12, 10, 8, 6, 4, 2, 1];

/** The matta beside cards worth `others`: the value that comes closest to 7 and a half without going over. */
export const withMatta = (others: number): number =>
  others + (MATTA_VALUES.find((v) => others + v <= SEVEN_AND_A_HALF) ?? 1);

export const halfPoints = (card: Card): number => (rankOf(card) > 7 ? 1 : rankOf(card) * 2);

export function points(cards: readonly Card[]): number {
  const others = cards.filter((c) => c !== MATTA).reduce((sum, c) => sum + halfPoints(c), 0);
  return cards.includes(MATTA) ? withMatta(others) : others;
}

/** «mezzo», «7», «6 e mezzo». */
export function pointsText(half: number): string {
  if (half === 1) return 'mezzo';
  const whole = Math.floor(half / 2);
  return half % 2 === 0 ? `${whole}` : `${whole} e mezzo`;
}
