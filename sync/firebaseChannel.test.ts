import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFirebaseChannel } from './firebaseChannel';

// Only what the SDK cannot show on demand: the pace of the retries. Everything else of this channel
// is tested against the emulators (firebase/channel.emulator.ts).
const { signInAnonymously, onValue, set } = vi.hoisted(() => ({
  signInAnonymously: vi.fn(),
  onValue: vi.fn(),
  set: vi.fn(),
}));
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({ getAuth: () => ({}), signInAnonymously }));
vi.mock('firebase/database', () => ({
  getDatabase: () => ({}),
  ref: (_db: unknown, path: string) => path,
  onValue,
  set,
  serverTimestamp: () => 0,
  onDisconnect: () => ({ remove: async () => {}, cancel: async () => {} }),
}));

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('firebase channel retries', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('waits longer after each failed sign-in: 3 s, doubling, 60 s at most', async () => {
    const at: number[] = [];
    signInAnonymously.mockImplementation(() => {
      at.push(Date.now());
      return Promise.reject(new Error('refused'));
    });
    const stop = createFirebaseChannel({}).watchViewers('room', () => {});
    await pass(3000 + 6000 + 12_000 + 24_000 + 48_000 + 60_000 + 60_000);
    expect(at.slice(1).map((time, i) => time - at[i])).toEqual([3000, 6000, 12_000, 24_000, 48_000, 60_000, 60_000]);
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts again from 3 s once a refused listener has had data', async () => {
    signInAnonymously.mockResolvedValue({ user: { uid: 'u1' } });
    let data: (snap: { size: number }) => void = () => {};
    let refuse: () => void = () => {};
    onValue.mockImplementation((_ref, next, cancel) => {
      data = next;
      refuse = cancel;
      return () => {};
    });
    const stop = createFirebaseChannel({}).watchViewers('room', () => {});
    await pass(0);
    refuse();
    await pass(3000);
    refuse();
    await pass(6000);
    expect(onValue).toHaveBeenCalledTimes(3);
    data({ size: 1 });
    refuse();
    await pass(3000);
    expect(onValue).toHaveBeenCalledTimes(4);
    stop();
  });

  it('a proposal makes a claim left waiting by a failed sign-in, and goes after it', async () => {
    signInAnonymously.mockRejectedValueOnce(new Error('offline'));
    signInAnonymously.mockResolvedValue({ user: { uid: 'u1' } });
    // A database that answers a little later, and shows a write at once to who listens there
    const listeners = new Map<string, (snap: { val(): unknown }) => void>();
    onValue.mockImplementation((path: string, next: (snap: { val(): unknown }) => void) => {
      listeners.set(path, next);
      setTimeout(() => next({ val: () => (path === '.info/connected' ? true : null) }), 100);
      return () => {};
    });
    const written: string[] = [];
    set.mockImplementation(async (path: string, value: unknown) => {
      written.push(path);
      listeners.get(path)?.({ val: () => value });
    });
    const channel = createFirebaseChannel({});
    const states: string[] = [];
    const stop = channel.claimPlayer('room', 'p', (s) => states.push(s));
    await pass(0); // the sign-in fails: the next try is 3 s away
    const sent = channel.sendProposal('room', { playerId: 'p', amountCents: 20, seq: 1 });
    await pass(200);
    await sent;
    expect(written).toEqual(['claims/room/p', 'proposals/room/u1']);
    expect(states).toEqual(['held']);
    stop();
  });

  it('runs the waiting retries at once when another call signs in, and waits 3 s again after that', async () => {
    signInAnonymously.mockRejectedValue(new Error('offline'));
    let refuse: () => void = () => {};
    onValue.mockImplementation((_ref, _next, cancel) => {
      refuse = cancel;
      return () => {};
    });
    const channel = createFirebaseChannel({});
    const stop = channel.watchViewers('room', () => {});
    const stopped = channel.watchViewers('room', () => {});
    await pass(3000 + 6000 + 12_000); // the next try is 24 s away
    stopped();
    expect(onValue).not.toHaveBeenCalled();

    signInAnonymously.mockResolvedValue({ user: { uid: 'u1' } });
    await channel.sendProposal('room', { playerId: 'p', amountCents: 20, seq: 1 });
    await pass(0);
    expect(onValue).toHaveBeenCalledTimes(1); // not the stopped one
    expect(vi.getTimerCount()).toBe(0); // nothing left to attach it a second time

    refuse();
    await pass(3000);
    expect(onValue).toHaveBeenCalledTimes(2);
    stop();
  });
});
