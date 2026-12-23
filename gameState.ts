import { GameRules, GameState, HistoryEntry, Player } from './types';
import { toCurrency, formatBalance, shownAmount } from './balances';

export const UNDO_LIMIT = 200;

// Today's behaviour, also used for saves written before the rules existed
export const DEFAULT_RULES: GameRules = { allowAllInFirstGiro: false, giriPerDealer: null };
// What the setup screen proposes
export const SETUP_DEFAULT_RULES: GameRules = { allowAllInFirstGiro: false, giriPerDealer: 3 };

export const isAllInAllowed = (state: GameState): boolean =>
  state.rules.allowAllInFirstGiro || state.gameRound > 1;

export const giroLimitReached = (state: GameState): boolean =>
  state.rules.giriPerDealer !== null && state.gameRound > state.rules.giriPerDealer;

// Players at the table (not away), in table order
export const seatedPlayers = (players: Player[]): Player[] => players.filter((p) => !p.away);

// Seats change only between banks, once the game has started
export const canChangeSeats = (state: GameState): boolean => !state.roundActive && state.logs.length > 0;

/** Who sits down when a game starts: a name, or one of the app's players. */
export type Seat = string | { name: string; bot?: boolean };

export const createGameState = (
  seats: Seat[],
  ante: number,
  rules: GameRules = DEFAULT_RULES,
  newId: () => string = () => crypto.randomUUID(),
): GameState => {
  const players = seats.map((seat, i): Player => {
    const { name, bot } = typeof seat === 'string' ? { name: seat, bot: false } : seat;
    return { id: newId(), name, isDealer: i === 0, roundsPlayed: 0, ...(bot ? { bot } : {}) };
  });
  return {
    players,
    pot: 0,
    ante: toCurrency(ante), // cents only, so pot and balances round the same way
    rules: { ...rules },
    firstDealerId: players[0]?.id ?? null,
    currentDealerId: players[0]?.id ?? null,
    roundActive: false,
    logs: [],
    gameRound: 1,
    playersPlayedThisRound: [],
  };
};

export const pushHistory = (
  history: HistoryEntry[],
  state: GameState,
  limit: number = UNDO_LIMIT,
): HistoryEntry[] => {
  const { logs, ...rest } = state;
  const next = [...history, { state: rest, logCount: logs.length }];
  return next.length > limit ? next.slice(next.length - limit) : next;
};

export const undo = (
  history: HistoryEntry[],
  current: GameState,
): { state: GameState; history: HistoryEntry[] } | null => {
  const last = history[history.length - 1];
  if (!last) return null;
  return {
    // Logs are prepended, so the older `logCount` entries sit at the end of the array
    state: { ...last.state, logs: current.logs.slice(current.logs.length - last.logCount) },
    history: history.slice(0, -1),
  };
};

export const describeUndo = (current: GameState, restored: GameState): string => {
  const added = current.logs.length - restored.logs.length;
  if (added <= 0) return 'Annullato';
  // The oldest entry the move added is the move itself (later ones are follow-ups like "Giro 2")
  const entry = current.logs[added - 1];
  const amount = shownAmount(entry);
  return `Annullato: ${entry.message}${amount === undefined ? '' : ` ${formatBalance(amount)}`}`;
};

// One play per player per dealer giro. Returns the updated list of who played;
// when everyone has played, the giro is complete and the list starts over.
export const advanceGiro = (
  played: string[],
  playerId: string,
  challengerCount: number,
): { played: string[]; giroComplete: boolean } => {
  const next = played.includes(playerId) ? played : [...played, playerId];
  return next.length >= challengerCount ? { played: [], giroComplete: true } : { played: next, giroComplete: false };
};

// The next player in table order after `afterId` (after the dealer when null or unknown)
// who is not the dealer and has not played in this giro; '' when there is none.
export const nextChallengerId = (
  players: { id: string }[],
  dealerId: string | null,
  played: string[],
  afterId: string | null,
): string => {
  let start = afterId ? players.findIndex((p) => p.id === afterId) : -1;
  if (start === -1) start = players.findIndex((p) => p.id === dealerId);
  for (let i = 1; i <= players.length; i++) {
    const candidate = players[(start + i) % players.length];
    if (candidate.id !== dealerId && !played.includes(candidate.id)) return candidate.id;
  }
  return '';
};

// Everything a played hand changes in the giro, computed once: the updated list of who
// played, whether the giro is now complete, and who to propose next (the next in table
// order who hasn't played; when the giro completed, the new giro starts after the dealer).
export const giroAfterHand = (
  players: { id: string }[],
  dealerId: string | null,
  played: string[],
  playerId: string,
): { played: string[]; giroComplete: boolean; nextId: string } => {
  const giro = advanceGiro(played, playerId, players.length - 1);
  return {
    ...giro,
    nextId: nextChallengerId(players, dealerId, giro.played, giro.giroComplete ? null : playerId),
  };
};
