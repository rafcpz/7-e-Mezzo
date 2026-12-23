// The Firebase channel of the app against the database and auth emulators (`npm run test:rules`), with
// the real rules. Never a real project: the project id is a `demo-` one and both addresses are local.
import { readFileSync } from 'node:fs';
import { deleteApp, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase, goOffline, goOnline } from 'firebase/database';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runChannelContract, until } from '../sync/channel.contract';
import { createFirebaseChannel } from '../sync/firebaseChannel';
import type { ClaimState } from '../sync/channel';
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

const RULES = readFileSync(new URL('./database.rules.json', import.meta.url), 'utf8');
const ADMIN = { Authorization: 'Bearer owner' }; // the emulator's admin token, meaningless elsewhere
const restUrl = (path: string) => `http://127.0.0.1:9000/${path}.json?ns=${NAMESPACE}`;

/** What is stored at `path`, whatever the rules say. */
const stored = async (path: string): Promise<unknown> => (await fetch(restUrl(path), { headers: ADMIN })).json();

async function publishRules(body: string): Promise<void> {
  const response = await fetch(restUrl('.settings/rules'), { method: 'PUT', headers: ADMIN, body });
  expect(response.ok).toBe(true);
}

type Rules = { rules: Record<string, any> };

/** Rules published before the ones of this file: the app may be online before they are published again. */
function olderRules(change: (rules: Rules['rules']) => void): string {
  const old = JSON.parse(RULES) as Rules;
  change(old.rules);
  return JSON.stringify(old);
}

/** As published until the app dealt its own cards. */
const beforeCards = (rules: Rules['rules']) => {
  for (const tree of ['hands', 'moves', 'hosts']) delete rules[tree];
};

