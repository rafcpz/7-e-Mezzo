import { describe, it, expect, beforeEach } from 'vitest';
import { GameState, HistoryEntry } from './types';
import { createGameState, DEFAULT_RULES, isAllInAllowed, giroLimitReached, pushHistory, undo, describeUndo, advanceGiro, nextChallengerId, giroAfterHand } from './gameState';

let i = 0;
const ids = () => `p${i++}`;
beforeEach(() => {
  i = 0;
});

const withMove = (state: GameState, pot: number, message: string, amount: number | undefined): GameState => ({
  ...state,
  pot,
  roundActive: true,
  logs: [{ id: 'l' + state.logs.length, timestamp: 0, message, type: 'win', amount, movements: amount === undefined ? undefined : [{ playerId: 'p1', amount: -amount }] }, ...state.logs],
});

describe('gameState', () => {
  it('creates a game with the first player as dealer', () => {
    const s = createGameState(['Anna', 'Bruno'], 0.2, DEFAULT_RULES, ids);
    expect(s.players.map((p) => [p.id, p.name, p.isDealer])).toEqual([
      ['p0', 'Anna', true],
      ['p1', 'Bruno', false],
    ]);
    expect(s.currentDealerId).toBe('p0');
    expect(s).toMatchObject({ pot: 0, ante: 0.2, roundActive: false, gameRound: 1, logs: [], playersPlayedThisRound: [] });
  });

  it('undo restores the exact previous state', () => {
    const s0 = createGameState(['A', 'B', 'C'], 0.2, DEFAULT_RULES, ids);
    const s1 = withMove(s0, 0.6, 'Tutti pagano', 0.6);
    const h1 = pushHistory([], s0);
    const s2 = { ...withMove(s1, 0, 'B vince', -0.6), currentDealerId: 'p1' };
    const h2 = pushHistory(h1, s1);
    const r = undo(h2, s2)!;
    expect(r.state).toEqual(s1);
    expect(r.history).toEqual(h1);
    expect(undo(r.history, r.state)!.state).toEqual(s0);
  });

  it('undo on empty history returns null', () => {
    expect(undo([], createGameState(['A', 'B'], 0.2, DEFAULT_RULES, ids))).toBeNull();
  });

  it('history keeps at most the limit', () => {
    let h: HistoryEntry[] = [];
    const s = createGameState(['A', 'B'], 0.2, DEFAULT_RULES, ids);
    for (let n = 0; n < 201; n++) h = pushHistory(h, { ...s, pot: n });
    expect(h).toHaveLength(200);
    expect(h[0].state.pot).toBe(1);
  });

  it('snapshots do not store the logs', () => {
    const s = withMove(createGameState(['A', 'B'], 0.2, DEFAULT_RULES, ids), 0.4, 'x', 0.4);
    const entry = pushHistory([], s)[0];
    expect(entry.logCount).toBe(1);
    expect('logs' in entry.state).toBe(false);
  });

  it('describes the undone move', () => {
    const s0 = createGameState(['A', 'B'], 0.2, DEFAULT_RULES, ids);
    const s1 = withMove(s0, 0.4, "Tutti pagano l'imposta (0,20 €)", 0.4);
    expect(describeUndo(s1, s0)).toBe("Annullato: Tutti pagano l'imposta (0,20 €) −0,40 €");
    const s2 = withMove(withMove(s1, 0.2, 'B vince la mano contro il banco', -0.2), 0.2, 'Giro 2', undefined);
    expect(describeUndo(s2, s1)).toBe('Annullato: B vince la mano contro il banco +0,20 €');
    expect(describeUndo(s0, s0)).toBe('Annullato');
  });

  describe('giro', () => {
    const P = [{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }];
    it('marks a player as played', () => expect(advanceGiro([], 'B', 3)).toEqual({ played: ['B'], giroComplete: false }));
    it('does not add a player twice', () => expect(advanceGiro(['B'], 'B', 3)).toEqual({ played: ['B'], giroComplete: false }));
    it('completing the giro resets the list', () => expect(advanceGiro(['B', 'C'], 'D', 3)).toEqual({ played: [], giroComplete: true }));
    it('two players: giro completes every hand', () => expect(advanceGiro([], 'B', 1)).toEqual({ played: [], giroComplete: true }));
    it('first challenger is the one after the dealer', () => expect(nextChallengerId(P, 'B', [], null)).toBe('C'));
    it('skips players who already played', () => expect(nextChallengerId(P, 'A', ['C'], 'B')).toBe('D'));
    it('wraps around the table and skips the dealer', () => expect(nextChallengerId(P, 'A', ['B'], 'D')).toBe('C'));
    it('next challenger after a completed giro', () => expect(nextChallengerId(P, 'A', [], 'D')).toBe('B'));
    it('returns empty when everyone played', () => expect(nextChallengerId(P, 'A', ['B', 'C', 'D'], 'B')).toBe(''));
    it('after a hand the next one who has not played is proposed', () =>
      expect(giroAfterHand(P, 'A', ['B'], 'D')).toEqual({ played: ['B', 'D'], giroComplete: false, nextId: 'C' }));
    it('after the last hand of a giro the new giro starts after the dealer', () =>
      expect(giroAfterHand(P, 'A', ['B', 'D'], 'C')).toEqual({ played: [], giroComplete: true, nextId: 'B' }));
    it('two players: the only challenger is proposed again', () =>
      expect(giroAfterHand([{ id: 'A' }, { id: 'B' }], 'A', [], 'B')).toEqual({ played: [], giroComplete: true, nextId: 'B' }));
    it('without a dealer the first player not yet played is proposed', () =>
      expect(nextChallengerId(P, null, ['A'], null)).toBe('B'));
  });
});

