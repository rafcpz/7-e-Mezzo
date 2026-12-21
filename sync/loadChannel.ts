import type { SyncChannel } from './channel';
import { FIREBASE_CONFIG, chooseBackend, devLocalEnabled } from './syncConfig';

const DEVICE_KEY = '7-e-mezzo:canale-locale:dispositivo';

/** Stable id of this browser, so a reloaded host page still owns its room. */
function localDeviceId(): string {
  try {
    const stored = window.localStorage.getItem(DEVICE_KEY);
    if (stored) return stored;
    const fresh = crypto.randomUUID();
    window.localStorage.setItem(DEVICE_KEY, fresh);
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

async function pickChannel(): Promise<SyncChannel | null> {
  const choice = chooseBackend(FIREBASE_CONFIG, devLocalEnabled());
  if (choice === 'local') {
    if (import.meta.env.DEV) {
      const { createLocalChannel, browserBackend } = await import('./localChannel');
      return createLocalChannel({ backend: browserBackend(), deviceId: localDeviceId() });
    }
    return null;
  }
  if (choice === 'firebase' && FIREBASE_CONFIG) {
    const { createFirebaseChannel } = await import('./firebaseChannel');
    return createFirebaseChannel(FIREBASE_CONFIG);
  }
  return null;
}
