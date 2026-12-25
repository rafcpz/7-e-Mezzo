import { describe, it, expect, vi } from 'vitest';
import { isValidBet, nextSeq, parseProposal, snapshotSeqOf, turnKey } from './proposal';
import { createGameStore, GameStore } from '../gameStore';
import { createGameState, DEFAULT_RULES } from '../gameState';
import { GameState, SavedGame } from '../types';

// Imposta 0,20; ids p1, p2, p3 in table order, p1 deals first
// Bets up to the whole pot from the first giro: the limit has its own tests
const ANY_BET = { ...DEFAULT_RULES, allowAllInFirstGiro: true };

const setup = (names: string[] = ['Anna', 'Bruno', 'Carla']): GameStore => {
  let n = 0;
  let k = 0;
  const state = createGameState(names, 0.2, ANY_BET, () => `p${++n}`);
  const initial: SavedGame = { version: 1, state, history: [] };
  return createGameStore(initial, { save: vi.fn(), newId: () => `id${++k}`, now: () => 1000 + k });
};

describe('seq', () => {
  it("nextSeq stays in the snapshot's range and grows", () => {
    expect(nextSeq(5, 0)).toBe(5000);
    expect(nextSeq(5, 5000)).toBe(5001);
    expect(nextSeq(6, 5001)).toBe(6000);
    expect(snapshotSeqOf(5001)).toBe(5);
    // The dealer's snapshot seq starts from the clock: the product must still be an exact integer
    const fromClock = Date.UTC(2100, 0, 1);
    expect(Number.isSafeInteger(nextSeq(fromClock, 0) + 999)).toBe(true);
    expect(snapshotSeqOf(nextSeq(fromClock, 0) + 999)).toBe(fromClock);
  });
});

describe('parseProposal', () => {
  const raw = { playerId: 'p2', amountCents: 50, seq: 5000, at: 1234 };

  it('parseProposal accepts the schema', () => {
    const parsed = parseProposal('u1', raw);
    expect(parsed).toEqual({ uid: 'u1', ...raw });
    expect(parsed).not.toHaveProperty('result');
    expect(parseProposal('u1', { ...raw, result: 'accepted' })).toEqual({ uid: 'u1', ...raw, result: 'accepted' });
    expect(parseProposal('u1', { ...raw, result: 'rejected' })).toEqual({ uid: 'u1', ...raw, result: 'rejected' });
    // The limits themselves are allowed, as in the database rules
    expect(parseProposal('u1', { ...raw, playerId: 'p'.repeat(64), amountCents: 10_000_000 })).not.toBeNull();
    expect(parseProposal('u1', { ...raw, amountCents: 1 })).not.toBeNull();
    // The uid is where the proposal was read from, whatever the data says; unknown fields are dropped
    expect(parseProposal('u1', { ...raw, uid: 'u2', extra: 1 })).toEqual({ uid: 'u1', ...raw });
  });

  it('parseProposal refuses anything else', () => {
    const bad: unknown[] = [
      null,
      undefined,
      'p2',
      50,
      [],
      { ...raw, playerId: '' },
      { ...raw, playerId: 'p'.repeat(65) },
      { ...raw, playerId: 2 },
      { ...raw, amountCents: 0 },
      { ...raw, amountCents: -5 },
      { ...raw, amountCents: 0.5 },
      { ...raw, amountCents: 10_000_001 },
      { ...raw, amountCents: '50' },
      { ...raw, amountCents: NaN },
      { ...raw, seq: undefined },
      { ...raw, seq: NaN },
      { ...raw, at: undefined },
      { ...raw, at: '1234' },
      { ...raw, result: 'ok' },
      { ...raw, result: null },
    ];
    for (const value of bad) expect(parseProposal('u1', value), String(JSON.stringify(value))).toBeNull();
  });
});

describe('turnKey', () => {
  it('turnKey changes on every move, on undo and on a challenger change', () => {
    const store = setup();
    const key = (challengerId: string) => turnKey(store.getState().state, challengerId);
    const start = store.getState().state;
    const challenger = store.getState().collectAntes();
    const dealt = key(challenger);
    expect(dealt).not.toBe(turnKey(start, challenger)); // the same challenger: the antes make the difference
    expect(key(challenger)).toBe(dealt); // nothing happened: the same turn
    expect(key('p3')).not.toBe(dealt);
    // Same challenger on both sides, so the move alone makes the difference
    store.getState().playHand(challenger, 0.2, 'dealer');
    const played = key(challenger);
    expect(played).not.toBe(dealt);
    store.getState().undo();
    expect(key(challenger)).not.toBe(played);
    const open = key('');
    store.getState().closeBank();
    const closed = key('');
    expect(closed).not.toBe(open);
    expect(store.getState().addPlayer('Dario')).toBeNull();
    expect(key('')).not.toBe(closed); // a seat change is a move too
  });
});

