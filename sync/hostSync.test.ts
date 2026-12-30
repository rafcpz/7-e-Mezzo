import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HostSync, HostStatus } from './hostSync';
import { parseSnapshot, ViewSnapshot } from './snapshot';
import { ChannelStatus, SyncChannel } from './channel';
import { createGameState, DEFAULT_RULES } from '../gameState';
import { createGameStore } from '../gameStore';
import { newCards } from '../carte/hand';
import { CardDesk } from './cardDesk';
import { Proposal, ProposalResult, SEQ_SPAN } from './proposal';
import type { AcceptedBet } from './proposalDesk';
import { GameState } from '../types';

const stateWithPot = (pot: number): GameState => {
  let n = 0;
  return { ...createGameState(['Anna', 'Bruno'], 0.2, DEFAULT_RULES, () => `p${++n}`), pot };
};

// Bets up to the whole pot from the first giro: the limit has its own tests
const ANY_BET = { ...DEFAULT_RULES, allowAllInFirstGiro: true };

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
    claimPlayer: () => () => {},
    watchClaims: () => () => {},
    watchHolders: () => () => {},
    sendHand: async () => {},
    clearHand: async () => {},
    watchOwnHand: () => () => {},
    sendMove: async () => {},
    watchMoves: () => () => {},
    announceHost: () => () => {},
    watchHost: () => () => {},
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

  it("publishes the dealer's change of a bet, also one that waits for the throttle window", async () => {
    const ch = fakeChannel();
    const host = make(ch);
    const change = { playerId: 'p2', proposedCents: 40, amountCents: 30 };
    const state = { ...stateWithPot(1), roundActive: true };
    host.update(state, 'p2');
    host.update(state, 'p2', change);
    await vi.advanceTimersByTimeAsync(300);
    expect(ch.published.map(json => snap(json).betChange)).toEqual([undefined, change]);
  });

  it('publishes the pieces in the plate', () => {
    const ch = fakeChannel();
    make(ch).update(stateWithPot(2), 'p2', null, null, null, [100, 50, 50]);
    expect(snap(ch.published[0]).coins).toEqual([100, 50, 50]);
  });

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

// A channel that also carries proposals and presence; `events` records what was listened to and when
const tableChannel = () => {
  const ch = fakeChannel();
  const events: string[] = [];
  const answers: Array<[string, number, ProposalResult]> = [];
  let onProposals: ((list: Proposal[]) => void) | null = null;
  let onCount: ((count: number | null) => void) | null = null;
  ch.watchProposals = (_room, listener) => {
    events.push('watch proposals');
    onProposals = listener;
    return () => void events.push('stop proposals');
  };
  ch.watchViewers = (_room, listener) => {
    events.push('watch viewers');
    onCount = listener;
    return () => void events.push('stop viewers');
  };
  ch.answerProposal = (_room, uid, seq, result) => {
    answers.push([uid, seq, result]);
    return Promise.resolve();
  };
  const closeRoom = ch.closeRoom;
  ch.closeRoom = (roomId) => {
    events.push('close room');
    return closeRoom(roomId);
  };
  return Object.assign(ch, {
    events,
    answers,
    propose: (list: Proposal[]) => onProposals!(list),
    count: (n: number | null) => onCount!(n),
  });
};

