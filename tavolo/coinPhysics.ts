// Coins in the plate: a small physics model with no DOM, so it can be tested.
// Positions are in plate units: the plate's centre is (0, 0) and its radius is 1.
// z is the height above the plate, in the same units.

export type Denom = 200 | 100 | 50 | 20 | 10 | 5 | 2 | 1;
export const DENOMS: Denom[] = [200, 100, 50, 20, 10, 5, 2, 1];

// Real diameters in mm
export const COIN_MM: Record<Denom, number> = { 200: 25.75, 100: 23.25, 50: 24.25, 20: 22.25, 10: 19.75, 5: 21.25, 2: 18.75, 1: 16.25 };

const PLATE_MM = 240;   // a 24 cm plate
const SCALE = 1.45;     // coins drawn a bit bigger than true scale so they read on a phone
export const coinRadius = (d: Denom) => COIN_MM[d] / PLATE_MM * SCALE;

const G = 9;            // gravity
const BOWL = .5;        // flat part of the well; beyond it the plate slopes back to the centre
const SLOPE = 22;
const WALL = .82;       // where the well meets the rim
const FRICTION = 4.2;
const WOB_DECAY = 4.5;  // how fast a landed coin stops wobbling
const OVERLAP = .84;    // resting coins may overlap a little, like a real pile
const STILL = .35;      // static friction: a coin nearly still for this long stops for good
const WAKE = .05;       // ...until something hits it harder than this

export interface Point { x: number; y: number }

export interface Coin {
  id: number;
  d: Denom;
  r: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  ang: number; spin: number;           // turn about the vertical axis
  flip: number; flipRate: number; flipAxis: number; // turn about a horizontal axis while flying
  side: 'front' | 'back';
  wob: number; wobT: number; phase: number;         // wobble after landing
  layer: number;                       // drawing order of resting coins
  age: number;                         // seconds since it landed
  still: number;                       // seconds spent going nowhere; past STILL it sleeps
  anchor: Point;                       // where it was when it started going nowhere
  state: 'queued' | 'air' | 'rest' | 'out';
  delay: number;                       // seconds before a queued coin is thrown
  launch?: { from: Point; to: Point };
  out?: { from: Point; target: () => Point; k: number; dur: number; h: number; pocketed: boolean };
  alpha: number;
}

export type ImpactKind = 'plate' | 'coin' | 'rattle' | 'pocket';
export interface Impact { kind: ImpactKind; coin: Coin; strength: number }

export const MAX_COINS = 40;

export function toCoins(cents: number, max = MAX_COINS): Denom[] {
  let c = Math.round(cents); const out: Denom[] = [];
  for (const d of DENOMS) while (c >= d && out.length < max) { out.push(d); c -= d; }
  return out;
}

/** What a full plate can show of an amount: the value of its (at most `max`) coins. */
export const drawableCents = (cents: number, max = MAX_COINS) => toCoins(cents, max).reduce((s, d) => s + d, 0);

export function wobbleTilt(c: Coin) { return c.wob ? c.wob * Math.exp(-c.wobT * WOB_DECAY) : 0; }

export class CoinWorld {
  coins: Coin[] = [];
  private seq = 0;
  private layer = 0;

  constructor(private rng: () => number = Math.random) {}

  private rnd(a: number, b: number) { return a + this.rng() * (b - a); }

  private make(d: Denom, props: Partial<Coin>): Coin {
    return {
      id: ++this.seq, d, r: coinRadius(d), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      ang: this.rnd(0, 6.3), spin: 0, flip: 0, flipRate: 0, flipAxis: this.rnd(0, 6.3),
      side: this.rng() < .5 ? 'front' : 'back', wob: 0, wobT: 0, phase: 0, layer: ++this.layer,
      state: 'rest', delay: 0, alpha: 1, age: 0, still: 0, anchor: { x: 0, y: 0 }, ...props,
    };
  }

  /** Coins that are, or are about to be, in the plate. */
  pile() { return this.coins.filter(c => c.state !== 'out'); }
  pileCents() { return this.pile().reduce((s, c) => s + c.d, 0); }
  isIdle() {
    return this.coins.every(c => c.state === 'rest' && c.z <= 0 && c.vz === 0 && !c.wob && (c.still > STILL || (c.vx === 0 && c.vy === 0)));
  }

  /** Throw coins from a point (in plate units) into the plate, one after the other. */
  throwIn(denoms: Denom[], from: Point, stagger = .08) {
    denoms.forEach((d, i) => {
      const a = this.rnd(0, 6.3), rr = Math.sqrt(this.rng()) * .4;
      this.coins.push(this.make(d, { state: 'queued', delay: i * stagger, launch: { from: { x: from.x + this.rnd(-.12, .12), y: from.y }, to: { x: Math.cos(a) * rr, y: Math.sin(a) * rr } } }));
    });
  }

  /** Put coins straight into the plate with no flight (reduced motion, restoring a saved game). */
  place(denoms: Denom[]) {
    denoms.forEach(d => { const a = this.rnd(0, 6.3), rr = Math.sqrt(this.rng()) * .45; this.coins.push(this.make(d, { x: Math.cos(a) * rr, y: Math.sin(a) * rr })); });
  }

