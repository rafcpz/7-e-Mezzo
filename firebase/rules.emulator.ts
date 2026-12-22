// Access rules of database.rules.json, checked against the database emulator (`npm run test:rules`).
// Never a real project: the project id is a `demo-` one and every identity is a mock token.
// The tests named "current behaviour" document something the rules allow and we chose to live with.
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  get,
  goOffline,
  goOnline,
  onDisconnect,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  setPriority,
  setWithPriority,
  update,
  type Database,
} from 'firebase/database';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ROOM = '3f2b8c1e-5a4d-4e7b-9c0a-1d2e3f4a5b6c';

let env: RulesTestEnvironment;
let owner: Database; // the dealer's phone
let viewer: Database; // two phones that hold the link
let other: Database;
let anon: Database; // not signed in

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-7emezzo',
    database: { rules: readFileSync(new URL('./database.rules.json', import.meta.url), 'utf8') },
  });
  // The compat instances of the testing library work with the modular functions the app uses.
  const as = (uid: string) => env.authenticatedContext(uid).database() as unknown as Database;
  owner = as('owner');
  viewer = as('viewer');
  other = as('other');
  anon = env.unauthenticatedContext().database() as unknown as Database;
});

beforeEach(() => env.clearDatabase());
afterAll(() => env?.cleanup());

const room = (uid = 'owner', snapshot = '{"v":1}') => ({ owner: uid, snapshot, updatedAt: serverTimestamp() });
const proposal = (extra: Record<string, unknown> = {}) => ({
  playerId: 'p1',
  amountCents: 50,
  seq: 1000,
  at: serverTimestamp(),
  ...extra,
});

const roomRef = (db: Database, path = '') => ref(db, `rooms/${ROOM}${path}`);
const proposalsRef = (db: Database, path = '') => ref(db, `proposals/${ROOM}${path}`);
const viewersRef = (db: Database, path = '') => ref(db, `viewers/${ROOM}${path}`);
const claimsRef = (db: Database, path = '') => ref(db, `claims/${ROOM}${path}`);

const openRoom = () => set(roomRef(owner), room());
const propose = (db: Database, uid: string, extra: Record<string, unknown> = {}) =>
  set(proposalsRef(db, `/${uid}`), proposal(extra));
const announce = (db: Database, uid: string) => set(viewersRef(db, `/${uid}`), serverTimestamp());
/** The phone says it is that player. */
const claim = (db: Database, uid: string, player = 'p1') => set(claimsRef(db, `/${player}`), uid);

/** A room in which `viewer` holds p1, the player of `proposal()`, so that it may propose. */
async function openSeatedRoom() {
  await openRoom();
  await claim(viewer, 'viewer');
}

/** A claim put there with the rules off: one they would refuse, or one in a room as it happens to be. */
async function seedClaim(player: string, uid: string) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await set(ref(ctx.database() as unknown as Database, `claims/${ROOM}/${player}`), uid);
  });
}

/** A room with one claimed player, one proposal and one connected phone. */
async function busyRoom() {
  await openRoom();
  await claim(viewer, 'viewer');
  await propose(viewer, 'viewer');
  await announce(viewer, 'viewer');
}

/** What is stored at `path`, read with the rules off. */
async function stored(path: string): Promise<unknown> {
  let value: unknown;
  await env.withSecurityRulesDisabled(async (ctx) => {
    value = (await get(ref(ctx.database() as unknown as Database, path))).val();
  });
  return value;
}

