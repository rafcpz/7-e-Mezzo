import { describe, expect, it } from 'vitest';
import { parseMove, parsePrivateCard } from './cardMove';

describe('parseMove', () => {
  it('reads each kind of move', () => {
    expect(parseMove('u1', { playerId: 'p1', step: 3, kind: 'bet', amountCents: 50, at: 9 }))
      .toEqual({ uid: 'u1', playerId: 'p1', step: 3, kind: 'bet', amountCents: 50, at: 9 });
    for (const kind of ['deal', 'card', 'stand', 'burn']) {
      expect(parseMove('u1', { playerId: 'p1', step: 0, kind, at: 9 })).toEqual({ uid: 'u1', playerId: 'p1', step: 0, kind, at: 9 });
    }
  });

  it('gives null for anything else, without throwing', () => {
    const good = { playerId: 'p1', step: 3, kind: 'card', at: 9 };
    const bad = [null, undefined, 1, 'x', [], {}, { ...good, playerId: '' }, { ...good, playerId: 4 }, { ...good, step: -1 },
      { ...good, step: 1.5 }, { ...good, kind: 'steal' }, { ...good, kind: 'toString' }, { ...good, at: '9' },
      { ...good, amountCents: 5 }, { ...good, kind: 'burn', amountCents: 5 }, { ...good, kind: 'bet' }, { ...good, kind: 'bet', amountCents: 0 }, { ...good, kind: 'bet', amountCents: 1.5 }];
    for (const raw of bad) expect(parseMove('u1', raw)).toBeNull();
  });
});

describe('parsePrivateCard', () => {
  it('reads a card, and nothing that is not one', () => {
    const good = { handId: 'h1', playerId: 'p1', card: 'denari-7' };
    expect(parsePrivateCard({ ...good, extra: 1 })).toEqual(good);
    for (const raw of [null, 'denari-7', {}, { ...good, card: 'denari-11' }, { ...good, handId: 2 }, { ...good, playerId: null }]) {
      expect(parsePrivateCard(raw)).toBeNull();
    }
  });
});
