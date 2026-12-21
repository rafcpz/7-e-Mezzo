import { describe, it, expect, vi, afterEach } from 'vitest';
import type { ChannelStatus, SyncChannel } from './channel';
import type { Proposal, ProposalDraft } from './proposal';

const STATUSES: ChannelStatus[] = ['connecting', 'live', 'offline'];

export interface ContractChannels {
  host: SyncChannel;
  other: SyncChannel;
  viewer: SyncChannel;
}

/** Waits for a real service to catch up. Generous: a host listener may have to re-attach after 3 s. */
export const until = <T>(check: () => T) => vi.waitFor(check, { timeout: 8000, interval: 20 });

/**
 * Contract tests every SyncChannel must pass. `host`, `other` and `viewer` are three different devices.
 * Nothing here assumes that a change is seen at once, so the same tests run against the Firebase emulator.
 */
export function runChannelContract(name: string, make: () => ContractChannels | Promise<ContractChannels>): void {
  describe(`channel contract: ${name}`, () => {
    const room = (): string => crypto.randomUUID();
    const draft = (extra: Partial<ProposalDraft> = {}): ProposalDraft => ({ playerId: 'p1', amountCents: 50, seq: 1000, ...extra });

    const stops: Array<() => void> = [];
    afterEach(() => {
      for (const stop of stops.splice(0)) stop();
    });
    const tracked = (stop: () => void) => {
      stops.push(stop);
      return stop;
    };

    function spy<T>() {
      const fn = vi.fn<(value: T) => void>();
      return { fn, last: (): T | undefined => fn.mock.calls[fn.mock.calls.length - 1]?.[0] };
    }

    function listen(channel: SyncChannel, roomId: string) {
      const json = spy<string | null>();
      const onStatus = vi.fn<(status: ChannelStatus) => void>();
      const stop = tracked(channel.watch(roomId, { onJson: json.fn, onStatus }));
      return { onJson: json.fn, onStatus, stop, last: json.last };
    }

    function proposalsOf(channel: SyncChannel, roomId: string) {
      const list = spy<Proposal[]>();
      return { ...list, stop: tracked(channel.watchProposals(roomId, list.fn)) };
    }

    function viewersOf(channel: SyncChannel, roomId: string) {
      const count = spy<number | null>();
      return { ...count, stop: tracked(channel.watchViewers(roomId, count.fn)) };
    }

    function ownOf(channel: SyncChannel, roomId: string) {
      const own = spy<Proposal | null>();
      return { ...own, stop: tracked(channel.watchOwnProposal(roomId, own.fn)) };
    }

    const announce = (channel: SyncChannel, roomId: string) => tracked(channel.announceViewer(roomId));

    /** What the room holds now, read by listeners that start from scratch. */
    async function proposalsNow(channel: SyncChannel, roomId: string): Promise<Proposal[]> {
      const p = proposalsOf(channel, roomId);
      const list = await until(() => {
        expect(p.fn).toHaveBeenCalled();
        return p.last()!;
      });
      p.stop();
      return list;
    }

    async function countNow(channel: SyncChannel, roomId: string): Promise<number | null> {
      const c = viewersOf(channel, roomId);
      const count = await until(() => {
        expect(c.fn).toHaveBeenCalled();
        return c.last()!;
      });
      c.stop();
      return count;
    }

    /** A published room with one proposal from `viewer`, and the uid it was filed under. */
    async function proposed(extra: Partial<ProposalDraft> = {}) {
      const channels = await make();
      const id = room();
      await channels.host.publish(id, '{"v":1}');
      await channels.viewer.sendProposal(id, draft(extra));
      const p = proposalsOf(channels.host, id);
      await until(() => expect(p.last()).toHaveLength(1));
      const { uid } = p.last()![0];
      p.stop();
      return { ...channels, id, uid };
    }

    it('the host is told about the connection at once', async () => {
      const { host } = await make();
      const onStatus = vi.fn<(status: ChannelStatus) => void>();
      tracked(host.watchConnection(onStatus));
      await until(() => expect(onStatus).toHaveBeenCalled());
      for (const [status] of onStatus.mock.calls) expect(STATUSES).toContain(status);
    });

    it('a viewer sees the latest published json', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await host.publish(id, '{"v":2}');
      const w = listen(viewer, id);
      await until(() => expect(w.last()).toBe('{"v":2}'));
    });

    it('watching a room that does not exist gives null', async () => {
      const { viewer } = await make();
      const w = listen(viewer, room());
      await until(() => expect(w.onJson).toHaveBeenCalled());
      expect(w.last()).toBeNull();
    });

    it('the viewer is told about every later publish', async () => {
      const { host, viewer } = await make();
      const id = room();
      const w = listen(viewer, id);
      await host.publish(id, '{"v":1}');
      await until(() => expect(w.last()).toBe('{"v":1}'));
      await host.publish(id, '{"v":2}');
      await until(() => expect(w.last()).toBe('{"v":2}'));
    });

    it('closing the room tells viewers null and the room is gone', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const w = listen(viewer, id);
      await until(() => expect(w.last()).toBe('{"v":1}'));
      await host.closeRoom(id);
      await until(() => expect(w.last()).toBeNull());
      w.stop();
      const again = listen(viewer, id);
      await until(() => expect(again.onJson).toHaveBeenCalled());
      expect(again.last()).toBeNull();
    });

    it('another device cannot publish to a room it does not own', async () => {
      const { host, other, viewer } = await make();
      const id = room();
      await host.publish(id, '{"owner":"host"}');
      await expect(other.publish(id, '{"owner":"other"}')).rejects.toBeDefined();
      const w = listen(viewer, id);
      await until(() => expect(w.last()).toBe('{"owner":"host"}'));
    });

    it('another device cannot close a room it does not own', async () => {
      const { host, other, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await viewer.sendProposal(id, draft());
      await other.closeRoom(id);
      const w = listen(viewer, id);
      await until(() => expect(w.last()).toBe('{"v":1}'));
      expect(await proposalsNow(host, id)).toHaveLength(1);
    });

    it('unsubscribing stops the updates', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const w = listen(viewer, id);
      await until(() => expect(w.last()).toBe('{"v":1}'));
      w.stop();
      const calls = w.onJson.mock.calls.length;
      const witness = listen(viewer, id);
      await host.publish(id, '{"v":2}');
      await until(() => expect(witness.last()).toBe('{"v":2}'));
      await host.closeRoom(id);
      await until(() => expect(witness.last()).toBeNull());
      expect(w.onJson.mock.calls.length).toBe(calls);
    });

    it('a room can be created again after it was closed', async () => {
      const { host, other, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await host.closeRoom(id);
      await other.publish(id, '{"v":2}');
      const w = listen(viewer, id);
      await until(() => expect(w.last()).toBe('{"v":2}'));
    });

    it('status is reported', async () => {
      const { viewer } = await make();
      const w = listen(viewer, room());
      await until(() => expect(w.onStatus).toHaveBeenCalled());
      for (const [status] of w.onStatus.mock.calls) expect(STATUSES).toContain(status);
    });

    it("the host sees a viewer's proposal", async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const p = proposalsOf(host, id);
      await until(() => expect(p.last()).toEqual([]));
      await viewer.sendProposal(id, draft());
      await until(() => expect(p.last()).toHaveLength(1));
      const [got] = p.last()!;
      expect(got).toMatchObject({ playerId: 'p1', amountCents: 50, seq: 1000 });
      expect(got.uid).toEqual(expect.any(String));
      expect(got.at).toEqual(expect.any(Number));
      expect(got.result).toBeUndefined();
    });

    it('the host sees one proposal per phone', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await viewer.sendProposal(id, draft());
      await other.sendProposal(id, draft({ playerId: 'p2', amountCents: 20 }));
      await viewer.sendProposal(id, draft({ amountCents: 80, seq: 2000 }));
      const list = await proposalsNow(host, id);
      expect(list.map((p) => [p.playerId, p.amountCents]).sort()).toEqual([['p1', 80], ['p2', 20]]);
    });

    it('a proposal carries only what the draft declares', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      // A wider object than the draft (a previous proposal spread into the next one)
      const wide = { ...draft(), uid: 'someone-else', at: 1, result: 'accepted' } as ProposalDraft;
      await viewer.sendProposal(id, wide);
      const [got] = await proposalsNow(host, id);
      expect(got.uid).not.toBe('someone-else');
      expect(got.at).not.toBe(1);
      expect(got.result).toBeUndefined();
    });

    it('a viewer sees its own proposal, and only its own', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const mine = ownOf(viewer, id);
      const theirs = ownOf(other, id);
      await until(() => expect(mine.last()).toBeNull());
      await until(() => expect(theirs.last()).toBeNull());
      await viewer.sendProposal(id, draft());
      await until(() => expect(mine.last()).toMatchObject({ playerId: 'p1', amountCents: 50, seq: 1000 }));
      expect(theirs.last()).toBeNull();
    });

    it('an answer reaches the proposer', async () => {
      const { host, viewer, id, uid } = await proposed();
      const own = ownOf(viewer, id);
      await until(() => expect(own.last()).toMatchObject({ seq: 1000 }));
      // The host is not listening here: the answer must not depend on a cached copy
      await host.answerProposal(id, uid, 1000, 'accepted');
      await until(() => expect(own.last()).toMatchObject({ uid, seq: 1000, amountCents: 50, result: 'accepted' }));
    });

    it('an answer given while listening reaches both sides', async () => {
      const { host, viewer, id, uid } = await proposed();
      const own = ownOf(viewer, id);
      const list = proposalsOf(host, id);
      await until(() => expect(list.last()).toHaveLength(1));
      await host.answerProposal(id, uid, 1000, 'rejected');
      await until(() => expect(own.last()).toMatchObject({ result: 'rejected' }));
      await until(() => expect(list.last()![0]).toMatchObject({ result: 'rejected' }));
    });

    it('an answer to an older seq is ignored', async () => {
      const { host, viewer, id, uid } = await proposed();
      await viewer.sendProposal(id, draft({ amountCents: 80, seq: 2000 }));
      await host.answerProposal(id, uid, 1000, 'accepted');
      const [got] = await proposalsNow(host, id);
      expect(got).toMatchObject({ seq: 2000, amountCents: 80 });
      expect(got.result).toBeUndefined();
    });

    it('answering a proposal that is not there writes nothing', async () => {
      const { host, id } = await proposed();
      await host.answerProposal(id, 'nobody', 1000, 'accepted');
      expect(await proposalsNow(host, id)).toHaveLength(1);
    });

    it('a new proposal drops the old result', async () => {
      const { host, viewer, id, uid } = await proposed();
      await host.answerProposal(id, uid, 1000, 'accepted');
      const own = ownOf(viewer, id);
      await until(() => expect(own.last()).toMatchObject({ result: 'accepted' }));
      await viewer.sendProposal(id, draft({ seq: 2000 }));
      await until(() => expect(own.last()).toMatchObject({ seq: 2000 }));
      expect(own.last()!.result).toBeUndefined();
      const [got] = await proposalsNow(host, id);
      expect(got.result).toBeUndefined();
    });

    it('proposing in a room that does not exist rejects', async () => {
      const { viewer } = await make();
      await expect(viewer.sendProposal(room(), draft())).rejects.toBeDefined();
    });

    it('another device cannot answer', async () => {
      const { host, other, id, uid } = await proposed();
      // It may refuse or do nothing: either way the proposal stays unanswered
      await other.answerProposal(id, uid, 1000, 'accepted').catch(() => {});
      const [got] = await proposalsNow(host, id);
      expect(got.result).toBeUndefined();
    });

    it('another device cannot read the proposals or count the viewers', async () => {
      const { viewer, other, id } = await proposed();
      announce(viewer, id);
      const list = proposalsOf(other, id);
      const count = viewersOf(other, id);
      await until(() => expect(count.last()).toBeNull());
      expect(list.fn.mock.calls.every(([l]) => l.length === 0)).toBe(true);
    });

    it('the host counts announced viewers and forgets the stopped ones', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const count = viewersOf(host, id);
      await until(() => expect(count.last()).toBe(0));
      const first = announce(viewer, id);
      await until(() => expect(count.last()).toBe(1));
      const second = announce(other, id);
      await until(() => expect(count.last()).toBe(2));
      first();
      await until(() => expect(count.last()).toBe(1));
      second();
      await until(() => expect(count.last()).toBe(0));
    });

    it('closing the room removes proposals and presence', async () => {
      const { host, viewer, id } = await proposed();
      announce(viewer, id);
      const count = viewersOf(host, id);
      await until(() => expect(count.last()).toBe(1));
      count.stop();
      await host.closeRoom(id);
      await host.publish(id, '{"v":2}');
      expect(await proposalsNow(host, id)).toEqual([]);
      expect(await countNow(host, id)).toBe(0);
    });

    it('unsubscribing stops proposals and counts', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const list = proposalsOf(host, id);
      const count = viewersOf(host, id);
      const own = ownOf(viewer, id);
      await until(() => expect(list.last()).toEqual([]));
      await until(() => expect(count.last()).toBe(0));
      await until(() => expect(own.last()).toBeNull());
      list.stop();
      count.stop();
      own.stop();
      const calls = [list.fn.mock.calls.length, count.fn.mock.calls.length, own.fn.mock.calls.length];
      await viewer.sendProposal(id, draft());
      announce(viewer, id);
      expect(await proposalsNow(host, id)).toHaveLength(1);
      await until(async () => expect(await countNow(host, id)).toBe(1));
      expect([list.fn.mock.calls.length, count.fn.mock.calls.length, own.fn.mock.calls.length]).toEqual(calls);
    });

    it('the host can listen before the room is published', async () => {
      const { host, viewer } = await make();
      const id = room();
      const list = proposalsOf(host, id);
      const count = viewersOf(host, id);
      await until(() => expect(count.fn).toHaveBeenCalled());
      expect(count.last()).toBeNull();
      await host.publish(id, '{"v":1}');
      await viewer.sendProposal(id, draft());
      announce(viewer, id);
      await until(() => expect(list.last()).toHaveLength(1));
      await until(() => expect(count.last()).toBe(1));
    });

    it('stopping before anything has happened leaves no listener and no presence', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      // `viewer` has done nothing yet: with a real service it is not even signed in
      const own = spy<Proposal | null>();
      viewer.watchOwnProposal(id, own.fn)();
      viewer.announceViewer(id)();
      await viewer.sendProposal(id, draft());
      expect(await proposalsNow(host, id)).toHaveLength(1);
      expect(await countNow(host, id)).toBe(0);
      // Calls made before the stop are fine; none may be about the later proposal
      expect(own.fn.mock.calls.every(([p]) => p === null)).toBe(true);
    });

    it('a stop followed at once by a new start leaves the new one active', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      // Before anything has happened…
      viewer.announceViewer(id)();
      viewer.watchOwnProposal(id, () => {})();
      const again = announce(viewer, id);
      const own = ownOf(viewer, id);
      const count = viewersOf(host, id);
      await until(() => expect(count.last()).toBe(1));
      // …and once it is all up and running
      again();
      own.stop();
      announce(viewer, id);
      const fresh = ownOf(viewer, id);
      await viewer.sendProposal(id, draft());
      await until(() => expect(fresh.last()).toMatchObject({ seq: 1000 }));
      await until(async () => expect(await countNow(host, id)).toBe(1));
      expect(count.last()).toBe(1);
    });

    it('the same for the listeners of the host', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      host.watchProposals(id, () => {})();
      host.watchViewers(id, () => {})();
      const list = proposalsOf(host, id);
      const count = viewersOf(host, id);
      await viewer.sendProposal(id, draft());
      await until(() => expect(list.last()).toHaveLength(1));
      await until(() => expect(count.last()).toBe(0));
      list.stop();
      count.stop();
      const list2 = proposalsOf(host, id);
      const count2 = viewersOf(host, id);
      announce(viewer, id);
      await until(() => expect(list2.last()).toHaveLength(1));
      await until(() => expect(count2.last()).toBe(1));
    });

    it('nothing throws at the caller for a room id the service cannot store', async () => {
      const { host, viewer } = await make();
      const bad = 'not.a#room';
      const calls = [
        () => host.watchProposals(bad, () => {}),
        () => host.watchViewers(bad, () => {}),
        () => viewer.watchOwnProposal(bad, () => {}),
        () => viewer.announceViewer(bad),
      ];
      for (const call of calls) {
        let stop: () => void = () => {};
        expect(() => (stop = tracked(call()))).not.toThrow();
        expect(() => stop()).not.toThrow();
      }
      for (const call of [() => host.answerProposal(bad, 'u', 1, 'accepted'), () => viewer.sendProposal(bad, draft())]) {
        let done: Promise<void> = Promise.resolve();
        expect(() => (done = call())).not.toThrow();
        await done.catch(() => {});
      }
    });
  });
}
