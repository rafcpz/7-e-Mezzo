import { createStore, StoreApi } from 'zustand/vanilla';
import { GameLog, GameState, HistoryEntry, Movement, Player, SavedGame } from './types';
import { pushHistory, undo as undoMove, describeUndo, nextChallengerId, giroAfterHand, seatedPlayers, canChangeSeats } from './gameState';
import { saveGame } from './storage';
import {
  toCurrency,
  isApproximatelyZero,
  anteMovements,
  handMovements,
  collectMovements,
  formatEuro,
  formatBalance,
  computeBalances,
} from './balances';

export type HandResult = { ok: true; nextChallengerId: string } | { ok: false; error: string | null };

export interface GameStoreState {
  state: GameState;
  history: HistoryEntry[];
  collectAntes(): string; // id of the first challenger to propose; '' and no change if a round is already active
  playHand(challengerId: string, amount: number, winner: 'player' | 'dealer'): HandResult;
  closeBank(): void; // no change without a current dealer
  addPlayer(name: string): string | null; // Italian error, or null when done
  removePlayer(id: string): string | null;
  rejoinPlayer(id: string): string | null;
  undo(): string | null; // describeUndo message, or null when there is nothing to undo
}

export type GameStore = StoreApi<GameStoreState>;

export interface GameStoreOptions {
  save?: (game: SavedGame) => void;
  newId?: () => string;
  now?: () => number;
}

