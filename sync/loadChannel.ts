import type { SyncChannel } from './channel';
import { FIREBASE_CONFIG, chooseBackend, devLocalEnabled } from './syncConfig';

const DEVICE_KEY = '7-e-mezzo:canale-locale:dispositivo';
const TAB_KEY = '7-e-mezzo:canale-locale:scheda';

/** The id kept under `key`, created the first time; a throwaway one when storage is not usable. */
function storedId(storage: () => Storage, key: string): string {
  try {
    const stored = storage().getItem(key);
    if (stored) return stored;
    const fresh = crypto.randomUUID();
    storage().setItem(key, fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

let loading: Promise<SyncChannel | null> | null = null;

/**
 * Loads the chosen channel with a deferred `import()`, once per tab. Resolves to `null` when
 * sharing is not available. Firebase and the local channel never enter the main bundle.
 */
export function loadChannel(): Promise<SyncChannel | null> {
  if (!loading) {
    const attempt: Promise<SyncChannel | null> = pickChannel().catch((error: unknown) => {
      if (loading === attempt) loading = null; // a failed load must not stick: allow a retry
      throw error;
    });
    loading = attempt;
  }
  return loading;
}

const RETRY_LOAD_MS = 3000;

/** Runs `start` once the channel is loaded (a failed load is tried again); returns the clean-up. */
export function withChannel(start: (channel: SyncChannel) => Array<() => void>): () => void {
  let disposed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let stops: Array<() => void> = [];
  const load = () => {
    loadChannel().then(
      channel => {
        if (!disposed && channel) stops = start(channel);
      },
      () => {
        if (!disposed) retry = setTimeout(load, RETRY_LOAD_MS);
      },
    );
  };
  load();
  return () => {
    disposed = true;
    clearTimeout(retry);
    for (const stop of stops) stop();
  };
}

async function pickChannel(): Promise<SyncChannel | null> {
  const choice = chooseBackend(FIREBASE_CONFIG, devLocalEnabled());
  if (choice === 'local') {
    if (import.meta.env.DEV) {
      const { createLocalChannel, browserBackend } = await import('./localChannel');
      return createLocalChannel({
        backend: browserBackend(),
        // Stable id of this browser, so a reloaded host page still owns its room
        deviceId: storedId(() => window.localStorage, DEVICE_KEY),
        // One per tab, so that two tabs of one browser are two phones
        viewerId: storedId(() => window.sessionStorage, TAB_KEY),
      });
    }
    return null;
  }
  if (choice === 'firebase' && FIREBASE_CONFIG) {
    const { createFirebaseChannel } = await import('./firebaseChannel');
    return createFirebaseChannel(FIREBASE_CONFIG);
  }
  return null;
}
