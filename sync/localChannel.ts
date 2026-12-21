import type { SyncChannel } from './channel';

export interface LocalBackend {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  subscribe(listener: (key: string) => void): () => void;
}

const KEY_PREFIX = '7-e-mezzo:canale-locale:';

/** In-memory backend; channels sharing one instance see each other synchronously. */
export function memoryBackend(): LocalBackend {
  const data = new Map<string, string>();
  const listeners = new Set<(key: string) => void>();
  const notify = (key: string) => {
    for (const listener of [...listeners]) listener(key);
  };
  return {
    get: (key) => data.get(key) ?? null,
    set(key, value) {
      data.set(key, value);
      notify(key);
    },
    remove(key) {
      if (data.delete(key)) notify(key);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Backend on `localStorage`. Hears the `storage` event of other tabs and also notifies the
 * current tab when it writes. Touches `window` only when its methods are called.
 */
export function browserBackend(): LocalBackend {
  const listeners = new Set<(key: string) => void>();
  const notify = (key: string) => {
    for (const listener of [...listeners]) listener(key);
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null) return;
    notify(event.key);
  };
  return {
    get: (key) => window.localStorage.getItem(key),
    set(key, value) {
      window.localStorage.setItem(key, value);
      notify(key);
    },
    remove(key) {
      window.localStorage.removeItem(key);
      notify(key);
    },
    subscribe(listener) {
      if (listeners.size === 0) window.addEventListener('storage', onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener('storage', onStorage);
      };
    },
  };
}

function readRoom(backend: LocalBackend, roomId: string): { owner: string; json: string } | null {
  const raw = backend.get(KEY_PREFIX + roomId);
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { owner, json } = value as { owner?: unknown; json?: unknown };
    if (typeof owner !== 'string' || typeof json !== 'string') return null;
    return { owner, json };
  } catch {
    return null;
  }
}

export function createLocalChannel(opts: { backend: LocalBackend; deviceId: string }): SyncChannel {
  const { backend, deviceId } = opts;
  return {
    async publish(roomId, json) {
      const existing = readRoom(backend, roomId);
      if (existing && existing.owner !== deviceId) {
        throw new Error('La stanza appartiene a un altro dispositivo');
      }
      backend.set(KEY_PREFIX + roomId, JSON.stringify({ owner: deviceId, json }));
    },
    async closeRoom(roomId) {
      const existing = readRoom(backend, roomId);
      if (!existing || existing.owner !== deviceId) return;
      backend.remove(KEY_PREFIX + roomId);
    },
    // There is no server here: the browser's own network state stands in for the connection
    watchConnection(onStatus) {
      if (typeof window === 'undefined') {
        onStatus('live');
        return () => {};
      }
      const report = () => onStatus(navigator.onLine ? 'live' : 'offline');
      report();
      window.addEventListener('online', report);
      window.addEventListener('offline', report);
      return () => {
        window.removeEventListener('online', report);
        window.removeEventListener('offline', report);
      };
    },
    watch(roomId, handlers) {
      const key = KEY_PREFIX + roomId;
      let active = true;
      const unsubscribe = backend.subscribe((changed) => {
        if (!active || changed !== key) return;
        handlers.onJson(readRoom(backend, roomId)?.json ?? null);
      });
      handlers.onStatus('live');
      handlers.onJson(readRoom(backend, roomId)?.json ?? null);
      return () => {
        active = false;
        unsubscribe();
      };
    },
  };
}
