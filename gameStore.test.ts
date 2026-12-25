import { describe, it, expect, vi } from 'vitest';
import { createGameStore, GameStore } from './gameStore';
import { createGameState, DEFAULT_RULES } from './gameState';
import { computeBalances, isApproximatelyZero } from './balances';
import { GameRules, GameState, SavedGame } from './types';
import { FULL_DECK, type Card } from './carte/deck';
import type { CardsState } from './carte/hand';

// Bets up to the whole pot from the first giro: the limit has its own tests
const ANY_BET = { ...DEFAULT_RULES, allowAllInFirstGiro: true };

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
    expect(sb.message).toBe('SBANCATO! Bruno svuota il piatto. La matta passa a Bruno.');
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
    expect(s.logs[0].message).toBe('Tutti i giocatori hanno giocato. Inizia il Giro 2 per questa matta.');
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
    expect(msg).toBe('Annullato: Bruno perde. Paga al piatto −0,50 €');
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
    expect(msg).toBe('Annullato: Carla vince la mano contro il banco +0,90 €');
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

describe('«Banco senza pagare»', () => {
  /** Anna has the bank, the antes are in: 0,60 €. */
  const table = (rules: Partial<GameRules> = { freeBank: true }) => {
    const t = setup();
    t.store.setState({ state: { ...t.store.getState().state, rules: { ...DEFAULT_RULES, ...rules } } });
    t.store.getState().collectAntes();
    return t;
  };
  const get = (t: ReturnType<typeof table>) => t.store.getState();

  it('won: the whole pot, also in the first giro where «Banco!» is forbidden, and the bank passes', () => {
    const t = table();
    expect(get(t).freeBank(t.ids[2], 'player')).toBe(true);
    const { state, history } = get(t);
    expect(state).toMatchObject({ pot: 0, roundActive: false, currentDealerId: t.ids[1], gameRound: 1, playersPlayedThisRound: [] });
    expect(state.logs[1]).toMatchObject({ type: 'loss', free: true, message: 'Carla vince il banco senza pagare', movements: [{ playerId: t.ids[2], amount: 0.6 }], dealerId: t.ids[1] });
    expect(bal(t.store, t.ids)).toEqual({ [t.ids[0]]: -0.2, [t.ids[1]]: -0.2, [t.ids[2]]: 0.4 });
    expect(zeroSum(t.store, t.ids)).toBe(true);
    expect(history).toHaveLength(2);
    expect(get(t).undo()).toBe('Annullato: Carla vince il banco senza pagare +0,60 €');
    expect(get(t).state).toMatchObject({ pot: 0.6, roundActive: true, currentDealerId: t.ids[0] });
  });

  it('lost: no money moves, the giro goes on and they may still play their turn', () => {
    const t = table();
    const before = get(t).state;
    expect(get(t).freeBank(t.ids[1], 'dealer')).toBe(true);
    const { logs, ...after } = get(t).state;
    const { logs: old, ...same } = before;
    expect(after).toEqual(same);
    expect(logs.slice(1)).toEqual(old);
    expect(logs[0]).toMatchObject({ type: 'win', free: true, message: 'Bruno chiama il banco senza pagare e perde' });
    expect(logs[0].movements).toBeUndefined();
    expect(get(t).undo()).toBe('Annullato: Bruno chiama il banco senza pagare e perde');
    expect(get(t).state).toEqual(before);
    get(t).freeBank(t.ids[1], 'dealer');
    expect(get(t).playHand(t.ids[1], 0.2, 'dealer').ok).toBe(true);
  });

  it('is for anybody but the dealer, also who has played already', () => {
    const t = table();
    get(t).playHand(t.ids[1], 0.2, 'dealer');
    const before = get(t).state;
    for (const id of [t.ids[0], 'nobody', '']) expect(get(t).freeBank(id, 'player')).toBe(false);
    expect(get(t).state).toBe(before);
    expect(get(t).freeBank(t.ids[1], 'player')).toBe(true);
    expect(bal(t.store, t.ids)[t.ids[1]]).toBeCloseTo(0.4); // -0,20 -0,20 +0,80
  });

  it('is refused between two banks, to who has left, and where the table does not play so', () => {
    const t = table();
    get(t).closeBank();
    expect(get(t).freeBank(t.ids[2], 'player')).toBe(false);
    get(t).removePlayer(t.ids[2]);
    get(t).collectAntes();
    expect(get(t).freeBank(t.ids[2], 'player')).toBe(false);
    const plain = table({});
    expect(get(plain).freeBank(plain.ids[1], 'player')).toBe(false);
  });
});