  /**
   * Take an amount out of the plate with the coins that are there. When no coins add up
   * to it, a bigger coin is changed like the dealer does: its change lands back in the plate.
   * Returns the coins taken (still in the world, ready for sendOut).
   */
  takeFromPile(cents: number): Coin[] {
    let need = Math.round(cents); const taken: Coin[] = [];
    const pile = this.pile().sort((a, b) => b.d - a.d);
    for (const c of pile) { if (!need) break; if (c.d <= need) { need -= c.d; taken.push(c); } }
    if (need > 0) {
      const big = pile.filter(c => !taken.includes(c) && c.d > need).sort((a, b) => a.d - b.d)[0];
      if (big) {
        this.coins = this.coins.filter(c => c !== big);
        const at = () => ({ x: big.x + this.rnd(-.05, .05), y: big.y + this.rnd(-.05, .05), vz: this.rnd(.6, 1) });
        toCoins(big.d - need).forEach(d => this.coins.push(this.make(d, at())));
        const change = toCoins(need).map(d => this.make(d, at()));
        this.coins.push(...change); taken.push(...change);
      }
    }
    return taken;
  }

  /** Lift coins out of the plate towards a target that may move (a player's card). */
  sendOut(coins: Coin[], target: () => Point, stagger = .07) {
    coins.forEach((c, i) => Object.assign(c, {
      state: 'out', delay: i * stagger, wob: 0, z: 0, flipRate: this.rnd(8, 13), flipAxis: this.rnd(0, 6.3),
      out: { from: { x: c.x, y: c.y }, target, k: 0, dur: this.rnd(.55, .68), h: this.rnd(.32, .45), pocketed: false },
    }));
  }

  /**
   * Keep the pile within `max` coins. While more than `max` coins rest in it, the smallest are
   * merged into fewer, bigger ones where they lay (no flight); when no merge can reduce the
   * count, the smallest extra coin is dropped. Coins that are queued, flying or out stay as they are.
   */
  compact(max = MAX_COINS) {
    for (;;) {
      const rest = this.coins.filter(c => c.state === 'rest').sort((a, b) => a.d - b.d || a.id - b.id);
      if (rest.length <= max) return;
      let sum = 0, merged = 0, newDenoms: Denom[] = [];
      for (let k = 1; k <= rest.length; k++) {
        sum += rest[k - 1].d;
        const denoms = toCoins(sum, Infinity);
        if (k > 1 && denoms.length < k) { merged = k; newDenoms = denoms; break; }
      }
      if (!merged) { this.remove([rest[0]]); continue; }
      const taken = rest.slice(0, merged);
      const cx = taken.reduce((s, c) => s + c.x, 0) / merged, cy = taken.reduce((s, c) => s + c.y, 0) / merged;
      this.remove(taken);
      newDenoms.forEach(d => this.coins.push(this.make(d, { x: cx + this.rnd(-.03, .03), y: cy + this.rnd(-.03, .03) })));
    }
  }

  remove(coins: Coin[]) { this.coins = this.coins.filter(c => !coins.includes(c)); }
  clear() { this.coins = []; }

  step(dt: number, onImpact: (i: Impact) => void = () => {}) {
    for (const c of this.coins) {
      if (c.state === 'queued') {
        c.delay -= dt; if (c.delay > 0) continue;
        const { from, to } = c.launch!, z0 = .12, T = this.rnd(.5, .62) + Math.hypot(to.x - from.x, to.y - from.y) * .03;
        Object.assign(c, { state: 'air', x: from.x, y: from.y, z: z0, vx: (to.x - from.x) / T, vy: (to.y - from.y) / T, vz: (G * T * T / 2 - z0) / T,
          spin: this.rnd(-8, 8), flipRate: this.rnd(12, 20) * (this.rng() < .5 ? -1 : 1) });
        continue;
      }
      if (c.state === 'out') { this.stepOut(c, dt, onImpact); continue; }
      if (c.state === 'air') {
        c.vz -= G * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.ang += c.spin * dt; c.flip += c.flipRate * dt;
        if (c.z <= 0 && c.vz < 0) this.land(c, onImpact);
        continue;
      }
      // resting in the plate
      if (c.z > 0 || c.vz > 0) {                    // small hops after the first impact
        c.vz -= G * dt; c.z += c.vz * dt;
        if (c.z <= 0) { c.z = 0; if (-c.vz > .35) { onImpact({ kind: 'plate', coin: c, strength: -c.vz / 3 }); c.vz = -c.vz * .25; } else c.vz = 0; }
      }
      // A coin pressed in a crowd can jiggle forever between the slope and its neighbours:
      // if it has gone nowhere for a moment, static friction holds it.
      if (c.z <= 0 && !c.wob && Math.hypot(c.x - c.anchor.x, c.y - c.anchor.y) < .012) c.still += dt;
      else { c.still = 0; c.anchor = { x: c.x, y: c.y }; }
      if (c.still > STILL) { c.vx = 0; c.vy = 0; continue; }
      const r = Math.hypot(c.x, c.y);
      c.age += dt;
      // the slope only recentres a coin that just landed: once it has found its place, friction holds it there
      if (r > BOWL && c.age < 1.5) { const f = SLOPE * (r - BOWL) / r; c.vx -= c.x * f * dt; c.vy -= c.y * f * dt; }
      const fr = Math.exp(-FRICTION * dt); c.vx *= fr; c.vy *= fr; c.spin *= Math.exp(-5 * dt);
      if (Math.hypot(c.vx, c.vy) < .002) { c.vx = 0; c.vy = 0; }
      c.x += c.vx * dt; c.y += c.vy * dt; c.ang += c.spin * dt;
      this.keepInside(c, onImpact);
      if (c.wob) {                                    // wobbles flat, faster and faster
        c.wobT += dt;
        const tilt = wobbleTilt(c), before = c.phase;
        c.phase += (12 + 80 * (1 - Math.exp(-c.wobT * WOB_DECAY))) * dt;
        if (Math.floor(c.phase / (2 * Math.PI)) !== Math.floor(before / (2 * Math.PI)) && tilt > .04) onImpact({ kind: 'rattle', coin: c, strength: tilt * 2 });
        if (tilt < .01) c.wob = 0;
      }
    }
    this.collide(onImpact);
  }

