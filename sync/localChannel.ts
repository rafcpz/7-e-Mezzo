import type { ChannelStatus, ClaimState, SyncChannel } from './channel';
import { parseMove, parsePrivateCard, type PrivateCard, type ReceivedMove } from './cardMove';
import { parseProposal, type Proposal } from './proposal';

export interface LocalBackend {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  /** Every stored key that starts with `prefix`. */
  keys(prefix: string): string[];
  subscribe(listener: (key: string) => void): () => void;
}

const KEY_PREFIX = '7-e-mezzo:canale-locale:';
const proposalPrefix = (roomId: string): string => `${KEY_PREFIX}proposte:${roomId}:`;
const viewerPrefix = (roomId: string): string => `${KEY_PREFIX}telefoni:${roomId}:`;
const claimPrefix = (roomId: string): string => `${KEY_PREFIX}posti:${roomId}:`;
const handPrefix = (roomId: string): string => `${KEY_PREFIX}coperte:${roomId}:`;
const movePrefix = (roomId: string): string => `${KEY_PREFIX}mosse:${roomId}:`;
const hostKey = (roomId: string): string => `${KEY_PREFIX}banco:${roomId}`;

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
    keys: (prefix) => [...data.keys()].filter((key) => key.startsWith(prefix)),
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
    keys(prefix) {
      const all = Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i));
      return all.filter((key): key is string => key !== null && key.startsWith(prefix));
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

/** The channel is a test and development tool: a faulty listener or a full storage must not escape. */
function quietly(run: () => void): void {
  try {
    run();
  } catch {
    // ignore
  }
}

const offline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

// There is no server here: the browser's own network state stands in for the connection
function watchNetwork(onStatus: (status: ChannelStatus) => void): () => void {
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
}

/** The page's own events, where there is a page; the returned function stops listening. */
function listenToPage(listeners: Array<[string, () => void]>, onVisible: () => void): () => void {
  const visible = () => {
    if (document.visibilityState === 'visible') onVisible();
  };
  if (typeof window !== 'undefined') {
    for (const [type, listener] of listeners) window.addEventListener(type, listener);
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visible);
  return () => {
    if (typeof window !== 'undefined') {
      for (const [type, listener] of listeners) window.removeEventListener(type, listener);
    }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visible);
  };
}

/**
 * `deviceId` is who owns the rooms; `viewerId` is who sends proposals, claims a player and counts as a
 * connected phone (one per tab in the browser; the device id when not given).
 */
