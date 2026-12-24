// Room id, watch link and what this device remembers about sharing. Pure apart from localStorage.
import type { SyncChannel } from './channel';

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const HOSTED_ROOM_KEY = '7-e-mezzo:condivisione';

const defaultStorage = (): Storage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};

const GUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const newRoomId = (): string => crypto.randomUUID();

export const isRoomId = (s: string): boolean => GUID_V4.test(s);

export const watchUrl = (roomId: string, baseHref: string): string => `${baseHref}#/partecipa/${roomId}`;

// '#/guarda' is what the links sent before the page was renamed say: they must keep opening their room
const ROUTES = ['#/partecipa', '#/guarda'];

export type WatchRoute = { kind: 'none' } | { kind: 'watch'; roomId: string } | { kind: 'invalid' };

export const parseWatchHash = (hash: string): WatchRoute => {
  if (hash === '' || hash === '#' || hash === '#/') return { kind: 'none' };
  const route = ROUTES.find((r) => hash.startsWith(r));
  if (!route) return { kind: 'none' };
  const prefix = `${route}/`;
  if (hash.startsWith(prefix)) {
    const id = hash.slice(prefix.length);
    if (isRoomId(id)) return { kind: 'watch', roomId: id.toLowerCase() };
  }
  return { kind: 'invalid' };
};

export const loadHostedRoom = (storage: KeyValueStorage | undefined = defaultStorage()): string | null => {
  try {
    const v = storage?.getItem(HOSTED_ROOM_KEY);
    return typeof v === 'string' && isRoomId(v) ? v : null;
  } catch {
    return null;
  }
};

export const saveHostedRoom = (id: string, storage: KeyValueStorage | undefined = defaultStorage()): void => {
  try {
    storage?.setItem(HOSTED_ROOM_KEY, id);
  } catch {
    // ignore
  }
};

export const clearHostedRoom = (storage: KeyValueStorage | undefined = defaultStorage()): void => {
  try {
    storage?.removeItem(HOSTED_ROOM_KEY);
  } catch {
    // ignore
  }
};

export const identityKey = (roomId: string): string => '7-e-mezzo:chi-sei:' + roomId;

export const loadIdentity = (roomId: string, storage: KeyValueStorage | undefined = defaultStorage()): string | null => {
  try {
    return storage?.getItem(identityKey(roomId)) ?? null;
  } catch {
    return null;
  }
};

export const saveIdentity = (roomId: string, playerId: string, storage: KeyValueStorage | undefined = defaultStorage()): void => {
  try {
    storage?.setItem(identityKey(roomId), playerId);
  } catch {
    // ignore
  }
};

// Whether the watch page rings when your turn starts: on unless turned off on this device
export const TURN_SOUND_KEY = '7-e-mezzo:suono-turno';

export const loadTurnSound = (storage: KeyValueStorage | undefined = defaultStorage()): boolean => {
  try {
    return storage?.getItem(TURN_SOUND_KEY) !== 'spento';
  } catch {
    return true;
  }
};

export const saveTurnSound = (on: boolean, storage: KeyValueStorage | undefined = defaultStorage()): void => {
  try {
    storage?.setItem(TURN_SOUND_KEY, on ? 'acceso' : 'spento');
  } catch {
    // ignore
  }
};

// «Nascondi piatto» on a player's phone
export const PLATE_KEY = '7-e-mezzo:piatto';

export const loadPlateShown = (storage: KeyValueStorage | undefined = defaultStorage()): boolean => {
  try {
    return storage?.getItem(PLATE_KEY) !== 'nascosto';
  } catch {
    return true;
  }
};

export const savePlateShown = (on: boolean, storage: KeyValueStorage | undefined = defaultStorage()): void => {
  try {
    storage?.setItem(PLATE_KEY, on ? 'mostrato' : 'nascosto');
  } catch {
    // ignore
  }
};

// «Io sono»: which player the phone that runs the table belongs to
export const ME_KEY = '7-e-mezzo:io-sono';

export const loadMe = (storage: KeyValueStorage | undefined = defaultStorage()): string | null => {
  try {
    return storage?.getItem(ME_KEY) ?? null;
  } catch {
    return null;
  }
};

export const saveMe = (playerId: string | null, storage: KeyValueStorage | undefined = defaultStorage()): void => {
  try {
    if (playerId === null) storage?.removeItem(ME_KEY);
    else storage?.setItem(ME_KEY, playerId);
  } catch {
    // ignore
  }
};

/** Forgets the room this device hosts (if any) first, then asks the channel to close it. Channel errors are ignored. */
export const endHosting = async (
  channel: SyncChannel | null,
  storage: KeyValueStorage | undefined = defaultStorage(),
): Promise<void> => {
  const id = loadHostedRoom(storage);
  if (id === null) return;
  // Forget first: an offline close stays pending, and it must not leave a stale id to resume.
  clearHostedRoom(storage);
  try {
    await channel?.closeRoom(id);
  } catch {
    // the room may stay on the server; the device has already forgotten it
  }
};
