import { SavedGame } from './types';
import { DEFAULT_RULES } from './gameState';
import { backfillDealerIds } from './stats';
import { cryptoInt } from './carte/deck';
import { isHandOpen, newCards, parseCards, type CardsState } from './carte/hand';

export const STORAGE_KEY = '7-e-mezzo:partita';

type GameStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// Some browsers (private mode, blocked storage) throw just for touching localStorage.
const defaultStorage = (): GameStorage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const isPlayer = (p: unknown): boolean =>
  isObject(p) && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.isDealer === 'boolean' &&
  (p.away === undefined || typeof p.away === 'boolean') &&
  (p.bot === undefined || typeof p.bot === 'boolean');

// Absent in saves from before the rules existed (filled in by normalize)
const isRules = (r: unknown): boolean =>
  r === undefined ||
  (isObject(r) &&
    typeof r.allowAllInFirstGiro === 'boolean' &&
    [r.recoverGiri, r.burnFours, r.freeBank].every((on) => on === undefined || typeof on === 'boolean') &&
    (r.giriPerDealer === null || (typeof r.giriPerDealer === 'number' && Number.isInteger(r.giriPerDealer) && r.giriPerDealer > 0)));

// Old saves get today's rules and the first player as first dealer, in the state and in each snapshot
const withRules = <T extends Record<string, any>>(s: T): T => ({
  ...s,
  rules: s.rules ?? { ...DEFAULT_RULES },
  firstDealerId: s.firstDealerId ?? s.players[0].id,
});

// An old save (no firstDealerId) has its players in the original order: write down who dealt
// after each rotating log entry now, before seat changes can reorder the players.
const withDealerIds = (state: SavedGame['state']): SavedGame['state'] =>
  state.firstDealerId === undefined
    ? { ...state, logs: backfillDealerIds(state.players, state.logs, state.players[0].id) }
    : state;

// Unreadable cards never cost the game: a fresh deck, no hand, the money as it was. The step starts
// above any the lost ones had reached, so that a phone's late move cannot match it.
const loadCards = (raw: unknown, state: SavedGame['state']): CardsState => {
  const cards = parseCards(raw);
  const known = (id: string) => state.players.some((p) => p.id === id);
  const fits = (c: CardsState): boolean => {
    if (!c.hand) return true;
    if (!known(c.hand.dealerId) || !known(c.hand.challengerId)) return false;
    if (!isHandOpen(c)) return true;
    return state.roundActive && c.hand.dealerId === state.currentDealerId && !state.playersPlayedThisRound.includes(c.hand.challengerId);
  };
  return cards && fits(cards) ? cards : { ...newCards(cryptoInt), step: Date.now() };
};

const normalize = (game: SavedGame): SavedGame => ({
  ...game,
  ...(game.cards === undefined ? {} : { cards: loadCards(game.cards, game.state) }),
  state: withRules(withDealerIds(game.state)),
  history: game.history.map((h) => ({ ...h, state: withRules(h.state) })),
});

// Everything the game screen reads from a state, except `logs` (history snapshots have none)
const isStateCore = (s: unknown): s is Record<string, unknown> =>
  isObject(s) &&
  Array.isArray(s.players) &&
  s.players.length >= 2 &&
  s.players.every(isPlayer) &&
  typeof s.pot === 'number' &&
  typeof s.ante === 'number' &&
  typeof s.gameRound === 'number' &&
  typeof s.roundActive === 'boolean' &&
  Array.isArray(s.playersPlayedThisRound) &&
  isRules(s.rules) &&
  (s.firstDealerId === undefined || typeof s.firstDealerId === 'string') &&
  typeof s.currentDealerId === 'string' &&
  (s.players as { id: string }[]).some((p) => p.id === s.currentDealerId);

const isLog = (l: unknown): boolean =>
  isObject(l) && typeof l.id === 'string' && typeof l.message === 'string' && typeof l.timestamp === 'number';

// A save that would crash the app (e.g. written by another version without a version bump)
// is treated like unreadable data rather than trusted.
const isSavedGame = (data: unknown): data is SavedGame => {
  if (!isObject(data) || data.version !== 1) return false;
  const state = data.state;
  if (!isStateCore(state) || !Array.isArray(state.logs) || !state.logs.every(isLog)) return false;
  const logCount = state.logs.length;
  return (
    Array.isArray(data.history) &&
    data.history.every(
      (h) =>
        isObject(h) &&
        isStateCore(h.state) &&
        typeof h.logCount === 'number' &&
        h.logCount >= 0 &&
        h.logCount <= logCount,
    )
  );
};

// Never throws: unreadable or unknown-format data is removed and treated as "no saved game".
export const loadGame = (storage: GameStorage | undefined = defaultStorage()): SavedGame | null => {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const data: unknown = JSON.parse(raw);
    if (isSavedGame(data)) return normalize(data);
  } catch {
    // fall through: treat as unreadable
  }
  clearGame(storage);
  return null;
};

// Never throws: if the device cannot save (full, private mode), the game simply goes on unsaved.
export const saveGame = (game: SavedGame, storage: GameStorage | undefined = defaultStorage()): void => {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(game));
  } catch {
    // ignore
  }
};

export const clearGame = (storage: GameStorage | undefined = defaultStorage()): void => {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
};
