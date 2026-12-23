// The sentences both screens say about the cards.
import { pointsText, SEVEN_AND_A_HALF } from './score';

/** «ad Anna», «a Bruno». */
export const to = (name: string): string => (/^[aà]/i.test(name) ? `ad ${name}` : `a ${name}`);

/** «Anna, Bruno e Carla». */
export const listOf = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

export const waitingFor = (names: string[]): string => `Aspettiamo ${listOf(names)}`;

/** The sum of a hand, in half points: «6 e mezzo», «8, sballato». */
export const sum = (half: number): string => `${pointsText(half)}${half > SEVEN_AND_A_HALF ? ', sballato' : ''}`;

export const cardsLeft = (left: number): string => (left === 1 ? 'Resta 1 carta nel mazzo' : `Restano ${left} carte nel mazzo`);
