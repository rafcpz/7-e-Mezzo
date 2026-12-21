import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HostSync, HostStatus } from './hostSync';
import { parseSnapshot, ViewSnapshot } from './snapshot';
import { ChannelStatus, SyncChannel } from './channel';
import { createGameState, DEFAULT_RULES } from '../gameState';
import { GameState } from '../types';

const stateWithPot = (pot: number): GameState => {
  let n = 0;
  return { ...createGameState(['Anna', 'Bruno'], 0.2, DEFAULT_RULES, () => `p${++n}`), pot };
};

interface FakeChannel extends SyncChannel {
  published: string[];
  closed: string[];
  mode: 'ok' | 'reject' | 'throw' | 'hang';
  closeFails: boolean;
  connection(status: ChannelStatus): void;
  listeners: number;
}

const fakeChannel = (): FakeChannel => {
  const listeners = new Set<(s: ChannelStatus) => void>();
  const ch: FakeChannel = {
    listeners: 0,
    connection(status) {
      for (const l of [...listeners]) l(status);
    },
    watchConnection(onStatus) {
      listeners.add(onStatus);
      ch.listeners = listeners.size;
      return () => {
        listeners.delete(onStatus);
        ch.listeners = listeners.size;
      };
    },
    published: [],
    closed: [],
    mode: 'ok',
    closeFails: false,
    publish(_roomId, json) {
      ch.published.push(json);
      if (ch.mode === 'throw') throw new Error('sync boom');
      if (ch.mode === 'reject') return Promise.reject(new Error('refused'));
      if (ch.mode === 'hang') return new Promise<void>(() => {});
      return Promise.resolve();
    },
    closeRoom(roomId) {
      ch.closed.push(roomId);
      return ch.closeFails ? Promise.reject(new Error('refused')) : Promise.resolve();
    },
    watch: () => () => {},
    watchProposals: () => () => {},
    answerProposal: () => Promise.resolve(),
    watchViewers: () => () => {},
    sendProposal: () => Promise.resolve(),
    watchOwnProposal: () => () => {},
    announceViewer: () => () => {},
  };
  return ch;
};

const snap = (json: string): ViewSnapshot => {
  const r = parseSnapshot(json);
  if (!r.ok) throw new Error('unparsable snapshot');
  return r.snapshot;
};

