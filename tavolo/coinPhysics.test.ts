import { describe, expect, it } from 'vitest';
import { CoinWorld, toCoins, drawableCents, MAX_COINS, coinRadius, type Denom } from './coinPhysics';

// Deterministic random numbers so the tests always see the same throws
function seeded(seed = 1) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const settle = (w: CoinWorld, seconds = 6) => { for (let t = 0; t < seconds; t += 1 / 120) w.step(1 / 120); };

describe('toCoins', () => {
  it('uses the fewest real coins', () => {
    expect(toCoins(130)).toEqual([100, 20, 10]);
    expect(toCoins(388)).toEqual([200, 100, 50, 20, 10, 5, 2, 1]);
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
});

describe('drawableCents and compact', () => {
  const inside = (w: CoinWorld) => { for (const c of w.coins) expect(Math.hypot(c.x, c.y) + c.r).toBeLessThanOrEqual(.82 + 1e-9); };

  it('drawableCents shows everything up to 40 coins', () => {
    expect(drawableCents(130)).toBe(130);
    expect(drawableCents(10000)).toBe(8000);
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

  it('compact caps a pot beyond 80 €', () => {
    const w = new CoinWorld(seeded(5));
    w.place(Array(45).fill(200) as Denom[]);
    w.compact();
    expect(w.pile()).toHaveLength(40);
    expect(w.pileCents()).toBe(8000);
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
