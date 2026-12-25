import { describe, expect, it } from 'vitest';
import { cardName, cryptoInt, FULL_DECK, isCard, mixDeck, REDDA, shuffle } from './deck';

describe('the deck', () => {
  it('has 40 different cards, the redda among them', () => {
    expect(FULL_DECK).toHaveLength(40);
    expect(new Set(FULL_DECK).size).toBe(40);
    expect(REDDA).toBe('denari-10');
    expect(FULL_DECK).toContain(REDDA);
  });

  it('shuffles into the same 40 cards without touching its input', () => {
    const before = [...FULL_DECK];
    const mixed = shuffle(FULL_DECK, cryptoInt);
    expect(FULL_DECK).toEqual(before);
    expect([...mixed].sort()).toEqual([...before].sort());
    expect(shuffle(['denari-1', 'denari-2', 'denari-3'], () => 0)).toEqual(['denari-2', 'denari-3', 'denari-1']);
  });

  it('mixes a whole deck where the redda is never the last card', () => {
    for (const random of [() => 0, (below: number) => below - 1]) {
      const mixed = mixDeck(random);
      expect([...mixed].sort()).toEqual([...FULL_DECK].sort());
      expect(mixed[39]).not.toBe(REDDA);
    }
  });

  // Each card must be as likely as any other in each place, but for the redda in the last one; and so must
  // each pair of neighbours, which a shuffle that leaves stretches of the old order would give away.
  it('leaves no trace of the order, by chi-square', () => {
    const times = 20000;
    // A repeatable source (mulberry32): the test never fails by bad luck
    let seed = 20261225;
    const random = (below: number) => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * below);
    };
    const index = new Map(FULL_DECK.map((c, i) => [c, i]));
    const redda = index.get(REDDA)!;
    const places = Array.from({ length: 40 }, () => new Array<number>(40).fill(0));
    const pairs = Array.from({ length: 40 }, () => new Array<number>(40).fill(0));
    for (let n = 0; n < times; n++) {
      const mixed = mixDeck(random).map((c) => index.get(c)!);
      mixed.forEach((c, place) => {
        places[c][place]++;
        if (place > 0) pairs[mixed[place - 1]][c]++;
      });
    }
    expect(places[redda][39]).toBe(0);
    let chi = 0;
    for (let c = 0; c < 40; c++) {
      for (let place = 0; place < 40; place++) {
        if (c === redda && place === 39) continue;
        // The redda has 39 places; the others share evenly what it leaves
        const expected = c === redda ? times / 39 : place === 39 ? times / 39 : (times * (1 - 1 / 39)) / 39;
        chi += (places[c][place] - expected) ** 2 / expected;
      }
    }
    // Each cell adds 1 less its probability: 1599 cells, 40 places that add up to 1. Its deviation is about 57
    expect(Math.abs(chi - 1559)).toBeLessThan(5 * 57);
    let chiPairs = 0;
    for (let a = 0; a < 40; a++) {
      if (a === redda) continue; // it always has a card after it: another share
      for (let b = 0; b < 40; b++) {
        if (a === b || b === redda) continue;
        const expected = (times * 38) / 39 ** 2; // 39 pairs in a deck, less the two sides of the redda
        chiPairs += (pairs[a][b] - expected) ** 2 / expected;
      }
    }
    expect(chiPairs / (39 * 38)).toBeGreaterThan(0.8);
    expect(chiPairs / (39 * 38)).toBeLessThan(1.2);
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
    expect(cardName('denari-10')).toBe('Re di denari, redda');
    expect(cardName('denari-7')).toBe('Sette di denari');
    expect(cardName('coppe-8')).toBe('Fante di coppe');
    expect(cardName('spade-1')).toBe('Asso di spade');
    expect(new Set(FULL_DECK.map(cardName)).size).toBe(40);
  });
});
