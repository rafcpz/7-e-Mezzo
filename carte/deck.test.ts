import { describe, expect, it } from 'vitest';
import { cardName, cryptoInt, FULL_DECK, isCard, MATTA, shuffle } from './deck';

describe('the deck', () => {
  it('has 40 different cards, the matta among them', () => {
    expect(FULL_DECK).toHaveLength(40);
    expect(new Set(FULL_DECK).size).toBe(40);
    expect(MATTA).toBe('denari-7');
    expect(FULL_DECK).toContain(MATTA);
  });

  it('shuffles into the same 40 cards without touching its input', () => {
    const before = [...FULL_DECK];
    const mixed = shuffle(FULL_DECK, cryptoInt);
    expect(FULL_DECK).toEqual(before);
    expect([...mixed].sort()).toEqual([...before].sort());
    expect(shuffle(['denari-1', 'denari-2', 'denari-3'], () => 0)).toEqual(['denari-2', 'denari-3', 'denari-1']);
  });

  it('draws whole numbers evenly', () => {
    const seen = [0, 0, 0];
    for (let i = 0; i < 3000; i++) seen[cryptoInt(3)]++;
    expect(seen).toHaveLength(3);
    expect(seen[0] + seen[1] + seen[2]).toBe(3000);
    for (const n of seen) expect(n).toBeGreaterThan(800);
  });

  it('tells a card from anything else', () => {
    expect(FULL_DECK.every(isCard)).toBe(true);
    for (const x of ['denari-0', 'denari-11', 'cuori-3', 'denari-07', '', null, 7, {}]) expect(isCard(x)).toBe(false);
  });

  it('names the cards in Italian', () => {
    expect(cardName('denari-7')).toBe('Sette di denari, matta');
    expect(cardName('coppe-8')).toBe('Fante di coppe');
    expect(cardName('spade-1')).toBe('Asso di spade');
    expect(new Set(FULL_DECK.map(cardName)).size).toBe(40);
  });
});
