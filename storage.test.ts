import { describe, it, expect } from 'vitest';
import { SavedGame } from './types';
import { createGameState } from './gameState';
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
});