describe('rooms', () => {
  it('the owner creates and updates the room', async () => {
    await assertSucceeds(openRoom());
    await assertSucceeds(set(roomRef(owner), room('owner', '{"v":2}')));
    await assertSucceeds(set(roomRef(owner, '/snapshot'), '{"v":3}'));
    await assertSucceeds(remove(roomRef(owner)));
  });

  it('another user cannot change or delete it, nor can someone not signed in', async () => {
    await openRoom();
    for (const db of [other, anon]) {
      await assertFails(set(roomRef(db), room('other')));
      await assertFails(set(roomRef(db), room('owner')));
      await assertFails(set(roomRef(db, '/snapshot'), 'x'));
      await assertFails(remove(roomRef(db)));
    }
  });

  it('nobody creates a room without signing in, or in someone else\'s name', async () => {
    await assertFails(set(roomRef(anon), room('owner')));
    await assertFails(set(roomRef(other), room('owner')));
  });

  it('rooms cannot be listed', async () => {
    await openRoom();
    for (const db of [owner, other, anon]) await assertFails(get(ref(db, 'rooms')));
  });

  it('a room is read by whoever knows its code, without signing in', async () => {
    await openRoom();
    expect((await assertSucceeds(get(roomRef(anon, '/snapshot')))).val()).toBe('{"v":1}');
  });

  it('a snapshot of more than 20000 characters is refused', async () => {
    await assertSucceeds(set(roomRef(owner), room('owner', 'x'.repeat(20_000))));
    await assertFails(set(roomRef(owner), room('owner', 'x'.repeat(20_001))));
    await assertFails(set(roomRef(owner, '/snapshot'), 'x'.repeat(20_001)));
  });

  it('a code that is not a GUID v4 is refused', async () => {
    for (const code of ['stanza', ROOM.toUpperCase(), ROOM + '0', '3f2b8c1e-5a4d-1e7b-9c0a-1d2e3f4a5b6c']) {
      await assertFails(set(ref(owner, `rooms/${code}`), room()));
    }
  });

  it('a room has exactly its three fields and keeps its owner', async () => {
    await assertFails(set(roomRef(owner, '/snapshot'), 'x')); // no half rooms through a child
    await assertFails(set(roomRef(owner), { ...room(), extra: 1 }));
    await openRoom();
    await assertFails(set(roomRef(owner, '/extra'), 'x'));
    await assertFails(set(roomRef(owner, '/owner'), 'other'));
    await assertFails(set(roomRef(owner), room('other')));
    await assertFails(remove(roomRef(owner, '/owner')));
  });

  it('current behaviour: after the room is closed, anyone with the code can create it again', async () => {
    await openRoom();
    await remove(roomRef(owner));
    await assertSucceeds(set(roomRef(other), room('other', '{"fake":true}')));
    // ...and as its owner reads what the phones still on the page write there.
    await claim(viewer, 'viewer');
    await propose(viewer, 'viewer');
    await assertSucceeds(get(proposalsRef(other)));
    await assertFails(set(roomRef(owner), room())); // the first owner is locked out
  });
});

