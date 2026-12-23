import { describe, it, expect, vi } from 'vitest';
import { computeStats, GameStats } from './stats';
import { createGameStore, GameStore } from './gameStore';
import { createGameState, DEFAULT_RULES } from './gameState';
import { anteMovements, handMovements, collectMovements } from './balances';
import { GameLog, GameState, Movement, SavedGame } from './types';
import { STORAGE_KEY, loadGame } from './storage';
import { cryptoInt } from './carte/deck';
import { newCards } from './carte/hand';

const NAMES = ['Anna', 'Bruno', 'Carla'];

// Player ids are always p1 = Anna (first dealer), p2 = Bruno, p3 = Carla.
const baseState = (names: string[] = NAMES): GameState => {
  let n = 0;
  return createGameState(names, 0.2, DEFAULT_RULES, () => `p${++n}`);
};

let logSeq = 0;
const entry = (type: GameLog['type'], movements?: Movement[], amount?: number): GameLog => ({
  id: `log-${++logSeq}`,
  timestamp: 0,
  message: '',
  type,
  amount,
  movements,
});

const ante = (count = 3, amount = 0.2) =>
  entry('ante', anteMovements(['p1', 'p2', 'p3'].slice(0, count), amount), amount * count);
const playerWin = (id: string, amount: number) => entry('loss', handMovements(id, amount, 'player'), -amount);
const dealerWin = (id: string, amount: number) => entry('win', handMovements(id, amount, 'dealer'), amount);
// The informational "SBANCATO! ..." banner: same type as the winning hand, but no movements.
const sbancatoBanner = (amount: number) => entry('loss', undefined, -amount);
const collect = (id: string, amount: number) => entry('collect', collectMovements(id, amount), amount);
const info = () => entry('info');

// Builds a state whose logs are the given entries written oldest-first (stored newest-first).
const withLogs = (oldestFirst: GameLog[], patch: Partial<GameState> = {}, names: string[] = NAMES): GameState => ({
  ...baseState(names),
  ...patch,
  logs: [...oldestFirst].reverse(),
});

const giriOf = (stats: GameStats) => stats.players.map((p) => p.giri);
const sbancatiOf = (stats: GameStats) => stats.players.map((p) => p.sbancati);

const setup = (names: string[] = NAMES) => {
  let n = 0;
  const initial: SavedGame = { version: 1, state: baseState(names), history: [] };
  let k = 0;
  const save = vi.fn();
  const store: GameStore = createGameStore(initial, { save, newId: () => `id${++k}`, now: () => 1000 + k });
  return { store, save };
};

const statsOf = (store: GameStore) => computeStats(store.getState().state);

