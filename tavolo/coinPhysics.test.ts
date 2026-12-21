import { describe, expect, it } from 'vitest';
import { CoinWorld, toCoins, drawableCents, isNote, MAX_COINS, coinRadius, type Denom } from './coinPhysics';

// Deterministic random numbers so the tests always see the same throws
function seeded(seed = 1) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const settle = (w: CoinWorld, seconds = 6) => { for (let t = 0; t < seconds; t += 1 / 120) w.step(1 / 120); };

describe('toCoins', () => {
  it('uses the fewest real coins', () => {
    expect(toCoins(130)).toEqual([100, 20, 10]);
    expect(toCoins(388)).toEqual([200, 100, 50, 20, 10, 5, 2, 1]);
  });

  it('uses 5 € and 10 € banknotes for larger amounts', () => {
    expect(toCoins(1500)).toEqual([1000, 500]);
    expect(toCoins(1388)).toEqual([1000, 200, 100, 50, 20, 10, 5, 2, 1]);
    expect(toCoins(400)).toEqual([200, 200]);
  });
});

describe('CoinWorld', () => {
  it('lands every thrown coin inside the plate and comes to rest', () => {
    const w = new CoinWorld(seeded());
    w.throwIn([20, 20, 20, 20, 20, 200, 200, 50, 100, 10], { x: 0, y: 2.4 });
    settle(w);
    expect(w.isIdle()).toBe(true);
    expect(w.pileCents()).toBe(5 * 20 + 400 + 50 + 100 + 10);
    for (const c of w.coins) expect(Math.hypot(c.x, c.y) + c.r).toBeLessThanOrEqual(.82 + 1e-9);
  });

  it('keeps 40 coins inside the plate', () => {
    const w = new CoinWorld(seeded(7));
    w.throwIn(Array(40).fill(20) as Denom[], { x: 0, y: 2.4 }, .02);
    settle(w, 10);
    for (const c of w.coins) expect(Math.hypot(c.x, c.y)).toBeLessThanOrEqual(.82 - coinRadius(20) + 1e-9);
    expect(w.isIdle()).toBe(true);   // a crowded plate must still go quiet, or the animation never sleeps
  });

  it('takes an exact amount with the coins that are there', () => {
    const w = new CoinWorld(seeded());
    w.place([20, 20, 20, 20, 20]);
    const taken = w.takeFromPile(40);
    expect(taken.map(c => c.d)).toEqual([20, 20]);
    w.remove(taken);
    expect(w.pileCents()).toBe(60);
  });

  it('makes change when no coins add up to the amount', () => {
    const w = new CoinWorld(seeded());
    w.place([20, 20, 20, 20, 20]);
    const taken = w.takeFromPile(50);
    expect(taken.reduce((s, c) => s + c.d, 0)).toBe(50);
    w.remove(taken);
    expect(w.pileCents()).toBe(50);
  });

  it('removes coins sent out once they reach the target', () => {
    const w = new CoinWorld(seeded());
    w.place([50, 20]);
    w.sendOut(w.takeFromPile(70), () => ({ x: 1, y: 2 }));
    settle(w, 2);
    expect(w.coins).toHaveLength(0);
    expect(w.isIdle()).toBe(true);
  });

  it('throws banknotes: they flutter in, lie flat inside the plate and the world goes idle', () => {
    const w = new CoinWorld(seeded());
    w.throwIn([1000, 500], { x: 0, y: 2.4 });
    w.step(.2);
    expect(w.hasMoving()).toBe(true);
    expect(w.coins.some(c => c.state === 'air' && isNote(c.d))).toBe(true);
    settle(w, 8);
    expect(w.isIdle()).toBe(true);
    expect(w.pileCents()).toBe(1500);
    for (const c of w.coins) {
      expect(c.state).toBe('rest');
      expect(isNote(c.d)).toBe(true);
      expect(c.flip).toBe(0);          // paper settles flat: no wobble, no flip left
      expect(c.wob).toBe(0);
      expect(Math.hypot(c.x, c.y) + c.r).toBeLessThanOrEqual(.82 + 1e-9);
    }
  });

  it('makes change with banknotes when paying from a note', () => {
    const w = new CoinWorld(seeded());
    w.place([1000, 200]);
    const taken = w.takeFromPile(500);
    expect(taken.reduce((s, c) => s + c.d, 0)).toBe(500);
    w.remove(taken);
    expect(w.pileCents()).toBe(700);
  });

  it('hasMoving is true for coins queued, flying, outgoing or settling, false once all rest', () => {
    const w = new CoinWorld(seeded());
    expect(w.hasMoving()).toBe(false);              // empty plate
    w.place([20, 50]);
    expect(w.hasMoving()).toBe(false);              // resting pile
    w.throwIn([20], { x: 0, y: 2.4 });
    expect(w.hasMoving()).toBe(true);               // queued
    w.step(.2);
    expect(w.hasMoving()).toBe(true);               // in the air / landing
    settle(w, 8);
    expect(w.hasMoving()).toBe(false);
    w.sendOut(w.takeFromPile(50), () => ({ x: 1, y: 2 }));
    expect(w.hasMoving()).toBe(true);               // on its way out
    settle(w, 2);
    expect(w.hasMoving()).toBe(false);
    w.compact();                                    // compacting resting coins does not count as motion
    expect(w.hasMoving()).toBe(false);
  });

  it('dropMoving removes queued, flying and outgoing coins, keeping only the resting pile', () => {
    const w = new CoinWorld(seeded());
    w.place([50, 20, 20]);                         // resting: 90
    w.throwIn([20, 20], { x: 0, y: 2.4 });         // queued, then in the air
    w.step(0.15);
    w.sendOut(w.takeFromPile(50), () => ({ x: 1, y: 2 })); // the 50 is now on its way out
    expect(w.coins.some(c => c.state !== 'rest')).toBe(true);
    w.dropMoving();
    expect(w.coins.every(c => c.state === 'rest')).toBe(true);
    expect(w.coins).toHaveLength(2);
    expect(w.pileCents()).toBe(40);
    settle(w);
    expect(w.isIdle()).toBe(true);                 // nothing lands or flies off afterwards
    expect(w.pileCents()).toBe(40);
  });

  it('syncTo drops coins in motion and shows the requested value', () => {
    const w = new CoinWorld(seeded());
    w.place([50, 20, 20]);                         // resting: 90
    w.throwIn([100, 100], { x: 0, y: 2.4 });       // in flight: must not land after the sync
    w.step(0.1);
    w.syncTo(30);
    expect(w.coins.every(c => c.state === 'rest')).toBe(true);
    expect(w.pileCents()).toBe(30);
    settle(w);
    expect(w.isIdle()).toBe(true);
    expect(w.pileCents()).toBe(30);
  });

  it('syncTo shows an amount with banknotes and coins, without losing value', () => {
    const w = new CoinWorld(seeded());
    w.place([1]);
    w.syncTo(7900);                    // notes and coins for the exact amount, with the 1c coin already there
    expect(w.pileCents()).toBe(7900);
    expect(w.pile().length).toBeLessThanOrEqual(MAX_COINS);
    expect(w.pile().some(c => isNote(c.d))).toBe(true);
    expect(w.coins.every(c => c.state === 'rest')).toBe(true);
  });

  it('syncTo never loses value when the missing amount needs more than 40 pieces before compacting', () => {
    const w = new CoinWorld(seeded());
    w.place([1]);
    // 400 € is 40 × 10 €; the 399,99 € difference alone takes more pieces than the limit
    w.syncTo(40000);
    expect(w.pileCents()).toBe(40000);
    expect(w.pile()).toHaveLength(MAX_COINS);
    expect(w.pile().every(c => isNote(c.d))).toBe(true);
    expect(w.coins.every(c => c.state === 'rest')).toBe(true);
  });
});

