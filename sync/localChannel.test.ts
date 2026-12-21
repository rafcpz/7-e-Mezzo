import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runChannelContract } from './channel.contract';
import type { ChannelStatus } from './channel';
import type { Proposal } from './proposal';
import { createLocalChannel, memoryBackend } from './localChannel';

runChannelContract('local channel', () => {
  const backend = memoryBackend();
  return {
    host: createLocalChannel({ backend, deviceId: 'host-device' }),
    other: createLocalChannel({ backend, deviceId: 'other-device' }),
    viewer: createLocalChannel({ backend, deviceId: 'viewer-device' }),
  };
});

const ROOM = '3f2b8c1e-5a4d-4e7b-9c0a-1d2e3f4a5b6c';
const PREFIX = '7-e-mezzo:canale-locale:';
const draft = { playerId: 'p1', amountCents: 50, seq: 1000 };

describe('local channel: keys and identities', () => {
  it('keys() lists what starts with the prefix', () => {
    const backend = memoryBackend();
    backend.set('a:1', 'x');
    backend.set('a:2', 'x');
    backend.set('b:1', 'x');
    expect(backend.keys('a:').sort()).toEqual(['a:1', 'a:2']);
    backend.remove('a:1');
    expect(backend.keys('a:')).toEqual(['a:2']);
  });

  it('files proposals and presence under the viewer id, stamped with its clock', async () => {
    const backend = memoryBackend();
    const host = createLocalChannel({ backend, deviceId: 'host' });
    const tab = createLocalChannel({ backend, deviceId: 'browser', viewerId: 'tab-1', now: () => 1234 });
    await host.publish(ROOM, '{}');
    await tab.sendProposal(ROOM, draft);
    tab.announceViewer(ROOM);
    expect(JSON.parse(backend.get(`${PREFIX}proposte:${ROOM}:tab-1`)!)).toEqual({ ...draft, at: 1234 });
    expect(backend.keys(`${PREFIX}telefoni:${ROOM}:`)).toEqual([`${PREFIX}telefoni:${ROOM}:tab-1`]);
  });

  it('two tabs of one browser are two phones', async () => {
    const backend = memoryBackend();
    const host = createLocalChannel({ backend, deviceId: 'browser', viewerId: 'tab-host' });
    await host.publish(ROOM, '{}');
    createLocalChannel({ backend, deviceId: 'browser', viewerId: 'tab-1' }).announceViewer(ROOM);
    createLocalChannel({ backend, deviceId: 'browser', viewerId: 'tab-2' }).announceViewer(ROOM);
    const counts: Array<number | null> = [];
    host.watchViewers(ROOM, (n) => counts.push(n));
    expect(counts).toEqual([2]);
  });

  it('the viewer id is the device id when none is given', async () => {
    const backend = memoryBackend();
    await createLocalChannel({ backend, deviceId: 'host' }).publish(ROOM, '{}');
    await createLocalChannel({ backend, deviceId: 'phone' }).sendProposal(ROOM, draft);
    expect(backend.keys(`${PREFIX}proposte:`)).toEqual([`${PREFIX}proposte:${ROOM}:phone`]);
  });

  it('presence is not written in a room that does not exist', () => {
    const backend = memoryBackend();
    createLocalChannel({ backend, deviceId: 'phone' }).announceViewer(ROOM);
    expect(backend.keys(PREFIX)).toEqual([]);
  });

  it('closing a room that is already gone still clears its leftovers', async () => {
    const backend = memoryBackend();
    backend.set(`${PREFIX}proposte:${ROOM}:phone`, '{}');
    backend.set(`${PREFIX}telefoni:${ROOM}:phone`, '1');
    await createLocalChannel({ backend, deviceId: 'host' }).closeRoom(ROOM);
    expect(backend.keys(PREFIX)).toEqual([]);
  });

  it('a stored proposal that makes no sense is left out', async () => {
    const backend = memoryBackend();
    const host = createLocalChannel({ backend, deviceId: 'host' });
    await host.publish(ROOM, '{}');
    backend.set(`${PREFIX}proposte:${ROOM}:broken`, 'not json');
    backend.set(`${PREFIX}proposte:${ROOM}:wrong`, '{"playerId":1}');
    const lists: Proposal[][] = [];
    host.watchProposals(ROOM, (l) => lists.push(l));
    expect(lists).toEqual([[]]);
  });

  it('a listener hears of changes only, as with the real database', async () => {
    const backend = memoryBackend();
    const host = createLocalChannel({ backend, deviceId: 'host' });
    const phone = createLocalChannel({ backend, deviceId: 'phone' });
    await host.publish(ROOM, '{"v":1}');
    const lists: Proposal[][] = [];
    const counts: Array<number | null> = [];
    host.watchProposals(ROOM, (l) => lists.push(l));
    host.watchViewers(ROOM, (n) => counts.push(n));
    await phone.sendProposal(ROOM, draft);
    await host.publish(ROOM, '{"v":2}'); // the room changes, proposals and phones do not
    expect(lists.map((l) => l.length)).toEqual([0, 1]);
    expect(counts).toEqual([0]);
  });

  // The dealer's phone answers from inside its listener: it must not be called again from in there
  it('an answer is not heard of before answerProposal has returned', async () => {
    const backend = memoryBackend();
    const host = createLocalChannel({ backend, deviceId: 'host' });
    const phone = createLocalChannel({ backend, deviceId: 'phone' });
    await host.publish(ROOM, '{}');
    await phone.sendProposal(ROOM, draft);
    const results: Array<string | undefined> = [];
    host.watchProposals(ROOM, (l) => results.push(l[0]?.result));
    const answered = host.answerProposal(ROOM, 'phone', 1000, 'accepted');
    expect(results).toEqual([undefined]);
    await answered;
    expect(results).toEqual([undefined, 'accepted']);
  });

  it('a listener that throws does not break the other side', async () => {
    const backend = memoryBackend();
    const host = createLocalChannel({ backend, deviceId: 'host' });
    const phone = createLocalChannel({ backend, deviceId: 'phone' });
    await host.publish(ROOM, '{}');
    const boom = () => {
      throw new Error('boom');
    };
    expect(() => host.watchProposals(ROOM, boom)).not.toThrow();
    expect(() => host.watchViewers(ROOM, boom)).not.toThrow();
    expect(() => phone.watchOwnProposal(ROOM, boom)).not.toThrow();
    await expect(phone.sendProposal(ROOM, draft)).resolves.toBeUndefined();
    expect(() => phone.announceViewer(ROOM)()).not.toThrow();
  });
});