describe('computeStats', () => {
  describe('empty game and antes only', () => {
    it('with no logs: current dealer holds 1 giro, nobody else has activity', () => {
      const s = computeStats(baseState());
      expect(s.players).toEqual([
        { id: 'p1', name: 'Anna', sbancati: 0, giri: 1, isCurrentDealer: true, away: false },
        { id: 'p2', name: 'Bruno', sbancati: 0, giri: 0, isCurrentDealer: false, away: false },
        { id: 'p3', name: 'Carla', sbancati: 0, giri: 0, isCurrentDealer: false, away: false },
      ]);
      expect(s.biggestWin).toBeNull();
      expect(s.sbancatiRanking).toEqual([]);
      expect(s.hasActivity).toBe(false);
    });

    it('with antes only: no sbancati, no wins, no rotation', () => {
      const s = computeStats(withLogs([ante()], { pot: 0.6, roundActive: true }));
      expect(giriOf(s)).toEqual([1, 0, 0]);
      expect(sbancatiOf(s)).toEqual([0, 0, 0]);
      expect(s.biggestWin).toBeNull();
      expect(s.sbancatiRanking).toEqual([]);
      expect(s.hasActivity).toBe(true);
    });
  });

  describe('hands', () => {
    it('a dealer win adds the bet to the pot and is not a win', () => {
      const s = computeStats(withLogs([ante(), dealerWin('p2', 0.5)]));
      expect(s.biggestWin).toBeNull();
      expect(sbancatiOf(s)).toEqual([0, 0, 0]);
      expect(giriOf(s)).toEqual([1, 0, 0]);
    });

    it('a dealer win grows the pot, so a later hand win can empty it', () => {
      // pot: 0.60 ante + 0.50 lost by Bruno = 1.10; Carla wins 1.10 -> sbancato for Carla.
      const s = computeStats(withLogs([ante(), dealerWin('p2', 0.5), playerWin('p3', 1.1)]));
      expect(s.biggestWin).toEqual({ playerId: 'p3', name: 'Carla', amount: 1.1, kind: 'hand' });
      // The winner who emptied the pot is credited, not the dealer who was emptied.
      expect(sbancatiOf(s)).toEqual([0, 0, 1]);
      expect(s.sbancatiRanking.map((p) => p.name)).toEqual(['Carla']);
      expect(giriOf(s)).toEqual([1, 1, 0]);
    });

    it('a player win that leaves money in the pot is a win, not a sbancato', () => {
      // pot: 0.60 - 0.20 = 0.40
      const s = computeStats(withLogs([ante(), playerWin('p2', 0.2)]));
      expect(s.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.2, kind: 'hand' });
      expect(sbancatiOf(s)).toEqual([0, 0, 0]);
      expect(s.sbancatiRanking).toEqual([]);
      expect(giriOf(s)).toEqual([1, 0, 0]);
    });

    it('subtracts player wins from the pot until a payout empties it', () => {
      // pot: 0.60 - 0.20 - 0.40 = 0 -> the second win (0.40) is the sbancato, and the bigger win.
      const s = computeStats(withLogs([ante(), playerWin('p2', 0.2), playerWin('p2', 0.4)]));
      expect(sbancatiOf(s)).toEqual([0, 1, 0]);
      expect(s.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.4, kind: 'hand' });
      expect(giriOf(s)).toEqual([1, 1, 0]);
    });

    it('replays the pot to the cent (floats do not break the sbancato detection)', () => {
      // 0.1 + 0.2 style amounts: ante 0.10 x3 = 0.30; Bruno wins 0.10 then 0.20 -> pot 0 -> sbancato.
      const s = computeStats(
        withLogs([ante(3, 0.1), playerWin('p2', 0.1), playerWin('p2', 0.2)], {}, NAMES),
      );
      expect(sbancatiOf(s)).toEqual([0, 1, 0]);
      expect(s.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.2, kind: 'hand' });
    });
  });

  describe('sbancati and bank rotation', () => {
    it('credits the winner once and rotates the bank to the next player', () => {
      const s = computeStats(
        withLogs([ante(), playerWin('p2', 0.6), sbancatoBanner(0.6)], { currentDealerId: 'p2', pot: 0 }),
      );
      expect(sbancatiOf(s)).toEqual([0, 1, 0]);
      expect(s.sbancatiRanking.map((p) => p.name)).toEqual(['Bruno']);
      expect(s.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.6, kind: 'hand' });
      expect(giriOf(s)).toEqual([1, 1, 0]);
      expect(s.players.map((p) => p.isCurrentDealer)).toEqual([false, true, false]);
    });

    it('ignores the informational SBANCATO banner (no movements)', () => {
      const s = computeStats(withLogs([ante(), sbancatoBanner(0.6)]));
      expect(sbancatiOf(s)).toEqual([0, 0, 0]);
      expect(s.sbancatiRanking).toEqual([]);
      expect(s.biggestWin).toBeNull();
      expect(giriOf(s)).toEqual([1, 0, 0]);
      expect(s.hasActivity).toBe(true);
    });

    it('full round of sbancati: each player empties the pot once, bank wraps to the first player', () => {
      const oldestFirst: GameLog[] = [
        ante(),
        playerWin('p2', 0.6),
        sbancatoBanner(0.6), // Bruno empties Anna's pot -> Bruno dealer
        ante(),
        playerWin('p3', 0.6),
        sbancatoBanner(0.6), // Carla empties Bruno's pot -> Carla dealer
        ante(),
        playerWin('p1', 0.6),
        sbancatoBanner(0.6), // Anna empties Carla's pot -> Anna dealer again
      ];
      const s = computeStats(withLogs(oldestFirst, { currentDealerId: 'p1', pot: 0 }));
      expect(sbancatiOf(s)).toEqual([1, 1, 1]);
      // Tied counts keep table order.
      expect(s.sbancatiRanking.map((p) => p.name)).toEqual(['Anna', 'Bruno', 'Carla']);
      // Anna held two stints (the first and the current one), one giro each.
      expect(giriOf(s)).toEqual([2, 1, 1]);
      expect(s.players.find((p) => p.isCurrentDealer)?.id).toBe('p1');
      // All three wins are 0.60: the first one earned (Bruno's) keeps the record.
      expect(s.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.6, kind: 'hand' });
    });

    it('counts repeated sbancati per player and ranks the most frequent first', () => {
      const round = (winner: string) => [ante(), playerWin(winner, 0.6), sbancatoBanner(0.6)];
      const s = computeStats(
        withLogs(
          [
            ...round('p2'), // Anna -> Bruno
            ...round('p3'), // Bruno -> Carla
            ...round('p1'), // Carla -> Anna
            ...round('p2'), // Anna -> Bruno (second)
            ...round('p3'), // Bruno -> Carla (second)
          ],
          { currentDealerId: 'p3', pot: 0 },
        ),
      );
      expect(sbancatiOf(s)).toEqual([1, 2, 2]);
      // Bruno and Carla tie on 2 and keep table order; Anna (1) comes last.
      expect(s.sbancatiRanking.map((p) => `${p.name} x${p.sbancati}`)).toEqual(['Bruno x2', 'Carla x2', 'Anna x1']);
      // Stints: Anna (start + after Carla's sbancato), Bruno twice, Carla twice.
      expect(giriOf(s)).toEqual([2, 2, 2]);
      expect(s.players.find((p) => p.isCurrentDealer)?.id).toBe('p3');
    });

    it('with two players the rotation wraps back to the first player', () => {
      const { store } = setup(['Anna', 'Bruno']);
      store.getState().collectAntes(); // pot 0.40
      expect(store.getState().playHand('p2', 0.4, 'player')).toEqual({ ok: true, nextChallengerId: '' }); // Bruno
      store.getState().collectAntes();
      expect(store.getState().playHand('p1', 0.4, 'player')).toEqual({ ok: true, nextChallengerId: '' }); // Anna
      const s = statsOf(store);
      expect(giriOf(s)).toEqual([2, 1]);
      expect(sbancatiOf(s)).toEqual([1, 1]);
      expect(s.sbancatiRanking.map((p) => p.name)).toEqual(['Anna', 'Bruno']);
      expect(s.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.4, kind: 'hand' });
      expect(s.players.find((p) => p.isCurrentDealer)?.id).toBe('p1');
    });
  });

  describe('biggest win', () => {
    it('includes the dealer bank collect', () => {
      // pot: 0.60 + 0.50 = 1.10, Anna closes the bank and takes it.
      const s = computeStats(withLogs([ante(), dealerWin('p2', 0.5), collect('p1', 1.1)], { currentDealerId: 'p2' }));
      expect(s.biggestWin).toEqual({ playerId: 'p1', name: 'Anna', amount: 1.1, kind: 'collect' });
      expect(sbancatiOf(s)).toEqual([0, 0, 0]);
      expect(giriOf(s)).toEqual([1, 1, 0]);
    });

    it('a later hand win bigger than an earlier collect takes the record', () => {
      const oldestFirst: GameLog[] = [
        ante(),
        dealerWin('p2', 0.5), // pot 1.10
        collect('p1', 1.1), // Anna's collect: best so far; Bruno becomes dealer
        ante(), // pot 0.60
        dealerWin('p3', 0.9), // pot 1.50
        dealerWin('p1', 0.3), // pot 1.80, giro complete
        info(), // Giro 2 for Bruno
        playerWin('p3', 1.8), // Carla empties 1.80
        sbancatoBanner(1.8), // Carla becomes dealer
      ];
      const s = computeStats(withLogs(oldestFirst, { currentDealerId: 'p3', pot: 0 }));
      expect(s.biggestWin).toEqual({ playerId: 'p3', name: 'Carla', amount: 1.8, kind: 'hand' });
      expect(sbancatiOf(s)).toEqual([0, 0, 1]);
      expect(giriOf(s)).toEqual([1, 2, 1]);
    });

    it('a later collect bigger than an earlier hand win takes the record', () => {
      const oldestFirst: GameLog[] = [
        ante(),
        playerWin('p2', 0.2), // Bruno wins 0.20; pot 0.40
        dealerWin('p3', 0.6), // pot 1.00, giro complete
        info(), // Giro 2 for Anna
        collect('p1', 1.0), // Anna collects 1.00
      ];
      const s = computeStats(withLogs(oldestFirst, { currentDealerId: 'p2' }));
      expect(s.biggestWin).toEqual({ playerId: 'p1', name: 'Anna', amount: 1, kind: 'collect' });
      expect(giriOf(s)).toEqual([2, 1, 0]);
    });

    it('on a tie the payout earned first keeps the record (hand before collect)', () => {
      const oldestFirst: GameLog[] = [
        ante(),
        playerWin('p2', 0.6),
        sbancatoBanner(0.6), // Bruno wins 0.60 and becomes dealer
        ante(),
        collect('p2', 0.6), // Bruno collects 0.60: equal, not greater
      ];
      const s = computeStats(withLogs(oldestFirst, { currentDealerId: 'p3', pot: 0 }));
      expect(s.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.6, kind: 'hand' });
      expect(giriOf(s)).toEqual([1, 1, 1]);
    });

    it('on a tie the payout earned first keeps the record (collect before hand)', () => {
      const oldestFirst: GameLog[] = [
        ante(),
        collect('p1', 0.6), // Anna collects 0.60; Bruno becomes dealer
        ante(),
        playerWin('p3', 0.6),
        sbancatoBanner(0.6), // Carla wins 0.60: equal, not greater
      ];
      const s = computeStats(withLogs(oldestFirst, { currentDealerId: 'p3', pot: 0 }));
      expect(s.biggestWin).toEqual({ playerId: 'p1', name: 'Anna', amount: 0.6, kind: 'collect' });
      expect(sbancatiOf(s)).toEqual([0, 0, 1]);
      expect(giriOf(s)).toEqual([1, 1, 1]);
    });

    it('on a tie between two different players the earlier one keeps the record', () => {
      // pot: 0.60 - 0.30 - 0.30 = 0 -> Carla's 0.30 is the sbancato, but Bruno won 0.30 first.
      const s = computeStats(withLogs([ante(), playerWin('p2', 0.3), playerWin('p3', 0.3)]));
      expect(sbancatiOf(s)).toEqual([0, 0, 1]);
      expect(s.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.3, kind: 'hand' });
    });

    it('a collect of an empty pot is not a win, but still closes the bank', () => {
      const s = computeStats(withLogs([entry('collect', collectMovements('p1', 0), 0)], { currentDealerId: 'p2' }));
      expect(s.biggestWin).toBeNull();
      expect(sbancatiOf(s)).toEqual([0, 0, 0]);
      expect(giriOf(s)).toEqual([1, 1, 0]);
      expect(s.hasActivity).toBe(true);
    });
  });

  describe('giri per dealer (store-driven, aligned with gameRound)', () => {
    it('counts every giro of a stint, adds stints up and matches the current gameRound', () => {
      const { store } = setup();

      // Anna's first stint: three giri, all lost hands (no payouts yet).
      store.getState().collectAntes();
      store.getState().playHand('p2', 0.1, 'dealer');
      store.getState().playHand('p3', 0.1, 'dealer'); // giro complete -> info, Giro 2
      expect(store.getState().state.gameRound).toBe(2);
      expect(giriOf(statsOf(store))).toEqual([2, 0, 0]);
      expect(statsOf(store).players.find((p) => p.id === 'p1')?.giri).toBe(store.getState().state.gameRound);
      store.getState().playHand('p2', 0.1, 'dealer');
      store.getState().playHand('p3', 0.1, 'dealer'); // Giro 3
      store.getState().playHand('p2', 0.1, 'dealer');
      store.getState().playHand('p3', 0.1, 'dealer'); // Giro 4
      expect(store.getState().state.gameRound).toBe(4);
      expect(giriOf(statsOf(store))).toEqual([4, 0, 0]);
      expect(statsOf(store).players.find((p) => p.id === 'p1')?.giri).toBe(store.getState().state.gameRound);
      expect(statsOf(store).biggestWin).toBeNull();
      expect(statsOf(store).sbancatiRanking).toEqual([]);

      // Anna closes the bank: Bruno starts from Giro 1.
      store.getState().closeBank();
      expect(store.getState().state.currentDealerId).toBe('p2');
      expect(store.getState().state.gameRound).toBe(1);
      expect(giriOf(statsOf(store))).toEqual([4, 1, 0]);
      expect(statsOf(store).players.find((p) => p.isCurrentDealer)?.id).toBe('p2');

      // Bruno's stint: two giri, with a player win that does not empty the pot.
      store.getState().collectAntes(); // pot 0.60
      store.getState().playHand('p3', 0.1, 'dealer'); // pot 0.70
      store.getState().playHand('p1', 0.2, 'player'); // pot 0.50, giro complete -> Giro 2
      expect(store.getState().state.gameRound).toBe(2);
      expect(giriOf(statsOf(store))).toEqual([4, 2, 0]);
      // Anna's closeBank took 1.20 (0.60 ante + six 0.10 lost hands): still the biggest win.
      expect(statsOf(store).biggestWin).toEqual({ playerId: 'p1', name: 'Anna', amount: 1.2, kind: 'collect' });
      expect(sbancatiOf(statsOf(store))).toEqual([0, 0, 0]);

      // Bruno closes the bank: Carla starts from Giro 1.
      store.getState().closeBank();
      expect(giriOf(statsOf(store))).toEqual([4, 2, 1]);

      // Carla's stint ends at once with a sbancato by Anna (0.60 ante, 0.60 win).
      store.getState().collectAntes();
      expect(store.getState().playHand('p1', 0.6, 'player')).toEqual({ ok: true, nextChallengerId: '' });
      const afterSbancato = statsOf(store);
      expect(afterSbancato.players.find((p) => p.isCurrentDealer)?.id).toBe('p1');
      expect(giriOf(afterSbancato)).toEqual([5, 2, 1]);
      expect(sbancatiOf(afterSbancato)).toEqual([1, 0, 0]);
      // The 0.60 sbancato hand does not beat Anna's earlier 1.20 collect.
      expect(afterSbancato.biggestWin).toEqual({ playerId: 'p1', name: 'Anna', amount: 1.2, kind: 'collect' });

      // Anna's second stint: three more giri add up to her previous four.
      store.getState().collectAntes();
      store.getState().playHand('p2', 0.1, 'dealer');
      store.getState().playHand('p3', 0.1, 'dealer'); // Giro 2
      store.getState().playHand('p2', 0.1, 'dealer');
      store.getState().playHand('p3', 0.1, 'dealer'); // Giro 3
      expect(store.getState().state.gameRound).toBe(3);
      expect(giriOf(statsOf(store))).toEqual([7, 2, 1]);
      expect(statsOf(store).players.find((p) => p.id === 'p1')?.giri).toBe(4 + store.getState().state.gameRound);
    });

    it('the "Giro N" info entry belongs to the dealer who was in the chair when it was written', () => {
      const { store } = setup();
      store.getState().collectAntes();
      store.getState().playHand('p2', 0.1, 'dealer');
      store.getState().playHand('p3', 0.1, 'dealer'); // info -> Anna Giro 2
      store.getState().closeBank(); // Anna collects and leaves; the info stays hers
      expect(giriOf(statsOf(store))).toEqual([2, 1, 0]);
      expect(store.getState().state.gameRound).toBe(1);
    });
  });

  describe('undo consistency (store-driven)', () => {
    it('recomputes from the sliced logs: undone moves leave no trace in the stats', () => {
      const { store } = setup();
      const fresh = statsOf(store);
      expect(fresh.hasActivity).toBe(false);

      store.getState().collectAntes(); // pot 0.60
      store.getState().playHand('p2', 0.2, 'player'); // Bruno wins 0.20, pot 0.40
      store.getState().playHand('p3', 0.5, 'dealer'); // Carla loses 0.50, pot 0.90, info -> Giro 2
      const beforeSbancato = statsOf(store);
      expect(beforeSbancato.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.2, kind: 'hand' });
      expect(giriOf(beforeSbancato)).toEqual([2, 0, 0]);
      expect(beforeSbancato.sbancatiRanking).toEqual([]);

      store.getState().playHand('p2', 0.9, 'player'); // Bruno empties the pot: sbancato, Bruno dealer
      const afterSbancato = statsOf(store);
      expect(sbancatiOf(afterSbancato)).toEqual([0, 1, 0]);
      expect(afterSbancato.sbancatiRanking.map((p) => p.name)).toEqual(['Bruno']);
      expect(afterSbancato.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.9, kind: 'hand' });
      expect(giriOf(afterSbancato)).toEqual([2, 1, 0]);
      expect(afterSbancato.players.find((p) => p.isCurrentDealer)?.id).toBe('p2');

      // Undoing the sbancato removes both of its log entries (banner and winning hand).
      expect(store.getState().undo()).not.toBeNull();
      expect(store.getState().state.currentDealerId).toBe('p1');
      expect(statsOf(store)).toEqual(beforeSbancato);

      // Undoing Carla's lost hand also removes the "Giro 2" info entry.
      expect(store.getState().undo()).not.toBeNull();
      expect(store.getState().state.gameRound).toBe(1);
      const afterCarlaUndo = statsOf(store);
      expect(giriOf(afterCarlaUndo)).toEqual([1, 0, 0]);
      expect(afterCarlaUndo.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.2, kind: 'hand' });

      // Undoing Bruno's win leaves only the antes: no payouts, no sbancati.
      expect(store.getState().undo()).not.toBeNull();
      const afterWinUndo = statsOf(store);
      expect(afterWinUndo.biggestWin).toBeNull();
      expect(afterWinUndo.sbancatiRanking).toEqual([]);
      expect(giriOf(afterWinUndo)).toEqual([1, 0, 0]);
      expect(afterWinUndo.hasActivity).toBe(true);

      // Undoing the antes brings back the fresh game.
      expect(store.getState().undo()).not.toBeNull();
      expect(statsOf(store)).toEqual(fresh);
      expect(store.getState().undo()).toBeNull();
    });

    it('undoing a closeBank removes the collect from the biggest win and the new bank from the giri', () => {
      const { store } = setup();
      store.getState().collectAntes();
      store.getState().playHand('p2', 0.5, 'dealer'); // pot 1.10
      const beforeCollect = statsOf(store);
      store.getState().closeBank(); // Anna collects 1.10; Bruno becomes dealer
      const afterCollect = statsOf(store);
      expect(afterCollect.biggestWin).toEqual({ playerId: 'p1', name: 'Anna', amount: 1.1, kind: 'collect' });
      expect(afterCollect.sbancatiRanking).toEqual([]);
      expect(giriOf(afterCollect)).toEqual([1, 1, 0]);
      expect(afterCollect.players.find((p) => p.isCurrentDealer)?.id).toBe('p2');

      expect(store.getState().undo()).not.toBeNull();
      expect(store.getState().state.currentDealerId).toBe('p1');
      expect(statsOf(store)).toEqual(beforeCollect);
      expect(statsOf(store).biggestWin).toBeNull();
      expect(giriOf(statsOf(store))).toEqual([1, 0, 0]);
    });

    it('undoing a sbancato returns the pot and the record to the previous best win', () => {
      const { store } = setup();
      store.getState().collectAntes();
      store.getState().playHand('p2', 0.6, 'player'); // Bruno empties 0.60 -> Bruno dealer
      expect(statsOf(store).biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.6, kind: 'hand' });
      store.getState().collectAntes(); // Bruno's bank, pot 0.60
      store.getState().playHand('p1', 0.1, 'player'); // Anna wins 0.10, pot 0.50
      const beforeCarla = statsOf(store);
      expect(beforeCarla.biggestWin).toEqual({ playerId: 'p2', name: 'Bruno', amount: 0.6, kind: 'hand' });
      store.getState().playHand('p3', 0.5, 'player'); // Carla empties 0.50 -> Carla dealer, giro complete once
      const afterCarla = statsOf(store);
      expect(sbancatiOf(afterCarla)).toEqual([0, 1, 1]);
      expect(afterCarla.sbancatiRanking.map((p) => `${p.name} x${p.sbancati}`)).toEqual(['Bruno x1', 'Carla x1']);
      expect(giriOf(afterCarla)).toEqual([1, 1, 1]);

      expect(store.getState().undo()).not.toBeNull();
      expect(statsOf(store)).toEqual(beforeCarla);
      expect(sbancatiOf(statsOf(store))).toEqual([0, 1, 0]);
      expect(giriOf(statsOf(store))).toEqual([1, 1, 0]);
      expect(statsOf(store).players.find((p) => p.isCurrentDealer)?.id).toBe('p2');
    });
  });

  describe('robustness', () => {
    it('never returns NaN for damaged movements and ignores non-finite amounts', () => {
      const s = computeStats(
        withLogs([
          ante(),
          entry('loss', [{ playerId: 'p2', amount: NaN }]),
          entry('win', [{ playerId: 'p3', amount: Infinity }]),
        ]),
      );
      expect(s.biggestWin).toBeNull();
      expect(sbancatiOf(s)).toEqual([0, 0, 0]);
      expect(giriOf(s)).toEqual([1, 0, 0]);
      for (const p of s.players) {
        expect(Number.isFinite(p.giri)).toBe(true);
        expect(Number.isFinite(p.sbancati)).toBe(true);
      }
    });

    it('ignores unknown players: no stats for them, but the bank still rotates', () => {
      const s = computeStats(withLogs([ante(), entry('loss', [{ playerId: 'ghost', amount: 0.6 }])]));
      expect(s.players.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
      expect(sbancatiOf(s)).toEqual([0, 0, 0]);
      expect(s.biggestWin).toBeNull();
      expect(giriOf(s)).toEqual([1, 1, 0]);
    });

    it('does not mutate the state logs', () => {
      const state = withLogs([ante(), playerWin('p2', 0.2)]);
      const order = state.logs.map((l) => l.id);
      computeStats(state);
      expect(state.logs.map((l) => l.id)).toEqual(order);
    });

    it('handles a state with no players', () => {
      const empty: GameState = {
        ...baseState(),
        players: [],
        currentDealerId: null,
        logs: [],
      };
      const s = computeStats(empty);
      expect(s).toEqual({ players: [], sbancatiRanking: [], biggestWin: null, hasActivity: false });
    });
  });
  describe('players joining and leaving', () => {
    const idOf = (store: GameStore, name: string) => store.getState().state.players.find((p) => p.name === name)!.id;
    const by = (stats: GameStats, id: string) => stats.players.find((p) => p.id === id)!;

    it('follows a joiner and a leaver: each player gets the giri actually held', () => {
      const { store } = setup();
      const g = store.getState;
      g().collectAntes();
      g().closeBank(); // Anna 1 -> Bruno
      expect(g().addPlayer('Dina')).toBeNull(); // seated just before Bruno
      g().collectAntes(); // pot 0.80
      expect(g().playHand('p3', 0.8, 'player')).toEqual({ ok: true, nextChallengerId: '' }); // Carla sbanca -> Carla
      expect(g().removePlayer('p1')).toBeNull(); // Anna leaves, not the dealer
      g().collectAntes();
      g().closeBank(); // Carla 1 -> Dina
      const s = statsOf(store);
      const dina = idOf(store, 'Dina');
      expect(g().state.currentDealerId).toBe(dina);
      expect(s.players.map((p) => [p.name, p.giri])).toEqual([
        ['Anna', 1],
        ['Dina', 1],
        ['Bruno', 1],
        ['Carla', 1],
      ]);
      expect(by(s, 'p3').sbancati).toBe(1);
      expect(by(s, 'p1').away).toBe(true);
      expect(s.players.filter((p) => p.away).map((p) => p.name)).toEqual(['Anna']);
      expect(by(s, dina).isCurrentDealer).toBe(true);
      expect(s.sbancatiRanking.map((p) => p.name)).toEqual(['Carla']);
    });

    it('the designated dealer leaves after a sbancato: the stint goes to the new dealer', () => {
      const { store } = setup();
      const g = store.getState;
      g().collectAntes();
      expect(g().playHand('p2', 0.6, 'player')).toEqual({ ok: true, nextChallengerId: '' }); // Bruno sbanca -> Bruno dealer
      expect(g().removePlayer('p2')).toBeNull();
      expect(g().state.currentDealerId).toBe('p3');
      const s = statsOf(store);
      expect(s.players.map((p) => [p.name, p.giri])).toEqual([
        ['Anna', 1],
        ['Bruno', 0],
        ['Carla', 1],
      ]);
      expect(by(s, 'p2').sbancati).toBe(1);
      expect(by(s, 'p2').away).toBe(true);
      expect(by(s, 'p3').isCurrentDealer).toBe(true);
      expect(by(s, 'p2').isCurrentDealer).toBe(false);
    });

    it('a seat entry that names the same dealer, or none, changes nothing', () => {
      const { store } = setup();
      const g = store.getState;
      g().collectAntes();
      g().closeBank();
      g().addPlayer('Dina');
      g().removePlayer('p3');
      const s = statsOf(store);
      expect(s.players.map((p) => [p.name, p.giri])).toEqual([
        ['Anna', 1],
        ['Dina', 0],
        ['Bruno', 1],
        ['Carla', 0],
      ]);
    });

    it('a log from today\'s format (no dealerId, no firstDealerId) keeps the same numbers', () => {
      const state = withLogs([ante(), collect('p1', 0.6), ante(), playerWin('p3', 0.6)]);
      const old = { ...state, firstDealerId: undefined } as unknown as GameState;
      const s = computeStats(old);
      expect(giriOf(s)).toEqual([1, 1, 1]);
      expect(sbancatiOf(s)).toEqual([0, 0, 1]);
      expect(s.players.every((p) => !p.away)).toBe(true);
    });
  });
});

