import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getDatabase, onValue, ref, remove, serverTimestamp, set } from 'firebase/database';
import type { SyncChannel } from './channel';

const APP_NAME = '7-e-mezzo-sync';

/** Firebase Realtime Database channel. Only reached through `import()` from `loadChannel.ts`. */
export function createFirebaseChannel(config: FirebaseOptions): SyncChannel {
  let app: FirebaseApp | null = null;
  const getApp = () => (app ??= initializeApp(config, APP_NAME));

  // Anonymous sign-in happens once, and only for the host (viewers never sign in).
  let signedIn: Promise<string> | null = null;
  const signIn = (): Promise<string> => {
    if (!signedIn) {
      const attempt = signInAnonymously(getAuth(getApp())).then((cred) => cred.user.uid);
      signedIn = attempt;
      attempt.catch(() => {
        if (signedIn === attempt) signedIn = null; // allow a retry on the next publish
      });
    }
    return signedIn;
  };

  return {
    async publish(roomId, json) {
      const uid = await signIn();
      await set(ref(getDatabase(getApp()), `rooms/${roomId}`), {
        owner: uid,
        snapshot: json,
        updatedAt: serverTimestamp(),
      });
    },
    async closeRoom(roomId) {
      await signIn();
      await remove(ref(getDatabase(getApp()), `rooms/${roomId}`));
    },
    watchConnection(onStatus) {
      try {
        return onValue(
          ref(getDatabase(getApp()), '.info/connected'),
          (snap) => onStatus(snap.val() === true ? 'live' : 'offline'),
          () => onStatus('offline'),
        );
      } catch {
        onStatus('offline');
        return () => {};
      }
    },
    watch(roomId, handlers) {
      let active = true;
      const stops: Array<() => void> = [];
      try {
        const db = getDatabase(getApp());
        stops.push(
          onValue(
            ref(db, `rooms/${roomId}/snapshot`),
            (snap) => {
              if (!active) return;
              const val: unknown = snap.val();
              handlers.onJson(typeof val === 'string' ? val : null);
            },
            () => {
              if (active) handlers.onStatus('offline');
            },
          ),
        );
        stops.push(
          onValue(
            ref(db, '.info/connected'),
            (snap) => {
              if (active) handlers.onStatus(snap.val() === true ? 'live' : 'offline');
            },
            () => {
              if (active) handlers.onStatus('offline');
            },
          ),
        );
      } catch {
        handlers.onStatus('offline');
      }
      return () => {
        active = false;
        for (const stop of stops) stop();
      };
    },
  };
}