describe('turnKey and «Banco senza pagare»', () => {
  it('a lost one leaves the turn as it was, a won one does not', () => {
    const store = setup();
    store.setState({ state: { ...store.getState().state, rules: { ...store.getState().state.rules, freeBank: true } } });
    const challenger = store.getState().collectAntes();
    const before = turnKey(store.getState().state, challenger);
    expect(store.getState().freeBank('p3', 'dealer')).toBe(true);
    expect(turnKey(store.getState().state, challenger)).toBe(before);
    expect(store.getState().freeBank('p3', 'player')).toBe(true);
    expect(turnKey(store.getState().state, challenger)).not.toBe(before);
  });
});

describe('turnKey and undo', () => {
  it('turnKey returns to its old value after an undo', () => {
    const store = setup();
    const challenger = store.getState().collectAntes();
    const before = turnKey(store.getState().state, challenger);
    store.getState().playHand(challenger, 0.2, 'dealer');
    store.getState().undo();
    // So a key alone cannot tell an old turn from the current one: callers compare consecutive states
    expect(turnKey(store.getState().state, challenger)).toBe(before);
  });
});

describe('isValidBet', () => {
  // Two players: pot 0,40 and Bruno (p2) to play against Anna (p1)
  const twoAtTheTable = (): GameState => {
    const store = setup(['Anna', 'Bruno']);
    store.getState().collectAntes();
    return store.getState().state;
  };

  it('a valid bet from the challenger', () => {
    const state = twoAtTheTable();
    expect(state.pot).toBe(0.4);
    expect(isValidBet('p2', 20, state, 'p2')).toBe(true);
    expect(isValidBet('p2', 40, state, 'p2')).toBe(true);
  });

  it('refuses', () => {
    const state = twoAtTheTable();
    expect(isValidBet('p2', 19, state, 'p2')).toBe(false); // below the minimum
    expect(isValidBet('p2', 41, state, 'p2')).toBe(false); // above the pot
    for (const cents of [0, -20, 20.5, NaN, Infinity]) expect(isValidBet('p2', cents, state, 'p2'), String(cents)).toBe(false);
    expect(isValidBet('p2', 20, { ...state, roundActive: false }, 'p2')).toBe(false); // no hand to play
    expect(isValidBet('p2', 20, state, '')).toBe(false); // nobody selected
    expect(isValidBet('p1', 20, state, 'p1')).toBe(false); // the dealer
    expect(isValidBet('zz', 20, state, 'zz')).toBe(false); // nobody by that id
    const away = { ...state, players: state.players.map((p) => (p.id === 'p2' ? { ...p, away: true } : p)) };
    expect(isValidBet('p2', 20, away, 'p2')).toBe(false);
  });

  it('in the first giro not more than the pot less the ante, unless the rules allow it', () => {
    const state = { ...twoAtTheTable(), pot: 0.8, rules: DEFAULT_RULES };
    expect(isValidBet('p2', 60, state, 'p2')).toBe(true);
    expect(isValidBet('p2', 61, state, 'p2')).toBe(false);
    expect(isValidBet('p2', 80, state, 'p2')).toBe(false);
    expect(isValidBet('p2', 80, { ...state, gameRound: 2 }, 'p2')).toBe(true);
    expect(isValidBet('p2', 20, { ...state, pot: 0.3 }, 'p2')).toBe(true); // the minimum always goes
    expect(isValidBet('p2', 21, { ...state, pot: 0.3 }, 'p2')).toBe(false);
  });

  it('refuses another player and who already played in this giro', () => {
    const store = setup();
    store.getState().collectAntes();
    expect(isValidBet('p3', 20, store.getState().state, 'p2')).toBe(false); // not the selected challenger
    store.getState().playHand('p2', 0.2, 'dealer');
    const state = store.getState().state;
    expect(isValidBet('p2', 20, state, 'p2')).toBe(false);
    expect(isValidBet('p3', 20, state, 'p3')).toBe(true);
  });

  it('when the pot is below the ante the minimum is the whole pot', () => {
    const store = setup(['Anna', 'Bruno']);
    store.getState().collectAntes();
    store.getState().playHand('p2', 0.3, 'player'); // the only challenger, so the next giro is theirs again
    const state = store.getState().state;
    expect(state.pot).toBe(0.1);
    expect(isValidBet('p2', 10, state, 'p2')).toBe(true);
    expect(isValidBet('p2', 5, state, 'p2')).toBe(false);
    expect(isValidBet('p2', 11, state, 'p2')).toBe(false);
  });
});
