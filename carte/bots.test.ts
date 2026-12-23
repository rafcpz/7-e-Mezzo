import { describe, expect, it } from 'vitest';
import { createGameState, DEFAULT_RULES } from '../gameState';
import { createGameStore } from '../gameStore';
import { loadGame, STORAGE_KEY } from '../storage';
import { buildSnapshot } from '../sync/snapshot';
import type { SavedGame } from '../types';
import { BOT_NAMES, drawStyles, freeBotName } from './bots';
import { newCards } from './hand';

const seeded = (...values: number[]) => (below: number) => (values.length > 1 ? values.shift()! : values[0]) % below;

function make(seats: Array<string | { name: string; bot?: boolean }> = ['Anna', { name: 'Gino', bot: true }, { name: 'Pina', bot: true }], bots?: SavedGame['bots']) {
  let n = 0;
  let last!: SavedGame;
  const state = createGameState(seats, 0.2, DEFAULT_RULES, () => `p${++n}`);
  const store = createGameStore({ version: 1, state, history: [], cards: newCards(() => 0), ...(bots ? { bots } : {}) }, {
    save: (g) => { last = g; }, newId: () => `n${++n}`, random: seeded(1),
  });
  return { store, saved: () => last };
}

describe('the names and the characters', () => {
  it('a free name is never one already at the table, even when the list is over', () => {
    expect(BOT_NAMES).toContain(freeBotName([], seeded(3)));
    expect(freeBotName(BOT_NAMES.slice(1).map((s) => ` ${s.toUpperCase()}`), seeded(5))).toBe(BOT_NAMES[0]);
    const over = freeBotName([...BOT_NAMES], seeded(0));
    expect(BOT_NAMES).not.toContain(over);
    expect(freeBotName([...BOT_NAMES, over], seeded(0))).not.toBe(over);
  });

  it('each one is drawn on its own, a good saved one is kept, a damaged one drawn again', () => {
    const { players } = createGameState([{ name: 'A', bot: true }, { name: 'B', bot: true }, 'C'], 1, DEFAULT_RULES, (() => { let n = 0; return () => `p${++n}`; })());
    expect(drawStyles(players, undefined, seeded(2))).toEqual({ p1: 'spericolato', p2: 'spericolato' });
    expect(drawStyles(players, { p1: 'prudente', p2: 'boh', p3: 'prudente' }, seeded(1))).toEqual({ p1: 'prudente', p2: 'equilibrato' });
    expect(drawStyles(players, 'rotto', seeded(0))).toEqual({ p1: 'prudente', p2: 'prudente' });
  });
});

describe('the app players in the game', () => {
  it('who they are is in the players, their character only beside the state', () => {
    const { store, saved } = make();
    expect(saved().state.players.map((p) => p.bot)).toEqual([undefined, true, true]);
    expect(saved().bots).toEqual({ p2: 'equilibrato', p3: 'equilibrato' });
    store.getState().collectAntes();
    const { state, history } = store.getState();
    const open = JSON.stringify([state, history, buildSnapshot(state, 'p2', 1, 1)]);
    expect(open).not.toMatch(/prudente|equilibrato|spericolato/);
  });

  it('the character survives a reload, and a game without them saves none', () => {
    const { saved } = make(undefined, { p2: 'prudente', p3: 'spericolato' });
    const data = new Map([[STORAGE_KEY, JSON.stringify(saved())]]);
    const loaded = loadGame({ getItem: (k) => data.get(k) ?? null, setItem: () => {}, removeItem: (k) => { data.delete(k); } })!;
    expect(loaded.state.players[1].bot).toBe(true);
    let again!: SavedGame;
    createGameStore(loaded, { save: (g) => { again = g; } });
    expect(again.bots).toEqual({ p2: 'prudente', p3: 'spericolato' });
    expect('bots' in make(['Anna', 'Bruno']).saved()).toBe(false);
  });

  it('they come in, leave and come back like the others, with the same character', () => {
    const { store, saved } = make();
    store.getState().collectAntes();
    store.getState().closeBank();
    expect(store.getState().addPlayer('Rosa', true)).toBeNull();
    const rosa = store.getState().state.players.find((p) => p.name === 'Rosa')!;
    expect(rosa.bot).toBe(true);
    const style = saved().bots![rosa.id];
    expect(style).toBeTruthy();
    expect(store.getState().removePlayer(rosa.id)).toBeNull();
    expect(store.getState().rejoinPlayer(rosa.id)).toBeNull();
    expect(saved().bots![rosa.id]).toBe(style);
    expect(store.getState().state.logs[0].message).toBe('Rientra Rosa');
  });

  it('the last person cannot leave them alone', () => {
    const { store } = make();
    store.getState().collectAntes();
    store.getState().closeBank();
    expect(store.getState().removePlayer('p1')).toBe('Al tavolo deve restare almeno una persona.');
    store.getState().addPlayer('Bruno');
    expect(store.getState().removePlayer('p1')).toBeNull();
  });
});
