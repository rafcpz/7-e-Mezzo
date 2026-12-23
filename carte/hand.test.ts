import { describe, expect, it } from 'vitest';
import { cryptoInt, FULL_DECK, shuffle, type Card } from './deck';
import { points } from './score';
import { act, bankPassed, clearShown, deal, isHandOpen, newCards, voidHand, type CardsState } from './hand';

const none = () => { throw new Error('no shuffle expected'); };
/** A deck with these cards on top and the others behind, in order. */
const stacked = (...top: Card[]): CardsState => ({
  deck: [...top, ...FULL_DECK.filter((c) => !top.includes(c))],
  discards: [], step: 0, reshuffle: false, voided: false, hand: null,
});
const who = { handId: 'h1', dealerId: 'marco', challengerId: 'anna' };
const dealt = (...top: Card[]) => deal(stacked(...top), who, none);
const bet = (c: CardsState) => act(c, 'anna', { kind: 'bet', cents: 40 }, none);
const card = (c: CardsState, id: string) => act(c, id, { kind: 'card' }, none);
const stand = (c: CardsState, id: string) => act(c, id, { kind: 'stand' }, none);
const all = (c: CardsState) => [...c.deck, ...c.discards, ...(c.hand ? [...c.hand.challenger, ...c.hand.dealer] : [])];

describe('dealing', () => {
  it('starts from a shuffled deck with no hand', () => {
    const c = newCards(cryptoInt);
    expect([...c.deck].sort()).toEqual([...FULL_DECK].sort());
    expect(c).toMatchObject({ discards: [], step: 0, reshuffle: false, voided: false, hand: null });
    expect(isHandOpen(c)).toBe(false);
  });

  it('gives a card each from the top, the challenger first', () => {
    const c = dealt('coppe-3', 'spade-4');
    expect(c.hand).toEqual({
      id: 'h1', dealerId: 'marco', challengerId: 'anna', phase: 'bet', betCents: null,
      challenger: ['coppe-3'], dealer: ['spade-4'], outcome: null,
    });
    expect(c.deck).toHaveLength(38);
    expect(c.step).toBe(1);
    expect(isHandOpen(c)).toBe(true);
  });

  it('does nothing while a hand is open, or against oneself', () => {
    const c = dealt('coppe-3', 'spade-4');
    expect(deal(c, { ...who, handId: 'h2' }, none)).toBe(c);
    const fresh = stacked();
    expect(deal(fresh, { ...who, challengerId: 'marco' }, none)).toBe(fresh);
  });

  it('puts the hand on show among the discards', () => {
    const over = stand(stand(bet(dealt('coppe-3', 'spade-4')), 'anna'), 'marco');
    const next = deal(over, { ...who, handId: 'h2' }, none);
    expect(next.discards).toEqual(['coppe-3', 'spade-4']);
    expect(next.deck).toHaveLength(36);
  });

  it('reshuffles all 40 when the bank has passed or 2 cards are left, not with 3', () => {
    const passed = bankPassed({ ...stacked(), deck: FULL_DECK.slice(0, 20), discards: FULL_DECK.slice(20) });
    expect(passed).toMatchObject({ reshuffle: true, step: 1 });
    const fresh = deal(passed, who, cryptoInt);
    expect(fresh).toMatchObject({ discards: [], reshuffle: false });
    expect(fresh.deck).toHaveLength(38);
    const two = deal({ ...stacked(), deck: FULL_DECK.slice(0, 2), discards: FULL_DECK.slice(2) }, who, cryptoInt);
    expect(two.deck).toHaveLength(38);
    const three = deal({ ...stacked(), deck: FULL_DECK.slice(0, 3), discards: FULL_DECK.slice(3) }, who, none);
    expect(three.deck).toHaveLength(1);
  });
});

