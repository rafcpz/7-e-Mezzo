import { describe, expect, it } from 'vitest';
import { PlateDirector, flightsSince, nextPieces } from './plateDirector';
import { DENOMS, MAX_COINS, drawableCents, type Denom } from './coinPhysics';
import type { CoinPlateHandle } from './CoinPlate';
import type { GameLog, Movement } from '../types';

let n = 0;
const log = (type: GameLog['type'], movements?: Movement[]): GameLog => ({ id: `l${++n}`, timestamp: n, message: type, type, movements });
// Logs are newest first: prepend
const grow = (prev: GameLog[], ...added: GameLog[]) => [...added.reverse(), ...prev];

const ante = log('ante', [{ playerId: 'a', amount: -0.2 }, { playerId: 'b', amount: -0.2 }]);

interface Call { fn: string; cents?: number; to?: Element | null; pieces?: Denom[] }
function fakePlate() {
  const calls: Call[] = [];
  const pending: { fn: string; cents: number; resolve: () => void }[] = [];
  const hold = (fn: string, cents: number, el?: Element | null) => {
    calls.push({ fn, cents, to: el });
    return new Promise<void>(resolve => pending.push({ fn, cents, resolve }));
  };
  const plate: CoinPlateHandle = {
    throwIn: (c, from) => hold('throwIn', c, from),
    takeOut: (c, to) => hold('takeOut', c, to),
    clear: async () => { calls.push({ fn: 'clear' }); },
    sync: (c, pieces) => { calls.push({ fn: 'sync', cents: c, pieces }); },
  };
  const finishAll = async () => { while (pending.length) { pending.shift()!.resolve(); await tick(); } };
  return { plate, calls, pending, finishAll };
}
const tick = () => new Promise<void>(r => setTimeout(r, 0));
const names = (calls: Call[]) => calls.map(c => `${c.fn}${c.cents !== undefined ? ':' + c.cents : ''}`);
const mk = (plate: CoinPlateHandle, extra = {}) => new PlateDirector(plate, { cardFor: () => null, stagger: 0, ...extra });

describe('flightsSince', () => {
  it('ante → one group of "in" per player', () => {
    expect(flightsSince([], [ante])).toEqual([[
      { kind: 'in', playerId: 'a', cents: 20 }, { kind: 'in', playerId: 'b', cents: 20 },
    ]]);
  });

  it('hand lost → in, hand won → out, closeBank → out to the dealer', () => {
    const lost = log('loss', [{ playerId: 'b', amount: -0.3 }]);
    const won = log('win', [{ playerId: 'b', amount: 0.55 }]);
    const collect = log('collect', [{ playerId: 'a', amount: 1.1 }]);
    const info = log('info');
    const next = grow([ante], lost, info, won, collect);
    expect(flightsSince([ante], next)).toEqual([
      [{ kind: 'in', playerId: 'b', cents: 30 }],
      [{ kind: 'out', playerId: 'b', cents: 55 }],
      [{ kind: 'out', playerId: 'a', cents: 110 }],
    ]);
    expect(flightsSince(next, next)).toEqual([]);
  });

  it('sbancato → one out group (the info entry has no movements)', () => {
    const win = log('win', [{ playerId: 'b', amount: 0.4 }]);
    const info = log('info');
    expect(flightsSince([ante], grow([ante], win, info))).toEqual([[{ kind: 'out', playerId: 'b', cents: 40 }]]);
  });

  it('shorter or replaced log → sync', () => {
    const other = log('ante', [{ playerId: 'a', amount: -0.2 }]);
    const two = grow([ante], other);
    expect(flightsSince(two, [ante])).toBe('sync');
    expect(flightsSince([ante], [other])).toBe('sync');
    expect(flightsSince(two, [log('ante'), log('ante')])).toBe('sync');
  });
});

describe('nextPieces', () => {
  const step = (kind: 'in' | 'out', cents: number) => ({ kind, playerId: 'a', cents });

  it('adds what is thrown in, in real coins, and keeps what was there', () => {
    expect(nextPieces([], [[step('in', 50), step('in', 50), step('in', 50), step('in', 50)]], 200)).toEqual([50, 50, 50, 50]);
    expect(nextPieces([50, 50], [[step('in', 70)]], 170)).toEqual([50, 50, 50, 20]);
  });

  it('takes out the pieces that are there, or changes a bigger one', () => {
    expect(nextPieces([50, 50, 20], [[step('out', 50)]], 70)).toEqual([50, 20]);
    expect(nextPieces([200], [[step('out', 50)]], 150)).toEqual([100, 50]);
  });

  it('an undo puts the amount right starting from what is there', () => {
    expect(nextPieces([50, 50, 20], 'sync', 100)).toEqual([50, 50]);
  });

  it('is always worth the pot, and never more than the plate holds', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let pieces: Denom[] = [], pot = 0;
    for (let i = 0; i < 3000; i++) {
      const out = pot > 0 && rnd(5) < 2;
      const cents = out ? 1 + rnd(pot) : (1 + rnd(i % 50 === 0 ? 3000 : 60)) * 5;
      pot += out ? -cents : cents;
      pieces = nextPieces(pieces, rnd(9) ? [[step(out ? 'out' : 'in', cents)]] : 'sync', pot);
      expect(pieces.reduce((s, d) => s + d, 0)).toBe(drawableCents(pot));
      expect(pieces.length).toBeLessThanOrEqual(MAX_COINS);
      expect(pieces.every(d => DENOMS.includes(d))).toBe(true);
    }
  });
});

