import { describe, expect, it, vi } from 'vitest';
import type { SyncChannel } from './channel';
import {
  HOSTED_ROOM_KEY,
  clearHostedRoom,
  endHosting,
  identityKey,
  isRoomId,
  loadHostedRoom,
  loadIdentity,
  loadMe,
  loadTurnSound,
  newRoomId,
  parseWatchHash,
  saveHostedRoom,
  saveIdentity,
  saveMe,
  saveTurnSound,
  watchUrl,
  type KeyValueStorage,
} from './room';

const memoryStorage = (): KeyValueStorage => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

const throwingStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error('no');
  },
  setItem: () => {
    throw new Error('no');
  },
  removeItem: () => {
    throw new Error('no');
  },
};

const ID = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';

const fakeChannel = (closeRoom: SyncChannel['closeRoom'] = async () => {}): SyncChannel => ({
  watchConnection: () => () => {},
  publish: vi.fn(async () => {}),
  closeRoom: vi.fn(closeRoom),
  watch: vi.fn(() => () => {}),
  watchProposals: () => () => {},
  answerProposal: async () => {},
  watchViewers: () => () => {},
  sendProposal: async () => {},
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
});

describe('room ids', () => {
  it('new room ids are distinct version-4 GUIDs', () => {
    const a = newRoomId();
    const b = newRoomId();
    expect(isRoomId(a)).toBe(true);
    expect(isRoomId(b)).toBe(true);
    expect(a).not.toBe(b);
  });

  it('isRoomId rejects anything else', () => {
    expect(isRoomId('')).toBe(false);
    expect(isRoomId('abc')).toBe(false);
    expect(isRoomId(ID.slice(0, -1))).toBe(false);
    expect(isRoomId('3f2b8c1e-5a4d-1e6f-9b7a-1c2d3e4f5a6b')).toBe(false);
    expect(isRoomId(ID.toUpperCase())).toBe(true);
  });
});

describe('links', () => {
  it('watchUrl puts the room after the hash under the app base', () => {
    expect(watchUrl(ID, 'https://x.github.io/7-e-Mezzo/')).toBe(`https://x.github.io/7-e-Mezzo/#/partecipa/${ID}`);
  });

  it('parseWatchHash', () => {
    expect(parseWatchHash(`#/partecipa/${ID}`)).toEqual({ kind: 'watch', roomId: ID });
    expect(parseWatchHash(`#/partecipa/${ID.toUpperCase()}`)).toEqual({ kind: 'watch', roomId: ID });
    expect(parseWatchHash('#/partecipa')).toEqual({ kind: 'invalid' });
    expect(parseWatchHash('#/partecipa/xyz')).toEqual({ kind: 'invalid' });
    expect(parseWatchHash(`#/partecipazione/${ID}`)).toEqual({ kind: 'invalid' });
    // '#/guarda' is what links sent before the rename say
    expect(parseWatchHash('')).toEqual({ kind: 'none' });
    expect(parseWatchHash('#')).toEqual({ kind: 'none' });
    expect(parseWatchHash('#/')).toEqual({ kind: 'none' });
    expect(parseWatchHash(`#/guarda/${ID}`)).toEqual({ kind: 'watch', roomId: ID });
    expect(parseWatchHash(`#/guarda/${ID.toUpperCase()}`)).toEqual({ kind: 'watch', roomId: ID });
    expect(parseWatchHash('#foo')).toEqual({ kind: 'none' });
    expect(parseWatchHash('#/altro')).toEqual({ kind: 'none' });
    expect(parseWatchHash('#/guarda')).toEqual({ kind: 'invalid' });
    expect(parseWatchHash('#/guarda/')).toEqual({ kind: 'invalid' });
    expect(parseWatchHash('#/guarda/xyz')).toEqual({ kind: 'invalid' });
    expect(parseWatchHash(`#/guarda/${ID}/extra`)).toEqual({ kind: 'invalid' });
  });
});