describe('proposals', () => {
  it('each phone writes its own, only while the room exists', async () => {
    await seedClaim('p1', 'viewer'); // even with a claim left behind
    await assertFails(propose(viewer, 'viewer'));
    await openRoom();
    await claim(other, 'other', 'p2');
    await assertSucceeds(propose(viewer, 'viewer'));
    await assertSucceeds(propose(other, 'other', { playerId: 'p2' }));
  });

  it('only for the player the phone has claimed', async () => {
    await openRoom();
    await assertFails(propose(viewer, 'viewer')); // nobody holds p1
    await claim(other, 'other');
    await assertFails(propose(viewer, 'viewer')); // another phone does
    await claim(viewer, 'viewer', 'p2');
    await assertFails(propose(viewer, 'viewer'));
    await assertSucceeds(propose(viewer, 'viewer', { playerId: 'p2' }));
    // nor can it move a proposal of its own to another's player
    await assertFails(set(proposalsRef(viewer, '/viewer/playerId'), 'p1'));
    await assertFails(set(proposalsRef(viewer, '/viewer/playerId'), 'p2/x'));
    await assertFails(propose(viewer, 'viewer', { playerId: '' }));
  });

  it('once the claim is gone the phone cannot write its proposal, only withdraw it', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    await remove(claimsRef(viewer, '/p1'));
    await assertFails(propose(viewer, 'viewer', { seq: 2000 }));
    await assertFails(set(proposalsRef(viewer, '/viewer/amountCents'), 100));
    await assertSucceeds(remove(proposalsRef(viewer, '/viewer')));
  });

  it('the owner answers also after the claim is gone, or another phone has it', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    await remove(claimsRef(viewer, '/p1'));
    await assertSucceeds(set(proposalsRef(owner, '/viewer/result'), 'rejected'));
    await claim(other, 'other');
    await assertSucceeds(set(proposalsRef(owner, '/viewer/result'), 'accepted'));
    const answered = await assertSucceeds(
      runTransaction(proposalsRef(owner, '/viewer'), (current) => current && { ...current, result: 'rejected' }, {
        applyLocally: false,
      }),
    );
    expect(answered.committed).toBe(true);
    expect(await stored(`proposals/${ROOM}/viewer/result`)).toBe('rejected');
  });

  it('a phone that is not signed in cannot propose, and nobody writes for another', async () => {
    await openSeatedRoom();
    await assertFails(propose(anon, 'viewer'));
    await assertFails(propose(other, 'viewer'));
    await propose(viewer, 'viewer');
    await assertFails(propose(other, 'viewer'));
    await assertFails(set(proposalsRef(other, '/viewer/amountCents'), 100));
    await assertFails(remove(proposalsRef(other, '/viewer')));
    await assertFails(remove(proposalsRef(other))); // nor the whole list while the room is there
    await assertFails(set(proposalsRef(other), { other: proposal() }));
  });

  it('accepts the values at the limits', async () => {
    await openSeatedRoom();
    await assertSucceeds(propose(viewer, 'viewer', { amountCents: 1 }));
    await assertSucceeds(propose(viewer, 'viewer', { amountCents: 10_000_000 }));
    await claim(viewer, 'viewer', 'x'.repeat(64));
    await assertSucceeds(propose(viewer, 'viewer', { playerId: 'x'.repeat(64) }));
    await assertSucceeds(propose(viewer, 'viewer', { at: Date.now() - 1000 }));
  });

  it.each([
    ['an extra field', { note: 'ciao' }],
    ['a zero amount', { amountCents: 0 }],
    ['a negative amount', { amountCents: -1 }],
    ['half a cent', { amountCents: 0.5 }],
    ['an amount over the limit', { amountCents: 10_000_001 }],
    ['an amount that is not a number', { amountCents: '50' }],
    ['a player id of 65 characters', { playerId: 'x'.repeat(65) }],
    ['a player id that is not a string', { playerId: 7 }],
    ['a time in the future', { at: Date.now() + 60_000 }],
    ['a time that is not a number', { at: 'ora' }],
    ['a seq that is not a number', { seq: '1000' }],
    ['a result, written by the proposer', { result: 'accepted' }],
  ])('refuses %s', async (_what, extra) => {
    await openSeatedRoom();
    // Claimed, also where the rules would not let it be: the refusal is for the field itself
    if ('playerId' in extra) await seedClaim(String(extra.playerId), 'viewer');
    await assertFails(propose(viewer, 'viewer', extra));
  });

  it.each(['playerId', 'amountCents', 'seq', 'at'])('refuses a proposal without %s', async (field) => {
    await openSeatedRoom();
    const value: Record<string, unknown> = proposal();
    delete value[field];
    await assertFails(set(proposalsRef(viewer, '/viewer'), value));
  });

  it('refuses a proposal written one field at a time, or nested', async () => {
    await openSeatedRoom();
    await assertFails(set(proposalsRef(viewer, '/viewer/playerId'), 'p1'));
    await assertFails(set(proposalsRef(viewer, '/viewer'), 'ciao'));
    await propose(viewer, 'viewer');
    await assertFails(set(proposalsRef(viewer, '/viewer/playerId'), { deeper: 'x' }));
    await assertFails(set(proposalsRef(viewer, '/viewer/amountCents'), 0));
    await assertFails(set(proposalsRef(viewer, '/viewer/note'), 'x'));
  });

  it('the proposer cannot write the result', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    await assertFails(set(proposalsRef(viewer, '/viewer/result'), 'accepted'));
    await assertFails(update(proposalsRef(viewer, '/viewer'), { result: 'accepted' }));
    await assertFails(set(proposalsRef(other, '/viewer/result'), 'accepted'));
  });

  it('the owner writes accepted or rejected, on a proposal that is there', async () => {
    await openSeatedRoom();
    await assertFails(set(proposalsRef(owner, '/viewer/result'), 'accepted'));
    await propose(viewer, 'viewer');
    await assertFails(set(proposalsRef(owner, '/viewer/result'), 'other'));
    await assertSucceeds(set(proposalsRef(owner, '/viewer/result'), 'rejected'));
    await assertSucceeds(set(proposalsRef(owner, '/viewer/result'), 'accepted'));
    expect(await stored(`proposals/${ROOM}/viewer/result`)).toBe('accepted');
  });

  it('the owner answers with a transaction on the proposal', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    const answer = (uid: string) =>
      runTransaction(
        proposalsRef(owner, `/${uid}`),
        (current) => (current === null ? null : current.seq === 1000 ? { ...current, result: 'accepted' } : undefined),
        { applyLocally: false },
      );
    expect((await assertSucceeds(answer('viewer'))).committed).toBe(true);
    expect(await stored(`proposals/${ROOM}/viewer/result`)).toBe('accepted');
    await assertSucceeds(answer('other')); // no proposal there: nothing gets created
    expect(await stored(`proposals/${ROOM}/other`)).toBeNull();
  });

  it('a new proposal drops the old result', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    await set(proposalsRef(owner, '/viewer/result'), 'accepted');
    await assertSucceeds(propose(viewer, 'viewer', { seq: 2000, amountCents: 60 }));
    expect(await stored(`proposals/${ROOM}/viewer/result`)).toBeNull();
  });

  it('the owner reads the list, each phone only its own', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    await assertSucceeds(get(proposalsRef(owner)));
    await assertSucceeds(get(proposalsRef(viewer, '/viewer')));
    await assertFails(get(proposalsRef(viewer)));
    for (const db of [other, anon]) {
      await assertFails(get(proposalsRef(db)));
      await assertFails(get(proposalsRef(db, '/viewer')));
    }
    await assertFails(get(ref(owner, 'proposals')));
  });

  it('the owner cannot put a bare value in place of the list', async () => {
    await openSeatedRoom();
    await assertFails(set(proposalsRef(owner), 'x'.repeat(100_000)));
    await assertFails(set(proposalsRef(owner), 1));
  });

  it('current behaviour: the proposer can change an answered proposal and keep its result', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    await set(proposalsRef(owner, '/viewer/result'), 'accepted');
    // Only the proposer's own screen could be fooled: the dealer's phone must go by seq, not result.
    await assertSucceeds(update(proposalsRef(viewer, '/viewer'), { amountCents: 500 }));
    await assertSucceeds(remove(proposalsRef(viewer, '/viewer/result')));
  });

  it('a required field cannot be removed on its own', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    for (const field of ['playerId', 'amountCents', 'seq', 'at']) {
      await assertFails(remove(proposalsRef(viewer, `/viewer/${field}`)));
    }
  });

  it('a proposal is withdrawn by its phone or by the owner, the last one too', async () => {
    await openSeatedRoom();
    await propose(viewer, 'viewer');
    await assertSucceeds(remove(proposalsRef(viewer, '/viewer')));
    await propose(viewer, 'viewer');
    await assertSucceeds(remove(proposalsRef(owner, '/viewer')));
  });

  it('current behaviour: seq has no bounds and at can be any past time', async () => {
    await openSeatedRoom();
    await claim(other, 'other', 'p2');
    // So the dealer's phone must never compare one phone's seq or at against another's.
    await assertSucceeds(propose(viewer, 'viewer', { seq: 1e300, at: 0 }));
    await assertSucceeds(propose(other, 'other', { playerId: 'p2', seq: -1.5, at: -1 }));
  });
});