describe('old saves (no dealerId, rules or firstDealerId)', () => {
  const makeStorage = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  };

  // Plays a real game, then strips what only newer versions write, and loads it back.
  const oldSave = (play: (store: GameStore) => void) => {
    const { store } = setup();
    play(store);
    const { state, history } = store.getState();
    const strip = (s: GameState) => {
      const { rules, firstDealerId, ...rest } = s;
      return { ...rest, logs: s.logs?.map(({ dealerId, ...l }) => l) };
    };
    const raw = { version: 1, state: strip(state), history: history.map((h) => ({ ...h, state: strip(h.state as GameState) })) };
    const storage = makeStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify(raw));
    return { before: computeStats(state), game: loadGame(storage)! };
  };
  const playClose = (store: GameStore) => {
    store.getState().collectAntes();
    store.getState().closeBank(); // Bruno deals
  };
  const playSbancato = (store: GameStore) => {
    playClose(store);
    const g = store.getState();
    g.collectAntes();
    const ids = store.getState().state.players.map((p) => p.id);
    store.getState().playHand(ids[2], 0.6, 'player'); // Carla empties the pot: sbancato, Carla deals
    store.getState().collectAntes();
    store.getState().closeBank(); // Anna deals
  };

  it('loading fills dealerId on every rotating entry and keeps the stats', () => {
    const { before, game } = oldSave(playClose);
    expect(game.state.logs.filter((l) => l.type === 'collect').map((l) => l.dealerId)).toEqual(['p2']);
    expect(computeStats(game.state)).toEqual(before);
    expect(giriOf(before)).toEqual([1, 1, 0]);
  });

  it('adding a player after loading does not change the stats of the others', () => {
    const { before, game } = oldSave(playClose);
    const store = createGameStore(game, { save: vi.fn(), newId: () => 'new1', now: () => 9999 });
    expect(store.getState().addPlayer('Dario')).toBeNull();
    const after = statsOf(store);
    expect(giriOf(after)).toEqual([1, 0, 1, 0]); // players: Anna, Dario, Bruno, Carla
    expect(after.players.map((p) => [p.name, p.giri])).toEqual([['Anna', 1], ['Dario', 0], ['Bruno', 1], ['Carla', 0]]);
    expect(before.players.map((p) => p.giri)).toEqual([1, 1, 0]);
  });

  it('an old save with a sbancato keeps the stats after a seat change', () => {
    const { before, game } = oldSave(playSbancato);
    expect(giriOf(before)).toEqual([2, 1, 1]);
    expect(sbancatiOf(before)).toEqual([0, 0, 1]);
    expect(game.state.logs.filter((l) => l.dealerId !== undefined).map((l) => l.dealerId).reverse()).toEqual(['p2', 'p3', 'p1']);
    expect(computeStats(game.state)).toEqual(before);
    const store = createGameStore(game, { save: vi.fn(), newId: () => 'new1', now: () => 9999 });
    expect(store.getState().addPlayer('Dario')).toBeNull();
    const after = statsOf(store);
    const byName = Object.fromEntries(after.players.map((p) => [p.name, [p.giri, p.sbancati]]));
    expect(byName).toEqual({ Anna: [2, 0], Bruno: [1, 0], Carla: [1, 1], Dario: [0, 0] });
  });

  it('undo after loading restores a snapshot that has rules and firstDealerId', () => {
    const { game } = oldSave(playClose);
    const store = createGameStore(game, { save: vi.fn(), newId: () => 'new1', now: () => 9999 });
    store.getState().undo();
    const s = store.getState().state;
    expect(s.rules).toEqual(DEFAULT_RULES);
    expect(s.firstDealerId).toBe('p1');
  });
});

it('a skipped player counts for the giri as one who played', () => {
  const run = (skip: boolean) => {
    const cards = newCards(cryptoInt);
    let k = 0;
    const store = createGameStore({ version: 1, state: baseState(), history: [], cards }, { save: vi.fn(), newId: () => `id${++k}` });
    store.getState().collectAntes();
    if (skip) expect(store.getState().skipPlayer('p2')).toBe(true);
    else store.getState().playHand('p2', 0.2, 'dealer');
    store.getState().playHand('p3', 0.2, 'dealer');
    store.getState().closeBank();
    return giriOf(statsOf(store));
  };
  expect(run(true)).toEqual([2, 1, 0]);
  expect(run(true)).toEqual(run(false));
});