describe('PlateDirector', () => {
  it('knows the pieces at once, before any coin has landed', () => {
    const f = fakePlate();
    const d = mk(f.plate);
    d.start({ logs: [], pot: 0 });
    d.update({ logs: [ante], pot: 0.4 });
    expect(d.pieces).toEqual([20, 20]);
    d.update({ logs: [], pot: 0 });
    expect(d.pieces).toEqual([]);
  });

  it('starts from, and ends on, the pieces it is told', async () => {
    const f = fakePlate();
    const d = mk(f.plate);
    d.start({ logs: [], pot: 2, pieces: [100, 50, 50] });
    expect(f.calls).toEqual([{ fn: 'sync', cents: 200, pieces: [100, 50, 50] }]);
    const l1 = log('loss', [{ playerId: 'b', amount: -0.5 }]);
    d.update({ logs: [l1], pot: 2.5, pieces: [200, 50] });
    await tick();
    await f.finishAll();
    await d.idle();
    expect(f.calls[f.calls.length - 1]).toEqual({ fn: 'sync', cents: 250, pieces: [200, 50] });
  });

  it('other pieces with no new move: shown at once, or at the end of what is flying', async () => {
    const f = fakePlate();
    const d = mk(f.plate);
    d.start({ logs: [ante], pot: 0.4 });
    f.calls.length = 0;
    d.update({ logs: [ante], pot: 0.4, pieces: [20, 10, 10] });
    d.update({ logs: [ante], pot: 0.4, pieces: [20, 10, 10] });
    expect(f.calls).toEqual([{ fn: 'sync', cents: 40, pieces: [20, 10, 10] }]);
    const logs = grow([ante], log('loss', [{ playerId: 'b', amount: -0.2 }]));
    d.update({ logs, pot: 0.6, pieces: [20, 20, 10, 10] });
    d.update({ logs, pot: 0.6, pieces: [50, 10] });
    await tick();
    await f.finishAll();
    await d.idle();
    expect(f.calls.slice(1).map(c => c.pieces)).toEqual([undefined, [50, 10]]);
  });

  it('pieces not worth the pot are ignored', () => {
    const d = mk(fakePlate().plate);
    d.start({ logs: [], pot: 2, pieces: [50] });
    expect(d.pieces).toEqual([200]);
  });

  it('start only syncs', async () => {
    const f = fakePlate();
    const d = mk(f.plate);
    d.start({ logs: [ante], pot: 0.4 });
    await d.idle();
    expect(names(f.calls)).toEqual(['sync:40']);
  });

  it('queues moves made during a flight', async () => {
    const f = fakePlate();
    const d = mk(f.plate);
    d.start({ logs: [], pot: 0 });
    f.calls.length = 0;
    const l1 = log('loss', [{ playerId: 'b', amount: -0.3 }]);
    const l2 = log('win', [{ playerId: 'c', amount: 0.2 }]);
    const g1 = grow([], l1);
    d.update({ logs: g1, pot: 0.3 });
    await tick();
    d.update({ logs: grow(g1, l2), pot: 0.1 });
    await tick();
    expect(names(f.calls)).toEqual(['throwIn:30']);   // second hand waits
    f.pending.shift()!.resolve();
    await tick();
    expect(names(f.calls)).toEqual(['throwIn:30', 'takeOut:20']);
    f.pending.shift()!.resolve();
    await d.idle();
    expect(names(f.calls)).toEqual(['throwIn:30', 'takeOut:20', 'sync:10']);
  });

  it('undo mid-flight syncs and drops the queue', async () => {
    const f = fakePlate();
    const d = mk(f.plate);
    const l1 = log('loss', [{ playerId: 'b', amount: -0.3 }]);
    const l2 = log('win', [{ playerId: 'c', amount: 0.2 }]);
    d.start({ logs: [], pot: 0 });
    f.calls.length = 0;
    const g1 = grow([], l1);
    d.update({ logs: g1, pot: 0.3 });
    d.update({ logs: grow(g1, l2), pot: 0.1 });
    await tick();
    expect(names(f.calls)).toEqual(['throwIn:30']);
    d.update({ logs: [], pot: 0 });                       // undo everything
    expect(names(f.calls)).toEqual(['throwIn:30', 'sync:0']);
    await d.idle();                                       // resolves although the throw never lands
    f.pending.shift()!.resolve();                         // stale promise finally lands
    await tick();
    expect(names(f.calls)).toEqual(['throwIn:30', 'sync:0']); // no takeOut, no extra sync
  });

  it('takes out more than is drawn', async () => {
    const f = fakePlate();
    const d = mk(f.plate);
    d.start({ logs: [], pot: 12.5 });
    f.calls.length = 0;
    const win = log('win', [{ playerId: 'b', amount: 12.5 }]);
    d.update({ logs: grow([], win), pot: 0 });
    await tick();
    expect(names(f.calls)).toEqual(['takeOut:1250']);
    await f.finishAll();
    await d.idle();
    expect(names(f.calls)).toEqual(['takeOut:1250', 'sync:0']);
  });

  it('takeOut waits for reveal, then celebrates after landing', async () => {
    const f = fakePlate();
    const order: string[] = [];
    let release!: () => void;
    const d = mk(f.plate, {
      reveal: () => new Promise<void>(r => { release = r; }),
      celebrate: (id: string, c: number) => order.push(`celebrate:${id}:${c}`),
    });
    d.start({ logs: [], pot: 0.5 });
    f.calls.length = 0;
    d.update({ logs: grow([], log('win', [{ playerId: 'b', amount: 0.5 }])), pot: 0 });
    await tick();
    expect(f.calls).toEqual([]);                          // still revealing
    release();
    await tick();
    expect(names(f.calls)).toEqual(['takeOut:50']);
    expect(order).toEqual([]);
    f.pending.shift()!.resolve();
    await d.idle();
    expect(order).toEqual(['celebrate:b:50']);
  });

  it('a failing throw does not wedge the queue: the plate syncs to the pot and later moves still run', async () => {
    const calls: string[] = [];
    let fail = true;
    const plate: CoinPlateHandle = {
      throwIn: async c => { calls.push(`throwIn:${c}`); if (fail) throw new Error('boom'); },
      takeOut: async c => { calls.push(`takeOut:${c}`); },
      clear: async () => {},
      sync: c => { calls.push(`sync:${c}`); },
    };
    const d = mk(plate);
    d.start({ logs: [], pot: 0 });
    calls.length = 0;
    const l1 = log('loss', [{ playerId: 'b', amount: -0.3 }]);
    d.update({ logs: grow([], l1), pot: 0.3 });
    await d.idle();                                 // resolves although the throw failed
    expect(calls).toEqual(['throwIn:30', 'sync:30']);
    fail = false;
    d.update({ logs: grow([l1], log('loss', [{ playerId: 'c', amount: -0.2 }])), pot: 0.5 });
    await d.idle();
    expect(calls).toEqual(['throwIn:30', 'sync:30', 'throwIn:20', 'sync:50']);
  });

  it('a failing step stops its siblings and drops any group queued behind it', async () => {
    const calls: string[] = [];
    let fail = true;
    const plate: CoinPlateHandle = {
      throwIn: async c => { calls.push(`throwIn:${c}`); if (fail) throw new Error('boom'); },
      takeOut: async c => { calls.push(`takeOut:${c}`); },
      clear: async () => {},
      sync: c => { calls.push(`sync:${c}`); },
    };
    const d = mk(plate, { stagger: 20 });
    d.start({ logs: [], pot: 0 });
    calls.length = 0;
    const l1 = log('loss', [{ playerId: 'b', amount: -0.3 }]);
    d.update({ logs: [ante], pot: 0.4 });       // two steps (a, b): the first one fails at once
    d.update({ logs: [l1, ante], pot: 0.7 });  // queued while the first group is still running
    await d.idle();
    await new Promise(r => setTimeout(r, 60));  // let the staggered sibling wake up
    expect(calls).toEqual(['throwIn:20', 'sync:70']); // no throwIn:20 from the sibling after the sync, no replay of l1
    fail = false;
    d.update({ logs: [log('loss', [{ playerId: 'c', amount: -0.5 }]), l1, ante], pot: 1.2 });
    await d.idle();
    expect(calls).toEqual(['throwIn:20', 'sync:70', 'throwIn:50', 'sync:120']);
  });

  it('dispose stops further plate calls', async () => {
    const f = fakePlate();
    const d = mk(f.plate);
    d.start({ logs: [], pot: 0 });
    d.update({ logs: grow([], log('loss', [{ playerId: 'b', amount: -0.3 }])), pot: 0.3 });
    await tick();
    d.dispose();
    f.calls.length = 0;
    f.pending.shift()!.resolve();
    await tick();
    d.update({ logs: [], pot: 0 });
    d.start({ logs: [], pot: 0 });
    await d.idle();
    expect(f.calls).toEqual([]);
  });
});
