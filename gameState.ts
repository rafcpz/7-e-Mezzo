import { GameState, HistoryEntry } from './types';
import { toCurrency } from './balances';

export const UNDO_LIMIT = 200;

export const createGameState = (
  names: string[],
  ante: number,
  newId: () => string = () => crypto.randomUUID(),
): GameState => {
  const players = names.map((name, i) => ({ id: newId(), name, isDealer: i === 0, roundsPlayed: 0 }));
  return {
    players,
    pot: 0,
    ante: toCurrency(ante), // cents only, so pot and balances round the same way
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
  const amount =
    entry.amount === undefined ? '' : ` ${entry.amount < 0 ? '−' : '+'}€${Math.abs(entry.amount).toFixed(2)}`;
  return `Annullato: ${entry.message}${amount}`;
};
