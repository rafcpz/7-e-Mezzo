import { describe, it, expect } from 'vitest';
import { SavedGame } from './types';
import { createGameState, DEFAULT_RULES } from './gameState';
import { STORAGE_KEY, loadGame, saveGame, clearGame } from './storage';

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
      for (const rules of [{ allowAllInFirstGiro: 'x', giriPerDealer: null }, { allowAllInFirstGiro: true, giriPerDealer: 0 }, { allowAllInFirstGiro: true, giriPerDealer: 1.5 }]) {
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
