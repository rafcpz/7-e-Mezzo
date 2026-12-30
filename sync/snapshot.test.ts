import { describe, it, expect, vi } from 'vitest';
import {
  buildSnapshot,
  serializeSnapshot,
  parseSnapshot,
  isExpired,
  RECENT_LOGS,
  SNAPSHOT_MAX_AGE_MS,
  SNAPSHOT_MAX_CHARS,
  SNAPSHOT_VERSION,
  ViewSnapshot,
} from './snapshot';
import { createGameStore, GameStore } from '../gameStore';
import { createGameState, DEFAULT_RULES, isAllInAllowed } from '../gameState';
import { isApproximatelyZero } from '../balances';
import { minimumBet } from '../tavolo/bet';
import { newCards } from '../carte/hand';
import { buildTable } from './tableView';
import { GameLog, GameState, SavedGame } from '../types';

const NAMES = ['Anna', 'Bruno', 'Carla'];

const baseState = (names: string[] = NAMES): GameState => {
  let n = 0;
  return createGameState(names, 0.2, DEFAULT_RULES, () => `p${++n}`);
};

const setup = (names: string[] = NAMES): GameStore => {
  let k = 0;
  const initial: SavedGame = { version: 1, state: baseState(names), history: [] };
  return createGameStore(initial, { save: vi.fn(), newId: () => `id${++k}`, now: () => 1000 + k });
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

const FIELDS = [
  'v', 'seq', 'at', 'ante', 'pot', 'giro', 'giriPerDealer', 'roundActive', 'dealerId',
  'challengerId', 'allInAllowed', 'minBet', 'players', 'recent', 'stats',
].sort();

const sample = (): ViewSnapshot => {
  const store = setup();
  const challenger = store.getState().collectAntes();
  store.getState().playHand(challenger, 0.2, 'dealer');
  return buildSnapshot(store.getState().state, challenger, 7, 123456);
};

describe('buildSnapshot', () => {
  it('balances and pot in the snapshot add up to zero after antes and hands', () => {
    const store = setup();
    const challenger = store.getState().collectAntes();
    store.getState().playHand(challenger, 0.4, 'player');
    const snap = buildSnapshot(store.getState().state, challenger, 1, 1000);
    expect(snap.pot).toBeGreaterThan(0);
    expect(isApproximatelyZero(sum(snap.players.map((p) => p.balance)) + snap.pot)).toBe(true);
    expect(snap.players.some((p) => p.balance !== 0)).toBe(true);
  });

  it('a sbancato shows its amount once, on the winning hand and not on the banner', () => {
    const store = setup();
    const challenger = store.getState().collectAntes();
    store.getState().playHand(challenger, 0.6, 'player');
    const { recent } = buildSnapshot(store.getState().state, '', 1, 1);
    expect(recent[0].message).toMatch(/^SBANCATO!/);
    expect(recent[0]).not.toHaveProperty('amount');
    expect(recent.filter((l) => l.amount === 0.6).map((l) => l.message)).toEqual(['Bruno vince la mano contro il banco']);
  });

  it("a lost hand is negative for the viewer, like the loser's balance", () => {
    const store = setup();
    const challenger = store.getState().collectAntes();
    store.getState().playHand(challenger, 0.4, 'dealer');
    const { recent } = buildSnapshot(store.getState().state, challenger, 1, 1);
    expect(recent[0]).toMatchObject({ message: 'Bruno perde. Paga al piatto', amount: -0.4 });
    expect(recent[1]).toMatchObject({ type: 'ante', amount: -0.6 });
  });

  it('lists every player in table order, including those who left', () => {
    const state = baseState();
    const withAway: GameState = {
      ...state,
      players: state.players.map((p) => (p.id === 'p2' ? { ...p, away: true } : p)),
      logs: [
        { id: 'l1', timestamp: 1, message: '', type: 'ante', amount: 0.6, movements: [
          { playerId: 'p1', amount: -0.2 }, { playerId: 'p2', amount: -0.2 }, { playerId: 'p3', amount: -0.2 },
        ] },
      ],
      pot: 0.6,
    };
    const snap = buildSnapshot(withAway, '', 1, 1);
    expect(snap.players.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
    const bruno = snap.players[1];
    expect(bruno.away).toBe(true);
    expect(bruno.balance).toBe(-0.2);
    expect(snap.players[0].away).toBe(false);
    expect(snap.players[0].isDealer).toBe(true);
  });

  it('marks who already played against the dealer in this giro', () => {
    const store = setup();
    const challenger = store.getState().collectAntes();
    store.getState().playHand(challenger, 0.2, 'dealer');
    const snap = buildSnapshot(store.getState().state, '', 1, 1);
    expect(snap.players.filter((p) => p.played).map((p) => p.id)).toEqual([challenger]);
  });

  it('keeps only the latest ten log entries, newest first', () => {
    const logs: GameLog[] = Array.from({ length: 25 }, (_, i) => ({
      id: `log-${25 - i}`, // newest first, as the store keeps them
      timestamp: 25 - i,
      message: `m${25 - i}`,
      type: 'info' as const,
    }));
    const snap = buildSnapshot({ ...baseState(), logs }, '', 1, 1);
    expect(snap.recent).toHaveLength(RECENT_LOGS);
    expect(snap.recent.map((l) => l.id)).toEqual(logs.slice(0, 10).map((l) => l.id));
    expect(snap.recent[0].id).toBe('log-25');
  });

  it('an empty challenger id becomes null', () => {
    const state = baseState();
    expect(buildSnapshot(state, '', 1, 1).challengerId).toBeNull();
    expect(buildSnapshot(state, 'p2', 1, 1).challengerId).toBe('p2');
  });

  it('carries the rules a viewer needs', () => {
    const store = setup();
    const challenger = store.getState().collectAntes();
    const state = store.getState().state;
    const snap = buildSnapshot(state, challenger, 3, 99);
    expect(snap.v).toBe(SNAPSHOT_VERSION);
    expect(snap.seq).toBe(3);
    expect(snap.at).toBe(99);
    expect(snap.allInAllowed).toBe(isAllInAllowed(state));
    expect(snap.minBet).toBe(minimumBet(state.ante, state.pot));
    expect(snap.giro).toBe(state.gameRound);
    expect(snap.ante).toBe(state.ante);
    expect(snap.pot).toBe(state.pot);
    expect(snap.roundActive).toBe(state.roundActive);
    expect(snap.dealerId).toBe(state.currentDealerId);
    expect(snap.giriPerDealer).toBeNull();
    const limited = buildSnapshot({ ...state, rules: { allowAllInFirstGiro: true, giriPerDealer: 3 }, gameRound: 2 }, '', 1, 1);
    expect(limited.giriPerDealer).toBe(3);
    expect(limited.allInAllowed).toBe(true);
  });

  it('never leaks internal state', () => {
    const snap = sample();
    expect(Object.keys(snap).sort()).toEqual(FIELDS);
    const json = serializeSnapshot(snap);
    for (const forbidden of ['"history"', '"firstDealerId"', '"playersPlayedThisRound"', '"movements"']) {
      expect(json).not.toContain(forbidden);
    }
  });

  it('a table of 12 players with long names stays under SNAPSHOT_MAX_CHARS', () => {
    const names = Array.from({ length: 12 }, (_, i) => `${'N'.repeat(19)}${i % 10}`);
    const state = baseState(names);
    const logs: GameLog[] = Array.from({ length: 30 }, (_, i) => ({
      id: `3f2b8c1e-0000-4000-8000-${String(i).padStart(12, '0')}`,
      timestamp: 1_800_000_000_000 + i,
      message: `${names[i % 12]} perde 12,50 € contro il banco di ${names[0]}`,
      amount: -12.5,
      type: 'loss' as const,
    }));
    const snap = buildSnapshot({ ...state, logs, pot: 123.45 }, 'p2', 99999, 1_800_000_000_000);
    expect(snap.players).toHaveLength(12);
    expect(snap.recent).toHaveLength(10);
    expect(serializeSnapshot(snap).length).toBeLessThan(SNAPSHOT_MAX_CHARS);
  });
});

describe('parseSnapshot', () => {
  it('parse round-trips a built snapshot', () => {
    const snap = sample();
    const parsed = parseSnapshot(serializeSnapshot(snap));
    expect(parsed).toEqual({ ok: true, snapshot: snap });
  });

  it('round-trips null ids and an empty table history', () => {
    const snap = buildSnapshot(baseState(), '', 0, 0);
    expect(parseSnapshot(serializeSnapshot(snap))).toEqual({ ok: true, snapshot: snap });
  });

  it('parse rejects what is not a snapshot', () => {
    const good = JSON.parse(serializeSnapshot(sample()));
    const invalid = { ok: false, reason: 'invalid' };
    expect(parseSnapshot('not json {')).toEqual(invalid);
    expect(parseSnapshot('null')).toEqual(invalid);
    expect(parseSnapshot('[]')).toEqual(invalid);
    expect(parseSnapshot('"text"')).toEqual(invalid);
    expect(parseSnapshot('{}')).toEqual(invalid);
    const { v: _v, ...noVersion } = good;
    expect(parseSnapshot(JSON.stringify(noVersion))).toEqual(invalid);
    expect(parseSnapshot(JSON.stringify({ ...good, players: 'x' }))).toEqual(invalid);
    expect(parseSnapshot(JSON.stringify({ ...good, players: [{ ...good.players[0], balance: '1' }] }))).toEqual(invalid);
    expect(parseSnapshot(JSON.stringify({ ...good, players: [null] }))).toEqual(invalid);
    expect(parseSnapshot(JSON.stringify({ ...good, recent: [{ ...good.recent[0], type: 'boh' }] }))).toEqual(invalid);
    expect(parseSnapshot(JSON.stringify({ ...good, recent: 'x' }))).toEqual(invalid);
    expect(parseSnapshot(JSON.stringify({ ...good, dealerId: 5 }))).toEqual(invalid);
    expect(parseSnapshot(JSON.stringify({ ...good, allInAllowed: 'sì' }))).toEqual(invalid);
    // NaN is serialized by JSON.stringify as null
    expect(parseSnapshot(JSON.stringify({ ...good, pot: NaN }))).toEqual(invalid);
    expect(parseSnapshot(JSON.stringify({ ...good, seq: Infinity }))).toEqual(invalid);
  });

  it('parse drops unknown fields', () => {
    const good = JSON.parse(serializeSnapshot(sample()));
    const parsed = parseSnapshot(JSON.stringify({ ...good, extra: 1, players: good.players.map((p: object) => ({ ...p, secret: 'x' })) }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(Object.keys(parsed.snapshot).sort()).toEqual(FIELDS);
      expect(Object.keys(parsed.snapshot.players[0]).sort()).toEqual(['away', 'balance', 'id', 'isDealer', 'name', 'played']);
    }
  });

  it('parse flags the cards of before the redda, which counted another wild card', () => {
    expect(parseSnapshot(JSON.stringify({ v: 2, anything: true }))).toEqual({ ok: false, reason: 'older' });
  });

  it('parse flags a newer format', () => {
    expect(parseSnapshot(JSON.stringify({ v: 4, anything: true }))).toEqual({ ok: false, reason: 'newer' });
    expect(parseSnapshot(JSON.stringify({ ...JSON.parse(serializeSnapshot(sample())), v: 4 }))).toEqual({ ok: false, reason: 'newer' });
    expect(parseSnapshot(JSON.stringify({ v: 0 }))).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('isExpired', () => {
  it('isExpired is true after twelve hours and false before', () => {
    const snap = buildSnapshot(baseState(), '', 1, 1_000_000);
    expect(isExpired(snap, 1_000_000)).toBe(false);
    expect(isExpired(snap, 1_000_000 + SNAPSHOT_MAX_AGE_MS - 1)).toBe(false);
    expect(isExpired(snap, 1_000_000 + SNAPSHOT_MAX_AGE_MS + 1)).toBe(true);
    expect(SNAPSHOT_MAX_AGE_MS).toBe(12 * 60 * 60 * 1000);
  });
});

describe("the dealer's change of a proposed bet", () => {
  const change = { playerId: 'p2', proposedCents: 40, amountCents: 30 };
  // p1 deals, p2 is up
  const open = () => {
    const store = setup();
    const challenger = store.getState().collectAntes();
    return { state: store.getState().state, challenger };
  };

  it('travels with the turn of the player it is about, and only then', () => {
    const { state, challenger } = open();
    expect(buildSnapshot(state, challenger, 1, 1, change).betChange).toEqual(change);
    expect(buildSnapshot(state, 'p3', 1, 1, change)).not.toHaveProperty('betChange');
    expect(buildSnapshot({ ...state, roundActive: false }, challenger, 1, 1, change)).not.toHaveProperty('betChange');
    expect(buildSnapshot(state, challenger, 1, 1, null)).not.toHaveProperty('betChange');
    expect(buildSnapshot(state, challenger, 1, 1)).not.toHaveProperty('betChange');
  });

  it('betCents: what is being bet, only while a round is open, and dropped alone when malformed', () => {
    const store = setup();
    const challenger = store.getState().collectAntes();
    const { state } = store.getState();
    const s = buildSnapshot(state, challenger, 1, 1, null, undefined, 40);
    expect(s.betCents).toBe(40);
    expect(parseSnapshot(serializeSnapshot(s))).toEqual({ ok: true, snapshot: s });
    for (const none of [0, undefined]) expect(buildSnapshot(state, challenger, 1, 1, null, undefined, none)).not.toHaveProperty('betCents');
    expect(buildSnapshot({ ...state, roundActive: false }, challenger, 1, 1, null, undefined, 40)).not.toHaveProperty('betCents');
    const { betCents: _, ...plain } = s;
    for (const bad of ['40', -1, 1.5, null]) {
      expect(parseSnapshot(JSON.stringify({ ...s, betCents: bad }))).toEqual({ ok: true, snapshot: plain });
    }
  });

  it('coins: the pieces in the plate, only when they are worth the pot, and dropped alone when malformed', () => {
    const store = setup();
    const challenger = store.getState().collectAntes(); // 0,60 in the pot
    const { state } = store.getState();
    const s = buildSnapshot(state, challenger, 1, 1, null, null, null, [20, 20, 20]);
    expect(s.coins).toEqual([20, 20, 20]);
    expect(parseSnapshot(serializeSnapshot(s))).toEqual({ ok: true, snapshot: s });
    for (const none of [null, [], [50]] as const) expect(buildSnapshot(state, challenger, 1, 1, null, null, null, none && [...none])).not.toHaveProperty('coins');
    const { coins: _, ...plain } = s;
    for (const bad of ['60', 60, null, {}, [], [50], [30, 30], ['20', 20, 20], [60], [80, -20]]) {
      expect(parseSnapshot(JSON.stringify({ ...s, coins: bad })), JSON.stringify(bad)).toEqual({ ok: true, snapshot: plain });
    }
  });

  it('survives the round trip', () => {
    const { state, challenger } = open();
    const parsed = parseSnapshot(serializeSnapshot(buildSnapshot(state, challenger, 1, 1, change)));
    expect(parsed.ok && parsed.snapshot.betChange).toEqual(change);
  });

  it('a malformed one is ignored, not the whole snapshot', () => {
    const { state, challenger } = open();
    const bad = [
      null, 1, 'x', [], {},
      { ...change, playerId: 2 },
      { ...change, amountCents: '30' },
      { ...change, proposedCents: 0.5 },
      { ...change, amountCents: -1 },
    ];
    for (const betChange of bad) {
      const parsed = parseSnapshot(JSON.stringify({ ...buildSnapshot(state, challenger, 1, 1), betChange }));
      expect(parsed.ok, JSON.stringify(betChange)).toBe(true);
      expect(parsed.ok && parsed.snapshot).not.toHaveProperty('betChange');
    }
  });
});

describe('the table of a game with the app\'s cards', () => {
  const table = () => buildTable(newCards(() => 0), 'p1', 'p2', []);

  it('makes it version 3 and survives the round trip', () => {
    const snap = buildSnapshot(baseState(), 'p2', 1, 1, null, table());
    expect(snap.v).toBe(3);
    expect(parseSnapshot(serializeSnapshot(snap))).toEqual({ ok: true, snapshot: snap });
  });

  it('says whether the 4s can be burned: the rule, and only with the cards', () => {
    const state = { ...baseState(), rules: { ...baseState().rules, burnFours: true } };
    const snap = buildSnapshot(state, 'p2', 1, 1, null, table());
    expect(snap.burnFours).toBe(true);
    expect(parseSnapshot(serializeSnapshot(snap))).toEqual({ ok: true, snapshot: snap });
    expect(buildSnapshot(state, 'p2', 1, 1).burnFours).toBeUndefined();
    expect(buildSnapshot(baseState(), 'p2', 1, 1, null, table()).burnFours).toBeUndefined();
  });

  it('with a real deck nothing changes', () => {
    const json = serializeSnapshot(buildSnapshot(baseState(), 'p2', 1, 1));
    expect(json.startsWith('{"v":1,"seq":1,')).toBe(true);
    expect(json).not.toContain('table');
    expect(serializeSnapshot(buildSnapshot(baseState(), 'p2', 1, 1, null, null))).toBe(json);
  });

  it('version 2 without a valid table is invalid', () => {
    const snap = JSON.parse(serializeSnapshot(buildSnapshot(baseState(), 'p2', 1, 1, null, table())));
    for (const bad of [undefined, null, {}, { ...snap.table, left: 'x' }]) {
      expect(parseSnapshot(JSON.stringify({ ...snap, table: bad }))).toEqual({ ok: false, reason: 'invalid' });
    }
  });

  it("says who the app moves, and leaves the others as they were", () => {
    const state = createGameState(['Anna', { name: 'Gino', bot: true }], 0.2);
    const parsed = parseSnapshot(serializeSnapshot(buildSnapshot(state, '', 1, 1)));
    expect(parsed.ok && parsed.snapshot.players.map((p) => p.bot)).toEqual([undefined, true]);
    expect(parsed.ok && 'bot' in parsed.snapshot.players[0]).toBe(false);
  });
});