describe('viewers', () => {
  it('each phone announces itself with the server time', async () => {
    await openRoom();
    await assertSucceeds(announce(viewer, 'viewer'));
    await assertSucceeds(announce(viewer, 'viewer'));
    await assertSucceeds(announce(other, 'other'));
  });

  it('not another phone, not without signing in, not in a room that is not there', async () => {
    await assertFails(announce(viewer, 'viewer'));
    await openRoom();
    await assertFails(announce(viewer, 'other'));
    await assertFails(announce(anon, 'viewer'));
    await announce(viewer, 'viewer');
    await assertFails(remove(viewersRef(other, '/viewer')));
    await assertFails(remove(viewersRef(other)));
  });

  it('holds only a time that is not in the future', async () => {
    await openRoom();
    await assertFails(set(viewersRef(viewer, '/viewer'), Date.now() + 60_000));
    await assertFails(set(viewersRef(viewer, '/viewer'), 'ciao'));
    await assertFails(set(viewersRef(viewer, '/viewer'), { at: 1 }));
    await assertFails(set(viewersRef(viewer, '/viewer/nota'), 'ciao'));
  });

  it('only the owner reads the list', async () => {
    await openRoom();
    await announce(viewer, 'viewer');
    expect(Object.keys((await assertSucceeds(get(viewersRef(owner)))).val())).toEqual(['viewer']);
    for (const db of [viewer, other, anon]) await assertFails(get(viewersRef(db)));
    await assertFails(get(viewersRef(viewer, '/viewer'))); // not even one's own
    await assertFails(get(ref(owner, 'viewers')));
  });

  it('each phone removes its own, even after the room is closed', async () => {
    await openRoom();
    await announce(viewer, 'viewer');
    await announce(other, 'other');
    await remove(roomRef(owner));
    await assertSucceeds(remove(viewersRef(viewer, '/viewer')));
    expect(Object.keys((await stored(`viewers/${ROOM}`)) as object)).toEqual(['other']);
    await openRoom();
    await assertSucceeds(remove(viewersRef(other, '/other'))); // the last one too
  });

  it('onDisconnect can be set before announcing, and removes the phone when the line drops', async () => {
    await openRoom();
    await assertSucceeds(onDisconnect(viewersRef(viewer, '/viewer')).remove());
    await announce(viewer, 'viewer');
    goOffline(viewer);
    try {
      await vi.waitFor(async () => expect(await stored(`viewers/${ROOM}`)).toBeNull(), 5000);
    } finally {
      goOnline(viewer);
    }
  });

  it('the owner cannot put a bare value in place of the list', async () => {
    await openRoom();
    await assertFails(set(viewersRef(owner), 'x'.repeat(100_000)));
    await assertFails(set(viewersRef(owner), 1));
  });
});

