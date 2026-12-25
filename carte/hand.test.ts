import { describe, expect, it } from 'vitest';
import { cryptoInt, FULL_DECK, REDDA, shuffle, type Card } from './deck';
import { points } from './score';
import { act, bankPassed, canBurn, clearShown, deal, isHandOpen, newCards, parseCards, voidHand, type CardsState } from './hand';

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
// Where the 4s can be burned
const burn = (c: CardsState, id: string) => act(c, id, { kind: 'burn' }, none, true);
const cardWithFours = (c: CardsState, id: string) => act(c, id, { kind: 'card' }, none, true);
const all = (c: CardsState) => [
  ...c.deck, ...c.discards,
  ...(c.hand ? [...c.hand.challenger, ...c.hand.dealer, ...c.hand.burned.challenger, ...c.hand.burned.dealer] : []),
];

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
      challenger: ['coppe-3'], dealer: ['spade-4'], burned: { challenger: [], dealer: [] }, outcome: null,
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

  it('reshuffles all 40 when the bank has passed or 4 cards are left, not with 5', () => {
    const passed = bankPassed({ ...stacked(), deck: FULL_DECK.slice(0, 20), discards: FULL_DECK.slice(20) });
    expect(passed).toMatchObject({ reshuffle: true, step: 1 });
    const fresh = deal(passed, who, cryptoInt);
    expect(fresh).toMatchObject({ discards: [], reshuffle: false });
    expect(fresh.deck).toHaveLength(38);
    // The redda first: it must not be the reason
    const [first, ...rest] = [REDDA, ...FULL_DECK.filter((c) => c !== REDDA)];
    const left = (n: number): CardsState => ({ ...stacked(), deck: [first, ...rest.slice(0, n - 1)], discards: rest.slice(n - 1) });
    expect(deal(left(4), who, cryptoInt).deck).toHaveLength(38);
    expect(deal(left(5), who, none).deck).toHaveLength(3);
  });

  it('reshuffles all 40 once the redda is out, whoever had it and however the hand ended', () => {
    const next = { ...who, handId: 'h2' };
    for (const top of [[REDDA, 'spade-2'], ['spade-2', REDDA]] as Card[][]) {
      const open = bet(dealt(...top));
      const over = stand(stand(open, 'anna'), 'marco');
      for (const c of [over, clearShown(over), voidHand(open), voidHand(dealt(...top))]) {
        const again = deal(c, next, cryptoInt);
        expect(again.deck).toHaveLength(38);
        expect(again.discards).toEqual([]);
      }
    }
    // The hand it came out in goes on with the deck as it is
    expect(card(bet(dealt(REDDA, 'spade-2', 'coppe-1')), 'anna').deck).toHaveLength(37);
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
    expect(card(bet(dealt('denari-10', 'spade-4', 'coppe-8')), 'anna').hand).toMatchObject({ phase: 'dealer', outcome: null });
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

describe('burning a four', () => {
  it('needs a 4, and the rule', () => {
    expect(canBurn(['coppe-4'])).toBe(true);
    expect(canBurn([null, 'coppe-3', 'spade-4'])).toBe(true);
    for (const cards of [[], ['coppe-5'], [null, 'coppe-7']] as (Card | null)[][]) expect(canBurn(cards)).toBe(false);
    const four = dealt('coppe-4', 'spade-2');
    expect(act(four, 'anna', { kind: 'burn' }, none)).toBe(four);
  });

  it('gives the challenger a new covered card when the 4 was the only one, again if it is another 4', () => {
    const once = burn(dealt('coppe-4', 'spade-2', 'bastoni-4', 'coppe-6'), 'anna');
    expect(once.hand).toMatchObject({ id: 'h1', phase: 'bet', betCents: null, challenger: ['bastoni-4'], burned: { challenger: ['coppe-4'], dealer: [] } });
    expect(once.hand!.bare).toBeUndefined();
    expect(once.step).toBe(2);
    const twice = burn(once, 'anna');
    expect(twice.hand).toMatchObject({ challenger: ['coppe-6'], burned: { challenger: ['coppe-4', 'bastoni-4'], dealer: [] } });
    expect(burn(twice, 'anna')).toBe(twice);
    expect(all(twice)).toHaveLength(40);
  });

  it('beside other cards it just goes: nothing is drawn, and no card is covered any more', () => {
    const three = cardWithFours(bet(dealt('coppe-4', 'spade-2', 'coppe-3')), 'anna');
    const burned = burn(three, 'anna');
    expect(burned.hand).toMatchObject({ phase: 'challenger', challenger: ['coppe-3'], bare: true, burned: { challenger: ['coppe-4'], dealer: [] } });
    expect(burned.deck).toEqual(three.deck);
    expect(burned.step).toBe(three.step + 1);
    expect(all(burned)).toHaveLength(40);
  });

  it('a 4 drawn face up goes too, and the covered card stays covered', () => {
    const burned = burn(cardWithFours(bet(dealt('coppe-3', 'spade-2', 'coppe-4')), 'anna'), 'anna');
    expect(burned.hand).toMatchObject({ challenger: ['coppe-3'], burned: { challenger: ['coppe-4'], dealer: [] } });
    expect(burned.hand!.bare).toBeUndefined();
  });

  it('going over with a 4 burns it by itself: one is left with the others, to go on or stop', () => {
    const saved = cardWithFours(bet(dealt('coppe-4', 'spade-2', 'coppe-7', 'coppe-6')), 'anna');
    expect(saved.hand).toMatchObject({ phase: 'challenger', challenger: ['coppe-7'], bare: true, outcome: null, burned: { challenger: ['coppe-4'], dealer: [] } });
    expect(stand(saved, 'anna').hand).toMatchObject({ phase: 'dealer', challenger: ['coppe-7'] });
    expect(cardWithFours(saved, 'anna').hand).toMatchObject({ phase: 'done', outcome: 'dealer', challenger: ['coppe-7', 'coppe-6'] });
    // 5 and 4: the one that made it go over
    const five = cardWithFours(bet(dealt('coppe-5', 'spade-2', 'coppe-4')), 'anna');
    expect(five.hand).toMatchObject({ challenger: ['coppe-5'], burned: { challenger: ['coppe-4'], dealer: [] } });
    expect(five.hand!.bare).toBeUndefined();
    // Two 4s: the covered one stays
    const two = cardWithFours(bet(dealt('coppe-4', 'spade-2', 'spade-4', 'coppe-1')), 'anna');
    expect(two.hand).toMatchObject({ challenger: ['coppe-4'], burned: { challenger: ['spade-4'], dealer: [] } });
    expect(burn(two, 'anna').hand).toMatchObject({ phase: 'challenger', challenger: ['coppe-1'], burned: { challenger: ['spade-4', 'coppe-4'], dealer: [] } });
  });

  it('a hand over all the same is lost, with its 4', () => {
    let c = cardWithFours(bet(dealt('coppe-3', 'spade-2', 'spade-4', 'coppe-7')), 'anna'); // 3 and 4
    c = cardWithFours(c, 'anna'); // and 7
    expect(c.hand).toMatchObject({ phase: 'done', outcome: 'dealer', challenger: ['coppe-3', 'spade-4', 'coppe-7'], burned: { challenger: [], dealer: [] } });
  });

  it('seven and a half made by burning stops the hand', () => {
    let c = cardWithFours(bet(dealt('coppe-4', 'spade-2', 'coppe-10', 'coppe-7')), 'anna');
    c = cardWithFours(c, 'anna');
    expect(c.hand).toMatchObject({ phase: 'dealer', challenger: ['coppe-10', 'coppe-7'], bare: true });
  });

  it('without the rule a 4 saves nobody', () => {
    expect(card(bet(dealt('coppe-4', 'spade-2', 'coppe-7')), 'anna').hand).toMatchObject({ phase: 'done', outcome: 'dealer', challenger: ['coppe-4', 'coppe-7'] });
  });

  it('is the same for the dealer, when it is up to them', () => {
    const c = dealt('coppe-5', 'spade-4', 'bastoni-6', 'coppe-1');
    expect(burn(c, 'marco')).toBe(c); // not yet
    const turn = stand(bet(c), 'anna');
    expect(burn(turn, 'marco').hand).toMatchObject({ phase: 'dealer', dealer: ['bastoni-6'], burned: { challenger: [], dealer: ['spade-4'] } });
    const saved = cardWithFours(turn, 'marco'); // 4 and 6
    expect(saved.hand).toMatchObject({ phase: 'dealer', dealer: ['bastoni-6'], outcome: null, burned: { challenger: [], dealer: ['spade-4'] } });
    expect(saved.hand!.bare).toBeUndefined(); // that is about the challenger
    expect(burn(saved, 'marco')).toBe(saved);
  });

  it('is refused for the other, and once one has stopped', () => {
    const four = dealt('coppe-4', 'spade-4');
    expect(burn(four, 'marco')).toBe(four);
    const stopped = stand(bet(four), 'anna');
    expect(burn(stopped, 'anna')).toBe(stopped);
  });

  it('puts the burned cards among the discards with the rest of the hand', () => {
    const c = burn(dealt('coppe-4', 'spade-2', 'bastoni-6'), 'anna');
    const three = ['bastoni-6', 'coppe-4', 'spade-2'];
    expect([...voidHand(c).discards].sort()).toEqual(three);
    const over = stand(stand(bet(c), 'anna'), 'marco');
    expect([...clearShown(over).discards].sort()).toEqual(three);
    expect([...deal(over, { ...who, handId: 'h2' }, none).discards].sort()).toEqual(three);
  });

  it('is saved, and a hand saved before there was any is read with none', () => {
    const c = burn(dealt('coppe-4', 'spade-2', 'bastoni-6'), 'anna');
    expect(parseCards(JSON.parse(JSON.stringify(c)))).toEqual(c);
    const { burned: _, ...old } = dealt('coppe-4', 'spade-2').hand!;
    expect(parseCards({ ...dealt('coppe-4', 'spade-2'), hand: old })).toEqual(dealt('coppe-4', 'spade-2'));
    expect(parseCards({ ...c, hand: { ...c.hand, burned: { challenger: [], dealer: [] } } })).toBeNull(); // a card is missing
    expect(parseCards({ ...c, hand: { ...c.hand, burned: 7 } })).toBeNull();
    const bare = cardWithFours(bet(dealt('coppe-4', 'spade-2', 'coppe-7')), 'anna');
    expect(parseCards(JSON.parse(JSON.stringify(bare)))).toEqual(bare);
    expect(parseCards({ ...bare, hand: { ...bare.hand, bare: 'no' } })).toBeNull();
  });
});

describe('an open hand that is already over', () => {
  // Saved when the 7 di denari was the wild card: 6 and that made 7
  const open = (phase: 'challenger' | 'dealer', challenger: Card[], dealer: Card[]) => {
    const c = bet(dealt('coppe-1', 'spade-1'));
    const out = [...challenger, ...dealer];
    return parseCards({ ...c, deck: FULL_DECK.filter((x) => !out.includes(x)), hand: { ...c.hand, phase, challenger, dealer } });
  };
  it('is not read back: it could be won with a bust', () => {
    expect(open('challenger', ['denari-7', 'coppe-6'], ['spade-1'])).toBeNull();
    expect(open('dealer', ['denari-7', 'coppe-6'], ['spade-1'])).toBeNull();
    expect(open('dealer', ['coppe-6'], ['denari-7', 'spade-1'])).toBeNull();
    expect(open('challenger', ['denari-10', 'coppe-6', 'coppe-8'], ['spade-1'])).toBeNull(); // 7 and a half now: it would have stopped
  });
  it('one that can go on is', () => {
    expect(open('challenger', ['denari-7'], ['spade-1'])).not.toBeNull();
    expect(open('dealer', ['denari-7', 'coppe-10'], ['spade-7'])).not.toBeNull(); // 7 and a half against the bank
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
      while (canBurn(c.hand!.challenger) && random(4) > 0) move(act(c, challengerId, { kind: 'burn' }, random, true));
      move(act(c, challengerId, { kind: 'bet', cents: 20 }, random, true));
      while (isHandOpen(c)) {
        const hand = c.hand!;
        const mine = hand.phase === 'challenger';
        if (canBurn(mine ? hand.challenger : hand.dealer) && random(2) > 0) {
          move(act(c, mine ? challengerId : 'banco', { kind: 'burn' }, random, true));
          continue;
        }
        // As greedy as it gets, for hands as long as they can be
        const go = points(mine ? hand.challenger : hand.dealer) < 13 || random(4) > 0;
        move(act(c, mine ? challengerId : 'banco', { kind: go ? 'card' : 'stand' }, random, true));
      }
      if (random(40) === 0) move(bankPassed(c));
    }
  });

  it('works from any shuffled deck', () => {
    expect(shuffle(FULL_DECK, seeded(9))).toHaveLength(40);
  });
});