describe('seat changes', () => {
  const allIds = (store: GameStore) => store.getState().state.players.map((p) => p.id);
  const names = (store: GameStore) => store.getState().state.players.map((p) => p.name);
  const NOT_NOW = 'Si cambia giocatori solo quando passa la matta.';

  it('seat changes are refused during a round and before the first collect', () => {
    const { store, ids } = setup();
    expect(store.getState().addPlayer('Dario')).toBe(NOT_NOW);
    store.getState().collectAntes();
    expect(store.getState().addPlayer('Dario')).toBe(NOT_NOW);
    expect(store.getState().removePlayer(ids[2])).toBe(NOT_NOW);
    expect(store.getState().rejoinPlayer(ids[2])).toBe(NOT_NOW);
    expect(store.getState().history).toHaveLength(1); // only the collect
  });

  it('a joiner pays the next imposta, plays, and gets the bank last', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank(); // Bruno is the dealer
    expect(store.getState().addPlayer('Dario')).toBeNull();
    expect(names(store)).toEqual(['Anna', 'Dario', 'Bruno', 'Carla']);
    const first = store.getState().collectAntes();
    const s = store.getState().state;
    expect(s.pot).toBe(0.8);
    const ante = s.logs[0];
    expect(ante.movements!.map((m) => m.playerId).sort()).toEqual([...allIds(store)].sort());
    const dario = s.players.find((p) => p.name === 'Dario')!.id;
    expect(first).toBe(ids[2]); // Carla
    expect(store.getState().playHand(ids[2], 0.2, 'dealer')).toEqual({ ok: true, nextChallengerId: ids[0] });
    expect(store.getState().playHand(ids[0], 0.2, 'dealer')).toEqual({ ok: true, nextChallengerId: dario });
    store.getState().playHand(dario, 0.2, 'dealer');
    expect(store.getState().state.gameRound).toBe(2);
    expect(zeroSum(store, allIds(store))).toBe(true);
    store.getState().closeBank(); // Bruno -> Carla
    store.getState().closeBank(); // Carla -> Anna
    store.getState().closeBank(); // Anna -> Dario last
    expect(store.getState().state.currentDealerId).toBe(dario);
  });

  it('a leaver keeps the balance and stops paying', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().playHand(ids[1], 0.5, 'dealer');
    store.getState().closeBank();
    expect(store.getState().removePlayer(ids[2])).toBeNull();
    expect(store.getState().state.logs[0].message).toBe('Esce Carla con −0,20 €');
    expect(store.getState().state.logs[0].movements).toBeUndefined();
    const before = bal(store, ids)[ids[2]];
    store.getState().collectAntes();
    expect(store.getState().state.pot).toBe(0.4);
    expect(store.getState().state.logs[0].movements).toHaveLength(2);
    expect(bal(store, ids)[ids[2]]).toBe(before);
    expect(zeroSum(store, ids)).toBe(true);
    store.getState().closeBank();
    expect(store.getState().removePlayer(ids[0])).toBe('Al tavolo devono restare almeno 2 giocatori.');
  });

  it('the designated dealer leaving passes the bank on', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank(); // Bruno
    expect(store.getState().removePlayer(ids[1])).toBeNull();
    const s = store.getState().state;
    expect(s.currentDealerId).toBe(ids[2]);
    expect(s.players.find((p) => p.id === ids[2])!.isDealer).toBe(true);
    expect(s.players.find((p) => p.id === ids[1])!.isDealer).toBe(false);
    expect(s.logs[0].dealerId).toBe(ids[2]);
  });

  it('a rejoiner keeps the balance and sits last', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank(); // Bruno
    store.getState().removePlayer(ids[2]); // Carla leaves
    const before = bal(store, ids)[ids[2]];
    store.getState().collectAntes();
    store.getState().closeBank(); // Anna (Bruno -> Anna)
    expect(store.getState().rejoinPlayer(ids[2])).toBeNull();
    expect(names(store)).toEqual(['Anna', 'Bruno', 'Carla']); // dealer Anna at index 0: Carla appended last
    expect(store.getState().state.players.find((p) => p.id === ids[2])!.away).toBeUndefined();
    expect(bal(store, ids)[ids[2]]).toBe(before);
    expect(store.getState().state.logs[0].message).toBe('Rientra Carla');
    expect(zeroSum(store, ids)).toBe(true);
  });

  it('undo of a seat change restores seating and dealer', () => {
    const moves: [string, (s: GameStore, ids: string[]) => string | null][] = [
      ['Entra Dario', (s) => s.getState().addPlayer('Dario')],
      ['Esce Bruno con −0,20 €', (s, ids) => s.getState().removePlayer(ids[1])],
    ];
    for (const [msg, move] of moves) {
      const { store, ids } = setup();
      store.getState().collectAntes();
      store.getState().closeBank(); // Bruno
      const before = structuredClone(store.getState().state);
      expect(move(store, ids)).toBeNull();
      expect(store.getState().undo()).toBe(`Annullato: ${msg}`);
      expect(store.getState().state).toEqual(before);
    }
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank();
    store.getState().removePlayer(ids[2]);
    const before = structuredClone(store.getState().state);
    store.getState().rejoinPlayer(ids[2]);
    expect(store.getState().undo()).toBe('Annullato: Rientra Carla');
    expect(store.getState().state).toEqual(before);
  });

  it('rotating entries record the new dealer', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank();
    expect(store.getState().state.logs[0].type).toBe('collect');
    expect(store.getState().state.logs[0].dealerId).toBe(ids[1]);
    store.getState().collectAntes();
    store.getState().playHand(ids[2], 0.6, 'player'); // sbancato, Carla beats Bruno
    const [banner, win] = store.getState().state.logs;
    expect(win.dealerId).toBe(ids[2]);
    expect(banner.dealerId).toBeUndefined();
  });

  it('duplicate and empty names are refused', () => {
    const { store } = setup();
    store.getState().collectAntes();
    store.getState().closeBank();
    expect(store.getState().addPlayer(' anna ')).toBe("C'è già un giocatore con questo nome.");
    expect(store.getState().addPlayer('')).toBe('Scrivi il nome del giocatore.');
    expect(store.getState().addPlayer('   ')).toBe('Scrivi il nome del giocatore.');
  });

  it('adding the name of an away player points to Rientra', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank();
    store.getState().removePlayer(ids[2]); // Carla leaves
    expect(store.getState().addPlayer(' carla ')).toBe('Carla è uscito: usa Rientra.');
    expect(store.getState().addPlayer('anna')).toBe("C'è già un giocatore con questo nome.");
    expect(names(store)).toEqual(['Anna', 'Bruno', 'Carla']);
  });

  it('a rejoiner who left before the dealer sits just before the current dealer', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank(); // Bruno
    store.getState().removePlayer(ids[0]); // Anna leaves, index 0
    const before = bal(store, ids)[ids[0]];
    store.getState().collectAntes();
    store.getState().closeBank(); // Carla
    expect(store.getState().state.currentDealerId).toBe(ids[2]);
    expect(store.getState().rejoinPlayer(ids[0])).toBeNull();
    expect(names(store)).toEqual(['Bruno', 'Anna', 'Carla']); // rotation from Carla: Bruno, Anna
    expect(bal(store, ids)[ids[0]]).toBe(before);
    expect(zeroSum(store, ids)).toBe(true);
  });

  it('a joiner is appended when the dealer is at index 0', () => {
    const { store } = setup();
    store.getState().collectAntes();
    store.getState().closeBank();
    store.getState().closeBank();
    store.getState().closeBank(); // Anna again
    expect(store.getState().state.currentDealerId).toBe(store.getState().state.players[0].id);
    expect(store.getState().addPlayer('Dario')).toBeNull();
    expect(names(store)).toEqual(['Anna', 'Bruno', 'Carla', 'Dario']);
  });

  it('the last player in the array leaving as dealer passes the bank to the first seated', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank();
    store.getState().closeBank(); // Carla, last in the array
    const before = structuredClone(store.getState().state);
    expect(store.getState().removePlayer(ids[2])).toBeNull();
    const s = store.getState().state;
    expect(s.currentDealerId).toBe(ids[0]);
    expect(s.players.find((p) => p.id === ids[0])!.isDealer).toBe(true);
    expect(s.players.find((p) => p.id === ids[2])!.isDealer).toBe(false);
    expect(s.logs[0].dealerId).toBe(ids[0]);
    expect(store.getState().undo()).toBe('Annullato: Esce Carla con −0,20 €');
    expect(store.getState().state).toEqual(before);
  });

  it('away players are skipped by rotation, antes and hands', () => {
    const { store, ids } = setup();
    store.getState().collectAntes();
    store.getState().closeBank(); // Bruno
    store.getState().removePlayer(ids[2]); // Carla away, next in the array after Bruno
    store.getState().collectAntes();
    expect(store.getState().state.logs[0].movements!.map((m) => m.playerId)).not.toContain(ids[2]);
    const historyLen = store.getState().history.length;
    expect(store.getState().playHand(ids[2], 0.2, 'dealer')).toEqual({ ok: false, error: null });
    expect(store.getState().history).toHaveLength(historyLen);
    store.getState().closeBank();
    expect(store.getState().state.currentDealerId).toBe(ids[0]); // skips away Carla
  });
});

