import { describe, expect, it } from 'vitest';
import { CoinWorld, toCoins, coinRadius, type Denom } from './coinPhysics';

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
