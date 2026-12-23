import { describe, expect, it } from 'vitest';
import type { Card } from './deck';
import { points, pointsText, SEVEN_AND_A_HALF } from './score';

describe('points, in half points', () => {
  const cases: Array<[string, Card[], number]> = [
    ['nothing', [], 0],
    ['the matta alone', ['denari-7'], 14],
    ['matta and a figure', ['denari-7', 'coppe-10'], 15],
    ['matta and a 3', ['denari-7', 'coppe-3'], 14],
    ['matta and a 7', ['denari-7', 'coppe-7'], 15],
    ['matta, 4 and a figure', ['denari-7', 'coppe-4', 'spade-10'], 15],
    ['matta, 5 and 3: over even with half a point', ['denari-7', 'coppe-5', 'spade-3'], 17],
    ['the matta drawn last counts the same', ['coppe-4', 'spade-10', 'denari-7'], 15],
    ['4, a figure and 2', ['bastoni-4', 'coppe-10', 'spade-2'], 13],
    ['5 and 3', ['coppe-5', 'spade-3'], 16],
    ['a fante', ['bastoni-8'], 1],
    ['another seven is no matta', ['coppe-7'], 14],
  ];
  it.each(cases)('%s', (_name, cards, expected) => expect(points(cards)).toBe(expected));

  it('reads them out', () => {
    expect(SEVEN_AND_A_HALF).toBe(15);
    expect([1, 2, 13, 14, 15, 16, 17].map(pointsText)).toEqual(['mezzo', '1', '6 e mezzo', '7', '7 e mezzo', '8', '8 e mezzo']);
  });
});