describe('claims', () => {
  it('any signed-in phone reads them, nobody else', async () => {
    await openRoom();
    await claim(viewer, 'viewer');
    for (const db of [owner, viewer, other]) {
      expect((await assertSucceeds(get(claimsRef(db)))).val()).toEqual({ p1: 'viewer' });
      await assertSucceeds(get(claimsRef(db, '/p1')));
    }
    await assertFails(get(claimsRef(anon)));
    await assertFails(get(claimsRef(anon, '/p1')));
    await assertFails(get(ref(viewer, 'claims'))); // rooms cannot be found through them
  });

  it('a free player is claimed by a signed-in phone, only while the room exists', async () => {
    await assertFails(claim(viewer, 'viewer'));
    await openRoom();
    await assertFails(claim(anon, 'viewer'));
    await assertSucceeds(claim(viewer, 'viewer'));
    await assertSucceeds(claim(other, 'other', 'p2'));
  });

  it('a taken player can be neither overwritten nor freed by another phone', async () => {
    await openRoom();
    await claim(viewer, 'viewer');
    await assertFails(claim(other, 'other'));
    await assertFails(remove(claimsRef(other, '/p1')));
    await assertFails(set(claimsRef(other, '/p1'), null));
    await assertFails(remove(claimsRef(anon, '/p1')));
    await assertFails(remove(claimsRef(other))); // nor the whole list while the room is there
    await assertFails(set(claimsRef(other), { p1: 'other' }));
    await assertFails(update(claimsRef(other), { p1: 'other', p2: 'other' }));
    expect(await stored(`claims/${ROOM}`)).toEqual({ p1: 'viewer' });
  });

  it('a phone writes its own again, and frees it', async () => {
    await openRoom();
    await claim(viewer, 'viewer');
    await assertSucceeds(claim(viewer, 'viewer'));
    await assertSucceeds(remove(claimsRef(viewer, '/p1')));
    await assertSucceeds(claim(other, 'other'));
    await assertSucceeds(remove(claimsRef(viewer, '/p2'))); // nothing there: nothing happens
  });

  it('holds only the uid of who writes it', async () => {
    await openRoom();
    await assertFails(claim(viewer, 'other'));
    await assertFails(set(claimsRef(viewer, '/p1'), 1));
    await assertFails(set(claimsRef(viewer, '/p1'), true));
    await assertFails(set(claimsRef(viewer, '/p1'), { uid: 'viewer' }));
    await assertFails(set(claimsRef(viewer, '/p1/note'), 'viewer'));
    await claim(viewer, 'viewer');
    await assertFails(set(claimsRef(viewer, '/p1'), 'other')); // nor is it handed over
    await assertFails(claim(owner, 'viewer', 'p2')); // the owner neither
  });

  it('refuses a player id over 64 characters, and a code that is not a GUID v4', async () => {
    await openRoom();
    await assertSucceeds(claim(viewer, 'viewer', 'x'.repeat(64)));
    await assertFails(claim(viewer, 'viewer', 'x'.repeat(65)));
    for (const code of ['stanza', ROOM.toUpperCase()]) {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await set(ref(ctx.database() as unknown as Database, `rooms/${code}`), room());
      });
      await assertFails(set(ref(viewer, `claims/${code}/p1`), 'viewer'));
    }
  });

  it('the owner frees any claim, one or all', async () => {
    await openRoom();
    await claim(viewer, 'viewer');
    await claim(other, 'other', 'p2');
    await assertSucceeds(remove(claimsRef(owner, '/p1')));
    await assertSucceeds(remove(claimsRef(owner)));
    expect(await stored(`claims/${ROOM}`)).toBeNull();
  });

  it('the owner cannot put a bare value in place of the list', async () => {
    await openRoom();
    await assertFails(set(claimsRef(owner), 'x'.repeat(100_000)));
    await assertFails(set(claimsRef(owner), 1));
  });

  it('current behaviour: one phone can hold every player', async () => {
    await openRoom();
    for (const player of ['p1', 'p2', 'p3']) await assertSucceeds(claim(other, 'other', player));
  });

  it('onDisconnect can be set before claiming, and frees the player when the line drops', async () => {
    await openRoom();
    await assertSucceeds(onDisconnect(claimsRef(viewer, '/p1')).remove());
    await claim(viewer, 'viewer');
    goOffline(viewer);
    try {
      await vi.waitFor(async () => expect(await stored(`claims/${ROOM}`)).toBeNull(), 5000);
    } finally {
      goOnline(viewer);
    }
  });

  it('onDisconnect cannot be set on a player another phone holds', async () => {
    await openRoom();
    await claim(viewer, 'viewer');
    await assertFails(onDisconnect(claimsRef(other, '/p1')).remove());
  });
});