  /** The rim stops a coin: it bounces back in, softly. */
  private keepInside(c: Coin, onImpact: (i: Impact) => void) {
    const wall = WALL - c.r, r = Math.hypot(c.x, c.y);
    if (r <= wall) return;
    const nx = c.x / r, ny = c.y / r, vn = c.vx * nx + c.vy * ny;
    c.x = nx * wall; c.y = ny * wall;
    if (vn > 0) { c.vx -= 1.5 * vn * nx; c.vy -= 1.5 * vn * ny; if (vn > .4) onImpact({ kind: 'plate', coin: c, strength: vn / 4 }); }
  }

  private land(c: Coin, onImpact: (i: Impact) => void) {
    const speed = -c.vz;
    const onCoin = this.coins.some(o => o !== c && o.state === 'rest' && Math.hypot(o.x - c.x, o.y - c.y) < (o.r + c.r) * .75);
    Object.assign(c, { state: 'rest', z: 0, vz: speed * .26, vx: c.vx * .42, vy: c.vy * .42, spin: c.spin * .5 });
    if (Math.cos(c.flip) < 0) c.side = c.side === 'front' ? 'back' : 'front';
    Object.assign(c, { age: 0, flip: 0, wob: this.rnd(.35, .6), wobT: 0, phase: this.rnd(0, 6.3), layer: ++this.layer });
    onImpact({ kind: onCoin ? 'coin' : 'plate', coin: c, strength: speed / 3 });
  }

  private stepOut(c: Coin, dt: number, onImpact: (i: Impact) => void) {
    if (c.delay > 0) { c.delay -= dt; return; }
    const o = c.out!; o.k = Math.min(1, o.k + dt / o.dur);
    const k = o.k, e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, to = o.target();
    c.x = o.from.x + (to.x - o.from.x) * e; c.y = o.from.y + (to.y - o.from.y) * e;
    c.z = o.h * 4 * k * (1 - k) + .1 * k; c.flip = c.flipRate * k * o.dur;
    c.alpha = k > .82 ? Math.max(0, (1 - k) / .18) : 1;
    if (k >= .82 && !o.pocketed) { o.pocketed = true; onImpact({ kind: 'pocket', coin: c, strength: .7 }); }
    if (k >= 1) this.coins = this.coins.filter(x => x !== c);
  }

  private collide(onImpact: (i: Impact) => void) {
    const rest = this.coins.filter(c => c.state === 'rest' && c.z < .05);
    for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) {
      const a = rest[i], b = rest[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), min = (a.r + b.r) * OVERLAP;
      if (dist >= min || dist < 1e-6) continue;
      const nx = dx / dist, ny = dy / dist, rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (-rel > WAKE) { a.still = 0; b.still = 0; }  // a real knock wakes both
      const sa = a.still > STILL, sb = b.still > STILL;
      if (sa && sb) continue;                        // two sleeping coins stay as they lie
      // a sleeping coin is held by friction: only the moving one gives way
      const push = (min - dist) * .4, wa = sa ? 0 : sb ? 2 : 1, wb = sb ? 0 : sa ? 2 : 1;
      a.x -= nx * push * wa; a.y -= ny * push * wa; b.x += nx * push * wb; b.y += ny * push * wb;
      if (rel < 0) {
        const imp = -1.35 * rel / 2;
        a.vx -= imp * nx * wa; a.vy -= imp * ny * wa; b.vx += imp * nx * wb; b.vy += imp * ny * wb;
        if (-rel > .45) onImpact({ kind: 'coin', coin: a, strength: -rel / 3 });
      }
    }
    // a push from a neighbour must not shove a coin over the rim
    for (const c of rest) this.keepInside(c, onImpact);
  }
}
