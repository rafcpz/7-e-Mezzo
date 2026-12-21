// The Firebase channel of the app against the database and auth emulators (`npm run test:rules`), with
// the real rules. Never a real project: the project id is a `demo-` one and both addresses are local.
import { readFileSync } from 'node:fs';
import { deleteApp, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase, goOffline, goOnline } from 'firebase/database';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runChannelContract, until } from '../sync/channel.contract';
import { createFirebaseChannel } from '../sync/firebaseChannel';
import type { Proposal } from '../sync/proposal';

const NAMESPACE = 'demo-7emezzo-default-rtdb'; // the emulator has rules only for this one
const CONFIG = { apiKey: 'demo', projectId: 'demo-7emezzo', databaseURL: `http://127.0.0.1:9000?ns=${NAMESPACE}` };
const EMULATOR = { databaseHost: '127.0.0.1', databasePort: 9000, authUrl: 'http://127.0.0.1:9099' };

const appNames: string[] = [];

/** A channel on its own Firebase app: its own connection and, once signed in, its own anonymous user. */
function phone(role: string) {
  const appName = `${role}-${crypto.randomUUID()}`;
  appNames.push(appName);
  return { appName, channel: createFirebaseChannel(CONFIG, { appName, emulator: EMULATOR }) };
}

// Runs after the contract's own hook, which stops the listeners first
afterEach(async () => {
  for (const name of appNames.splice(0)) {
    try {
      await deleteApp(getApp(name));
    } catch {
      // never initialized
    }
  }
});

runChannelContract('firebase (emulator)', () => ({
  host: phone('host').channel,
  other: phone('other').channel,
  viewer: phone('viewer').channel,
}));