describe('closing a room', () => {
  const trees = ['rooms', 'proposals', 'viewers', 'claims'];
  const closeAll = (db: Database) =>
    update(ref(db), Object.fromEntries(trees.map((tree) => [`${tree}/${ROOM}`, null])));

  it('the owner deletes the room, proposals, presence and claims with a single update', async () => {
    await busyRoom();
    await assertSucceeds(closeAll(owner));
    for (const tree of trees) expect(await stored(`${tree}/${ROOM}`)).toBeNull();
  });

  it('works for a room that was never written', async () => {
    await assertSucceeds(closeAll(owner));
  });

  it('nobody else can, and nothing is removed', async () => {
    await busyRoom();
    await assertFails(closeAll(other));
    await assertFails(closeAll(anon));
    for (const tree of trees) expect(await stored(`${tree}/${ROOM}`)).not.toBeNull();
  });

  it('deleting the room first loses the right to read what is left', async () => {
    await busyRoom();
    await remove(roomRef(owner));
    await assertFails(get(proposalsRef(owner)));
    await assertFails(get(viewersRef(owner)));
  });

  it('what is left without a room can only be deleted, by anyone signed in who knows the code', async () => {
    await busyRoom();
    await remove(roomRef(owner));
    for (const db of [owner, other]) {
      await assertFails(get(proposalsRef(db)));
      await assertFails(get(viewersRef(db)));
    }
    await assertFails(propose(viewer, 'viewer', { seq: 2000 }));
    await assertFails(announce(viewer, 'viewer'));
    await assertFails(set(proposalsRef(owner, '/viewer/result'), 'accepted'));
    await assertFails(set(proposalsRef(other, '/viewer'), proposal()));
    await assertFails(remove(proposalsRef(anon)));
    await assertFails(remove(viewersRef(anon)));
    await assertFails(claim(viewer, 'viewer', 'p2'));
    await assertFails(claim(other, 'other'));
    await assertFails(remove(claimsRef(anon)));
    await assertSucceeds(remove(proposalsRef(other)));
    await assertSucceeds(remove(viewersRef(other)));
    await assertSucceeds(remove(claimsRef(other)));
    expect(await stored(`proposals/${ROOM}`)).toBeNull();
    expect(await stored(`viewers/${ROOM}`)).toBeNull();
    expect(await stored(`claims/${ROOM}`)).toBeNull();
  });
});

