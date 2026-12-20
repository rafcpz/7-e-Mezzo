import { SavedGame } from './types';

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

const isSavedGame = (data: unknown): data is SavedGame => {
  const d = data as SavedGame | null;
  return (
    !!d &&
    d.version === 1 &&
    !!d.state &&
    Array.isArray(d.state.players) &&
    Array.isArray(d.state.logs) &&
    Array.isArray(d.history)
  );
};

// Never throws: unreadable or unknown-format data is removed and treated as "no saved game".
export const loadGame = (storage: GameStorage | undefined = defaultStorage()): SavedGame | null => {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const data: unknown = JSON.parse(raw);
    if (isSavedGame(data)) return data;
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
