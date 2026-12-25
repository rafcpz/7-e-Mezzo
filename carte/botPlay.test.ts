import { describe, expect, it } from 'vitest';
import { createGameState } from '../gameState';
import type { GameState } from '../types';
import { BOT_STYLES, type BotStyle } from './bots';
import { botView, closesBank, decide } from './botPlay';
import { FULL_DECK, REDDA, type Card } from './deck';
import type { CardsState, Hand } from './hand';

// A repeatable source, good enough to see every branch
const source = (seed = 1) => (below: number) => { seed = (seed * 48271) % 2147483647; return seed % below; };

const game = (over: Partial<GameState> = {}): GameState => {
  let n = 0;
  return { ...createGameState(['Banco', 'Sfida', 'Terzo'], 0.2, { allowAllInFirstGiro: false, giriPerDealer: 3 }, () => `p${++n}`), roundActive: true, pot: 4, ...over };
};
const table = (hand: Partial<Hand>): CardsState => {
  const h: Hand = { id: 'h', dealerId: 'p1', challengerId: 'p2', phase: 'challenger', betCents: 20, challenger: ['coppe-1'], dealer: ['spade-1'], burned: { challenger: [], dealer: [] }, outcome: null, ...hand };
  if (h.phase === 'bet') h.betCents = null;
  return { deck: FULL_DECK.filter((c) => ![...h.challenger, ...h.dealer, ...h.burned.challenger, ...h.burned.dealer].includes(c)), discards: [], step: 3, reshuffle: false, voided: false, hand: h };
};
const choices = (style: BotStyle, cards: CardsState, id: string, state = game(), times = 400) => {
  const random = source();
  const view = botView(state, cards, id)!;
  return Array.from({ length: times }, () => decide(view, style, random));
};
const share = (list: { kind: string }[], kind: string) => list.filter((a) => a.kind === kind).length / list.length;
const bets = (style: BotStyle, card: Card, state = game()) =>
  choices(style, table({ phase: 'bet', challenger: [card] }), 'p2', state).map((a) => (a.kind === 'bet' ? a.cents : NaN));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('«Carta» or «Sto»', () => {
  const four: Card[] = ['coppe-4'];
  const six: Card[] = ['coppe-6'];
  it.each([
    ['prudente', ['coppe-4', 'spade-10'] as Card[], four],
    ['equilibrato', ['coppe-5'] as Card[], four],
    ['spericolato', six, ['coppe-5'] as Card[]],
  ])('%s mostly stops from its own measure, and not always', (style, stops, goes) => {
    const at = share(choices(style as BotStyle, table({ challenger: stops }), 'p2'), 'stand');
    const below = share(choices(style as BotStyle, table({ challenger: goes }), 'p2'), 'card');
    expect(at).toBeGreaterThan(0.8);
    expect(below).toBeGreaterThan(0.8);
    expect(at).toBeLessThan(1);
  });

  it.each(BOT_STYLES)('%s: with 3 or less another card, with 7 or the redda never', (style) => {
    expect(share(choices(style, table({ challenger: ['coppe-3'] }), 'p2'), 'card')).toBe(1);
    expect(share(choices(style, table({ challenger: ['coppe-7'] }), 'p2'), 'stand')).toBe(1);
    expect(share(choices(style, table({ challenger: [REDDA] }), 'p2'), 'stand')).toBe(1);
  });
});

describe('the bet', () => {
  it.each(BOT_STYLES)('%s stays within the limits with any card, pot and ante', (style) => {
    for (const card of ['coppe-10', 'coppe-3', 'coppe-6', 'coppe-7', REDDA] as Card[]) {
      for (const [ante, pot] of [[0.2, 4], [0.2, 0.05], [0.5, 0.33], [0.33, 0.99], [1, 1.03], [0.2, 0.2], [0.2, 0.22], [0.2, 0.5]]) {
        for (const gameRound of [1, 2]) {
          const min = Math.round(Math.min(ante, pot) * 100);
          // «Banco!» is forbidden in the first giro: the ante stays in the pot, if it is not too low for that
          const max = gameRound === 1 ? Math.max(min, Math.round((pot - ante) * 100)) : Math.round(pot * 100);
          for (const cents of bets(style, card, game({ ante, pot, gameRound }))) {
            expect(Number.isInteger(cents)).toBe(true);
            expect(cents).toBeGreaterThanOrEqual(min);
            expect(cents).toBeLessThanOrEqual(max);
            if (cents !== min && cents !== max) expect(cents % 5).toBe(0);
          }
        }
      }
    }
  });

  it('they are told apart by how much they bet', () => {
    const [low, mid, high] = BOT_STYLES.map((s) => mean(bets(s, 'coppe-7')));
    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThan(high);
    expect(share(bets('prudente', 'coppe-3').map((c) => ({ kind: c === 20 ? 'min' : 'more' })), 'min')).toBeGreaterThan(0.9);
    const weak = bets('spericolato', 'coppe-4'); // sometimes a bluff
    expect(Math.max(...weak)).toBeGreaterThanOrEqual(100);
    expect(mean(weak)).toBeLessThan(high);
  });

  it('only the bold one bets everything, only with a 7 or the redda, when it is allowed', () => {
    const later = game({ gameRound: 2 });
    for (const card of ['coppe-7', REDDA] as Card[]) expect(bets('spericolato', card, later)).toContain(400);
    expect(bets('spericolato', 'coppe-6', later)).not.toContain(400);
    expect(bets('equilibrato', 'coppe-7', later)).not.toContain(400);
  });
});