export function createLocalChannel(opts: {
  backend: LocalBackend;
  deviceId: string;
  viewerId?: string;
  now?: () => number;
}): SyncChannel {
  const { backend, deviceId, viewerId = deviceId, now = Date.now } = opts;
  const roomExists = (roomId: string) => readRoom(backend, roomId) !== null;
  const ownsRoom = (roomId: string) => readRoom(backend, roomId)?.owner === deviceId;

  function read<T>(key: string, parse: (raw: unknown) => T | null): T | null {
    const raw = backend.get(key);
    if (raw === null) return null;
    try {
      return parse(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  const readProposal = (roomId: string, uid: string): Proposal | null =>
    read(proposalPrefix(roomId) + uid, (raw) => parseProposal(uid, raw));

  // As the database rules: a phone writes only for the player it holds, in a room that is there
  function mayWriteFor(roomId: string, playerId: string): void {
    if (!roomExists(roomId)) throw new Error('La stanza non esiste');
    if (backend.get(claimPrefix(roomId) + playerId) !== viewerId) throw new Error('Il posto non è di questo telefono');
  }

  /** Keeps `key` while this page is open and online and `may` allows it, until the returned stop. */
  function present(key: string, may: () => boolean): () => void {
    let active = true;
    const show = () =>
      quietly(() => {
        if (active && !offline() && may()) backend.set(key, String(now()));
      });
    const hide = () => quietly(() => backend.remove(key));
    const stopListening = listenToPage(
      [
        ['pagehide', hide],
        ['offline', hide],
        ['pageshow', show],
        ['online', show],
      ],
      show,
    );
    show();
    return () => {
      if (!active) return; // a second call must not remove a newer announcement
      active = false;
      stopListening();
      hide();
    };
  }

  /**
   * Delivers what `read` finds, at once and then whenever it differs after a change of a key that
   * `concerns` it (the real database reports changes only). `undefined`: nothing to report.
   */
  function observe<T>(
    concerns: (key: string) => boolean,
    read: () => T | undefined,
    deliver: (value: T) => void,
  ): () => void {
    let active = true;
    let unsubscribe: (() => void) | null = null;
    let last: string | undefined;
    const run = () => {
      if (!active) return;
      quietly(() => {
        const value = read();
        const text = value === undefined ? undefined : JSON.stringify(value);
        const changed = text !== last;
        last = text;
        if (changed && value !== undefined) deliver(value);
      });
    };
    quietly(() => {
      unsubscribe = backend.subscribe((key) => {
        if (concerns(key)) run();
      });
    });
    run();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }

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
      if (existing && existing.owner !== deviceId) return;
      // Leftovers of a room that is already gone are cleared too, as with the real database
      for (const prefix of [proposalPrefix, viewerPrefix, handPrefix, movePrefix]) {
        for (const key of backend.keys(prefix(roomId))) backend.remove(key);
      }
      backend.remove(hostKey(roomId));
      backend.remove(KEY_PREFIX + roomId);
      // After the room: a claim removed while the room is there would be taken again
      for (const key of backend.keys(claimPrefix(roomId))) backend.remove(key);
    },
    watchConnection: watchNetwork,
    watch(roomId, handlers) {
      const key = KEY_PREFIX + roomId;
      let active = true;
      const unsubscribe = backend.subscribe((changed) => {
        if (!active || changed !== key) return;
        handlers.onJson(readRoom(backend, roomId)?.json ?? null);
      });
      // The room first: a status means nothing before there is something to be up to date about
      handlers.onJson(readRoom(backend, roomId)?.json ?? null);
      const stopNetwork = watchNetwork((status) => handlers.onStatus(status));
      return () => {
        active = false;
        unsubscribe();
        stopNetwork();
      };
    },

    watchProposals(roomId, onProposals) {
      const room = KEY_PREFIX + roomId;
      const prefix = proposalPrefix(roomId);
      return observe(
        (key) => key === room || key.startsWith(prefix),
        () => {
          if (!ownsRoom(roomId)) return undefined;
          const list = backend.keys(prefix).map((key) => readProposal(roomId, key.slice(prefix.length)));
          return list.filter((proposal): proposal is Proposal => proposal !== null);
        },
        onProposals,
      );
    },
    async answerProposal(roomId, uid, seq, result) {
      // As with a real service, nobody hears of the answer before this call has returned
      await Promise.resolve();
      if (!ownsRoom(roomId)) throw new Error('La stanza appartiene a un altro dispositivo');
      const proposal = readProposal(roomId, uid);
      if (!proposal || proposal.seq !== seq) return;
      const { playerId, amountCents, at } = proposal;
      backend.set(proposalPrefix(roomId) + uid, JSON.stringify({ playerId, amountCents, seq, at, result }));
    },
    watchViewers(roomId, onCount) {
      const room = KEY_PREFIX + roomId;
      const prefix = viewerPrefix(roomId);
      return observe(
        (key) => key === room || key.startsWith(prefix),
        () => (ownsRoom(roomId) ? backend.keys(prefix).length : null),
        onCount,
      );
    },
    async sendProposal(roomId, draft) {
      const { playerId, amountCents, seq } = draft;
      mayWriteFor(roomId, playerId);
      backend.set(proposalPrefix(roomId) + viewerId, JSON.stringify({ playerId, amountCents, seq, at: now() }));
    },
    watchOwnProposal(roomId, onProposal) {
      const own = proposalPrefix(roomId) + viewerId;
      return observe(
        (key) => key === own,
        () => readProposal(roomId, viewerId),
        onProposal,
      );
    },
    announceViewer: (roomId) => present(viewerPrefix(roomId) + viewerId, () => roomExists(roomId)),

    claimPlayer(roomId, playerId, onState) {
      const room = KEY_PREFIX + roomId;
      const key = claimPrefix(roomId) + playerId;
      let over = false; // stopped, or lost to another phone
      let stopped = false;
      let away = false; // the page has been left and not shown again
      let held = false; // said once
      let stopListening = () => {};
      let unsubscribe = () => {};
      // As with a real service, the caller hears nothing before this call has returned
      const say = (state: ClaimState) =>
        void Promise.resolve().then(() => {
          if (!stopped) quietly(() => onState(state));
        });
      const end = () => {
        over = true;
        stopListening();
        unsubscribe();
      };
      // The write itself is immediate, so that a proposal sent right after finds it
      const take = () =>
        quietly(() => {
          if (over || away || offline() || !roomExists(roomId)) return;
          const holder = backend.get(key);
          if (holder !== null && holder !== viewerId) {
            end();
            say('taken');
            return;
          }
          if (holder === null) backend.set(key, viewerId);
          if (held) return;
          held = true;
          say('held');
        });
      const release = () =>
        quietly(() => {
          if (backend.get(key) === viewerId) backend.remove(key);
        });
      quietly(() => {
        unsubscribe = backend.subscribe((changed) => {
          if (changed === key || changed === room) take();
        });
      });
      stopListening = listenToPage(
        [
          [
            'pagehide',
            () => {
              away = true;
              release();
            },
          ],
          ['offline', release],
          [
            'pageshow',
            () => {
              away = false;
              take();
            },
          ],
          ['online', take],
        ],
        () => {
          away = false;
          take();
        },
      );
      take();
      return () => {
        if (stopped) return;
        stopped = true;
        if (over) return; // lost: the player is another phone's
        end();
        release();
      };
    },
    watchClaims(roomId, onTaken) {
      const prefix = claimPrefix(roomId);
      return observe(
        (key) => key.startsWith(prefix),
        () =>
          backend
            .keys(prefix)
            .filter((key) => backend.get(key) !== viewerId)
            .map((key) => key.slice(prefix.length))
            .sort(),
        onTaken,
      );
    },

    watchHolders(roomId, onHolders) {
      const prefix = claimPrefix(roomId);
      return observe(
        (key) => key.startsWith(prefix),
        () =>
          Object.fromEntries(
            backend.keys(prefix).sort().map((key) => [key.slice(prefix.length), backend.get(key) ?? '']),
          ),
        onHolders,
      );
    },
    async sendHand(roomId, uid, { handId, playerId, card }) {
      if (!ownsRoom(roomId)) throw new Error('La stanza appartiene a un altro dispositivo');
      const hand: PrivateCard = { handId, playerId, card };
      backend.set(handPrefix(roomId) + uid, JSON.stringify(hand));
    },
    async clearHand(roomId, uid) {
      if (!ownsRoom(roomId)) throw new Error('La stanza appartiene a un altro dispositivo');
      backend.remove(handPrefix(roomId) + uid);
    },
    watchOwnHand(roomId, onCard) {
      const own = handPrefix(roomId) + viewerId;
      return observe((key) => key === own, () => read(own, parsePrivateCard), onCard);
    },
    async sendMove(roomId, { playerId, step, kind, amountCents }) {
      mayWriteFor(roomId, playerId);
      // An `amountCents` that is not there leaves no trace in the JSON
      backend.set(movePrefix(roomId) + viewerId, JSON.stringify({ playerId, step, kind, amountCents, at: now() }));
    },
    watchMoves(roomId, onMoves) {
      const room = KEY_PREFIX + roomId;
      const prefix = movePrefix(roomId);
      return observe(
        (key) => key === room || key.startsWith(prefix),
        () => {
          if (!ownsRoom(roomId)) return undefined;
          const list = backend.keys(prefix).map((key) => read(key, (raw) => parseMove(key.slice(prefix.length), raw)));
          return list.filter((move): move is ReceivedMove => move !== null);
        },
        onMoves,
      );
    },
    announceHost: (roomId) => present(hostKey(roomId), () => ownsRoom(roomId)),
    watchHost(roomId, onHost) {
      const key = hostKey(roomId);
      return observe((changed) => changed === key, () => backend.get(key) !== null, onHost);
    },
  };
}