describe('device memory', () => {
  it('hosted room round-trips and clears', () => {
    const s = memoryStorage();
    expect(loadHostedRoom(s)).toBeNull();
    saveHostedRoom(ID, s);
    expect(loadHostedRoom(s)).toBe(ID);
    clearHostedRoom(s);
    expect(loadHostedRoom(s)).toBeNull();
  });

  it('loadHostedRoom ignores a value that is not a GUID', () => {
    const s = memoryStorage();
    s.setItem(HOSTED_ROOM_KEY, 'not-a-guid');
    expect(loadHostedRoom(s)).toBeNull();
  });

  it('identity is remembered per room', () => {
    const s = memoryStorage();
    saveIdentity(ID, 'p1', s);
    expect(loadIdentity(ID, s)).toBe('p1');
    expect(loadIdentity(newRoomId(), s)).toBeNull();
    expect(identityKey(ID)).toBe('7-e-mezzo:chi-sei:' + ID);
  });

  it('storage that throws never breaks anything', () => {
    expect(loadHostedRoom(throwingStorage)).toBeNull();
    expect(() => saveHostedRoom(ID, throwingStorage)).not.toThrow();
    expect(() => clearHostedRoom(throwingStorage)).not.toThrow();
    expect(loadIdentity(ID, throwingStorage)).toBeNull();
    expect(() => saveIdentity(ID, 'p1', throwingStorage)).not.toThrow();
    return expect(endHosting(fakeChannel(), throwingStorage)).resolves.toBeUndefined();
  });
});

describe('endHosting', () => {
  it('closes the stored room and forgets it', async () => {
    const s = memoryStorage();
    saveHostedRoom(ID, s);
    const ch = fakeChannel();
    await endHosting(ch, s);
    expect(ch.closeRoom).toHaveBeenCalledWith(ID);
    expect(loadHostedRoom(s)).toBeNull();
  });

  it('endHosting forgets the room before the close settles', () => {
    const s = memoryStorage();
    saveHostedRoom(ID, s);
    const ch = fakeChannel(() => new Promise<void>(() => {}));
    void endHosting(ch, s);
    expect(loadHostedRoom(s)).toBeNull();
    expect(ch.closeRoom).toHaveBeenCalledWith(ID);
  });

  it('endHosting with no stored room does nothing', async () => {
    const ch = fakeChannel();
    await endHosting(ch, memoryStorage());
    expect(ch.closeRoom).not.toHaveBeenCalled();
  });

  it('endHosting forgets the room even when the channel refuses to close it', async () => {
    const s = memoryStorage();
    saveHostedRoom(ID, s);
    await endHosting(
      fakeChannel(async () => {
        throw new Error('refused');
      }),
      s,
    );
    expect(loadHostedRoom(s)).toBeNull();
  });

  it('endHosting with no channel still forgets the room', async () => {
    const s = memoryStorage();
    saveHostedRoom(ID, s);
    await endHosting(null, s);
    expect(loadHostedRoom(s)).toBeNull();
  });
});

describe('turn sound', () => {
  it('is on until turned off, and stays off', () => {
    const storage = memoryStorage();
    expect(loadTurnSound(storage)).toBe(true);
    saveTurnSound(false, storage);
    expect(loadTurnSound(storage)).toBe(false);
    saveTurnSound(true, storage);
    expect(loadTurnSound(storage)).toBe(true);
  });

  it('is on where storage is refused', () => {
    expect(() => saveTurnSound(false, throwingStorage)).not.toThrow();
    expect(loadTurnSound(throwingStorage)).toBe(true);
  });
});

describe('who the table phone belongs to', () => {
  it('is nobody until said, is remembered, and can be taken back', () => {
    const storage = memoryStorage();
    expect(loadMe(storage)).toBeNull();
    saveMe('p2', storage);
    expect(loadMe(storage)).toBe('p2');
    saveMe(null, storage);
    expect(loadMe(storage)).toBeNull();
  });

  it('storage that refuses is not an error', () => {
    expect(loadMe(throwingStorage)).toBeNull();
    expect(() => saveMe('p2', throwingStorage)).not.toThrow();
    expect(() => saveMe(null, throwingStorage)).not.toThrow();
  });
});