export function createGameStore(initial: SavedGame, opts: GameStoreOptions = {}): GameStore {
  const save = opts.save ?? saveGame;
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const now = opts.now ?? (() => Date.now());

  const makeLog = (
    message: string,
    type: GameLog['type'],
    amount?: number,
    movements?: Movement[],
    timestamp: number = now(),
    dealerId?: string,
  ): GameLog => ({ id: newId(), timestamp, message, type, amount, movements, ...(dealerId ? { dealerId } : {}) });

  const NOT_NOW = 'Si cambia giocatori solo quando passa il banco.';

  // Players with `id` moved (or inserted) just before the current dealer, i.e. last in the rotation
  const seatLast = (players: Player[], dealerId: string | null, player: Player): Player[] => {
    const rest = players.filter((p) => p.id !== player.id);
    const dealerIdx = rest.findIndex((p) => p.id === dealerId);
    if (dealerIdx <= 0) return [...rest, player];
    return [...rest.slice(0, dealerIdx), player, ...rest.slice(dealerIdx)];
  };

  // Bank passes to the next player (used by closeBank and sbancato)
  const switchDealer = (
    state: GameState,
    reason: 'collect' | 'sbancato',
    finalPot: number,
    challenger?: { id: string; name: string },
  ): GameState => {
    const seated = seatedPlayers(state.players);
    const currentIdx = seated.findIndex((p) => p.id === state.currentDealerId);
    const nextDealer = seated[(currentIdx + 1) % seated.length];
    const currentDealer = state.players.find((p) => p.id === state.currentDealerId)!;

    const newLogs: GameLog[] = [];
    if (reason === 'sbancato' && challenger) {
      newLogs.push(
        makeLog(
          `SBANCATO! ${challenger.name} svuota il piatto. Il turno passa a ${nextDealer.name}.`,
          'loss',
          -finalPot,
        ),
        // Only this entry moves money: the SBANCATO entry above is informational
        makeLog(
          `${challenger.name} vince la mano contro il banco`,
          'loss',
          -finalPot,
          handMovements(challenger.id, finalPot, 'player'),
          now() - 1,
          nextDealer.id,
        ),
      );
    } else {
      newLogs.push(
        makeLog(
          `Fine turno! ${currentDealer.name} incassa il piatto rimanente`,
          'collect',
          finalPot,
          collectMovements(currentDealer.id, finalPot),
          undefined,
          nextDealer.id,
        ),
      );
    }

    return {
      ...state,
      pot: 0,
      roundActive: false,
      currentDealerId: nextDealer.id,
      gameRound: 1, // new dealer starts from the first giro
      playersPlayedThisRound: [],
      players: state.players.map((p) => ({ ...p, isDealer: p.id === nextDealer.id })),
      logs: [...newLogs, ...state.logs],
    };
  };

  // One play per player per giro: when everyone has played, the next giro starts
  const updateRoundProgress = (
    state: GameState,
    { played, giroComplete }: { played: string[]; giroComplete: boolean },
  ): GameState => {
    if (!giroComplete) return { ...state, playersPlayedThisRound: played };
    const gameRound = state.gameRound + 1;
    return {
      ...state,
      gameRound,
      playersPlayedThisRound: played,
      logs: [
        makeLog(`Tutti i giocatori hanno giocato. Inizia il Giro ${gameRound} per questo mazziere.`, 'info'),
        ...state.logs,
      ],
    };
  };

  const store = createStore<GameStoreState>()((set, get) => ({
    state: initial.state,
    history: initial.history,

    collectAntes: () => {
      const { state, history } = get();
      if (state.roundActive) return '';
      const seated = seatedPlayers(state.players);
      const totalAnte = toCurrency(seated.length * state.ante);
      const first = nextChallengerId(seated, state.currentDealerId, [], null);
      set({
        history: pushHistory(history, state),
        state: {
          ...state,
          pot: toCurrency(state.pot + totalAnte),
          roundActive: true,
          logs: [
            makeLog(
              `Tutti pagano l'imposta (${formatEuro(state.ante)})`,
              'ante',
              totalAnte,
              anteMovements(seated.map((p) => p.id), state.ante),
            ),
            ...state.logs,
          ],
        },
      });
      return first;
    },

    playHand: (challengerId, rawAmount, winner) => {
      const { state, history } = get();
      // Only an active round has a challenger, and the dealer never plays against the bank
      if (!state.roundActive || challengerId === state.currentDealerId) return { ok: false, error: null };
      // Cents only, so the pot and the balance movements use the same value
      const rounded = Number.isFinite(rawAmount) ? toCurrency(rawAmount) : NaN;
      if (!Number.isFinite(rounded) || rounded <= 0) return { ok: false, error: null };
      if (winner === 'player' && toCurrency(rounded - state.pot) > 0.01) {
        return { ok: false, error: 'Impossibile pagare più del piatto disponibile.' };
      }
      const challenger = state.players.find((p) => p.id === challengerId);
      if (!challenger || challenger.away || state.playersPlayedThisRound.includes(challenger.id)) {
        return { ok: false, error: null };
      }
      // A win within the tolerance above the pot is clamped to the pot
      const amount = winner === 'player' ? Math.min(rounded, state.pot) : rounded;
      const nextHistory = pushHistory(history, state);
      // The giro change and the next proposal come from this one calculation
      const giro = giroAfterHand(seatedPlayers(state.players), state.currentDealerId, state.playersPlayedThisRound, challenger.id);

      if (winner === 'player') {
        const remainingPot = toCurrency(state.pot - amount);
        if (isApproximatelyZero(remainingPot)) {
          set({ history: nextHistory, state: switchDealer(state, 'sbancato', amount, challenger) });
          return { ok: true, nextChallengerId: '' };
        }
        set({
          history: nextHistory,
          state: updateRoundProgress(
            {
              ...state,
              pot: remainingPot,
              logs: [
                makeLog(
                  `${challenger.name} vince la mano contro il banco`,
                  'loss',
                  -amount,
                  handMovements(challenger.id, amount, 'player'),
                ),
                ...state.logs,
              ],
            },
            giro,
          ),
        });
      } else {
        set({
          history: nextHistory,
          state: updateRoundProgress(
            {
              ...state,
              pot: toCurrency(state.pot + amount),
              logs: [
                makeLog(
                  `${challenger.name} perde. Paga al piatto`,
                  'win',
                  amount,
                  handMovements(challenger.id, amount, 'dealer'),
                ),
                ...state.logs,
              ],
            },
            giro,
          ),
        });
      }
      return { ok: true, nextChallengerId: giro.nextId };
    },

    closeBank: () => {
      const { state, history } = get();
      if (!state.players.some((p) => p.id === state.currentDealerId)) return;
      set({ history: pushHistory(history, state), state: switchDealer(state, 'collect', state.pot) });
    },

    addPlayer: (rawName) => {
      const { state, history } = get();
      if (!canChangeSeats(state)) return NOT_NOW;
      const name = rawName.trim();
      if (!name) return 'Scrivi il nome del giocatore.';
      const same = state.players.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
      if (same) return same.away ? `${same.name} è uscito: usa Rientra.` : "C'è già un giocatore con questo nome.";
      const player: Player = { id: newId(), name, isDealer: false, roundsPlayed: 0 };
      set({
        history: pushHistory(history, state),
        state: {
          ...state,
          players: seatLast(state.players, state.currentDealerId, player),
          logs: [makeLog(`Entra ${name}`, 'seat'), ...state.logs],
        },
      });
      return null;
    },

    removePlayer: (id) => {
      const { state, history } = get();
      if (!canChangeSeats(state)) return NOT_NOW;
      const leaver = state.players.find((p) => p.id === id);
      if (!leaver || leaver.away) return 'Giocatore non trovato.';
      const seated = seatedPlayers(state.players);
      if (seated.length < 3) return 'Al tavolo devono restare almeno 2 giocatori.';
      const balance = computeBalances(state.players.map((p) => p.id), state.logs)[id] ?? 0;
      let dealerId = state.currentDealerId;
      let newDealerId: string | undefined;
      if (id === state.currentDealerId) {
        const idx = seated.findIndex((p) => p.id === id);
        newDealerId = seated[(idx + 1) % seated.length].id;
        dealerId = newDealerId;
      }
      set({
        history: pushHistory(history, state),
        state: {
          ...state,
          currentDealerId: dealerId,
          players: state.players.map((p) => ({
            ...p,
            away: p.id === id ? true : p.away,
            isDealer: p.id === dealerId,
          })),
          logs: [
            makeLog(`Esce ${leaver.name} con ${formatBalance(balance)}`, 'seat', undefined, undefined, now(), newDealerId),
            ...state.logs,
          ],
        },
      });
      return null;
    },

    rejoinPlayer: (id) => {
      const { state, history } = get();
      if (!canChangeSeats(state)) return NOT_NOW;
      const player = state.players.find((p) => p.id === id);
      if (!player || !player.away) return 'Giocatore non trovato.';
      const { away: _away, ...back } = player;
      set({
        history: pushHistory(history, state),
        state: {
          ...state,
          players: seatLast(state.players, state.currentDealerId, back),
          logs: [makeLog(`Rientra ${player.name}`, 'seat'), ...state.logs],
        },
      });
      return null;
    },

    undo: () => {
      const { state, history } = get();
      const r = undoMove(history, state);
      if (!r) return null;
      const message = describeUndo(state, r.state);
      set({ state: r.state, history: r.history });
      return message;
    },
  }));

  save({ version: 1, state: store.getState().state, history: store.getState().history });
  store.subscribe((s) => save({ version: 1, state: s.state, history: s.history }));
  return store;
}