describe('rules in the game state', () => {
  it('defaults to today\'s rules and records the first dealer', () => {
    const s = createGameState(['A', 'B'], 0.2);
    expect(s.rules).toEqual(DEFAULT_RULES);
    expect(s.firstDealerId).toBe(s.players[0].id);
  });

  it('stores the given rules', () => {
    const rules = { allowAllInFirstGiro: true, giriPerDealer: 3 };
    expect(createGameState(['A', 'B'], 0.2, rules).rules).toEqual(rules);
  });

  it('allows «Banco!» from the second giro, or always when the rule says so', () => {
    const s = createGameState(['A', 'B'], 0.2);
    expect(isAllInAllowed(s)).toBe(false);
    expect(isAllInAllowed({ ...s, gameRound: 2 })).toBe(true);
    expect(isAllInAllowed({ ...s, rules: { allowAllInFirstGiro: true, giriPerDealer: null } })).toBe(true);
  });

  it('reaches the giro limit only past giriPerDealer', () => {
    const s = createGameState(['A', 'B'], 0.2);
    expect(giroLimitReached({ ...s, gameRound: 99 })).toBe(false);
    const limited = { ...s, rules: { allowAllInFirstGiro: false, giriPerDealer: 3 } };
    expect(giroLimitReached({ ...limited, gameRound: 3 })).toBe(false);
    expect(giroLimitReached({ ...limited, gameRound: 4 })).toBe(true);
  });
});

describe('seats', () => {
  it('seatedPlayers skips away players; canChangeSeats needs a finished bank', async () => {
    const { seatedPlayers, canChangeSeats, createGameState } = await import('./gameState');
    const s = createGameState(['A', 'B', 'C'], 0.2);
    s.players[1].away = true;
    expect(seatedPlayers(s.players).map((p) => p.name)).toEqual(['A', 'C']);
    expect(canChangeSeats(s)).toBe(false); // no logs yet
    const log = { id: 'l', timestamp: 1, message: 'm', type: 'info' as const };
    expect(canChangeSeats({ ...s, logs: [log] })).toBe(true);
    expect(canChangeSeats({ ...s, logs: [log], roundActive: true })).toBe(false);
  });
});
