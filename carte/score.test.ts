import { describe, expect, it } from 'vitest';
import type { Card } from './deck';
import { points, pointsFigure, SEVEN_AND_A_HALF } from './score';

describe('points, in half points', () => {
  const cases: Array<[string, Card[], number]> = [
    ['nothing', [], 0],
    ['the redda alone', ['denari-10'], 14],
    ['redda and a figure', ['denari-10', 'coppe-10'], 15],
    ['redda and a 3', ['denari-10', 'coppe-3'], 14],
    ['redda and a 7', ['denari-10', 'coppe-7'], 15],
    ['redda, 4 and a figure', ['denari-10', 'coppe-4', 'spade-10'], 15],
    ['redda, 5 and 3: over even with half a point', ['denari-10', 'coppe-5', 'spade-3'], 17],
    ['the redda drawn last counts the same', ['coppe-4', 'spade-10', 'denari-10'], 15],
    ['4, a figure and 2', ['bastoni-4', 'coppe-10', 'spade-2'], 13],
    ['5 and 3', ['coppe-5', 'spade-3'], 16],
    ['a fante', ['bastoni-8'], 1],
    ['the seven of denari is a seven like the others', ['denari-7', 'coppe-3'], 20],
  ];
  it.each(cases)('%s', (_name, cards, expected) => expect(points(cards)).toBe(expected));

  it('reads them out', () => {
    expect(SEVEN_AND_A_HALF).toBe(15);
    expect([1, 2, 13, 14, 15, 16, 17].map(pointsFigure)).toEqual(['½', '1', '6½', '7', '7½', '8', '8½']);
  });
});