describe('HostSync, proposals and connected phones', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  // A real game at its first hand (p1 deals, p2 is up), shared by a HostSync whose first seq is 5000
  const shared = (names = ['Carla', 'Anna'], ch = tableChannel()) => {
    let n = 0;
    const initial = createGameState(names, 0.2, ANY_BET, () => `p${++n}`);
    const store = createGameStore(
      { version: 1, state: initial, history: [] },
      { save: () => {}, newId: () => `l${++n}`, now: () => 1 },
    );
    const table = { challengerId: store.getState().collectAntes() };
    const accepted: AcceptedBet[] = [];
    const counts: Array<number | null> = [];
    const host = new HostSync({
      channel: ch,
      roomId: 'room-1',
      now: () => 5000,
      throttleMs: 300,
      current: () => ({ state: store.getState().state, challengerId: table.challengerId }),
      onAccepted: (bet) => accepted.push(bet),
      onViewers: (count) => counts.push(count),
    });
    const update = () => host.update(store.getState().state, table.challengerId);
    let clock = 0;
    let phone = 0;
    /** Delivers a new phone's 0,40 bet made on snapshot `on`, and returns what that phone is told. */
    const propose = (on: number): ProposalResult | undefined => {
      const uid = `phone${++phone}`;
      ch.propose([{ uid, playerId: table.challengerId, amountCents: 40, seq: on * SEQ_SPAN, at: ++clock }]);
      return ch.answers.filter((a) => a[0] === uid)[0]?.[2];
    };
    return { ch, store, table, host, update, accepted, counts, propose };
  };

  // Publishes and lets the publication settle and the throttle window close
  const settle = () => vi.advanceTimersByTimeAsync(1000);

  it('listens only after the first successful publication, and only once', async () => {
    const ch = tableChannel();
    ch.mode = 'reject';
    const t = shared(undefined, ch);
    t.update();
    await settle();
    expect(ch.events).toEqual([]);
    ch.mode = 'ok';
    t.update();
    await settle();
    t.update();
    await settle();
    expect(ch.events).toEqual(['watch proposals', 'watch viewers']);
  });

  it('a publication that succeeds after stop starts no listener', async () => {
    const t = shared();
    t.update();
    t.host.stop();
    await settle();
    expect(t.ch.events).toEqual([]);
  });

  it('stop stops listening, once', async () => {
    const t = shared();
    t.update();
    await settle();
    t.host.stop();
    t.host.stop();
    expect(t.ch.events).toEqual(['watch proposals', 'watch viewers', 'stop proposals', 'stop viewers']);
    t.ch.count(3);
    expect(t.propose(5000)).toBeUndefined(); // a late delivery is ignored
    expect(t.counts).toEqual([]);
    expect(t.accepted).toEqual([]);
  });

  it('close stops listening before it closes the room', async () => {
    const t = shared();
    t.update();
    await settle();
    await t.host.close();
    expect(t.ch.events.slice(2)).toEqual(['stop proposals', 'stop viewers', 'close room']);
  });

  it('accepts a proposal made on the published snapshot and answers it', async () => {
    const t = shared();
    t.update();
    await settle();
    expect(t.propose(5000)).toBe('accepted');
    expect(t.accepted).toMatchObject([{ playerId: 'p2', name: 'Anna', amountCents: 40 }]);
  });

  it('a republication of the same turn keeps the earlier snapshots good', async () => {
    const t = shared();
    t.update();
    await settle();
    t.update();
    await settle();
    expect(t.propose(5000)).toBe('accepted');
    expect(t.propose(5001)).toBe('accepted');
    expect(t.propose(5002)).toBeUndefined(); // not published: not this page's to answer
  });

  it('after a hand only the new snapshot is good, also while its publication is still queued', async () => {
    const t = shared();
    t.update(); // 5000, and the throttle window opens
    await vi.advanceTimersByTimeAsync(0);
    t.store.getState().playHand('p2', 0.2, 'dealer'); // Anna is up again
    t.update(); // queued: it will be 5001
    expect(t.ch.published).toHaveLength(1);
    expect(t.propose(5000)).toBe('rejected');
    expect(t.propose(5001)).toBeUndefined(); // nobody can have seen it from this page yet
    await settle();
    expect(t.propose(5000)).toBe('rejected');
    expect(t.propose(5001)).toBe('accepted');
  });

  it('a move undone before its publication still makes the earlier snapshot old', async () => {
    const t = shared();
    t.update(); // 5000
    await vi.advanceTimersByTimeAsync(0);
    t.store.getState().playHand('p2', 0.2, 'dealer');
    t.update();
    t.store.getState().undo();
    t.update(); // the same turn key as 5000, but only 5001 will be accepted
    await settle();
    expect(t.propose(5000)).toBe('rejected');
    expect(t.propose(5001)).toBe('accepted');
  });

  it('a change of challenger and back makes the earlier snapshot old', async () => {
    const t = shared(['Carla', 'Anna', 'Bruno']);
    t.update();
    await settle();
    t.table.challengerId = 'p3';
    t.update();
    await settle();
    t.table.challengerId = 'p2';
    t.update();
    await settle();
    expect(t.propose(5000)).toBe('rejected');
    expect(t.propose(5002)).toBe('accepted');
  });

  it('sees a move that it has not been told about yet', async () => {
    const t = shared();
    t.update();
    await settle();
    t.store.getState().playHand('p2', 0.2, 'dealer'); // no update() yet
    expect(t.propose(5000)).toBe('rejected');
  });

  it('a queued snapshot published after a newer move does not count for that move', async () => {
    const t = shared();
    t.update(); // 5000
    await vi.advanceTimersByTimeAsync(0);
    t.store.getState().playHand('p2', 0.2, 'dealer');
    t.update(); // queued
    t.store.getState().playHand('p2', 0.2, 'dealer'); // not yet passed to update()
    expect(t.propose(5000)).toBe('rejected'); // the desk looks at the newest turn
    await vi.advanceTimersByTimeAsync(300); // the queued, older turn goes out as 5001
    expect(t.propose(5001)).toBe('rejected');
    t.update();
    await settle();
    expect(t.propose(5001)).toBe('rejected');
    expect(t.propose(5002)).toBe('accepted');
  });

  it("refuses a proposal made on the previous host's snapshot (the dealer's page was reloaded)", async () => {
    const t = shared();
    t.update();
    await settle();
    expect(t.propose(4999)).toBe('rejected');
  });

  it('passes the number of connected phones on, also when it is unknown', async () => {
    const t = shared();
    t.update();
    await settle();
    t.ch.count(0);
    t.ch.count(2);
    t.ch.count(null);
    expect(t.counts).toEqual([0, 2, null]);
  });

  it('without a table it counts the phones and leaves the proposals alone', async () => {
    const ch = tableChannel();
    const h = new HostSync({ channel: ch, roomId: 'room-1', onViewers: () => {} });
    h.update(stateWithPot(1), 'p2');
    await settle();
    expect(ch.events).toEqual(['watch viewers']);
  });

  it('a channel that cannot watch proposals does not break publishing', async () => {
    const ch = tableChannel();
    ch.watchProposals = () => {
      throw new Error('sync boom');
    };
    const t = shared(undefined, ch);
    t.update();
    await settle();
    t.store.getState().closeBank();
    t.update();
    await settle();
    expect(ch.published).toHaveLength(2);
    ch.count(1);
    expect(t.counts).toEqual([1]);
    expect(() => t.host.stop()).not.toThrow();
    expect(ch.events).toEqual(['watch viewers', 'stop viewers']);
  });

  it('no error of the channel, of the viewers listener or of a table that cannot be read comes out', async () => {
    const ch = tableChannel();
    const boom = vi.fn(() => {
      throw new Error('boom');
    });
    ch.watchViewers = (_room, listener) => {
      listener(1); // at once, as a channel may do
      return boom;
    };
    const h = new HostSync({
      channel: ch,
      roomId: 'room-1',
      now: () => 5000,
      current: boom,
      onAccepted: () => {},
      onViewers: boom,
    });
    h.update(stateWithPot(1), 'p2');
    await settle();
    expect(boom).toHaveBeenCalledOnce(); // the viewers listener
    const p: Proposal = { uid: 'a', playerId: 'p2', amountCents: 20, seq: 5000 * SEQ_SPAN, at: 1 };
    expect(() => ch.propose([p])).not.toThrow();
    expect(boom).toHaveBeenCalledTimes(2); // the table
    expect(() => h.stop()).not.toThrow();
    expect(boom).toHaveBeenCalledTimes(3); // the channel's stop
  });

  it('no error of the callback that takes an accepted bet comes out', async () => {
    const ch = tableChannel();
    const t = shared(undefined, ch);
    t.host.stop();
    const onAccepted = vi.fn(() => {
      throw new Error('boom');
    });
    const h = new HostSync({
      channel: ch,
      roomId: 'room-1',
      now: () => 5000,
      current: () => ({ state: t.store.getState().state, challengerId: t.table.challengerId }),
      onAccepted,
    });
    h.update(t.store.getState().state, t.table.challengerId);
    await settle();
    const p: Proposal = { uid: 'a', playerId: 'p2', amountCents: 40, seq: 5000 * SEQ_SPAN, at: 1 };
    expect(() => ch.propose([p])).not.toThrow();
    expect(onAccepted).toHaveBeenCalledOnce();
    expect(() => h.stop()).not.toThrow();
  });

  it('an answer cut off by a dropped line is sent again after a while, 3 times at most', async () => {
    const ch = tableChannel();
    const sent: Array<[string, number, ProposalResult]> = [];
    ch.answerProposal = (_room, uid, seq, result) => {
      sent.push([uid, seq, result]);
      return Promise.reject(new Error('disconnect'));
    };
    const t = shared(undefined, ch);
    t.update();
    await settle();
    const p: Proposal = { uid: 'a', playerId: 'p2', amountCents: 40, seq: 5000 * SEQ_SPAN, at: 1 };
    for (let i = 0; i < 5; i++) {
      ch.propose([p]);
      await settle(); // an unhandled rejection would fail the run
    }
    expect(sent).toEqual(Array(3).fill(['a', p.seq, 'accepted']));
    expect(t.accepted).toHaveLength(1);
  });

  it('stop gives up on the answers still to be sent again', async () => {
    const ch = tableChannel();
    let sent = 0;
    ch.answerProposal = () => {
      sent++;
      return Promise.reject(new Error('disconnect'));
    };
    const t = shared(undefined, ch);
    t.update();
    await settle();
    t.propose(5000);
    await vi.advanceTimersByTimeAsync(0);
    t.host.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('an answer the channel refuses, or fails to send, is ignored', async () => {
    for (const answerProposal of [
      () => Promise.reject(new Error('refused')),
      () => {
        throw new Error('sync boom');
      },
    ]) {
      const ch = tableChannel();
      ch.answerProposal = answerProposal;
      const t = shared(undefined, ch);
      t.update();
      await settle();
      expect(() => t.propose(5000)).not.toThrow();
      expect(t.accepted).toHaveLength(1);
      await settle(); // an unhandled rejection would fail the run
    }
  });
});

describe("HostSync with the app's cards", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const start = (withCards = true) => {
    const ch = fakeChannel();
    const seen = { holders: vi.fn(() => () => {}), host: vi.fn(() => () => {}), proposals: vi.fn(() => () => {}) };
    let holders: (h: Record<string, string>) => void = () => {};
    ch.watchHolders = (_room, cb) => { holders = cb; seen.holders(); return () => {}; };
    ch.announceHost = seen.host;
    ch.watchProposals = seen.proposals;
    let n = 0;
    const initial = { version: 1 as const, state: createGameState(['Anna', 'Bruno'], 0.2, DEFAULT_RULES, () => `p${++n}`), history: [], cards: newCards(() => 0) };
    const store = createGameStore(initial, { save: () => {} });
    store.getState().collectAntes();
    const onMissing = vi.fn();
    const host = new HostSync({
      channel: ch, roomId: 'room-1', now: () => 5000, throttleMs: 300,
      current: () => ({ state: store.getState().state, challengerId: 'p2' }), onAccepted: () => {},
      ...(withCards ? { cards: { CardDesk, store, challengerId: () => 'p2', ownPlayerId: () => null, onMissing, onRefused: () => {} } } : {}),
    });
    const update = () => host.update(store.getState().state, 'p2', null, withCards ? store.getState().cards : null);
    return { ch, host, store, seen, onMissing, update, holders: (h: Record<string, string>) => holders(h) };
  };

  it('publishes the table, and who has no phone as soon as it changes', async () => {
    const t = start();
    t.update();
    expect(snap(t.ch.published[0])).toMatchObject({ v: 3, table: { phase: 'deal', challengerId: 'p2', missing: ['p1', 'p2'], left: 40 } });
    await vi.advanceTimersByTimeAsync(300);
    expect(t.onMissing).toHaveBeenLastCalledWith(['p1', 'p2']);
    t.holders({ p1: 'u1', p2: 'u2' });
    expect(t.onMissing).toHaveBeenLastCalledWith([]);
    await vi.advanceTimersByTimeAsync(300);
    expect(snap(t.ch.published[t.ch.published.length - 1]).table!.missing).toEqual([]);
    expect(t.host.play('p1', 'deal')).toBe(true);
    expect(t.store.getState().cards!.hand).not.toBeNull();
    t.host.stop();
    expect(t.host.play('p1', 'deal')).toBe(false);
  });

  it('listens to the moves and not to the proposals, only once the room is there', async () => {
    const t = start();
    expect(t.seen.holders).not.toHaveBeenCalled();
    expect(t.host.play('p1', 'deal')).toBe(false);
    t.update();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.seen.holders).toHaveBeenCalledTimes(1);
    expect(t.seen.host).toHaveBeenCalledTimes(1);
    expect(t.seen.proposals).not.toHaveBeenCalled();
  });

  it('with a real deck none of it starts', async () => {
    const t = start(false);
    t.update();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.seen.holders).not.toHaveBeenCalled();
    expect(t.seen.host).not.toHaveBeenCalled();
    expect(t.seen.proposals).toHaveBeenCalledTimes(1);
    expect(snap(t.ch.published[0]).v).toBe(1);
  });
});
