import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES } from '../gameState';
import { createGameStore } from '../gameStore';
import type { Denom } from '../tavolo/coinPhysics';
import { flightsSince } from '../tavolo/plateDirector';
import type { GameState } from '../types';
import { buildSnapshot } from './snapshot';
import { plateNext, plateStart } from './viewFlights';

const player = (id: string, isDealer = false) => ({ id, name: id, isDealer, roundsPlayed: 0 });
const state: GameState = {
  players: [player('marco', true), player('anna'), player('bruno')], pot: 0, ante: 0.2, rules: { ...DEFAULT_RULES },
  firstDealerId: 'marco', currentDealerId: 'marco', roundActive: false, logs: [], gameRound: 1, playersPlayedThisRound: [],
};

function table() {
  const store = createGameStore({ version: 1, state, history: [] }, { save: () => {} });
  let seq = 0;
  let snap = buildSnapshot(store.getState().state, 'anna', seq, 0);
  let game = plateStart(snap);
  /** What the phone sees fly once the table has done this. */
  return (act: (game: ReturnType<typeof store.getState>) => void) => {
    act(store.getState());
    const next = buildSnapshot(store.getState().state, 'anna', ++seq, 0);
    const before = game;
    game = plateNext(game, snap, next);
    snap = next;
    return { flights: flightsSince(before.logs, game.logs), pot: game.pot, same: before === game };
  };
}

describe('the plate on a player\'s phone', () => {
  it('sees the antes, a lost bet and a won one', () => {
    const see = table();
    expect(see((g) => { g.collectAntes(); }).flights).toEqual([['marco', 'anna', 'bruno'].map((playerId) => ({ kind: 'in', playerId, cents: 20 }))]);
    expect(see((g) => { g.playHand('anna', 0.4, 'dealer'); })).toMatchObject({ flights: [[{ kind: 'in', playerId: 'anna', cents: 40 }]], pot: 1 });
    expect(see((g) => { g.playHand('bruno', 0.3, 'player'); })).toMatchObject({ flights: [[{ kind: 'out', playerId: 'bruno', cents: 30 }]], pot: 0.7 });
  });

  it('two hands in one snapshot fly together', () => {
    const see = table();
    see((g) => { g.collectAntes(); });
    const { flights } = see((g) => { g.playHand('anna', 0.4, 'dealer'); g.playHand('bruno', 0.3, 'player'); });
    expect(flights).toEqual([[{ kind: 'in', playerId: 'anna', cents: 40 }, { kind: 'out', playerId: 'bruno', cents: 30 }]]);
  });

  it('an undo only puts the pot right, also as the first thing seen', () => {
    const see = table();
    see((g) => { g.collectAntes(); });
    see((g) => { g.playHand('anna', 0.4, 'dealer'); });
    expect(see((g) => { g.undo(); })).toMatchObject({ flights: 'sync', pot: 0.6 });
    expect(see((g) => { g.undo(); })).toMatchObject({ flights: 'sync', pot: 0 });
  });

  it('a snapshot with nothing new moves nothing', () => {
    expect(table()(() => {}).same).toBe(true);
  });

  it('has the pieces of the central phone, also when only they change', () => {
    const store = createGameStore({ version: 1, state, history: [] }, { save: () => {} });
    store.getState().collectAntes();
    const shot = (seq: number, coins: Denom[]) => buildSnapshot(store.getState().state, 'anna', seq, 0, null, null, null, coins);
    const first = shot(1, [20, 20, 20]);
    const game = plateStart(first);
    expect(game.pieces).toEqual([20, 20, 20]);
    expect(plateNext(game, first, shot(2, [20, 20, 20]))).toBe(game);
    const other = plateNext(game, first, shot(3, [50, 10]));
    expect(other.pieces).toEqual([50, 10]);
    expect(flightsSince(game.logs, other.logs)).toEqual([]);
  });
});