describe('HostSync', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const make = (ch: FakeChannel, onStatus?: (s: HostStatus) => void) =>
    new HostSync({ channel: ch, roomId: 'room-1', now: () => 5000, throttleMs: 300, onStatus });

  it('the first update is published at once', () => {
    const ch = fakeChannel();
    make(ch).update(stateWithPot(1), 'p2');
    expect(ch.published).toHaveLength(1);
    expect(snap(ch.published[0]).pot).toBe(1);
  });

  it('updates inside the window are merged into one publish carrying the latest state', async () => {
    const ch = fakeChannel();
    const h = make(ch);
    h.update(stateWithPot(1), 'p2');
    h.update(stateWithPot(2), 'p2');
    h.update(stateWithPot(3), 'p2');
    expect(ch.published).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(ch.published).toHaveLength(2);
    expect(snap(ch.published[1]).pot).toBe(3);
    await vi.advanceTimersByTimeAsync(1000);
    expect(ch.published).toHaveLength(2);
  });

  it('seq grows with every publish', async () => {
    const ch = fakeChannel();
    const h = make(ch);
    h.update(stateWithPot(1), 'p2');
    h.update(stateWithPot(2), 'p2');
    await vi.advanceTimersByTimeAsync(300);
    await vi.advanceTimersByTimeAsync(1000);
    h.update(stateWithPot(3), 'p2');
    const seqs = ch.published.map((j) => snap(j).seq);
    expect(seqs).toEqual([5000, 5001, 5002]);
  });

  it('a refused publish reports error and the next update retries', async () => {
    const ch = fakeChannel();
    const seen: HostStatus[] = [];
    const h = make(ch, (s) => seen.push(s));
    ch.mode = 'reject';
    h.update(stateWithPot(1), 'p2');
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual(['starting', 'error']);
    ch.mode = 'ok';
    await vi.advanceTimersByTimeAsync(1000);
    h.update(stateWithPot(2), 'p2');
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual(['starting', 'error', 'live']);
    expect(ch.published).toHaveLength(2);
  });

  it('a publish that throws synchronously never reaches the caller', async () => {
    const ch = fakeChannel();
    const seen: HostStatus[] = [];
    const h = make(ch, (s) => seen.push(s));
    ch.mode = 'throw';
    expect(() => h.update(stateWithPot(1), 'p2')).not.toThrow();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual(['starting', 'error']);
  });

  it('update after stop publishes nothing', async () => {
    const ch = fakeChannel();
    const h = make(ch);
    h.update(stateWithPot(1), 'p2');
    h.update(stateWithPot(2), 'p2'); // queued
    h.stop();
    h.update(stateWithPot(3), 'p2');
    await vi.advanceTimersByTimeAsync(2000);
    expect(ch.published).toHaveLength(1);
    expect(ch.closed).toEqual([]);
  });

  it('close removes the room and later updates publish nothing', async () => {
    const ch = fakeChannel();
    const h = make(ch);
    h.update(stateWithPot(1), 'p2');
    await h.close();
    expect(ch.closed).toEqual(['room-1']);
    h.update(stateWithPot(2), 'p2');
    await vi.advanceTimersByTimeAsync(2000);
    expect(ch.published).toHaveLength(1);
  });

  it('close never throws even if the channel refuses', async () => {
    const ch = fakeChannel();
    ch.closeFails = true;
    await expect(make(ch).close()).resolves.toBeUndefined();
  });

  it('the game does not wait: update returns before the publish settles', async () => {
    const ch = fakeChannel();
    ch.mode = 'hang';
    const h = make(ch);
    h.update(stateWithPot(1), 'p2');
    h.update(stateWithPot(2), 'p2');
    await vi.advanceTimersByTimeAsync(300);
    expect(ch.published).toHaveLength(2);
    expect(snap(ch.published[1]).pot).toBe(2);
  });

  it('a stale failure does not overwrite a newer success in the status', async () => {
    const ch = fakeChannel();
    const seen: HostStatus[] = [];
    const rejects: Array<(e: Error) => void> = [];
    ch.publish = (_r, json) => {
      ch.published.push(json);
      return ch.published.length === 1
        ? new Promise<void>((_ok, no) => rejects.push(no))
        : Promise.resolve();
    };
    const h = make(ch, (s) => seen.push(s));
    h.update(stateWithPot(1), 'p2');
    h.update(stateWithPot(2), 'p2');
    await vi.advanceTimersByTimeAsync(300);
    rejects[0](new Error('late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual(['starting', 'live']);
  });

  it('reports offline when the connection drops and live again when it returns', async () => {
    const ch = fakeChannel();
    const seen: HostStatus[] = [];
    make(ch, (s) => seen.push(s)).update(stateWithPot(1), 'p2');
    await vi.advanceTimersByTimeAsync(0);
    ch.connection('offline');
    ch.connection('live');
    expect(seen).toEqual(['starting', 'live', 'offline', 'live']);
  });

  it('a move made offline stays offline until the connection returns', async () => {
    const ch = fakeChannel();
    const seen: HostStatus[] = [];
    const h = make(ch, (s) => seen.push(s));
    h.update(stateWithPot(1), 'p2');
    await vi.advanceTimersByTimeAsync(300);
    ch.connection('offline');
    ch.mode = 'hang';
    h.update(stateWithPot(2), 'p2');
    await vi.advanceTimersByTimeAsync(300);
    expect(seen[seen.length - 1]).toBe('offline');
  });

  it('a disconnected report before the first connection is not an outage', () => {
    const ch = fakeChannel();
    ch.mode = 'hang';
    const seen: HostStatus[] = [];
    make(ch, (s) => seen.push(s)).update(stateWithPot(1), 'p2');
    ch.connection('offline');
    expect(seen).toEqual(['starting']);
  });

  it('stop stops listening to the connection', () => {
    const ch = fakeChannel();
    const h = make(ch);
    expect(ch.listeners).toBe(1);
    h.stop();
    expect(ch.listeners).toBe(0);
  });
});
