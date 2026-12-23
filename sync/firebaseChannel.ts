import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import {
  connectDatabaseEmulator,
  getDatabase,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type DataSnapshot,
} from 'firebase/database';
import type { SyncChannel } from './channel';
import { parseMove, parsePrivateCard, type ReceivedMove } from './cardMove';
import { parseProposal, type Proposal } from './proposal';

const APP_NAME = '7-e-mezzo-sync';
// A sign-in that fails, or a read that is refused, is tried again after 3 s, then doubling up to 60 s.
// A sign-in that succeeds in the meantime ends the wait.
const RETRY_MS = 3000;
const MAX_RETRY_MS = 60_000;

export interface FirebaseChannelOptions {
  appName?: string;
  /** Tests only: talk to the local Firebase emulators instead of the project in the config. */
  emulator?: { databaseHost: string; databasePort: number; authUrl: string };
}

const ignore = () => {};

function quietly(run: () => void): void {
  try {
    run();
  } catch {
    // a faulty listener or a path the SDK refuses must not escape
  }
}

/** Firebase Realtime Database channel. Only reached through `import()` from `loadChannel.ts`. */
export function createFirebaseChannel(config: FirebaseOptions, options: FirebaseChannelOptions = {}): SyncChannel {
  let app: FirebaseApp | null = null;
  const getApp = () => {
    if (app) return app;
    const fresh = initializeApp(config, options.appName ?? APP_NAME);
    const { emulator } = options;
    if (emulator) {
      connectDatabaseEmulator(getDatabase(fresh), emulator.databaseHost, emulator.databasePort);
      connectAuthEmulator(getAuth(fresh), emulator.authUrl, { disableWarnings: true });
    }
    return (app = fresh);
  };
  const db = () => getDatabase(getApp());

  // Anonymous sign-in happens once: for the host, and for a viewer who proposes or counts as
  // connected. Just watching a room needs no sign-in.
  let signedIn: Promise<string> | null = null;
  const waiting = new Set<() => void>(); // retries waiting for their timer: each runs one at once
  const signIn = (): Promise<string> => {
    if (!signedIn) {
      // In an async function, so that a failing set-up rejects instead of throwing
      const attempt = (async () => (await signInAnonymously(getAuth(getApp()))).user.uid)();
      signedIn = attempt;
      attempt.then(
        // Once only, and before any refused read can be waiting: these all waited for a sign-in
        () => {
          for (const run of [...waiting]) run();
        },
        () => {
          if (signedIn === attempt) signedIn = null; // allow a retry on the next call
        },
      );
    }
    return signedIn;
  };

  /**
   * Runs `start` once signed in. If the sign-in fails, or `start` calls `retry`, it runs again after
   * a while, longer each time; `recovered` makes the next wait short again. The returned function
   * gives up for good, before or after `start` has run, and calls what `start` returned; its `hurry`
   * runs at once a try that is waiting. `onAttempt` is told of every try as it begins.
   */
  function whenSignedIn(
    start: (uid: string, retry: () => void, recovered: () => void) => () => void,
    onFailure: () => void = ignore,
    onAttempt: () => void = ignore,
  ) {
    let active = true;
    let stop: () => void = ignore;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = RETRY_MS;
    const retry = () => {
      if (!active) return;
      quietly(onFailure);
      waiting.add(wake);
      timer = setTimeout(() => {
        waiting.delete(wake);
        attempt();
      }, delay);
      delay = Math.min(delay * 2, MAX_RETRY_MS);
    };
    // Another call has signed in: no need to sit out the delay
    const wake = () => {
      clearTimeout(timer);
      waiting.delete(wake);
      delay = RETRY_MS;
      attempt();
    };
    const recovered = () => {
      delay = RETRY_MS;
    };
    const attempt = () => {
      onAttempt();
      signIn().then((uid) => {
        if (!active) return;
        try {
          stop = start(uid, retry, recovered);
        } catch {
          retry();
        }
      }, retry);
    };
    attempt();
    const giveUp = () => {
      if (!active) return; // a second call must not undo what a newer one set up
      active = false;
      clearTimeout(timer);
      waiting.delete(wake);
      quietly(stop);
    };
    return Object.assign(giveUp, {
      hurry: () => {
        if (waiting.has(wake)) wake();
      },
    });
  }

  /**
   * A listener that needs the signed-in user. The database cancels it while the read is refused (the
   * room is not written yet, or is gone): it is attached again later, until stopped.
   */
  function listen(path: (uid: string) => string, onData: (snap: DataSnapshot, uid: string) => void, onRefused = ignore) {
    return whenSignedIn((uid, retry, recovered) => {
      let attached = true;
      const off = onValue(
        ref(db(), path(uid)),
        (snap) => {
          if (!attached) return;
          recovered();
          quietly(() => onData(snap, uid));
        },
        retry,
      );
      return () => {
        attached = false;
        off();
      };
    }, onRefused);
  }

  // The claims of this phone, by path: `settled` is pending while one is still being written, or has to
  // be written again after a dropped line; `hurry` tries at once one that is waiting to be tried again
  const claiming = new Map<string, { settled: Promise<void>; hurry: () => void }>();

  /** Writes this phone's own node under `tree`: the rules ask that it holds `playerId`. */
  async function writeFor(roomId: string, playerId: string, tree: string, value: Record<string, unknown>): Promise<void> {
    const uid = await signIn();
    const claim = claiming.get(`claims/${roomId}/${playerId}`);
    // Refused earlier, its next try may be a minute away: the tap does not wait for it
    claim?.hurry();
    // The rules want the claim first: one still on its way must not be overtaken
    const before = claim?.settled;
    await before;
    const write = () => set(ref(db(), `${tree}/${roomId}/${uid}`), { ...value, at: serverTimestamp() });
    try {
      await write();
    } catch (error) {
      // The line dropped with the write on its way, and the database had freed the player when it was
      // sent again: once more, after the claim
      if (!claim || claim.settled === before) throw error;
      await claim.settled;
      await write();
    }
  }

  /** Keeps a time at `path` for as long as this phone is connected, until the returned stop. */
  // `shared`: every page of this phone writes the same node, so the line of an older one (reloaded, or another
  // tab) can take it away long after. It is then written again: who reads it would lock up for nothing.
  function announce(path: (uid: string) => string, shared = false) {
    return whenSignedIn((uid) => {
      const node = ref(db(), path(uid));
      const page = typeof document === 'undefined' ? null : document;
      let present = true;
      let connected = false;
      let refused = false; // on this line: without a room it must not be tried over and over
      // The removal on a dropped line is arranged first, the node written only afterwards
      const write = () => {
        if (!present || !connected) return;
        onDisconnect(node)
          .remove()
          .then(() => (present ? set(node, serverTimestamp()) : undefined))
          .catch(() => { refused = true; });
      };
      const onVisible = () => {
        if (page?.visibilityState === 'visible') quietly(write);
      };
      const offNode = shared
        ? onValue(node, (snap) => { if (!snap.exists() && !refused) quietly(write); }, ignore)
        : ignore;
      // Fires now and at every reconnection, when the database has already dropped the node
      const offLine = onValue(ref(db(), '.info/connected'), (snap) => {
        connected = snap.val() === true;
        refused = false;
        quietly(write);
      });
      page?.addEventListener('visibilitychange', onVisible);
      return () => {
        present = false;
        offLine();
        offNode();
        page?.removeEventListener('visibilitychange', onVisible);
        // In this order: if the line drops in between, the arranged removal still takes place
        remove(node).catch(ignore);
        onDisconnect(node).cancel().catch(ignore);
      };
    });
  }

  return {
    async publish(roomId, json) {
      const uid = await signIn();
      await set(ref(db(), `rooms/${roomId}`), {
        owner: uid,
        snapshot: json,
        updatedAt: serverTimestamp(),
      });
    },
    async closeRoom(roomId) {
      await signIn();
      const trees = ['rooms', 'proposals', 'viewers', 'claims', 'hands', 'moves', 'hosts'];
      // One update: once the room is gone, the right to delete the rest goes with it. Published rules that
      // do not know some of these yet refuse the whole update: those from before the app's cards know four,
      // those from before claims three, those from before proposals the room alone, which must still go.
      for (const known of [trees.length, 4, 3]) {
        try {
          await update(ref(db()), Object.fromEntries(trees.slice(0, known).map((tree) => [`${tree}/${roomId}`, null])));
          return;
        } catch {
          // fewer
        }
      }
      try {
        await remove(ref(db(), `rooms/${roomId}`));
      } catch (error) {
        // Refused: the room is someone else's, and closing it does nothing
        if ((error as { code?: unknown }).code !== 'PERMISSION_DENIED') throw error;
      }
    },
    watchConnection(onStatus) {
      try {
        return onValue(
          ref(db(), '.info/connected'),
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
        stops.push(
          onValue(
            ref(db(), `rooms/${roomId}/snapshot`),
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
            ref(db(), '.info/connected'),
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

    watchProposals(roomId, onProposals) {
      return listen(
        () => `proposals/${roomId}`,
        (snap) => {
          const list: Proposal[] = [];
          snap.forEach((child) => {
            const proposal = parseProposal(child.key, child.val());
            if (proposal) list.push(proposal);
          });
          onProposals(list);
        },
      );
    },
    async answerProposal(roomId, uid, seq, result) {
      await signIn();
      await runTransaction(
        ref(db(), `proposals/${roomId}/${uid}`),
        (current: unknown) => {
          // Not cached here: offering the same nothing makes the database reply with what it has
          if (current === null) return null;
          if (typeof current !== 'object' || (current as { seq?: unknown }).seq !== seq) return undefined; // abort
          return { ...current, result };
        },
        { applyLocally: false },
      );
    },
    watchViewers(roomId, onCount) {
      return listen(
        () => `viewers/${roomId}`,
        (snap) => onCount(snap.size),
        () => onCount(null),
      );
    },
    sendProposal(roomId, { playerId, amountCents, seq }) {
      return writeFor(roomId, playerId, 'proposals', { playerId, amountCents, seq });
    },
    watchOwnProposal(roomId, onProposal) {
      return listen(
        (uid) => `proposals/${roomId}/${uid}`,
        (snap, uid) => onProposal(parseProposal(uid, snap.val())),
      );
    },
    announceViewer: (roomId) => announce((uid) => `viewers/${roomId}/${uid}`),

    claimPlayer(roomId, playerId, onState) {
      const path = `claims/${roomId}/${playerId}`;
      let held = false; // said once
      const claim = { settled: Promise.resolve(), hurry: ignore };
      let done: (() => void) | null = null; // set while `settled` is pending
      const pending = () => {
        if (!done) claim.settled = new Promise<void>((resolve) => (done = resolve));
      };
      // The database has answered, or cannot: whoever waits may go
      const answered = () => {
        done?.();
        done = null;
      };
      pending();
      claiming.set(path, claim);
      const stop = whenSignedIn((uid, retry, recovered) => {
        const node = ref(db(), path);
        let active = true;
        let connected = false;
        let holder: unknown; // undefined until the database has said
        let writing = false;
        let written = false; // on this line, with its removal arranged
        let line = 0; // counts the drops of the line: what was started before one is forgotten
        const offs: Array<() => void> = [];
        const keep = (off: () => void) => {
          if (active) offs.push(off);
          else off();
        };
        const detach = () => {
          active = false;
          for (const off of offs.splice(0)) off();
        };
        // The room is not there, or the database has no claims: try again later, saying nothing
        const refused = () => {
          if (!active) return;
          answered();
          detach();
          retry();
        };
        // The rules let a phone write only a free player or its own: they decide between two phones
        const take = () => {
          if (!active || !connected || writing || written || (holder !== null && holder !== uid)) return;
          pending();
          writing = true;
          const started = line;
          const current = () => active && started === line;
          onDisconnect(node)
            .remove()
            .then(() => (current() ? set(node, uid) : undefined))
            .then(() => {
              if (!current()) return;
              writing = false;
              written = holder === uid;
              answered();
              recovered();
              if (!held) {
                held = true;
                quietly(() => onState('held'));
              }
              take(); // emptied again in the meantime
            })
            .catch(() => {
              if (current()) refused();
            });
        };
        keep(
          onValue(ref(db(), '.info/connected'), (snap) => {
            if (!active) return;
            connected = snap.val() === true;
            if (!connected) {
              line++;
              writing = false;
              written = false;
              pending(); // the database frees the player: it has to be claimed again
            }
            quietly(take);
          }),
        );
        keep(
          onValue(
            node,
            (snap) => {
              if (!active) return;
              holder = snap.val();
              if (holder !== null && holder !== uid) {
                answered();
                detach(); // another phone's: this claim is over
                onDisconnect(node).cancel().catch(ignore);
                quietly(() => onState('taken'));
                return;
              }
              if (holder === null) written = false;
              quietly(take);
            },
            refused,
          ),
        );
        return () => {
          const mine = holder === uid;
          detach();
          if (mine) remove(node).catch(ignore);
          onDisconnect(node).cancel().catch(ignore);
        };
      }, answered, pending); // a failed sign-in is an answer too; every try is waited for
      claim.hurry = stop.hurry;
      return () => {
        if (claiming.get(path) === claim) claiming.delete(path);
        answered();
        stop();
      };
    },
    watchClaims(roomId, onTaken) {
      return listen(
        () => `claims/${roomId}`,
        (snap, uid) => {
          const taken: string[] = [];
          snap.forEach((child) => {
            if (child.val() !== uid && child.key !== null) taken.push(child.key);
          });
          onTaken(taken);
        },
        () => onTaken([]),
      );
    },

    watchHolders(roomId, onHolders) {
      return listen(
        () => `claims/${roomId}`,
        (snap) => {
          const holders: Record<string, string> = {};
          snap.forEach((child) => {
            const uid: unknown = child.val();
            if (typeof uid === 'string' && child.key !== null) holders[child.key] = uid;
          });
          onHolders(holders);
        },
        () => onHolders({}),
      );
    },
    async sendHand(roomId, uid, { handId, playerId, card }) {
      await signIn();
      await set(ref(db(), `hands/${roomId}/${uid}`), { handId, playerId, card });
    },
    async clearHand(roomId, uid) {
      await signIn();
      await remove(ref(db(), `hands/${roomId}/${uid}`));
    },
    watchOwnHand(roomId, onCard) {
      return listen(
        (uid) => `hands/${roomId}/${uid}`,
        (snap) => onCard(parsePrivateCard(snap.val())),
        () => onCard(null),
      );
    },
    sendMove(roomId, { playerId, step, kind, amountCents }) {
      return writeFor(roomId, playerId, 'moves', { playerId, step, kind, ...(amountCents === undefined ? {} : { amountCents }) });
    },
    watchMoves(roomId, onMoves) {
      return listen(
        () => `moves/${roomId}`,
        (snap) => {
          const list: ReceivedMove[] = [];
          snap.forEach((child) => {
            const move = parseMove(child.key, child.val());
            if (move) list.push(move);
          });
          onMoves(list);
        },
      );
    },
    announceHost: (roomId) => announce(() => `hosts/${roomId}`, true),
    watchHost(roomId, onHost) {
      return listen(
        () => `hosts/${roomId}`,
        (snap) => onHost(snap.exists()),
        () => onHost(null),
      );
    },
  };
}