describe('playing', () => {
  it('takes the bet from the challenger only, once, a whole number of cents', () => {
    const c = dealt('coppe-3', 'spade-4');
    expect(act(c, 'marco', { kind: 'bet', cents: 40 }, none)).toBe(c);
    for (const cents of [0, -5, 1.5, NaN]) expect(act(c, 'anna', { kind: 'bet', cents }, none)).toBe(c);
    const on = bet(c);
    expect(on.hand).toMatchObject({ phase: 'challenger', betCents: 40 });
    expect(on.step).toBe(2);
    expect(bet(on)).toBe(on);
  });

  it('lets only the player whose phase it is draw or stand', () => {
    const c = dealt('coppe-3', 'spade-4', 'coppe-1');
    expect(card(c, 'anna')).toBe(c);
    expect(stand(c, 'anna')).toBe(c);
    const on = bet(c);
    expect(card(on, 'marco')).toBe(on);
    expect(stand(on, 'marco')).toBe(on);
    expect(card(on, 'zoe')).toBe(on);
    const drawn = card(on, 'anna');
    expect(drawn.hand?.challenger).toEqual(['coppe-3', 'coppe-1']);
    expect(drawn.step).toBe(3);
    const dealer = stand(drawn, 'anna');
    expect(dealer.hand?.phase).toBe('dealer');
    expect(card(dealer, 'anna')).toBe(dealer);
  });

  it('ends at once when the challenger goes over, the dealer still with one card', () => {
    const c = card(bet(dealt('coppe-7', 'spade-4', 'coppe-1')), 'anna');
    expect(c.hand).toMatchObject({ phase: 'done', outcome: 'dealer', dealer: ['spade-4'] });
    expect(isHandOpen(c)).toBe(false);
    expect(card(c, 'anna')).toBe(c);
    expect(card(c, 'marco')).toBe(c);
  });

  it('stops the challenger at 7 and a half', () => {
    expect(card(bet(dealt('coppe-7', 'spade-4', 'coppe-10')), 'anna').hand).toMatchObject({ phase: 'dealer', outcome: null });
    expect(card(bet(dealt('denari-7', 'spade-4', 'coppe-8')), 'anna').hand).toMatchObject({ phase: 'dealer', outcome: null });
  });

  it('gives the hand to the challenger when the dealer goes over', () => {
    const c = card(stand(bet(dealt('coppe-2', 'spade-7', 'coppe-1')), 'anna'), 'marco');
    expect(c.hand).toMatchObject({ phase: 'done', outcome: 'player' });
  });

  it('stops the dealer at 7 and a half, who wins also against 7 and a half', () => {
    const c = card(card(bet(dealt('coppe-7', 'spade-7', 'coppe-10', 'spade-10')), 'anna'), 'marco');
    expect(c.hand).toMatchObject({ phase: 'done', outcome: 'dealer' });
  });

  it.each<[string, Card, Card, 'player' | 'dealer']>([
    ['more', 'coppe-5', 'spade-4', 'player'],
    ['less', 'coppe-3', 'spade-4', 'dealer'],
    ['the same', 'coppe-4', 'spade-4', 'dealer'],
  ])('compares when the dealer stands: the challenger has %s', (_n, a, b, outcome) => {
    expect(stand(stand(bet(dealt(a, b)), 'anna'), 'marco').hand).toMatchObject({ phase: 'done', outcome });
  });

  it('lets the dealer stand at once, whatever the covered card', () => {
    expect(stand(stand(bet(dealt('coppe-4', 'spade-10')), 'anna'), 'marco').hand).toMatchObject({ phase: 'done', outcome: 'player' });
  });

  it('shuffles only the discards when the deck ends mid-hand', () => {
    const on = { ...bet(dealt('coppe-1', 'spade-4')), deck: [], discards: ['bastoni-1', 'bastoni-2'] as Card[] };
    const c = act(on, 'anna', { kind: 'card' }, () => 0);
    expect(c.hand?.challenger).toEqual(['coppe-1', 'bastoni-2']);
    expect(c).toMatchObject({ deck: ['bastoni-1'], discards: [] });
    const nothing = { ...on, discards: [] };
    expect(act(nothing, 'anna', { kind: 'card' }, none)).toBe(nothing);
  });
});

describe('between hands', () => {
  it('voids an open hand: its cards to the discards, everyone told until the next deal', () => {
    const c = bet(dealt('coppe-3', 'spade-4'));
    const off = voidHand(c);
    expect(off).toEqual({ ...c, discards: ['coppe-3', 'spade-4'], hand: null, voided: true, step: c.step + 1 });
    expect(voidHand(off)).toBe(off);
    expect(deal(off, who, none).voided).toBe(false);
  });

  it('clears the hand on show, never an open one', () => {
    const open = bet(dealt('coppe-3', 'spade-4'));
    expect(clearShown(open)).toBe(open);
    const over = stand(stand(open, 'anna'), 'marco');
    expect(voidHand(over)).toBe(over);
    expect(clearShown(over)).toMatchObject({ hand: null, discards: ['coppe-3', 'spade-4'], step: over.step + 1 });
  });

  it('keeps the hand on show when the bank passes', () => {
    const over = stand(stand(bet(dealt('coppe-3', 'spade-4')), 'anna'), 'marco');
    expect(bankPassed(over)).toEqual({ ...over, reshuffle: true, step: over.step + 1 });
  });
});

describe('500 hands in a row', () => {
  // A small repeatable source of chance, so that a failure can be looked at again
  const seeded = (seed: number) => (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * below);
  };

  it.each([1, 2, 3])('never lose or double a card (seed %i)', (seed) => {
    const random = seeded(seed);
    const whole = [...FULL_DECK].sort();
    const check = (c: CardsState) => expect(all(c).sort()).toEqual(whole);
    let c = newCards(random);
    let step = c.step;
    const move = (next: CardsState) => {
      expect(next.step).toBe(step + 1);
      step = next.step;
      c = next;
      check(c);
    };
    for (let i = 0; i < 500; i++) {
      const challengerId = `p${i % 12}`;
      move(deal(c, { handId: `h${i}`, dealerId: 'banco', challengerId }, random));
      move(act(c, challengerId, { kind: 'bet', cents: 20 }, random));
      while (isHandOpen(c)) {
        const hand = c.hand!;
        const mine = hand.phase === 'challenger';
        // As greedy as it gets, for hands as long as they can be
        const go = points(mine ? hand.challenger : hand.dealer) < 13 || random(4) > 0;
        move(act(c, mine ? challengerId : 'banco', { kind: go ? 'card' : 'stand' }, random));
      }
      if (random(40) === 0) move(bankPassed(c));
    }
  });

  it('works from any shuffled deck', () => {
    expect(shuffle(FULL_DECK, seeded(9))).toHaveLength(40);
  });
});