describe('the bank', () => {
  const bank = (dealer: Card[], challenger: Card[], style: BotStyle = 'equilibrato') =>
    choices(style, table({ phase: 'dealer', dealer, challenger }), 'p1', game(), 40);

  it.each(BOT_STYLES)('%s against 7 and a half on show never stops, whatever it holds', (style) => {
    for (const dealer of [['spade-10'], ['spade-1'], ['spade-2', 'spade-5'], ['spade-7'], [REDDA]] as Card[][]) {
      expect(share(bank(dealer, ['coppe-7', 'coppe-10'], style), 'card')).toBe(1);
    }
  });

  it.each(BOT_STYLES)('%s stops when it can no longer be beaten, and goes on with next to nothing', (style) => {
    expect(share(bank(['spade-7'], ['coppe-3'], style), 'stand')).toBe(1);
    expect(share(bank(['spade-10'], ['coppe-3'], style), 'card')).toBe(1);
  });

  it('looks at the cards the challenger shows', () => {
    // With 5: a 6 on show makes 6 and a half at the least, a face card nothing much
    expect(share(bank(['spade-5'], ['coppe-10', 'coppe-6']), 'card')).toBe(1);
    expect(share(bank(['spade-5'], ['coppe-2', 'coppe-10']), 'stand')).toBe(1);
  });

  it('closes when the giri are over, or in its own time when there is no limit', () => {
    const at = (gameRound: number, giriPerDealer: number | null) =>
      BOT_STYLES.map((s) => closesBank(game({ gameRound, rules: { allowAllInFirstGiro: false, giriPerDealer } }), s));
    expect(at(3, 3)).toEqual([false, false, false]);
    expect(at(4, 3)).toEqual([true, true, true]);
    expect(at(2, null)).toEqual([false, false, false]);
    expect(at(3, null)).toEqual([true, false, false]);
    expect(at(4, null)).toEqual([true, true, false]);
    expect(at(5, null)).toEqual([true, true, true]);
  });
});