/** As published until claims existed: proposals need no claim, and there is no `claims` node. */
const beforeClaims = (rules: Rules['rules']) => {
  beforeCards(rules);
  delete rules.claims;
  rules.proposals.$room.$uid['.write'] =
    "auth != null && auth.uid === $uid && (!newData.exists() || root.child('rooms').child($room).exists())";
};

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
    claim(t.viewer.channel, t.id);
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
    claim(t.viewer.channel, t.id);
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
    claim(t.viewer.channel, t.id);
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
    claim(t.viewer.channel, t.id);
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

  function claim(channel: ReturnType<typeof phone>['channel'], id: string, playerId = 'p1') {
    const states: ClaimState[] = [];
    const stop = channel.claimPlayer(id, playerId, (s) => states.push(s));
    stops.push(stop);
    return { states, stop };
  }

  /** A room whose player `p1` is claimed by the viewer. */
  async function claimed() {
    const t = hostRoom();
    await t.host.channel.publish(t.id, '{"v":1}');
    const c = claim(t.viewer.channel, t.id);
    await until(() => expect(c.states).toEqual(['held']));
    return {
      ...t,
      claim: c,
      uid: getAuth(getApp(t.viewer.appName)).currentUser!.uid,
      holder: () => stored(`claims/${t.id}/p1`),
      line: getDatabase(getApp(t.viewer.appName)),
    };
  }

  it('a claim goes when the line drops and is back with it', async () => {
    const t = await claimed();
    for (let round = 0; round < 2; round++) {
      goOffline(t.line);
      await until(async () => expect(await t.holder()).toBeNull());
      goOnline(t.line);
      await until(async () => expect(await t.holder()).toBe(t.uid));
    }
    expect(t.claim.states).toEqual(['held']);
  });

  // The server has dropped the claim: the new one must reach it before the proposal does
  it('a proposal sent as the line comes back does not overtake the claim', async () => {
    const t = await claimed();
    goOffline(t.line);
    await until(async () => expect(await t.holder()).toBeNull());
    goOnline(t.line);
    await expect(t.viewer.channel.sendProposal(t.id, draft)).resolves.toBeUndefined();
  });

  // The watch page lists the claims before it claims: the verdict then comes from what it already has
  it('a phone that already lists the claims is told, and claims a free player', async () => {
    const t = await claimed();
    const { channel } = phone('second');
    const taken: string[][] = [];
    stops.push(channel.watchClaims(t.id, (ids) => taken.push(ids)));
    await until(() => expect(taken[taken.length - 1]).toEqual(['p1']));
    const lost = claim(channel, t.id);
    await until(() => expect(lost.states).toEqual(['taken']));
    const free = claim(channel, t.id, 'p2');
    await until(() => expect(free.states).toEqual(['held']));
    await pause(300);
    expect(t.claim.states).toEqual(['held']);
    expect(await t.holder()).toBe(t.uid);
  });

  // Sent, not yet acknowledged, and the line drops: the database frees the player, and on reconnecting
  // the SDK sends the write again before the claim is made again
  it('a proposal on its way when the line drops still arrives', async () => {
    const t = await claimed();
    t.listen();
    const own: Array<Proposal | null> = [];
    let dropped = false;
    stops.push(
      t.viewer.channel.watchOwnProposal(t.id, (p) => {
        own.push(p);
        if (!p || dropped) return;
        dropped = true;
        queueMicrotask(() => goOffline(t.line)); // written here, no answer from the database yet
      }),
    );
    await until(() => expect(own).toEqual([null]));
    const sent = t.viewer.channel.sendProposal(t.id, draft);
    sent.catch(() => {}); // looked at below
    await until(async () => expect(await t.holder()).toBeNull());
    goOnline(t.line);
    await expect(sent).resolves.toBeUndefined();
    await until(() => expect(t.lastList()).toHaveLength(1));
  });

  it('a proposal the database refuses with the line up is refused', async () => {
    const t = await claimed();
    await expect(t.viewer.channel.sendProposal(t.id, { ...draft, amountCents: 0 })).rejects.toBeDefined();
  });

  // The watch page was open while the rules were published: the claim is waiting to be tried again
  it('a proposal does not wait for the next try of a claim that was refused', async () => {
    await publishRules(olderRules(beforeClaims));
    try {
      const t = hostRoom();
      await t.host.channel.publish(t.id, '{"v":1}');
      const c = claim(t.viewer.channel, t.id);
      await pause(4000); // refused twice: the next try is some seconds away
      await publishRules(RULES);
      await expect(t.viewer.channel.sendProposal(t.id, draft)).resolves.toBeUndefined();
      await until(() => expect(c.states).toEqual(['held']));
    } finally {
      for (const stop of stops.splice(0)) stop();
      await publishRules(RULES);
    }
  });

  it('a phone whose player was taken while its line was down is told', async () => {
    const t = await claimed();
    goOffline(t.line);
    await until(async () => expect(await t.holder()).toBeNull());
    const other = claim(phone('other').channel, t.id);
    await until(() => expect(other.states).toEqual(['held']));
    goOnline(t.line);
    await until(() => expect(t.claim.states).toEqual(['held', 'taken']));
    await pause(300);
    expect(other.states).toEqual(['held']);
    expect(await t.holder()).not.toBe(t.uid);
  });

  // As when another tab of the same browser, with the same user, lets it go
  it('a claim emptied under its holder is taken again', async () => {
    const t = await claimed();
    await fetch(restUrl(`claims/${t.id}/p1`), { method: 'DELETE', headers: ADMIN });
    await until(async () => expect(await t.holder()).toBe(t.uid));
    // ...and its removal on a dropped line is arranged again
    goOffline(t.line);
    await until(async () => expect(await t.holder()).toBeNull());
    goOnline(t.line);
  });

  it('a claim stopped while its line is down does not come back', async () => {
    const t = await claimed();
    goOffline(t.line);
    await until(async () => expect(await t.holder()).toBeNull());
    t.claim.stop();
    goOnline(t.line);
    await t.viewer.channel.publish(crypto.randomUUID(), '{}'); // a round trip on the restored line
    await pause(300);
    expect(await t.holder()).toBeNull();
  });

  it('a claim stopped in the middle of being made is not left behind', async () => {
    const t = hostRoom();
    await t.host.channel.publish(t.id, '{"v":1}');
    await t.viewer.channel.publish(crypto.randomUUID(), '{}'); // signed in already: the claim starts at once
    for (let ticks = 0; ticks < 4; ticks++) {
      const c = claim(t.viewer.channel, t.id);
      for (let i = 0; i < ticks; i++) await pause(1);
      c.stop();
    }
    await pause(500);
    expect(await stored(`claims/${t.id}`)).toBeNull();
  });

  it("with today's published rules, which know no claims, nothing is blocked and the room closes whole", async () => {
    await publishRules(olderRules(beforeClaims));
    try {
      const t = hostRoom();
      await t.host.channel.publish(t.id, '{"v":1}');
      const last = watched(t.viewer.channel, t.id);
      await until(() => expect(last()).toBe('{"v":1}'));
      t.listen();
      const taken: string[][] = [];
      stops.push(t.viewer.channel.watchClaims(t.id, (ids) => taken.push(ids)));
      const c = claim(t.viewer.channel, t.id);
      stops.push(t.viewer.channel.announceViewer(t.id));
      await t.viewer.channel.sendProposal(t.id, draft);
      await until(() => expect(t.lastList()).toHaveLength(1));
      await until(() => expect(t.lastCount()).toBe(1));
      await pause(300);
      expect(c.states).toEqual([]); // neither held nor taken: the page keeps its choice
      expect(taken.every((ids) => ids.length === 0)).toBe(true);
      await t.host.channel.closeRoom(t.id);
      await until(() => expect(last()).toBeNull());
      // All three in one update: once the room is gone, the right to delete the rest goes with it
      for (const tree of ['rooms', 'proposals', 'viewers']) expect(await stored(`${tree}/${t.id}`)).toBeNull();
    } finally {
      for (const stop of stops.splice(0)) stop();
      await publishRules(RULES);
    }
  });

  // The app may be online before the new rules are published
  it('with rules that know nothing of proposals, the game is shared and the room still closes', async () => {
    await publishRules(
      olderRules((rules) => {
        beforeCards(rules);
        delete rules.claims;
        delete rules.proposals;
        delete rules.viewers;
      }),
    );
    try {
      const t = hostRoom();
      await t.host.channel.publish(t.id, '{"v":1}');
      const last = watched(t.viewer.channel, t.id);
      await until(() => expect(last()).toBe('{"v":1}'));
      t.listen();
      stops.push(t.viewer.channel.announceViewer(t.id));
      stops.push(t.viewer.channel.watchOwnProposal(t.id, () => {}));
      stops.push(t.viewer.channel.watchClaims(t.id, () => {}));
      const c = claim(t.viewer.channel, t.id);
      await expect(t.viewer.channel.sendProposal(t.id, draft)).rejects.toBeDefined();
      expect(c.states).toEqual([]);
      await until(() => expect(t.lastCount()).toBeNull());
      await expect(t.host.channel.closeRoom(t.id)).resolves.toBeUndefined();
      await until(() => expect(last()).toBeNull());
    } finally {
      for (const stop of stops.splice(0)) stop();
      await publishRules(RULES);
    }
  });

  it('with rules from before the app dealt cards, a card is refused, nothing is said, and the room closes whole', async () => {
    await publishRules(olderRules(beforeCards));
    try {
      const t = await claimed();
      const present: Array<boolean | null> = [];
      stops.push(t.viewer.channel.watchHost(t.id, (p) => present.push(p)));
      stops.push(t.host.channel.announceHost(t.id));
      await expect(t.host.channel.sendHand(t.id, t.uid, { handId: 'h', playerId: 'p1', card: 'coppe-1' })).rejects.toBeDefined();
      await expect(t.viewer.channel.sendMove(t.id, { playerId: 'p1', step: 0, kind: 'card' })).rejects.toBeDefined();
      await until(() => expect(present).toEqual([null]));
      await t.viewer.channel.sendProposal(t.id, draft);
      t.claim.stop();
      await t.host.channel.closeRoom(t.id);
      for (const tree of ['rooms', 'proposals', 'viewers', 'claims']) expect(await stored(`${tree}/${t.id}`)).toBeNull();
    } finally {
      for (const stop of stops.splice(0)) stop();
      await publishRules(RULES);
    }
  });

  it('the dealing phone goes when its line drops and is back with it', async () => {
    const t = await claimed();
    const present: Array<boolean | null> = [];
    stops.push(t.viewer.channel.watchHost(t.id, (p) => present.push(p)));
    stops.push(t.host.channel.announceHost(t.id));
    const last = () => present[present.length - 1];
    await until(() => expect(last()).toBe(true));
    const db = getDatabase(getApp(t.host.appName));
    goOffline(db);
    await until(() => expect(last()).toBe(false));
    goOnline(db);
    await until(() => expect(last()).toBe(true));
  });

  it('the dealing phone comes back by itself when an older line of its takes it away', async () => {
    const t = await claimed();
    const present: Array<boolean | null> = [];
    stops.push(t.viewer.channel.watchHost(t.id, (p) => present.push(p)));
    const stop = t.host.channel.announceHost(t.id);
    stops.push(stop);
    const last = () => present[present.length - 1];
    await until(() => expect(last()).toBe(true));
    // What the server does when it gives up on the connection of a page that was reloaded
    await fetch(restUrl(`hosts/${t.id}`), { method: 'DELETE', headers: ADMIN });
    await until(() => expect(present).toContain(false));
    await until(() => expect(last()).toBe(true));
    stop();
    await until(() => expect(last()).toBe(false));
    await new Promise((r) => setTimeout(r, 300));
    expect(last()).toBe(false);
  });
});
