import { describe, it, expect, vi, afterEach } from 'vitest';
import type { ChannelStatus, ClaimState, SyncChannel } from './channel';
import type { Proposal, ProposalDraft } from './proposal';
import type { CardMove, PrivateCard, ReceivedMove } from './cardMove';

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

    function claim(channel: SyncChannel, roomId: string, playerId = 'p1') {
      const states = vi.fn<(state: ClaimState) => void>();
      const stop = tracked(channel.claimPlayer(roomId, playerId, states));
      return { states, stop, all: () => states.mock.calls.map(([state]) => state) };
    }

    /** As the watch page does before it proposes: says who this phone is, and waits to be told it holds. */
    async function sit(channel: SyncChannel, roomId: string, playerId = 'p1') {
      const c = claim(channel, roomId, playerId);
      await until(() => expect(c.all()).toEqual(['held']));
      return c;
    }

    function takenOf(channel: SyncChannel, roomId: string) {
      const taken = spy<string[]>();
      return { ...taken, stop: tracked(channel.watchClaims(roomId, taken.fn)) };
    }

    /** Long enough for something that must not happen to have happened. */
    const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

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
      await sit(channels.viewer, id, extra.playerId);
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
      await sit(viewer, id);
      await viewer.sendProposal(id, draft());
      await other.closeRoom(id);
      const w = listen(viewer, id);
      await until(() => expect(w.last()).toBe('{"v":1}'));
      expect(await proposalsNow(host, id)).toHaveLength(1);
      const taken = takenOf(host, id);
      await until(() => expect(taken.last()).toEqual(['p1']));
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
      await sit(viewer, id);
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
      await sit(viewer, id);
      await sit(other, id, 'p2');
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
      await sit(viewer, id);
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
      await sit(viewer, id);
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
      await sit(viewer, id);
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
      await sit(viewer, id);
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
      await sit(viewer, id);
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
      await sit(viewer, id);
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
      await sit(viewer, id);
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
        () => viewer.claimPlayer(bad, 'p1', () => {}),
        () => viewer.claimPlayer(room(), 'not.a#player', () => {}),
        () => viewer.watchClaims(bad, () => {}),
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

    // One phone for each player

    it('a proposal is taken only from the phone that holds its player', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await expect(viewer.sendProposal(id, draft())).rejects.toBeDefined(); // nobody holds p1
      await sit(other, id);
      await expect(viewer.sendProposal(id, draft())).rejects.toBeDefined(); // another phone does
      expect(await proposalsNow(host, id)).toEqual([]);
      await sit(viewer, id, 'p2');
      await viewer.sendProposal(id, draft({ playerId: 'p2' }));
      expect(await proposalsNow(host, id)).toHaveLength(1);
    });

    it('the host answers also after the phone has let its player go', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const mine = await sit(viewer, id);
      await viewer.sendProposal(id, draft());
      const [sent] = await proposalsNow(host, id);
      mine.stop();
      const seen = takenOf(host, id);
      await until(() => expect(seen.last()).toEqual([]));
      await host.answerProposal(id, sent.uid, 1000, 'accepted');
      expect((await proposalsNow(host, id))[0]).toMatchObject({ result: 'accepted' });
    });

    it('a phone that claims a free player holds it, and the others see it taken', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const theirs = takenOf(other, id);
      const mine = takenOf(viewer, id);
      await until(() => expect(theirs.last()).toEqual([]));
      await sit(viewer, id);
      await until(() => expect(theirs.last()).toEqual(['p1']));
      // Only the players of OTHER phones
      await until(() => expect(mine.last()).toEqual([]));
      await settle();
      expect(mine.last()).toEqual([]);
    });

    it('a second phone is told the player is taken, and the first keeps it', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const first = await sit(viewer, id);
      const second = claim(other, id);
      await until(() => expect(second.all()).toEqual(['taken']));
      const seen = takenOf(host, id);
      await until(() => expect(seen.last()).toEqual(['p1']));
      await settle();
      expect(first.all()).toEqual(['held']);
      expect(second.all()).toEqual(['taken']);
    });

    it('of two phones claiming at the same moment, one holds and one is told', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const a = claim(viewer, id);
      const b = claim(other, id);
      await until(() => expect([...a.all(), ...b.all()].sort()).toEqual(['held', 'taken']));
      await settle();
      expect([...a.all(), ...b.all()].sort()).toEqual(['held', 'taken']);
    });

    it('each phone holds its own player', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await sit(viewer, id, 'p1');
      await sit(other, id, 'p2');
      const mine = takenOf(viewer, id);
      const theirs = takenOf(other, id);
      const all = takenOf(host, id);
      await until(() => expect(mine.last()).toEqual(['p2']));
      await until(() => expect(theirs.last()).toEqual(['p1']));
      await until(() => expect(all.last()).toEqual(['p1', 'p2']));
    });

    it('a released player is free for another phone', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const first = await sit(viewer, id);
      const seen = takenOf(other, id);
      await until(() => expect(seen.last()).toEqual(['p1']));
      first.stop();
      first.stop(); // a second call does nothing
      await until(() => expect(seen.last()).toEqual([]));
      await sit(other, id);
    });

    it('a claim that lost is over: it does not take the player later, nor free it when stopped', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const first = await sit(viewer, id);
      const second = claim(other, id);
      const third = claim(other, id);
      await until(() => expect(second.all()).toEqual(['taken']));
      await until(() => expect(third.all()).toEqual(['taken']));
      const seen = takenOf(host, id);
      third.stop();
      await settle();
      await until(() => expect(seen.last()).toEqual(['p1']));
      first.stop();
      await until(() => expect(seen.last()).toEqual([]));
      await settle();
      expect(seen.last()).toEqual([]);
      expect(second.all()).toEqual(['taken']);
    });

    it('closing the room removes the claims', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await sit(viewer, id);
      const seen = takenOf(host, id);
      await until(() => expect(seen.last()).toEqual(['p1']));
      await host.closeRoom(id);
      await until(() => expect(seen.last()).toEqual([]));
      await settle();
      expect(seen.last()).toEqual([]);
    });

    it('a claim made before the room exists is taken once it does', async () => {
      const { host, viewer } = await make();
      const id = room();
      const early = claim(viewer, id);
      await settle();
      expect(early.all()).toEqual([]);
      await host.publish(id, '{"v":1}');
      await until(() => expect(early.all()).toEqual(['held']));
    });

    it('a stopped claim list hears nothing more', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const seen = takenOf(other, id);
      await until(() => expect(seen.last()).toEqual([]));
      seen.stop();
      const calls = seen.fn.mock.calls.length;
      await sit(viewer, id);
      const witness = takenOf(other, id);
      await until(() => expect(witness.last()).toEqual(['p1']));
      expect(seen.fn.mock.calls.length).toBe(calls);
    });

    it('a claim stopped before anything has happened leaves no claim', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      // `viewer` has done nothing yet: with a real service it is not even signed in
      const states = vi.fn<(state: ClaimState) => void>();
      viewer.claimPlayer(id, 'p1', states)();
      await sit(other, id);
      expect(states).not.toHaveBeenCalled();
    });

    it('a claim stopped and made again at once stays', async () => {
      const { host, viewer, other } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      viewer.claimPlayer(id, 'p1', () => {})();
      const again = await sit(viewer, id);
      again.stop();
      await sit(viewer, id);
      const seen = takenOf(other, id);
      await settle();
      await until(() => expect(seen.last()).toEqual(['p1']));
    });

    it('a proposal sent right after claiming does not overtake the claim', async () => {
      const { host, viewer } = await make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const c = claim(viewer, id);
      await viewer.sendProposal(id, draft()); // not waiting to hear 'held', as a quick finger
      expect(await proposalsNow(host, id)).toHaveLength(1);
      await until(() => expect(c.all()).toEqual(['held']));
    });

    // The app's own cards: covered cards, moves, and whether the phone that deals is there

    const card = (extra: Partial<PrivateCard> = {}): PrivateCard => ({ handId: 'h1', playerId: 'p1', card: 'denari-7', ...extra });
    const move = (extra: Partial<CardMove> = {}): CardMove => ({ playerId: 'p1', step: 4, kind: 'card', ...extra });

    function handOf(channel: SyncChannel, roomId: string) {
      const own = spy<PrivateCard | null>();
      return { ...own, stop: tracked(channel.watchOwnHand(roomId, own.fn)) };
    }

    function movesOf(channel: SyncChannel, roomId: string) {
      const list = spy<ReceivedMove[]>();
      return { ...list, stop: tracked(channel.watchMoves(roomId, list.fn)) };
    }

    function hostOf(channel: SyncChannel, roomId: string) {
      const present = spy<boolean | null>();
      return { ...present, stop: tracked(channel.watchHost(roomId, present.fn)) };
    }

    /** A room where `viewer` holds p1 and `other` p2, and their uids as the host learns them. */
    async function seated() {
      const channels = await make();
      const id = room();
      await channels.host.publish(id, '{"v":2}');
      const mine = await sit(channels.viewer, id, 'p1');
      await sit(channels.other, id, 'p2');
      const holders = spy<Record<string, string>>();
      tracked(channels.host.watchHolders(id, holders.fn));
      await until(() => expect(Object.keys(holders.last() ?? {}).sort()).toEqual(['p1', 'p2']));
      return { ...channels, id, mine, holders, uid: (player: string) => holders.last()![player] };
    }

    it('the host learns which phone holds each player, its own too', async () => {
      const t = await seated();
      expect(t.uid('p1')).not.toBe(t.uid('p2'));
      await sit(t.host, t.id, 'p3');
      await until(() => expect(Object.keys(t.holders.last()!).sort()).toEqual(['p1', 'p2', 'p3']));
      t.mine.stop();
      await until(() => expect(Object.keys(t.holders.last()!).sort()).toEqual(['p2', 'p3']));
    });

    it('a covered card reaches its phone and no other', async () => {
      const t = await seated();
      const mine = handOf(t.viewer, t.id);
      const theirs = handOf(t.other, t.id);
      await until(() => expect(mine.last()).toBeNull());
      await until(() => expect(theirs.last()).toBeNull());
      await t.host.sendHand(t.id, t.uid('p1'), card());
      await until(() => expect(mine.last()).toEqual(card()));
      await settle();
      expect(theirs.last()).toBeNull();
      await t.host.clearHand(t.id, t.uid('p1'));
      await until(() => expect(mine.last()).toBeNull());
    });

    it('only the host deals', async () => {
      const t = await seated();
      const mine = handOf(t.viewer, t.id);
      await expect(t.other.sendHand(t.id, t.uid('p1'), card())).rejects.toBeDefined();
      await expect(t.viewer.sendHand(t.id, t.uid('p1'), card())).rejects.toBeDefined();
      await settle();
      expect(mine.last()).toBeNull();
    });

    it('a move reaches the host once, and again when it changes', async () => {
      const t = await seated();
      const seen = movesOf(t.host, t.id);
      await until(() => expect(seen.last()).toEqual([]));
      await t.viewer.sendMove(t.id, move());
      await until(() => expect(seen.last()).toMatchObject([{ ...move(), uid: t.uid('p1') }]));
      await t.viewer.sendMove(t.id, move({ step: 5, kind: 'bet', amountCents: 40 }));
      await until(() => expect(seen.last()).toMatchObject([{ step: 5, kind: 'bet', amountCents: 40 }]));
      await settle();
      expect(seen.last()).toHaveLength(1);
      expect(typeof seen.last()![0].at).toBe('number');
    });

    it('a move is taken only from the phone that holds its player', async () => {
      const t = await seated();
      await expect(t.other.sendMove(t.id, move())).rejects.toBeDefined();
      await expect(t.viewer.sendMove(t.id, move({ playerId: 'p9' }))).rejects.toBeDefined();
      const seen = movesOf(t.host, t.id);
      await until(() => expect(seen.last()).toEqual([]));
    });

    it('another device reads neither the moves nor is told of them', async () => {
      const t = await seated();
      await t.viewer.sendMove(t.id, move());
      const seen = movesOf(t.other, t.id);
      await settle();
      expect(seen.last() ?? []).toEqual([]);
    });

    it('the phones know whether the one that deals is there', async () => {
      const t = await seated();
      const present = hostOf(t.viewer, t.id);
      await until(() => expect(present.last()).toBe(false));
      const stop = tracked(t.host.announceHost(t.id));
      await until(() => expect(present.last()).toBe(true));
      stop();
      await until(() => expect(present.last()).toBe(false));
      present.stop();
      const calls = present.fn.mock.calls.length;
      tracked(t.host.announceHost(t.id));
      const witness = hostOf(t.other, t.id);
      await until(() => expect(witness.last()).toBe(true));
      expect(present.fn.mock.calls.length).toBe(calls);
    });

    it('closing the room leaves no card, move or dealing phone', async () => {
      const t = await seated();
      const mine = handOf(t.viewer, t.id);
      const present = hostOf(t.viewer, t.id);
      const stop = tracked(t.host.announceHost(t.id));
      await t.host.sendHand(t.id, t.uid('p1'), card());
      await t.viewer.sendMove(t.id, move());
      await until(() => expect(mine.last()).toEqual(card()));
      await until(() => expect(present.last()).toBe(true));
      stop();
      await t.host.closeRoom(t.id);
      await until(() => expect(mine.last()).toBeNull());
      await until(() => expect(present.last()).toBe(false));
      await t.host.publish(t.id, '{"v":2}');
      const seen = movesOf(t.host, t.id);
      await until(() => expect(seen.last()).toEqual([]));
    });

    it('the card listeners can be stopped before anything has happened, and nothing throws', async () => {
      const { host, viewer } = await make();
      for (const id of [room(), 'not/a.room#']) {
        const said = vi.fn();
        for (const stop of [host.watchHolders(id, said), host.watchMoves(id, said), viewer.watchOwnHand(id, said), viewer.watchHost(id, said), host.announceHost(id)]) {
          stop();
          stop();
        }
        const calls = said.mock.calls.length;
        await settle();
        expect(said.mock.calls.length).toBe(calls);
        await expect(viewer.sendMove(id, move())).rejects.toBeDefined();
      }
    });
  });
}
