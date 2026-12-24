// The sentences both screens say about the cards.
import { formatBalance, formatEuro } from '../balances';
import { isWholePot } from '../tavolo/bet';
import { SEVEN_AND_A_HALF } from './score';

/** «ad Anna», «a Bruno». */
export const to = (name: string): string => (/^[aà]/i.test(name) ? `ad ${name}` : `a ${name}`);

/** «Anna, Bruno e Carla». */
export const listOf = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

export const waitingFor = (names: string[]): string => `Aspettiamo ${listOf(names)}`;

/** What a hand is worth (in half points), as it is read aloud: «6 punti e mezzo», «8 punti, sballato». */
export const spokenPoints = (half: number): string => {
  const whole = Math.floor(half / 2);
  const points = whole === 0 ? 'mezzo punto' : `${whole} ${whole === 1 ? 'punto' : 'punti'}${half % 2 ? ' e mezzo' : ''}`;
  return `${points}${half > SEVEN_AND_A_HALF ? ', sballato' : ''}`;
};

/** The bet of an open hand, once it is made. */
export function stakeText(
  hand: { challengerId: string | null; betCents: number | null },
  pot: number,
  nameOf: (id: string | null) => string,
  meId: string | null,
): string {
  if (hand.betCents === null) return '';
  const who = meId !== null && hand.challengerId === meId ? 'Hai' : `${nameOf(hand.challengerId)} ha`;
  return `${who} puntato ${formatEuro(hand.betCents / 100)}${isWholePot(hand.betCents, pot) ? ': tutto il banco' : ''}`;
}

/** How a hand ended, as the phone of `meId` says it. */
export function outcomeText(
  hand: { outcome: 'player' | 'dealer' | null; challengerId: string | null; betCents: number | null },
  nameOf: (id: string | null) => string,
  meId: string | null,
): string {
  const won = hand.outcome === 'player';
  const mine = meId !== null && hand.challengerId === meId;
  const amount = formatBalance(((won ? 1 : -1) * (hand.betCents ?? 0)) / 100);
  if (won) return `${mine ? 'Vinci tu' : `Vince ${nameOf(hand.challengerId)}`}: ${amount}`;
  return `Vince il banco: ${mine ? '' : `${nameOf(hand.challengerId)} `}${amount}`;
}