describe('burning a 4', () => {
  const burning = game({ rules: { allowAllInFirstGiro: false, giriPerDealer: 3, burnFours: true } });
  const first = (style: BotStyle, card: Card, state = burning) => choices(style, table({ phase: 'bet', challenger: [card] }), 'p2', state);
  const bank = (style: BotStyle, dealer: Card[], challenger: Card[], state = burning) =>
    choices(style, table({ phase: 'dealer', dealer, challenger }), 'p1', state, 300);

  const playing = (style: BotStyle, challenger: Card[], state = burning, more: Partial<Hand> = {}) =>
    choices(style, table({ challenger, ...more }), 'p2', state);

  it.each(BOT_STYLES)('%s never does it when the table does not play so, or with other cards', (style) => {
    expect(share(first(style, 'coppe-4', game()), 'burn')).toBe(0);
    expect(share(first(style, 'coppe-5'), 'burn')).toBe(0);
    expect(share(bank(style, ['spade-4'], ['coppe-7', 'coppe-10'], game()), 'burn')).toBe(0);
    expect(share(bank(style, ['spade-4', 'coppe-1'], ['coppe-7', 'coppe-10']), 'burn')).toBe(0); // it goes by itself, if need be
  });

  it('they mostly keep a 4 alone, which saves them from going over: the bold one burns it more often', () => {
    for (const burns of [
      (style: BotStyle) => share(first(style, 'coppe-4'), 'burn'),
      (style: BotStyle) => share(bank(style, ['spade-4'], ['coppe-2', 'coppe-6']), 'burn'),
    ]) {
      const [prudente, equilibrato, spericolato] = BOT_STYLES.map(burns);
      expect(prudente).toBeLessThan(0.1);
      expect(equilibrato).toBeLessThan(0.15);
      expect(spericolato).toBeGreaterThan(0.15);
      expect(spericolato).toBeLessThan(0.4);
    }
  });

  it('with a 4 in hand they dare more, for it cannot go over; at 7 they stop', () => {
    for (const style of BOT_STYLES) {
      expect(share(playing(style, ['coppe-4', 'coppe-1']), 'card')).toBeGreaterThan(0.8);
      expect(share(playing(style, ['coppe-4', 'coppe-3']), 'stand')).toBe(1);
      expect(share(playing(style, ['coppe-3', 'coppe-4']), 'stand')).toBe(1);
    }
    expect(share(playing('equilibrato', ['coppe-4', 'coppe-1'], game()), 'stand')).toBeGreaterThan(0.8);
    expect(share(playing('equilibrato', ['coppe-4', 'coppe-2']), 'stand')).toBeGreaterThan(0.8);
    expect(share(playing('equilibrato', ['coppe-7'], burning, { bare: true, burned: { challenger: ['coppe-4'], dealer: [] } }), 'stand')).toBe(1);
  });

  it('the bank too: behind, or ahead by a hair, it asks for more with a 4 and not without', () => {
    // 6 against a covered card and a 5
    const shown: Card[] = ['bastoni-1', 'coppe-5'];
    expect(share(bank('equilibrato', ['spade-4', 'spade-2'], shown), 'card')).toBeGreaterThanOrEqual(share(bank('equilibrato', ['spade-6'], shown), 'card'));
    // The other is at 7, for all to see: 4 and 2 must go on
    const seven: Partial<Hand> = { phase: 'dealer', dealer: ['spade-4', 'spade-2'], challenger: ['coppe-7'], bare: true, burned: { challenger: ['coppe-4'], dealer: [] } };
    expect(share(choices('prudente', table(seven), 'p1', burning), 'card')).toBe(1);
    expect(share(choices('prudente', table({ ...seven, dealer: ['spade-7'] }), 'p1', burning), 'stand')).toBe(1);
  });

  it('the bank does not count the burned cards among those still to come', () => {
    // With all the 4s out, 5 against a ½ on show has more to gain than to lose from another card
    const hand: Partial<Hand> = { phase: 'dealer', dealer: ['spade-5'], challenger: ['coppe-1', 'bastoni-8'] };
    const burned = { challenger: ['coppe-4', 'bastoni-4'] as Card[], dealer: ['spade-4', 'denari-4'] as Card[] };
    expect(share(choices('equilibrato', table({ ...hand, burned }), 'p1', burning), 'card')).toBe(1);
    expect(share(choices('equilibrato', table(hand), 'p1', burning), 'stand')).toBe(1);
  });
});

describe('what they know', () => {
  const VIEWS: Array<[string, Partial<Hand>, 'challenger' | 'dealer']> = [
    ['p2', { phase: 'bet', challenger: ['coppe-6'] }, 'dealer'],
    ['p2', { phase: 'challenger', challenger: ['coppe-3', 'spade-2'] }, 'dealer'],
    ['p1', { phase: 'dealer', dealer: ['spade-4'], challenger: ['coppe-2', 'coppe-10'] }, 'challenger'],
  ];

  it.each(VIEWS)('%s in %o: neither the deck nor the other covered card is in the view, or changes a choice', (id, hand, other) => {
    const base = table(hand);
    const known = [...base.hand!.challenger, ...base.hand!.dealer];
    for (const style of BOT_STYLES) {
      const expected = choices(style, base, id, game(), 60);
      for (const card of ['bastoni-1', 'bastoni-5', 'bastoni-10', 'coppe-4'] as Card[]) {
        const swapped = table({ ...hand, [other]: [card, ...base.hand![other].slice(1)] });
        const mixed = { ...swapped, deck: [...swapped.deck].reverse().slice(3), discards: swapped.deck.slice(0, 3) };
        // How many cards are left is public: here it is made the same, to change only what is hidden
        expect(botView(game(), { ...mixed, deck: mixed.deck.concat(mixed.discards), discards: [] }, id)).toEqual(botView(game(), base, id));
        expect(choices(style, { ...mixed, deck: mixed.deck.concat(mixed.discards), discards: [] }, id, game(), 60)).toEqual(expected);
      }
    }
    const text = JSON.stringify(botView(game(), base, id));
    for (const card of FULL_DECK) {
      const mine = base.hand![other === 'dealer' ? 'challenger' : 'dealer'];
      const shown = base.hand![other].slice(1);
      expect(text.includes(`"${card}"`)).toBe([...mine, ...shown].includes(card));
    }
    expect(known.length).toBeGreaterThan(1);
  });

  it('there is a view only for the one who must decide', () => {
    const cards = table({ phase: 'challenger' });
    expect(botView(game(), cards, 'p1')).toBeNull();
    expect(botView(game(), cards, 'p3')).toBeNull();
    expect(botView(game(), table({ phase: 'done', outcome: 'dealer' }), 'p2')).toBeNull();
  });
});