describe('local channel: the browser going offline and away', () => {
  let page: EventTarget;
  let tab: EventTarget & { visibilityState: string };
  let network: { onLine: boolean };

  beforeEach(() => {
    page = new EventTarget();
    tab = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    network = { onLine: true };
    vi.stubGlobal('window', page);
    vi.stubGlobal('document', tab);
    vi.stubGlobal('navigator', network);
  });
  afterEach(() => vi.unstubAllGlobals());

  const goOffline = () => {
    network.onLine = false;
    page.dispatchEvent(new Event('offline'));
  };
  const goOnline = () => {
    network.onLine = true;
    page.dispatchEvent(new Event('online'));
  };

  async function room() {
    const backend = memoryBackend();
    const host = createLocalChannel({ backend, deviceId: 'host' });
    const phone = createLocalChannel({ backend, deviceId: 'phone' });
    await host.publish(ROOM, '{}');
    const present = () => backend.keys(`${PREFIX}telefoni:`).length;
    return { backend, host, phone, present };
  }

  it('presence goes with the network and comes back with it', async () => {
    const { phone, present } = await room();
    phone.announceViewer(ROOM);
    expect(present()).toBe(1);
    goOffline();
    expect(present()).toBe(0);
    goOnline();
    expect(present()).toBe(1);
  });

  it('presence goes when the page is left and comes back when it is shown again', async () => {
    const { phone, present } = await room();
    phone.announceViewer(ROOM);
    page.dispatchEvent(new Event('pagehide'));
    expect(present()).toBe(0);
    page.dispatchEvent(new Event('pageshow'));
    expect(present()).toBe(1);
  });

  it('presence is written again when the tab becomes visible, and not while hidden', async () => {
    const { phone, present } = await room();
    phone.announceViewer(ROOM);
    page.dispatchEvent(new Event('pagehide'));
    tab.visibilityState = 'hidden';
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(present()).toBe(0);
    tab.visibilityState = 'visible';
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(present()).toBe(1);
  });

  it('an offline phone is not counted until the network is back', async () => {
    const { phone, present } = await room();
    goOffline();
    phone.announceViewer(ROOM);
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(present()).toBe(0);
    goOnline();
    expect(present()).toBe(1);
  });

  it('once stopped it never comes back', async () => {
    const { phone, present } = await room();
    phone.announceViewer(ROOM)();
    expect(present()).toBe(0);
    goOffline();
    goOnline();
    page.dispatchEvent(new Event('pageshow'));
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(present()).toBe(0);
  });

  it('the watch of a room reports the network, also when it is already down', async () => {
    const { phone } = await room();
    const seen: ChannelStatus[] = [];
    const stop = phone.watch(ROOM, { onJson: () => {}, onStatus: (s) => seen.push(s) });
    goOffline();
    goOnline();
    stop();
    goOffline();
    expect(seen).toEqual(['live', 'offline', 'live']);

    const late: string[] = [];
    phone.watch(ROOM, { onJson: () => late.push('json'), onStatus: (s) => late.push(s) })();
    // The room first, so that a page opened offline ends up marked as not up to date
    expect(late).toEqual(['json', 'offline']);
  });
});
