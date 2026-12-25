import { describe, expect, it } from 'vitest';
import { FULL_DECK, type Card } from '../carte/deck';
import { act, deal, newCards, voidHand, type CardsState, type Hand } from '../carte/hand';
import { points, SEVEN_AND_A_HALF } from '../carte/score';
import { buildTable, parseTable } from './tableView';

/** A small seeded generator, so that a failure can be repeated. */
const seeded = (seed: number) => (below: number) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * below);
};

const table = (hand: Partial<Hand>): CardsState => {
  const whole: Hand = { id: 'h1', dealerId: 'd', challengerId: 'c', phase: 'bet', betCents: null, challenger: ['coppe-2'], dealer: ['spade-3'], burned: { challenger: [], dealer: [] }, outcome: null, ...hand };
  const out = [...whole.challenger, ...whole.dealer];
  return { deck: FULL_DECK.filter((c) => !out.includes(c)), discards: [], step: 5, reshuffle: false, voided: false, hand: whole };
};

describe('buildTable', () => {
  it('before a hand: who is next, nothing on the table', () => {
    const cards = newCards(seeded(1));
    expect(buildTable(cards, 'd', 'c', ['x'])).toEqual({
      step: 0, phase: 'deal', handId: null, dealerId: 'd', challengerId: 'c', betCents: null, challenger: [], dealer: [], burned: { challenger: [], dealer: [] },
      challengerPoints: null, dealerPoints: null, left: 40, outcome: null, voided: false, missing: ['x'],
    });
    expect(buildTable(cards, null, '', []).challengerId).toBeNull();
  });

  it('covers the first cards, shows the drawn ones, and gives points only when all are face up', () => {
    const v = buildTable(table({ phase: 'challenger', betCents: 40, challenger: ['coppe-2', 'coppe-10'] }), 'd', 'other', []);
    expect(v).toMatchObject({ challengerId: 'c', challenger: [null, 'coppe-10'], dealer: [null], challengerPoints: null, dealerPoints: null, betCents: 40, left: 37 });
  });

  it('the dealer uncovers when their turn comes; the challenger only at the end', () => {
    const v = buildTable(table({ phase: 'dealer', betCents: 40, challenger: ['coppe-2', 'coppe-10'] }), 'd', '', []);
    expect(v).toMatchObject({ challenger: [null, 'coppe-10'], dealer: ['spade-3'], challengerPoints: null, dealerPoints: 6 });
  });

  it('seven and a half is shown at once', () => {
    const v = buildTable(table({ phase: 'dealer', betCents: 40, challenger: ['denari-10', 'coppe-10'] }), 'd', '', []);
    expect(v).toMatchObject({ challenger: ['denari-10', 'coppe-10'], challengerPoints: 15 });
  });

  it('at the end everything is face up, the dealer too after a bust', () => {
    const v = buildTable(table({ phase: 'done', betCents: 40, outcome: 'dealer', challenger: ['coppe-6', 'coppe-5'] }), 'e', 'z', []);
    expect(v).toMatchObject({ phase: 'done', dealerId: 'd', challengerId: 'c', challenger: ['coppe-6', 'coppe-5'], dealer: ['spade-3'], challengerPoints: 22, dealerPoints: 6, outcome: 'dealer' });
  });

  it('says nothing of a 4 that could be burned, and shows it once it is', () => {
    const covered = (card: Card) => buildTable({ ...table({ challenger: [card] }), deck: FULL_DECK.slice(0, 38) }, 'd', '', []);
    expect(covered('coppe-4')).toEqual(covered('coppe-5'));
    const burned = { challenger: ['coppe-4' as Card], dealer: [] };
    expect(buildTable(table({ burned }), 'd', '', []).burned).toEqual(burned);
  });

  it('once the covered 4 is burned beside others nothing is covered, and the points are for everybody', () => {
    const hand: Partial<Hand> = { betCents: 40, challenger: ['coppe-7'], bare: true, burned: { challenger: ['coppe-4'], dealer: [] } };
    for (const phase of ['challenger', 'dealer'] as const) {
      expect(buildTable(table({ ...hand, phase }), 'd', '', [])).toMatchObject({ challenger: ['coppe-7'], challengerPoints: 14 });
    }
  });

  it('reads a table with no burned cards, or damaged ones, as one with none', () => {
    const view = buildTable(table({}), 'd', '', []);
    for (const burned of [undefined, 3, { challenger: ['x'], dealer: 'no' }]) expect(parseTable({ ...view, burned })).toEqual(view);
  });

  it('in 200 random hands no view ever carries the deck or a covered card', () => {
    const random = seeded(7);
    let c = newCards(random);
    const check = () => {
      const view = buildTable(c, 'd', 'c', []);
      const json = JSON.stringify(view);
      const shown = new Set<Card>();
      if (c.hand) {
        const { hand } = c;
        [...hand.burned.challenger, ...hand.burned.dealer].forEach((x) => shown.add(x));
        const open = hand.phase === 'done';
        const seven = hand.phase === 'dealer' && points(hand.challenger) === SEVEN_AND_A_HALF;
        hand.challenger.slice(open || seven || hand.bare ? 0 : 1).forEach((x) => shown.add(x));
        hand.dealer.slice(open || hand.phase === 'dealer' ? 0 : 1).forEach((x) => shown.add(x));
      }
      for (const card of FULL_DECK) expect(json.includes(`"${card}"`)).toBe(shown.has(card));
      expect(parseTable(JSON.parse(json))).toEqual(view);
    };
    for (let i = 0; i < 200; i++) {
      c = deal(c, { handId: `h${i}`, dealerId: 'd', challengerId: 'c' }, random);
      check();
      c = act(c, 'c', { kind: 'burn' }, random, true);
      check();
      c = act(c, 'c', { kind: 'bet', cents: 20 }, random);
      check();
      while (c.hand && c.hand.phase !== 'done') {
        if (random(30) === 0) c = voidHand(c);
        else c = act(c, c.hand.phase === 'dealer' ? 'd' : 'c', { kind: (['card', 'card', 'burn', 'stand'] as const)[random(4)] }, random, true);
        check();
      }
    }
  });
});

describe('parseTable', () => {
  const good = buildTable(table({ phase: 'challenger', betCents: 40 }), 'd', '', ['x']);
  it('refuses what is not a table, without throwing', () => {
    const bad = [null, 1, [], {}, { ...good, step: '1' }, { ...good, phase: 'x' }, { ...good, challenger: ['boh'] }, { ...good, dealer: null },
      { ...good, left: null }, { ...good, voided: 0 }, { ...good, missing: [1] }, { ...good, outcome: 'nobody' }, { ...good, betCents: 'x' }, { ...good, handId: 3 }];
    for (const raw of bad) expect(parseTable(raw)).toBeNull();
    expect(parseTable({ ...good, deck: ['denari-10'] })).toEqual(good);
  });
});
