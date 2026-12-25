import { createStore, StoreApi } from 'zustand/vanilla';
import { GameLog, GameState, HistoryEntry, Movement, Player, SavedGame } from './types';
import { pushHistory, undo as undoMove, describeUndo, nextChallengerId, giroAfterHand, seatedPlayers, canChangeSeats } from './gameState';
import { saveGame } from './storage';
import { cryptoInt, type RandomInt } from './carte/deck';
import { act, bankPassed, clearShown, deal, isHandOpen, voidHand, type CardsState, type HandAction } from './carte/hand';
import { drawStyle, drawStyles, type BotStyle } from './carte/bots';
import { isValidBet } from './tavolo/bet';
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
  // «Banco senza pagare», with a real deck: the dealer did not show the last card and somebody noticed.
  // They play for the whole pot and risk nothing. It is not a hand of the giro. False = refused, no change
  freeBank(challengerId: string, winner: 'player' | 'dealer'): boolean;
  closeBank(): void; // no change without a current dealer
  addPlayer(name: string, bot?: boolean): string | null; // Italian error, or null when done
  removePlayer(id: string): string | null;
  rejoinPlayer(id: string): string | null;
  undo(): string | null; // describeUndo message, or null when there is nothing to undo
  // With the app's own cards only. False = refused, and nothing has changed. While a hand is open none
  // of the moves above does anything.
  cards: CardsState | null;
  bots: Record<string, BotStyle>; // the secret characters: only the players' pilot reads them
  dealCards(challengerId: string): boolean;
  playCard(playerId: string, action: HandAction): boolean; // the last one of a hand also moves the money
  voidHand(): boolean; // calls the open hand off: no money moves, and undo does not know of it
  skipPlayer(playerId: string): boolean; // counts as having played in this giro
}

type Settled = Pick<GameStoreState, 'state' | 'history'>;

export type GameStore = StoreApi<GameStoreState>;

export interface GameStoreOptions {
  save?: (game: SavedGame) => void;
  newId?: () => string;
  now?: () => number;
  random?: RandomInt; // the shuffles
}

