import { describe, it, expect } from 'vitest';
import { SavedGame } from './types';
import { createGameState, DEFAULT_RULES } from './gameState';
import { STORAGE_KEY, loadGame, saveGame, clearGame } from './storage';
import { cryptoInt, FULL_DECK } from './carte/deck';
import { act, bankPassed, deal, newCards, voidHand, type CardsState } from './carte/hand';

const fake = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
};

const game: SavedGame = { version: 1, state: createGameState(['A', 'B'], 0.2), history: [] };

describe('storage', () => {
  it('saves and loads a game', () => {
    const s = fake();
    saveGame(game, s);
    expect(loadGame(s)).toEqual(game);
  });

  it('returns null when nothing is saved', () => {
    expect(loadGame(fake())).toBeNull();
  });

  it('clears the saved game', () => {
    const s = fake();
    saveGame(game, s);
    clearGame(s);
    expect(loadGame(s)).toBeNull();
  });

  it('ignores and removes unreadable data', () => {
    const s = fake();
    s.setItem(STORAGE_KEY, '{not json');
    expect(loadGame(s)).toBeNull();
    expect(s.m.has(STORAGE_KEY)).toBe(false);
  });

  it('ignores and removes an unknown version', () => {
    const s = fake();
    s.setItem(STORAGE_KEY, JSON.stringify({ ...game, version: 2 }));
    expect(loadGame(s)).toBeNull();
    expect(s.m.has(STORAGE_KEY)).toBe(false);
  });

  it('does not throw when storage is full or missing', () => {
    const full = {
      ...fake(),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(() => saveGame(game, full)).not.toThrow();
    expect(loadGame(undefined)).toBeNull();
    expect(() => saveGame(game, undefined)).not.toThrow();
  });

  describe('rejects saves with a valid outline but broken contents', () => {
    const rejected = (data: unknown) => {
      const s = fake();
      s.setItem(STORAGE_KEY, JSON.stringify(data));
      expect(loadGame(s)).toBeNull();
      expect(s.m.has(STORAGE_KEY)).toBe(false);
    };
    const { pot: _pot, ...noPot } = game.state;

    it('missing pot', () => rejected({ ...game, state: noPot }));
    it('empty state', () => rejected({ version: 1, state: { players: [], logs: [] }, history: [] }));
    it('dealer not among the players', () =>
      rejected({ ...game, state: { ...game.state, currentDealerId: 'nobody' } }));
    it('player without a name', () =>
      rejected({ ...game, state: { ...game.state, players: [{ id: 'x' }] } }));
    it('broken history entry', () => rejected({ ...game, history: [null] }));
    it('history entry pointing past the logs', () => {
      const { logs: _logs, ...rest } = game.state;
      rejected({ ...game, history: [{ state: rest, logCount: 5 }] });
    });
  });

  describe('old saves', () => {
    const old = () => {
      const { rules: _r, firstDealerId: _f, ...state } = game.state;
      return { version: 1, state, history: [{ state: { ...state }, logCount: 0 }] };
    };

    it('opens with today\'s rules, in the state and in every history snapshot', () => {
      const s = fake();
      s.setItem(STORAGE_KEY, JSON.stringify(old()));
      const loaded = loadGame(s)!;
      expect(loaded.state.rules).toEqual(DEFAULT_RULES);
      expect(loaded.state.firstDealerId).toBe(loaded.state.players[0].id);
      expect(loaded.history[0].state.rules).toEqual(DEFAULT_RULES);
      expect(loaded.history[0].state.firstDealerId).toBe(loaded.state.players[0].id);
    });

    it('rejects invalid rules', () => {
      for (const rules of [{ allowAllInFirstGiro: 'x', giriPerDealer: null }, { allowAllInFirstGiro: true, giriPerDealer: 0 }, { allowAllInFirstGiro: true, giriPerDealer: 1.5 }, { allowAllInFirstGiro: true, giriPerDealer: 3, recoverGiri: 'si' }, { allowAllInFirstGiro: true, giriPerDealer: 3, burnFours: 1 }, { allowAllInFirstGiro: true, giriPerDealer: 3, freeBank: 'si' }]) {
        const s = fake();
        s.setItem(STORAGE_KEY, JSON.stringify({ ...game, state: { ...game.state, rules } }));
        expect(loadGame(s)).toBeNull();
      }
    });

    it('rejects a firstDealerId that is not a string', () => {
      const s = fake();
      s.setItem(STORAGE_KEY, JSON.stringify({ ...game, state: { ...game.state, firstDealerId: 5 } }));
      expect(loadGame(s)).toBeNull();
    });
  });
});

describe("the app's own cards in a save", () => {
  const cards = newCards(cryptoInt);
  const [a, b] = game.state.players.map((p) => p.id);
  const playing: SavedGame = { ...game, state: { ...game.state, roundActive: true, pot: 0.4 } };
  const open = deal(cards, { handId: 'h', dealerId: a, challengerId: b }, cryptoInt);
  const saved = (c: unknown, g: SavedGame = playing) => {
    const s = fake();
    s.setItem(STORAGE_KEY, JSON.stringify({ ...g, cards: c }));
    return loadGame(s);
  };

  it('come back as they were, in every phase', () => {
    let c = open;
    const phases: CardsState[] = [cards, c];
    for (const [id, action] of [[b, { kind: 'bet', cents: 20 }], [b, { kind: 'stand' }], [a, { kind: 'stand' }]] as const) {
      c = act(c, id, action, cryptoInt);
      phases.push(c);
    }
    expect(c.hand?.phase).toBe('done');
    phases.push(bankPassed(c), voidHand(open));
    for (const p of phases) expect(saved(p)?.cards).toEqual(p);
  });

  it('are absent from a game with a real deck', () => {
    const s = fake();
    saveGame(game, s);
    expect('cards' in loadGame(s)!).toBe(false);
  });

  it('when damaged, leave the money alone and start from a fresh deck', () => {
    const hand = open.hand!;
    const bad: unknown[] = [
      null, 'x', {},
      { ...cards, deck: [cards.deck[0], cards.deck[0], ...cards.deck.slice(2)] },
      { ...cards, deck: cards.deck.slice(1) },
      { ...cards, deck: ['cuori-3', ...cards.deck.slice(1)] },
      { ...cards, step: 'x' },
      { ...open, hand: { ...hand, phase: 'boh' } },
      { ...open, hand: { ...hand, phase: 'challenger' } }, // no bet
      { ...open, hand: { ...hand, phase: 'done', betCents: 20 } }, // no outcome
      { ...open, hand: { ...hand, dealerId: b, challengerId: a } }, // not the bank's
      { ...open, hand: { ...hand, challengerId: 'nobody' } },
    ];
    for (const c of bad) {
      const loaded = saved(c)!;
      expect(loaded.state).toEqual(playing.state);
      expect(loaded.cards).toMatchObject({ discards: [], reshuffle: false, voided: false, hand: null });
      expect([...loaded.cards!.deck].sort()).toEqual([...FULL_DECK].sort());
      // Above any step the lost cards had reached: a late move from before cannot match
      expect(loaded.cards!.step).toBeGreaterThan(1_000_000);
    }
    expect(saved(open, game)?.cards?.hand).toBeNull(); // a hand open with no round active
  });
});
