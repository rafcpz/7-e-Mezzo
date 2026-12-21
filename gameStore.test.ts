import { describe, it, expect, vi } from 'vitest';
import { createGameStore, GameStore } from './gameStore';
import { createGameState, DEFAULT_RULES } from './gameState';
import { computeBalances, isApproximatelyZero } from './balances';
import { SavedGame } from './types';

const setup = () => {
  let n = 0;
  const seq = () => `p${++n}`;
  const initial: SavedGame = { version: 1, state: createGameState(['Anna', 'Bruno', 'Carla'], 0.2, DEFAULT_RULES, seq), history: [] };
  const save = vi.fn();
  let k = 0;
  const store: GameStore = createGameStore(initial, { save, newId: () => `id${++k}`, now: () => 1000 + k });
  return { store, save, ids: initial.state.players.map((p) => p.id) };
};

const bal = (store: GameStore, ids: string[]) => computeBalances(ids, store.getState().state.logs);
const zeroSum = (store: GameStore, ids: string[]) =>
  isApproximatelyZero(
    Object.values(bal(store, ids)).reduce((a, b) => a + b, 0) + store.getState().state.pot,
  );

describe('gameStore', () => {
  it('collectAntes: everyone pays, dealer included', () => {
    const { store, ids } = setup();
    const next = store.getState().collectAntes();
    const s = store.getState().state;
    expect(s.pot).toBe(0.6);
    expect(s.roundActive).toBe(true);
    expect(s.logs).toHaveLength(1);
    expect(s.logs[0].type).toBe('ante');
    expect(s.logs[0].movements).toEqual(ids.map((playerId) => ({ playerId, amount: -0.2 })));
    expect(next).toBe(ids[1]);
  });

  it('collectAntes twice does nothing the second time', () => {
    const { store } = setup();
    store.getState().collectAntes();
    expect(store.getState().collectAntes()).toBe('');
    expect(store.getState().state.pot).toBe(0.6);
    expect(store.getState().history).toHaveLength(1);
  });

  it('dealer wins: the bet goes into the pot', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    const r = store.getState().playHand(ids[1], 0.5, 'dealer');
    const s = store.getState().state;
    expect(r).toEqual({ ok: true, nextChallengerId: ids[2] });
    expect(s.pot).toBe(1.1);
    expect(s.logs[0].message).toBe('Bruno perde. Paga al piatto');
    expect(s.logs[0].movements).toEqual([{ playerId: ids[1], amount: -0.5 }]);
    expect(s.playersPlayedThisRound).toEqual([ids[1]]);
  });

  it('player wins: the bet comes out of the pot', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().playHand(ids[1], 0.4, 'player');
    expect(store.getState().state.pot).toBe(0.2);
  });

  it('refuses a win larger than the pot without recording a move', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    const before = store.getState();
    const r = store.getState().playHand(ids[1], 0.7, 'player');
    expect(r).toEqual({ ok: false, error: 'Impossibile pagare più del piatto disponibile.' });
    expect(store.getState().state).toBe(before.state);
    expect(store.getState().history).toBe(before.history);
  });

  it('refuses an amount that rounds to zero', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    const before = store.getState();
    expect(store.getState().playHand(ids[1], 0.004, 'dealer')).toEqual({ ok: false, error: null });
    expect(store.getState().state).toBe(before.state);
    expect(store.getState().history).toBe(before.history);
  });

  it('a win just above the pot is clamped to the pot', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    const r = store.getState().playHand(ids[1], 0.605, 'player');
    const s = store.getState().state;
    expect(r).toEqual({ ok: true, nextChallengerId: '' });
    expect(s.pot).toBe(0);
    expect(s.logs[1].movements).toEqual([{ playerId: ids[1], amount: 0.6 }]);
    expect(zeroSum(store, ids)).toBe(true);
  });

  it('refuses invalid amounts, unknown challengers and a challenger who already played', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    expect(store.getState().playHand(ids[1], NaN, 'dealer')).toEqual({ ok: false, error: null });
    expect(store.getState().playHand(ids[1], 0, 'dealer')).toEqual({ ok: false, error: null });
    expect(store.getState().playHand('nobody', 0.1, 'dealer')).toEqual({ ok: false, error: null });
    store.getState().playHand(ids[1], 0.1, 'dealer');
    const len = store.getState().history.length;
    expect(store.getState().playHand(ids[1], 0.1, 'dealer')).toEqual({ ok: false, error: null });
    expect(store.getState().history).toHaveLength(len);
  });

  it('refuses a hand without an active round or with the dealer as challenger', () => {
    const { store, ids } = setup();
    const before = store.getState();
    expect(store.getState().playHand(ids[1], 0.1, 'dealer')).toEqual({ ok: false, error: null });
    expect(store.getState().state).toBe(before.state);
    expect(store.getState().history).toBe(before.history);
    store.getState().collectAntes();
    const active = store.getState();
    expect(store.getState().playHand(ids[0], 0.1, 'dealer')).toEqual({ ok: false, error: null });
    expect(store.getState().state).toBe(active.state);
    expect(store.getState().history).toBe(active.history);
  });

  it('sbancato: pot empty, bank passes, only the hand entry moves money', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    const r = store.getState().playHand(ids[1], 0.6, 'player');
    const s = store.getState().state;
    expect(r).toEqual({ ok: true, nextChallengerId: '' });
    expect(s.pot).toBe(0);
    expect(s.currentDealerId).toBe(ids[1]);
    expect(s.gameRound).toBe(1);
    expect(s.roundActive).toBe(false);
    expect(s.logs).toHaveLength(3);
    const [sb, hand] = s.logs;
    expect(sb.message).toBe('SBANCATO! Bruno svuota il piatto. Il turno passa a Bruno.');
    expect(sb.movements).toBeUndefined();
    expect(hand.message).toBe('Bruno vince la mano contro il banco');
    expect(hand.movements).toEqual([{ playerId: ids[1], amount: 0.6 }]);
  });

  it('completing the giro starts the next one', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().playHand(ids[1], 0.1, 'dealer');
    store.getState().playHand(ids[2], 0.1, 'dealer');
    const s = store.getState().state;
    expect(s.gameRound).toBe(2);
    expect(s.playersPlayedThisRound).toEqual([]);
    expect(s.logs[0].message).toBe('Tutti i giocatori hanno giocato. Inizia il Giro 2 per questo mazziere.');
  });

  it('closeBank: the dealer collects and the bank rotates', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank();
    const s = store.getState().state;
    expect(s.logs[0].type).toBe('collect');
    expect(s.logs[0].movements).toEqual([{ playerId: ids[0], amount: 0.6 }]);
    expect(s.pot).toBe(0);
    expect(s.currentDealerId).toBe(ids[1]);
    expect(s.players.map((p) => p.isDealer)).toEqual([false, true, false]);
  });

  it('undo restores the previous state and reports the move', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    const earlier = store.getState().state;
    store.getState().playHand(ids[1], 0.5, 'dealer');
    const msg = store.getState().undo();
    expect(msg).toBe('Annullato: Bruno perde. Paga al piatto +0,50 €');
    expect(store.getState().state).toEqual(earlier);
    expect(store.getState().history).toHaveLength(1);
  });

  it('undo of a sbancato restores the pot, the bank and the balances', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().playHand(ids[1], 0.3, 'dealer');
    const before = store.getState().state;
    expect(store.getState().playHand(ids[2], 0.9, 'player')).toEqual({ ok: true, nextChallengerId: '' }); // sbancato
    expect(store.getState().state.currentDealerId).toBe(ids[1]);
    expect(store.getState().state.pot).toBe(0);
    const msg = store.getState().undo();
    // The money entry, not the informational SBANCATO banner, names the undo
    expect(msg).toBe('Annullato: Carla vince la mano contro il banco −0,90 €');
    expect(store.getState().state).toEqual(before);
    expect(store.getState().state.pot).toBe(0.9);
    expect(zeroSum(store, ids)).toBe(true);
  });

  it('undo of a closeBank restores the bank and keeps the money balanced', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().playHand(ids[1], 0.3, 'dealer');
    const before = store.getState().state;
    store.getState().closeBank();
    expect(store.getState().state.currentDealerId).toBe(ids[1]);
    expect(store.getState().state.pot).toBe(0);
    const msg = store.getState().undo();
    expect(msg).toBe('Annullato: Fine turno! Anna incassa il piatto rimanente +0,90 €');
    expect(store.getState().state).toEqual(before);
    expect(store.getState().state.currentDealerId).toBe(ids[0]);
    expect(zeroSum(store, ids)).toBe(true);
  });

  it('undo with no history returns null', () => {
    const { store } = setup();
    expect(store.getState().undo()).toBeNull();
  });

  it('each successful move records exactly one undo step', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    expect(store.getState().history).toHaveLength(1);
    store.getState().playHand(ids[1], 0.3, 'dealer');
    expect(store.getState().history).toHaveLength(2);
    store.getState().playHand(ids[2], 0.3, 'player'); // completes the giro: still one step
    expect(store.getState().history).toHaveLength(3);
    store.getState().closeBank();
    expect(store.getState().history).toHaveLength(4);
  });

  it('balances plus pot stay at zero through a whole bank', () => {
    const { store, ids } = setup();
    const check = () => expect(zeroSum(store, ids)).toBe(true);
    check();
    store.getState().collectAntes(); check();
    store.getState().playHand(ids[1], 0.3, 'dealer'); check();
    store.getState().playHand(ids[2], 0.4, 'player'); check();
    store.getState().playHand(ids[1], 0.5, 'player'); check(); // sbancato
    check();
    store.getState().collectAntes(); check();
    store.getState().closeBank(); check();
  });

  it('saves at creation and after every change', () => {
    const { store, save, ids } = setup();
    expect(save).toHaveBeenCalledTimes(1);
    store.getState().collectAntes();
    store.getState().playHand(ids[1], 0.1, 'dealer');
    expect(save).toHaveBeenCalledTimes(3);
    const { state, history } = store.getState();
    expect(save).toHaveBeenLastCalledWith({ version: 1, state, history });
  });
});