describe('what the size limits do not stop', () => {
  it('current behaviour: whoever signs in can open any number of rooms and fill their lists', async () => {
    // Rules limit each node, not how many there are: sign-in is anonymous and the config is public.
    for (const n of [1, 2, 3]) {
      const code = ROOM.slice(0, -1) + n;
      await assertSucceeds(set(ref(other, `rooms/${code}`), room('other', 'x'.repeat(20_000))));
      await assertSucceeds(set(ref(other, `proposals/${code}/invented-${n}`), proposal()));
      await assertSucceeds(set(ref(other, `viewers/${code}/invented-${n}`), serverTimestamp()));
      await assertSucceeds(set(ref(other, `claims/${code}/invented-${n}`), 'other'));
    }
  });
});

// A priority is a hidden value of up to 10 MB on any node: size limits do not see it unless a
// validate rule asks. Whoever reads the node downloads it (the dealer's phone reads the lists).
describe('priorities', () => {
  const big = 'x'.repeat(100_000);

  it.each([
    ['a new room', () => setWithPriority(roomRef(owner), room(), big)],
    ['the room', () => setPriority(roomRef(owner), big)],
    ['the owner field', () => setPriority(roomRef(owner, '/owner'), big)],
    ['the snapshot', () => setPriority(roomRef(owner, '/snapshot'), big)],
    ['the update time', () => setPriority(roomRef(owner, '/updatedAt'), big)],
    ['the list of proposals', () => setPriority(proposalsRef(owner), big)],
    ['a proposal', () => setWithPriority(proposalsRef(viewer, '/viewer'), proposal(), big)],
    ['the player id', () => setPriority(proposalsRef(viewer, '/viewer/playerId'), big)],
    ['the amount', () => setPriority(proposalsRef(viewer, '/viewer/amountCents'), big)],
    ['the seq', () => setPriority(proposalsRef(viewer, '/viewer/seq'), big)],
    ['the proposal time', () => setPriority(proposalsRef(viewer, '/viewer/at'), big)],
    ['the result', () => setWithPriority(proposalsRef(owner, '/viewer/result'), 'accepted', big)],
    ['the list of phones', () => setPriority(viewersRef(owner), big)],
    ['a connected phone', () => setWithPriority(viewersRef(viewer, '/viewer'), serverTimestamp(), big)],
    ['the list of claims', () => setPriority(claimsRef(owner), big)],
    ['a claim', () => setWithPriority(claimsRef(viewer, '/p1'), 'viewer', big)],
  ] as const)('cannot be hidden on %s', async (node, write) => {
    if (node !== 'a new room') await busyRoom();
    await assertFails(write());
  });
});