const draft = { playerId: 'p1', amountCents: 50, seq: 1000 };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('firebase channel (emulator)', () => {
  const stops: Array<() => void> = [];
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  function hostRoom() {
    const host = phone('host');
    const viewer = phone('viewer');
    const id = crypto.randomUUID();
    const lists: Proposal[][] = [];
    const counts: Array<number | null> = [];
    return {
      host,
      viewer,
      id,
      lists,
      counts,
      listen() {
        stops.push(host.channel.watchProposals(id, (l) => lists.push(l)));
        stops.push(host.channel.watchViewers(id, (n) => counts.push(n)));
      },
      lastList: () => lists[lists.length - 1],
      lastCount: () => counts[counts.length - 1],
    };
  }

  function watched(channel: ReturnType<typeof phone>['channel'], id: string) {
    const json: Array<string | null> = [];
    stops.push(channel.watch(id, { onJson: (j) => json.push(j), onStatus: () => {} }));
    return () => json[json.length - 1];
  }

  it('closing works even if the room was already gone', async () => {
    const { host } = hostRoom();
    const id = crypto.randomUUID();
    await expect(host.channel.closeRoom(id)).resolves.toBeUndefined();
    await host.channel.publish(id, '{"v":1}');
    await host.channel.closeRoom(id);
    await expect(host.channel.closeRoom(id)).resolves.toBeUndefined();
  });

  it('watching the room needs no sign-in', async () => {
    const t = hostRoom();
    await t.host.channel.publish(t.id, '{"v":1}');
    const last = watched(t.viewer.channel, t.id);
    await until(() => expect(last()).toBe('{"v":1}'));
    expect(getAuth(getApp(t.viewer.appName)).currentUser).toBeNull();
  });

  // The order of the watch page: connected without a user first, signed in afterwards
  it('a phone that was already watching can then propose and be counted', async () => {
    const t = hostRoom();
    await t.host.channel.publish(t.id, '{"v":1}');
    const last = watched(t.viewer.channel, t.id);
    await until(() => expect(last()).toBe('{"v":1}'));
    t.listen();
    stops.push(t.viewer.channel.announceViewer(t.id));
    await t.viewer.channel.sendProposal(t.id, draft);
    await until(() => expect(t.lastList()).toHaveLength(1));
    await until(() => expect(t.lastCount()).toBe(1));
  });

  it('presence goes when the line drops and is back with it', async () => {
    const t = hostRoom();
    await t.host.channel.publish(t.id, '{"v":1}');
    t.listen();
    stops.push(t.viewer.channel.announceViewer(t.id));
    await until(() => expect(t.lastCount()).toBe(1));
    const db = getDatabase(getApp(t.viewer.appName));
    for (let round = 0; round < 2; round++) {
      goOffline(db);
      await until(() => expect(t.lastCount()).toBe(0));
      goOnline(db);
      await until(() => expect(t.lastCount()).toBe(1));
    }
  });

  it('a phone stopped while its line is down does not come back', async () => {
    const t = hostRoom();
    await t.host.channel.publish(t.id, '{"v":1}');
    t.listen();
    const stop = t.viewer.channel.announceViewer(t.id);
    await until(() => expect(t.lastCount()).toBe(1));
    const db = getDatabase(getApp(t.viewer.appName));
    goOffline(db);
    await until(() => expect(t.lastCount()).toBe(0));
    stop();
    goOnline(db);
    await t.viewer.channel.sendProposal(t.id, draft); // a round trip on the restored line
    await until(() => expect(t.lastList()).toHaveLength(1));
    await pause(300);
    expect(t.lastCount()).toBe(0);
  });

  // Signed in already, so the announcement starts at once and is stopped before the database has
  // confirmed the arranged removal: the node must not be written afterwards
  it('a phone stopped in the middle of announcing itself is not left behind', async () => {
    const t = hostRoom();
    await t.host.channel.publish(t.id, '{"v":1}');
    t.listen();
    await t.viewer.channel.sendProposal(t.id, draft);
    await until(() => expect(t.lastCount()).toBe(0));
    const stop = t.viewer.channel.announceViewer(t.id);
    await Promise.resolve();
    await Promise.resolve();
    stop();
    await t.viewer.channel.sendProposal(t.id, { ...draft, seq: 2000 }); // a round trip on the same line
    await until(() => expect(t.lastList()?.[0]?.seq).toBe(2000));
    await pause(300);
    expect(t.lastCount()).toBe(0);
  });

  it('the host listeners come back after the room is closed and published again', async () => {
    const t = hostRoom();
    await t.host.channel.publish(t.id, '{"v":1}');
    t.listen();
    await until(() => expect(t.lastCount()).toBe(0));
    await t.host.channel.closeRoom(t.id);
    await until(() => expect(t.lastCount()).toBeNull());
    await t.host.channel.publish(t.id, '{"v":2}');
    await t.viewer.channel.sendProposal(t.id, draft);
    stops.push(t.viewer.channel.announceViewer(t.id));
    await until(() => expect(t.lastList()).toHaveLength(1));
    await until(() => expect(t.lastCount()).toBe(1));
  });

  it('a stopped host listener does not re-attach', async () => {
    const t = hostRoom();
    const list = vi.fn();
    const count = vi.fn();
    const stopList = t.host.channel.watchProposals(t.id, list);
    const stopCount = t.host.channel.watchViewers(t.id, count);
    await until(() => expect(count).toHaveBeenCalledWith(null));
    stopList();
    stopCount();
    const calls = [list.mock.calls.length, count.mock.calls.length];
    await t.host.channel.publish(t.id, '{"v":1}');
    await pause(3500); // longer than the retry delay
    expect([list.mock.calls.length, count.mock.calls.length]).toEqual(calls);
  });

  // The app may be online before the new rules are published
  it('with rules that know nothing of proposals, the game is shared and the room still closes', async () => {
    const full = readFileSync(new URL('./database.rules.json', import.meta.url), 'utf8');
    const old = JSON.parse(full) as { rules: Record<string, unknown> };
    delete old.rules.proposals;
    delete old.rules.viewers;
    const publishRules = async (body: string) => {
      const response = await fetch(`http://127.0.0.1:9000/.settings/rules.json?ns=${NAMESPACE}`, {
        method: 'PUT',
        headers: { Authorization: 'Bearer owner' }, // the emulator's admin token, meaningless elsewhere
        body,
      });
      expect(response.ok).toBe(true);
    };
    await publishRules(JSON.stringify(old));
    try {
      const t = hostRoom();
      await t.host.channel.publish(t.id, '{"v":1}');
      const last = watched(t.viewer.channel, t.id);
      await until(() => expect(last()).toBe('{"v":1}'));
      t.listen();
      stops.push(t.viewer.channel.announceViewer(t.id));
      stops.push(t.viewer.channel.watchOwnProposal(t.id, () => {}));
      await expect(t.viewer.channel.sendProposal(t.id, draft)).rejects.toBeDefined();
      await until(() => expect(t.lastCount()).toBeNull());
      await expect(t.host.channel.closeRoom(t.id)).resolves.toBeUndefined();
      await until(() => expect(last()).toBeNull());
    } finally {
      for (const stop of stops.splice(0)) stop();
      await publishRules(full);
    }
  });
});