describe("the app's own cards", () => {
  const ALL = FULL_DECK;
  const stacked = (...top: Card[]): Card[] => [...top, ...ALL.filter((c) => !top.includes(c))];
  /** Anna deals, Bruno and Carla challenge; the antes are in (0,60 €) and these cards are on top. */
  const table = (top: Card[], names = ['Anna', 'Bruno', 'Carla'], antes = true, rules: GameRules = ANY_BET) => {
    let n = 0;
    const state = createGameState(names, 0.2, rules, () => `p${++n}`);
    const cards: CardsState = { deck: stacked(...top), discards: [], step: 0, reshuffle: false, voided: false, hand: null };
    const saves: SavedGame[] = [];
    let k = 0;
    const store = createGameStore({ version: 1, state, history: [], cards }, {
      save: (g) => void saves.push(structuredClone(g)), newId: () => `id${++k}`, now: () => 1000 + k, random: () => 0,
    });
    if (antes) store.getState().collectAntes();
    const [dealer, bruno, carla] = state.players.map((p) => p.id);
    return { store, saves, dealer, bruno, carla };
  };
  const get = (s: GameStore) => s.getState();
  /** Bruno's whole hand, both standing on the covered card. */
  const standOff = (t: ReturnType<typeof table>, who: string, cents: number) => {
    expect(get(t.store).dealCards(who)).toBe(true);
    expect(get(t.store).playCard(who, { kind: 'bet', cents })).toBe(true);
    expect(get(t.store).playCard(who, { kind: 'stand' })).toBe(true);
    expect(get(t.store).playCard(t.dealer, { kind: 'stand' })).toBe(true);
  };
  /** The same money moves by hand, in a game with a real deck. */
  const byHand = (moves: Array<[string, number, 'player' | 'dealer']>) => {
    const plain = table([]);
    for (const [id, amount, winner] of moves) expect(get(plain.store).playHand(id, amount, winner).ok).toBe(true);
    return get(plain.store).state;
  };
  // Ids and times aside: dealing uses an id of its own
  const bare = (state: GameState) => ({ ...state, logs: state.logs.map(({ id: _id, timestamp: _t, ...l }) => l) });

  it('a game without cards has none, saves none and refuses the card moves', () => {
    const { store, save, ids } = setup();
    get(store).collectAntes();
    expect(get(store).cards).toBeNull();
    expect(get(store).dealCards(ids[1])).toBe(false);
    expect(get(store).playCard(ids[1], { kind: 'card' })).toBe(false);
    expect(get(store).skipPlayer(ids[1])).toBe(false);
    expect(get(store).voidHand()).toBe(false);
    expect(Object.keys(save.mock.lastCall![0])).toEqual(['version', 'state', 'history']);
  });

  it('deals only in an active round, with no hand open, to a seated challenger who has not played', () => {
    const early = table([], undefined, false);
    expect(get(early.store).dealCards(early.bruno)).toBe(false);
    const t = table(['coppe-3', 'spade-4']);
    for (const id of [t.dealer, 'nobody', '']) expect(get(t.store).dealCards(id)).toBe(false);
    standOff(t, t.bruno, 20);
    expect(get(t.store).dealCards(t.bruno)).toBe(false);
    expect(get(t.store).dealCards(t.carla)).toBe(true);
    expect(get(t.store).dealCards(t.carla)).toBe(false);
  });

  it('does not deal to a player who left', () => {
    const t = table([], undefined, false);
    get(t.store).collectAntes();
    get(t.store).closeBank(); // Bruno deals now
    expect(get(t.store).removePlayer(t.carla)).toBeNull();
    get(t.store).collectAntes();
    expect(get(t.store).dealCards(t.carla)).toBe(false);
  });

  it('takes only a bet within the limits of the table', () => {
    const t = table(['coppe-3', 'spade-4']);
    get(t.store).dealCards(t.bruno);
    const before = get(t.store);
    for (const cents of [10, 19, 61, 0, -20, 20.5]) expect(get(t.store).playCard(t.bruno, { kind: 'bet', cents })).toBe(false);
    expect(get(t.store).playCard(t.dealer, { kind: 'bet', cents: 20 })).toBe(false);
    expect(get(t.store).cards).toBe(before.cards);
    expect(get(t.store).playCard(t.bruno, { kind: 'bet', cents: 60 })).toBe(true);
    expect(get(t.store).cards?.hand?.betCents).toBe(60);
  });

  it('settles the money once, in the same save as the last card', () => {
    const t = table(['coppe-5', 'spade-4']);
    get(t.store).dealCards(t.bruno);
    const steps = [
      [t.bruno, { kind: 'bet', cents: 40 }], [t.bruno, { kind: 'stand' }], [t.dealer, { kind: 'stand' }],
    ] as const;
    for (const [id, action] of steps) {
      const count = t.saves.length;
      expect(get(t.store).playCard(id, action)).toBe(true);
      expect(t.saves).toHaveLength(count + 1);
    }
    const last = t.saves[t.saves.length - 1];
    expect(last.cards?.hand).toMatchObject({ phase: 'done', outcome: 'player' });
    expect(last.state.logs[0].message).toBe('Bruno vince la mano contro il banco');
    expect(last.state.pot).toBe(0.2);
    // The page reloads right after the winning tap
    const again = createGameStore(last, { save: vi.fn() });
    expect(again.getState().playCard(t.dealer, { kind: 'stand' })).toBe(false);
    expect(again.getState().state.pot).toBe(0.2);
    expect(again.getState().state.logs).toHaveLength(2);
  });

  it('a win, a loss, a bust and a sbancato move the money as by hand', () => {
    const win = table(['coppe-5', 'spade-4']);
    standOff(win, win.bruno, 40);
    expect(bare(get(win.store).state)).toEqual(bare(byHand([['p2', 0.4, 'player']])));

    const loss = table(['coppe-3', 'spade-4', 'coppe-2', 'bastoni-4']);
    standOff(loss, loss.bruno, 20);
    standOff(loss, loss.carla, 30); // the last of the giro
    expect(bare(get(loss.store).state)).toEqual(bare(byHand([['p2', 0.2, 'dealer'], ['p3', 0.3, 'dealer']])));
    expect(get(loss.store).state.gameRound).toBe(2);

    const bust = table(['coppe-7', 'spade-4', 'coppe-6']);
    get(bust.store).dealCards(bust.bruno);
    get(bust.store).playCard(bust.bruno, { kind: 'bet', cents: 25 });
    get(bust.store).playCard(bust.bruno, { kind: 'card' });
    expect(bare(get(bust.store).state)).toEqual(bare(byHand([['p2', 0.25, 'dealer']])));

    const broke = table(['coppe-5', 'spade-4']);
    standOff(broke, broke.bruno, 60);
    expect(bare(get(broke.store).state)).toEqual(bare(byHand([['p2', 0.6, 'player']])));
    expect(get(broke.store).state.currentDealerId).toBe(broke.bruno);
  });

  it('allows nothing else while a hand is open', () => {
    const t = table(['coppe-3', 'spade-4']);
    get(t.store).dealCards(t.bruno);
    const before = get(t.store);
    expect(get(t.store).undo()).toBeNull();
    get(t.store).closeBank();
    expect(get(t.store).playHand(t.bruno, 0.2, 'dealer')).toEqual({ ok: false, error: null });
    expect(get(t.store).skipPlayer(t.carla)).toBe(false);
    expect(get(t.store).addPlayer('Dino')).not.toBeNull();
    expect(get(t.store).removePlayer(t.carla)).not.toBeNull();
    expect(get(t.store).state).toBe(before.state);
    expect(get(t.store).cards).toBe(before.cards);
    expect(get(t.store).history).toBe(before.history);
  });

  it('has no «Banco senza pagare»: its deck is always in order', () => {
    const t = table(['coppe-5', 'spade-4'], undefined, undefined, { ...ANY_BET, freeBank: true });
    expect(get(t.store).freeBank(t.bruno, 'player')).toBe(false);
  });

  it('burns a 4 only where the table plays so, with no money and nothing to undo', () => {
    const plain = table(['coppe-4', 'spade-4', 'coppe-5', 'bastoni-6']);
    get(plain.store).dealCards(plain.bruno);
    expect(get(plain.store).playCard(plain.bruno, { kind: 'burn' })).toBe(false);

    const t = table(['coppe-4', 'spade-4', 'coppe-5', 'bastoni-6'], undefined, undefined, { ...ANY_BET, burnFours: true });
    get(t.store).dealCards(t.bruno);
    const before = get(t.store);
    expect(get(t.store).playCard(t.dealer, { kind: 'burn' })).toBe(false);
    expect(get(t.store).playCard(t.bruno, { kind: 'burn' })).toBe(true);
    expect(get(t.store).state).toBe(before.state);
    expect(get(t.store).history).toBe(before.history);
    get(t.store).playCard(t.bruno, { kind: 'bet', cents: 40 });
    get(t.store).playCard(t.bruno, { kind: 'stand' });
    expect(get(t.store).playCard(t.dealer, { kind: 'burn' })).toBe(true);
    get(t.store).playCard(t.dealer, { kind: 'stand' }); // 6 against 5
    expect(get(t.store).state.pot).toBe(1);
    expect(t.saves[t.saves.length - 1].cards!.hand!.burned).toEqual({ challenger: ['coppe-4'], dealer: ['spade-4'] });
  });

  it('going over with a 4 costs nothing where the 4s can be burned', () => {
    for (const burnFours of [false, true]) {
      const t = table(['coppe-4', 'spade-4', 'coppe-7'], undefined, undefined, { ...ANY_BET, burnFours });
      const { pot } = get(t.store).state;
      get(t.store).dealCards(t.bruno);
      get(t.store).playCard(t.bruno, { kind: 'bet', cents: 40 });
      expect(get(t.store).playCard(t.bruno, { kind: 'card' })).toBe(true);
      expect(get(t.store).cards!.hand).toMatchObject(burnFours ? { phase: 'challenger', challenger: ['coppe-7'] } : { phase: 'done', outcome: 'dealer' });
      expect(get(t.store).state.pot).toBeCloseTo(burnFours ? pot : pot + 0.4);
    }
  });

  it('undo gives the money back, never the cards', () => {
    const t = table(['coppe-5', 'spade-4']);
    standOff(t, t.bruno, 40);
    const { cards } = get(t.store);
    expect(get(t.store).undo()).toBe('Annullato: Bruno vince la mano contro il banco +0,40 €');
    expect(get(t.store).state.pot).toBe(0.6);
    expect(get(t.store).cards).toMatchObject({ deck: cards!.deck, discards: ['coppe-5', 'spade-4'], hand: null });
    expect(get(t.store).cards!.step).toBeGreaterThan(cards!.step);
    const { step } = get(t.store).cards!;
    get(t.store).undo(); // the antes: no hand on show
    expect(get(t.store).cards!.step).toBeGreaterThan(step);
  });

  it('reshuffles when the bank passes, closed or sbancato', () => {
    const closed = table(['coppe-5', 'spade-4']);
    standOff(closed, closed.bruno, 40);
    get(closed.store).closeBank();
    const broke = table(['coppe-5', 'spade-4']);
    standOff(broke, broke.bruno, 60);
    for (const t of [closed, broke]) {
      expect(get(t.store).cards?.reshuffle).toBe(true);
      expect(get(t.store).cards?.hand?.phase).toBe('done'); // still on show
      get(t.store).collectAntes();
      expect(get(t.store).dealCards(t.carla)).toBe(true);
      expect(get(t.store).cards).toMatchObject({ reshuffle: false, discards: [] });
      expect(get(t.store).cards?.deck).toHaveLength(38);
    }
  });

  it('calls a hand off without moving money, outside of undo', () => {
    const t = table(['coppe-3', 'spade-4']);
    expect(get(t.store).voidHand()).toBe(false);
    get(t.store).dealCards(t.bruno);
    get(t.store).playCard(t.bruno, { kind: 'bet', cents: 20 });
    const { state, history } = get(t.store);
    expect(get(t.store).voidHand()).toBe(true);
    expect(get(t.store).state).toBe(state);
    expect(get(t.store).history).toBe(history);
    expect(get(t.store).cards).toMatchObject({ voided: true, hand: null });
    expect(get(t.store).dealCards(t.bruno)).toBe(true);
  });

  it('skips a player: played, no money, in the log, undone like any move', () => {
    const t = table([]);
    const before = get(t.store).state;
    const { step } = get(t.store).cards!;
    for (const id of [t.dealer, 'nobody']) expect(get(t.store).skipPlayer(id)).toBe(false);
    expect(get(t.store).skipPlayer(t.bruno)).toBe(true);
    const { state } = get(t.store);
    expect(state.pot).toBe(before.pot);
    expect(state.playersPlayedThisRound).toEqual([t.bruno]);
    expect(state.logs[0]).toMatchObject({ type: 'skip', message: 'Bruno salta il giro' });
    expect(state.logs[0].movements).toBeUndefined();
    expect(get(t.store).cards!.step).toBeGreaterThan(step);
    expect(get(t.store).skipPlayer(t.bruno)).toBe(false);
    expect(get(t.store).skipPlayer(t.carla)).toBe(true); // the last one: the next giro starts
    expect(get(t.store).state).toMatchObject({ gameRound: 2, playersPlayedThisRound: [] });
    expect(get(t.store).undo()).toBe('Annullato: Carla salta il giro');
    get(t.store).undo();
    expect(get(t.store).state).toEqual(before);
  });
});