describe('drawableCents and compact', () => {
  const inside = (w: CoinWorld) => { for (const c of w.coins) expect(Math.hypot(c.x, c.y) + c.r).toBeLessThanOrEqual(.82 + 1e-9); };

  it('drawableCents shows everything up to 400 € with 40 coins and banknotes', () => {
    expect(drawableCents(130)).toBe(130);
    expect(drawableCents(10000)).toBe(10000);
    expect(drawableCents(50000)).toBe(40000);
  });

  it('compact keeps the value with at most 40 coins', () => {
    const w = new CoinWorld(seeded(3));
    w.place(Array(60).fill(20) as Denom[]);
    w.compact();
    expect(w.pile().length).toBeLessThanOrEqual(MAX_COINS);
    expect(w.pileCents()).toBe(1200);
    settle(w, 8);
    expect(w.isIdle()).toBe(true);
    inside(w);
  });

  it('compact merges a pot beyond 80 € into 5 € and 10 € banknotes, keeping its value', () => {
    const w = new CoinWorld(seeded(5));
    w.place(Array(45).fill(200) as Denom[]);       // 90 €
    w.compact();
    expect(w.pile().length).toBeLessThanOrEqual(MAX_COINS);
    expect(w.pileCents()).toBe(9000);              // 90 € now fits, where coins alone capped at 80 €
    expect(w.pile().some(p => isNote(p.d))).toBe(true);
    settle(w, 8);
    expect(w.isIdle()).toBe(true);
    inside(w);
  });

  it('compact leaves a small pile alone', () => {
    const w = new CoinWorld(seeded());
    w.place([20, 20, 50]);
    const before = [...w.coins];
    w.compact();
    expect(w.coins).toEqual(before);
  });

  it('compact never touches coins that are not at rest', () => {
    const w = new CoinWorld(seeded(2));
    w.place(Array(45).fill(20) as Denom[]);
    w.throwIn(Array(5).fill(20) as Denom[], { x: 0, y: 2.4 });
    const queued = w.coins.filter(c => c.state === 'queued');
    w.compact();
    for (const c of queued) expect(w.coins).toContain(c);
    expect(w.coins.filter(c => c.state === 'rest').length).toBeLessThanOrEqual(MAX_COINS);
    expect(w.pileCents()).toBe(1000);
  });
});
