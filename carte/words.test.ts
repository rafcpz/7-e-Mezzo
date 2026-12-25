import { describe, expect, it } from 'vitest';
import type { Card } from './deck';
import { burnedText, reddaIsOut } from './words';

const nameOf = (id: string | null) => ({ a: 'Anna', m: 'Marco' })[id ?? ''] ?? '';
const hand = (challenger: Card[], dealer: Card[] = []) => ({ challengerId: 'a', dealerId: 'm', burned: { challenger, dealer } });

describe('burnedText', () => {
  it('says who burned a 4, and how many', () => {
    expect(burnedText(hand([]), nameOf, null)).toBe('');
    expect(burnedText(hand(['coppe-4']), nameOf, null)).toBe('Anna ha bruciato un 4');
    expect(burnedText(hand(['coppe-4', 'spade-4']), nameOf, 'm')).toBe('Anna ha bruciato due 4');
    expect(burnedText(hand(['coppe-4'], ['spade-4']), nameOf, 'a')).toBe('Hai bruciato un 4 · Marco ha bruciato un 4');
    expect(burnedText(hand(['coppe-4'], ['spade-4', 'bastoni-4', 'denari-4']), nameOf, 'm')).toBe('Anna ha bruciato un 4 · Hai bruciato tre 4');
  });
});

describe('reddaIsOut', () => {
  it('is said at the end of the hand, whoever had it', () => {
    const over = { phase: 'done', challenger: ['coppe-3'] as (Card | null)[], dealer: ['denari-10'] as (Card | null)[] };
    expect(reddaIsOut(over)).toBe(true);
    expect(reddaIsOut({ ...over, dealer: ['denari-7'], challenger: ['spade-2', 'denari-10'] })).toBe(true);
    expect(reddaIsOut({ ...over, dealer: ['denari-7'] })).toBe(false);
    expect(reddaIsOut({ ...over, phase: 'dealer' })).toBe(false);
  });
});