export function createGameStore(initial: SavedGame, opts: GameStoreOptions = {}): GameStore {
  const save = opts.save ?? saveGame;
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const now = opts.now ?? (() => Date.now());
  const random = opts.random ?? cryptoInt;

  // A seated player who may still face the bank in this giro
  const canPlay = (state: GameState, id: string): boolean =>
    state.roundActive &&
    id !== state.currentDealerId &&
    !state.playersPlayedThisRound.includes(id) &&
    seatedPlayers(state.players).some((p) => p.id === id);

  const makeLog = (
    message: string,
    type: GameLog['type'],
    amount?: number,
    movements?: Movement[],
    timestamp: number = now(),
    dealerId?: string,
  ): GameLog => ({ id: newId(), timestamp, message, type, amount, movements, ...(dealerId ? { dealerId } : {}) });

  const NOT_NOW = 'Si cambia giocatori solo quando passa la matta.';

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
    free = false,
  ): GameState => {
    const seated = seatedPlayers(state.players);
    const currentIdx = seated.findIndex((p) => p.id === state.currentDealerId);
    const nextDealer = seated[(currentIdx + 1) % seated.length];
    const currentDealer = state.players.find((p) => p.id === state.currentDealerId)!;

    const newLogs: GameLog[] = [];
    if (reason === 'sbancato' && challenger) {
      newLogs.push(
        makeLog(
          `SBANCATO! ${challenger.name} svuota il piatto. La matta passa a ${nextDealer.name}.`,
          'loss',
          -finalPot,
        ),
        // Only this entry moves money: the SBANCATO entry above is informational
        {
          ...makeLog(
            free ? `${challenger.name} vince il banco senza pagare` : `${challenger.name} vince la mano contro il banco`,
            'loss',
            -finalPot,
            handMovements(challenger.id, finalPot, 'player'),
            now() - 1,
            nextDealer.id,
          ),
          ...(free ? { free } : {}),
        },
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
        makeLog(`Tutti i giocatori hanno giocato. Inizia il Giro ${gameRound} per questa matta.`, 'info'),
        ...state.logs,
      ],
    };
  };

  // The money of one hand: the only place where a bet is won or lost, whoever dealt the cards
  const settleHand = (
    { state, history }: Settled,
    challengerId: string,
    rawAmount: number,
    winner: 'player' | 'dealer',
  ): (Settled & { nextId: string }) | { error: string | null } => {
    // Only an active round has a challenger, and the dealer never plays against the bank
    if (!state.roundActive || challengerId === state.currentDealerId) return { error: null };
    // Cents only, so the pot and the balance movements use the same value
    const rounded = Number.isFinite(rawAmount) ? toCurrency(rawAmount) : NaN;
    if (!Number.isFinite(rounded) || rounded <= 0) return { error: null };
    if (winner === 'player' && toCurrency(rounded - state.pot) > 0.01) {
      return { error: 'Impossibile pagare più del piatto disponibile.' };
    }
    const challenger = state.players.find((p) => p.id === challengerId);
    if (!challenger || challenger.away || state.playersPlayedThisRound.includes(challenger.id)) {
      return { error: null };
    }
    // A win within the tolerance above the pot is clamped to the pot
    const amount = winner === 'player' ? Math.min(rounded, state.pot) : rounded;
    const nextHistory = pushHistory(history, state);
    // The giro change and the next proposal come from this one calculation
    const giro = giroAfterHand(seatedPlayers(state.players), state.currentDealerId, state.playersPlayedThisRound, challenger.id);

    if (winner === 'player') {
      const remainingPot = toCurrency(state.pot - amount);
      if (isApproximatelyZero(remainingPot)) {
        return { history: nextHistory, state: switchDealer(state, 'sbancato', amount, challenger), nextId: '' };
      }
      return {
        history: nextHistory,
        nextId: giro.nextId,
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
      };
    } else {
      return {
        history: nextHistory,
        nextId: giro.nextId,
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
      };
    }
  };

  const store = createStore<GameStoreState>()((set, get) => ({
    state: initial.state,
    history: initial.history,
    cards: initial.cards ?? null,
    bots: drawStyles(initial.state.players, initial.bots, random),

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

    playHand: (challengerId, amount, winner) => {
      const { cards } = get();
      if (cards && isHandOpen(cards)) return { ok: false, error: null };
      const r = settleHand(get(), challengerId, amount, winner);
      if ('error' in r) return { ok: false, error: r.error };
      set({ history: r.history, state: r.state });
      return { ok: true, nextChallengerId: r.nextId };
    },

    freeBank: (challengerId, winner) => {
      const { state, history, cards } = get();
      if (cards || !state.rules.freeBank || !state.roundActive || challengerId === state.currentDealerId) return false;
      const challenger = seatedPlayers(state.players).find((p) => p.id === challengerId);
      if (!challenger) return false;
      set({
        history: pushHistory(history, state),
        state: winner === 'player'
          ? switchDealer(state, 'sbancato', state.pot, challenger, true)
          : { ...state, logs: [{ ...makeLog(`${challenger.name} chiama il banco senza pagare e perde`, 'win'), free: true }, ...state.logs] },
      });
      return true;
    },

    closeBank: () => {
      const { state, history, cards } = get();
      if (cards && isHandOpen(cards)) return;
      if (!state.players.some((p) => p.id === state.currentDealerId)) return;
      set({
        history: pushHistory(history, state),
        state: switchDealer(state, 'collect', state.pot),
        cards: cards && bankPassed(cards),
      });
    },

    dealCards: (challengerId) => {
      const { state, cards } = get();
      if (!cards || !canPlay(state, challengerId)) return false;
      const dealt = deal(cards, { handId: newId(), dealerId: state.currentDealerId!, challengerId }, random);
      if (dealt === cards) return false;
      set({ cards: dealt });
      return true;
    },

    playCard: (playerId, action) => {
      const { state, history, cards } = get();
      if (!cards?.hand) return false;
      if (action.kind === 'bet' && !isValidBet(playerId, action.cents, state, cards.hand.challengerId)) return false;
      if (action.kind === 'burn' && !state.rules.burnFours) return false;
      const next = act(cards, playerId, action, random);
      if (next === cards) return false;
      const { phase, outcome, challengerId, betCents } = next.hand!;
      if (phase !== 'done') {
        set({ cards: next });
        return true;
      }
      const settled = settleHand({ state, history }, challengerId, betCents! / 100, outcome!);
      if ('error' in settled) return false;
      // One change, one save: a page reloaded from it has both the outcome and the money, or neither
      set({
        state: settled.state,
        history: settled.history,
        cards: settled.state.currentDealerId === state.currentDealerId ? next : bankPassed(next),
      });
      return true;
    },

    voidHand: () => {
      const { cards } = get();
      if (!cards || !isHandOpen(cards)) return false;
      set({ cards: voidHand(cards) });
      return true;
    },

    skipPlayer: (playerId) => {
      const { state, history, cards } = get();
      if (!cards || isHandOpen(cards) || !canPlay(state, playerId)) return false;
      const { name } = state.players.find((p) => p.id === playerId)!;
      set({
        history: pushHistory(history, state),
        state: updateRoundProgress(
          { ...state, logs: [makeLog(`${name} salta il giro`, 'skip'), ...state.logs] },
          giroAfterHand(seatedPlayers(state.players), state.currentDealerId, state.playersPlayedThisRound, playerId),
        ),
        cards: { ...cards, step: cards.step + 1 },
      });
      return true;
    },

    addPlayer: (rawName, bot = false) => {
      const { state, history, bots } = get();
      if (!canChangeSeats(state)) return NOT_NOW;
      const name = rawName.trim();
      if (!name) return 'Scrivi il nome del giocatore.';
      const same = state.players.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
      if (same) return same.away ? `${same.name} è uscito: usa Rientra.` : "C'è già un giocatore con questo nome.";
      const player: Player = { id: newId(), name, isDealer: false, roundsPlayed: 0, ...(bot ? { bot } : {}) };
      set({
        ...(bot ? { bots: { ...bots, [player.id]: drawStyle(random) } } : {}),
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
      if (seated.every((p) => p.bot || p.id === id)) return 'Al tavolo deve restare almeno una persona.';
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
      const { state, history, cards } = get();
      if (cards && isHandOpen(cards)) return null;
      const r = undoMove(history, state);
      if (!r) return null;
      const message = describeUndo(state, r.state);
      if (cards) {
        // The cards are never taken back: the hand is played again with new ones
        const cleared = clearShown(cards);
        set({ state: r.state, history: r.history, cards: cleared === cards ? { ...cards, step: cards.step + 1 } : cleared });
      } else {
        set({ state: r.state, history: r.history });
      }
      return message;
    },
  }));

  const toSave = ({ state, history, cards, bots }: GameStoreState): SavedGame => ({
    version: 1, state, history, ...(cards ? { cards } : {}), ...(Object.keys(bots).length > 0 ? { bots } : {}),
  });
  save(toSave(store.getState()));
  store.subscribe((s) => save(toSave(s)));
  return store;
}
