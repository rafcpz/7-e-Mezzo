// How the pieces really lie. The physics is flat (every piece has its own height above the plate); here
// each coin leans on the ones under it, each banknote drapes over them, and paper in motion rises by what
// it takes not to go through anything. Pure: no DOM and no GPU, so it can be tested.
// Units: plate radii. The y axis points up here, while in the physics it points down.
import { COIN_MM, DENOMS, G, NOTE_G, isNote, wobbleTilt, type Coin, type CoinDenom, type CoinWorld, type Denom } from '../coinPhysics';

/** A banknote is a sheet of NX × NY points. */
export const NX = 25, NY = 13;
const N = NX * NY;
/** Height of the table's cloth: the plate's well is at 0. */
export const CLOTH = -.05;
/** What the GPU buffers hold. Instance 0 is the table; each piece takes INST floats after it. */
export const MAX_PIECES = 95, MAX_NOTES = 48, INST = 40;

export const COIN_DENOMS = DENOMS.filter((d): d is CoinDenom => !isNote(d));
export const NOTE_DENOMS = DENOMS.filter(isNote);

// Real thickness in mm, on the same scale as the radii (coinRadius)
const COIN_THICK_MM: Record<CoinDenom, number> = { 200: 2.2, 100: 2.33, 50: 2.38, 20: 2.14, 10: 1.93, 5: 1.67, 2: 1.67, 1: 1.67 };
const thickness = (d: Denom) => (isNote(d) ? 0 : COIN_THICK_MM[d] / 120 * 1.45);

type Mat3 = number[]; // by rows
const mul = (a: Mat3, b: Mat3): Mat3 => {
  const o = Array<number>(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
};
const aboutZ = (a: number): Mat3 => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
/** Turn by `t` about the horizontal axis that points at angle `p`. */
const aboutFlat = (p: number, t: number): Mat3 => {
  const x = Math.cos(p), y = Math.sin(p), c = Math.cos(t), s = Math.sin(t), k = 1 - c;
  return [x * x * k + c, x * y * k, y * s, x * y * k, y * y * k + c, -x * s, -y * s, x * s, c];
};

/** Height of the porcelain at distance r from the centre: a flat well, then up to the rim (the shape drawn in meshes.ts). */
export const plateTop = (r: number) => {
  if (r < .77) return 0;
  if (r > 1) return CLOTH;
  if (r > .875) return .078;
  const t = (r - .77) / .105;
  return .062 * t * t * (3 - 2 * t);
};

// Who lands first goes under: 0 for a piece already in the plate or leaving it, else the time left to land
const landing = (c: Coin) => {
  if (c.state !== 'air') return 0;
  const g = isNote(c.d) ? NOTE_G : G;
  return .001 + (c.vz + Math.sqrt(Math.max(0, c.vz * c.vz + 2 * g * c.z))) / g;
};

export interface Piece {
  id: number; note: boolean; seed: number;
  r: number; hl: number; hw: number; t: number;
  c: Coin; x: number; y: number; ang: number;
  held: boolean;                              // at rest, or waiting to leave: it lies where it settled
  tz: number; ta: number; tb: number;         // a coin's settled plane: centre height and slopes
  z: number; a: number; b: number;            // the same, easing towards it
  tH: Float32Array | null;                    // a note's settled heights
  H: Float32Array | null;                     // the same, easing towards them
  key: string; ver: number;                   // what it settled on: it settles again only when that changes
  lift: number;                               // how much it rises to clear what is under it
  easing: boolean;                            // a note still changing shape
  zc: number; hi: number;                     // a coin's drawn height, and the room it takes upwards
  zn: number; M: Mat3; Hl: Float32Array;      // a note's drawn height, rotation and heights, for those above it
  m: number[]; old: number[];                 // model matrices (by columns), this frame and the last
  data: number[]; extra: number[];
  fresh: boolean;
}

const loose = (q: Piece) => !q.held || q.lift > .001 || q.easing;
// Reads a sheet's height between its points; fx and fy are in points
const between = (H: Float32Array, fx: number, fy: number) => {
  const i = Math.min(NX - 2, fx | 0), j = Math.min(NY - 2, fy | 0), a = fx - i, b = fy - j, k = j * NX + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + NX] * (1 - a) + H[k + NX + 1] * a) * b;
};
const RING = Array.from({ length: 33 }, (_, i) => {
  const a = i * Math.PI / (i < 24 ? 12 : 4), r = i === 32 ? 0 : i < 24 ? 1 : .55;
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
});

export class Poses {
  private map = new Map<number, Piece>();

  pieces() { return this.map.values(); }

  /** Height of the top of a settled piece at a point, or -1 beside it. */
  top(q: Piece, x: number, y: number) {
    const dx = x - q.x, dy = y - q.y;
    if (!q.note) return dx * dx + dy * dy < q.r * q.r ? q.tz + q.ta * dx + q.tb * dy + q.t / 2 : -1;
    const c = Math.cos(q.ang), s = Math.sin(q.ang), u = (dx * c + dy * s) / q.hl, v = (-dx * s + dy * c) / q.hw;
    if (Math.abs(u) > 1 || Math.abs(v) > 1 || !q.tH) return -1;
    return between(q.tH, (u + 1) / 2 * (NX - 1), (v + 1) / 2 * (NY - 1)) + .002;
  }

  /** Height of a moving note over a point; past its edge it slopes down, so whoever passes over rises in time. */
  private sheet(q: Piece, X: number, Y: number) {
    const M = q.M, det = M[0] * M[4] - M[1] * M[3];
    let h = 0, x = 0, y = 0, beside = 0;
    for (let n = 0; n < 3; n++) {
      const dx = X - q.x - M[2] * h, dy = Y - q.y - M[5] * h;
      x = (dx * M[4] - dy * M[1]) / det; y = (dy * M[0] - dx * M[3]) / det;
      const cx = Math.max(-q.hl, Math.min(q.hl, x)), cy = Math.max(-q.hw, Math.min(q.hw, y));
      beside = Math.hypot(x - cx, y - cy); x = cx; y = cy;
      h = between(q.Hl, (x / q.hl + 1) / 2 * (NX - 1), (y / q.hw + 1) / 2 * (NY - 1));
    }
    const flat = q.zn + M[6] * x + M[7] * y + M[8] * h + .012 - beside * .9;
    const t = Math.min(1, Math.max(0, (Math.abs(det) - .35) / .25));
    if (t === 1) return flat;
    // A sheet almost edge-on has no face to lie on: its highest point counts
    const roof = q.zn + Math.abs(M[6]) * q.hl + Math.abs(M[7]) * q.hw + .06 - Math.max(0, Math.hypot(X - q.x, Y - q.y) - .41) * .9;
    return t === 0 ? roof : roof + (flat - roof) * t;
  }

  private settle(p: Piece, under: Piece[]) {
    const support = (x: number, y: number) => { let h = 0; for (const q of under) h = Math.max(h, this.top(q, x, y)); return h; };
    if (!p.note) this.settleCoin(p, under, support); else this.settleNote(p, support);
  }

  // The plane over every point below that keeps the centre lowest (least energy): convex in the two slopes
  private settleCoin(p: Piece, under: Piece[], support: (x: number, y: number) => number) {
    const pts = [[0, 0, support(p.x, p.y)]];
    const add = (x: number, y: number) => pts.push([x, y, support(p.x + x, p.y + y)]);
    for (const [k, n] of [[1, under.some(q => q.note) ? 48 : 24], [.6, 12]]) for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; add(p.r * k * Math.cos(a), p.r * k * Math.sin(a)); }
    for (const q of under) if (!q.note) for (let i = 0; i < 20; i++) {
      const a = i / 20 * 2 * Math.PI, x = q.x + q.r * .985 * Math.cos(a) - p.x, y = q.y + q.r * .985 * Math.sin(a) - p.y;
      if (x * x + y * y < p.r * p.r) add(x, y);
    }
    // A fold or a corner of a note can fall between those points: every point of the sheet counts
    for (const q of under) if (q.note && q.tH) {
      const c = Math.cos(q.ang), s = Math.sin(q.ang);
      for (let i = 0; i < N; i++) {
        const u = ((i % NX) / (NX - 1) * 2 - 1) * q.hl, v = (Math.floor(i / NX) / (NY - 1) * 2 - 1) * q.hw;
        const x = q.x + u * c - v * s - p.x, y = q.y + u * s + v * c - p.y;
        if (x * x + y * y < p.r * p.r * 1.1) pts.push([x, y, Math.max(q.tH[i] + .004, support(p.x + x, p.y + y))]);
      }
    }
    // Read thousands of times below: flat, and without the points too low to matter at any slope up to .5
    const P = new Float64Array(pts.length * 3), h0 = pts[0][2];
    let n = 0;
    for (const [x, y, h] of pts) if (n === 0 || h + .5 * (Math.abs(x) + Math.abs(y)) > h0) { P[n++] = x; P[n++] = y; P[n++] = h; }
    const centre = (a: number, b: number) => {
      let m = -9;
      for (let i = 0; i < n; i += 3) { const h = P[i + 2] - a * P[i] - b * P[i + 1]; if (h > m) m = h; }
      return m + .02 * (a * a + b * b);
    };
    const lowest = (g: (v: number) => number) => {
      let l = -.5, r = .5;
      for (let i = 0; i < 20; i++) { const m = l + (r - l) / 3, n = r - (r - l) / 3; if (g(m) < g(n)) r = n; else l = m; }
      return (l + r) / 2;
    };
    const slopeB = (a: number) => lowest(b => centre(a, b));
    p.ta = lowest(a => centre(a, slopeB(a)));
    p.tb = slopeB(p.ta);
    p.tz = centre(p.ta, p.tb) + p.t / 2;
  }

  // Paper: a sheet let down on what is below, smoothed so it bridges the gaps
  private settleNote(p: Piece, support: (x: number, y: number) => number) {
    const c = Math.cos(p.ang), s = Math.sin(p.ang), S = new Float32Array(N), H = new Float32Array(N);
    // The support is read twice as fine as the sheet, and each point also minds the ones around it
    const FX = NX * 2 + 1, FY = NY * 2 + 1, fine = new Float32Array(FX * FY);
    for (let j = 0; j < FY; j++) for (let i = 0; i < FX; i++) {
      const u = ((i - 1) / (NX - 1) - 1) * p.hl, v = ((j - 1) / (NY - 1) - 1) * p.hw, X = p.x + u * c - v * s, Y = p.y + u * s + v * c;
      fine[j * FX + i] = Math.max(support(X, Y), plateTop(Math.hypot(X, Y)));
    }
    let highest = 0;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      let h = 0;
      for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) h = Math.max(h, fine[(j * 2 + b) * FX + i * 2 + a]);
      S[j * NX + i] = h + .003; highest = Math.max(highest, h + .003);
    }
    H.fill(highest);
    const at = (j: number, i: number) => H[Math.min(NY - 1, Math.max(0, j)) * NX + Math.min(NX - 1, Math.max(0, i))];
    for (let n = 0; n < 90; n++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i;
      H[k] = Math.max(S[k], (at(j, i - 1) + at(j, i + 1) + at(j - 1, i) + at(j + 1, i)) / 4 - .00035);
    }
    p.tH = H.map((h, k) => h + this.curl(p, k));
  }

  // The folds and curled corners of a used note, its own
  private curl(p: Piece, k: number) {
    const u = (k % NX) / (NX - 1) * 2 - 1, v = Math.floor(k / NX) / (NY - 1) * 2 - 1, s = p.seed;
    return .014 * Math.max(0, 1 - Math.abs(u) * 7) + .030 * Math.max(0, u * v * (s > .5 ? 1 : -1) - .35)
      + .012 * Math.max(0, Math.abs(u) - .7) / .3 + .003 * Math.sin(u * 5 + s * 9) * Math.cos(v * 3 + s * 5) + .003;
  }

  private make(c: Coin): Piece {
    const note = isNote(c.d), t = thickness(c.d);
    return {
      id: c.id, note, seed: (c.id * .618) % 1, r: c.r, hl: c.hl, hw: c.hw, t, c, x: 0, y: 0, ang: 0, held: false,
      tz: t / 2, ta: 0, tb: 0, z: t / 2, a: 0, b: 0, tH: null, H: null, key: '', ver: 0, lift: 0, easing: false,
      zc: 0, hi: 0, zn: 0, M: [], Hl: new Float32Array(0), m: [], old: [], data: [], extra: [], fresh: true,
    };
  }

  /** Fills the instances and the notes' heights; says whether anything is still moving. */
  update(world: CoinWorld, dt: number, out: Float32Array, heights: Float32Array) {
    const alive = new Set<number>(), k = 1 - Math.exp(-dt * 26), rest: Piece[] = [];
    let moved = false, noteCount = 0;
    for (const c of world.coins) {
      if (c.state === 'queued') continue;
      let p = this.map.get(c.id);
      if (!p) {
        // Only for a moment: the plate goes back under MAX_COINS as soon as the pieces land
        if (alive.size >= MAX_PIECES || (isNote(c.d) && noteCount >= MAX_NOTES)) continue;
        p = this.make(c); this.map.set(c.id, p);
      }
      alive.add(c.id); if (p.note) noteCount++;
      p.c = c; p.x = c.x; p.y = -c.y; p.ang = -c.ang;
      p.held = c.state === 'rest' || (c.state === 'out' && c.delay > 0);
      if (p.held) rest.push(p);
    }
    for (const id of this.map.keys()) if (!alive.has(id)) { this.map.delete(id); moved = true; }

    rest.sort((a, b) => a.c.layer - b.c.layer);
    rest.forEach((p, i) => {
      const under = rest.slice(0, i).filter(q => Math.hypot(q.x - p.x, q.y - p.y) < q.r + p.r);
      const key = [p.x, p.y, p.note ? p.ang : 0].map(v => v.toFixed(4)) + '|' + under.map(q => `${q.id}:${q.ver}`).join();
      if (key !== p.key) { p.key = key; p.ver++; this.settle(p, under); moved = true; }
    });

    const coins: Piece[] = [], notes: Piece[] = [];
    for (const p of [...this.map.values()].sort((a, b) => landing(a.c) - landing(b.c) || a.c.layer - b.c.layer)) {
      const done = p.note ? this.poseNote(p, k, rest, coins, notes, heights) : this.poseCoin(p, k, notes);
      if (!done) moved = true;
      (p.note ? notes : coins).push(p);
      if (p.fresh) { p.old = p.m; p.fresh = false; }
    }
    let i = 1;
    for (const p of [...coins, ...notes]) {
      const at = i++ * INST;
      out.set(p.m, at); out.set(p.old, at + 16); out.set(p.data, at + 32); out.set(p.extra, at + 36);
      p.old = p.m;
    }
    return { moved, coins: coins.length, notes: notes.length };
  }

  // Rises at once and comes down gently: it lies down instead of snapping. True when it has settled.
  private rise(p: Piece, need: number, k: number) {
    p.lift = Math.max(need, p.lift * (1 - k * .5));
    if (p.lift < 1e-4) p.lift = 0;
    return p.lift <= need + 1e-4;
  }

  private place(p: Piece, M: Mat3, z: number) {
    p.m = [M[0], M[3], M[6], 0, M[1], M[4], M[7], 0, M[2], M[5], M[8], 0, p.x, p.y, z, 1];
  }

  private poseCoin(p: Piece, k: number, notes: Piece[]) {
    const c = p.c, held = p.held, tz = held || c.state === 'out' ? p.tz : p.t / 2, ta = held ? p.ta : 0, tb = held ? p.tb : 0, e = p.fresh ? 1 : k;
    let done = Math.abs(tz - p.z) + Math.abs(ta - p.a) + Math.abs(tb - p.b) <= 2e-4;
    p.z += (tz - p.z) * e; p.a += (ta - p.a) * e; p.b += (tb - p.b) * e;

    const wobble = held ? wobbleTilt(c) * .6 : 0, lean = Math.atan(Math.hypot(p.a, p.b));
    let M = aboutZ(p.ang);
    if (c.side === 'back') M = mul(M, aboutFlat(0, Math.PI));
    if (!held) M = mul(aboutFlat(-c.flipAxis, c.flip), M);
    else {
      if (wobble) M = mul(aboutFlat(-c.phase, wobble), M);
      if (lean > 1e-4) M = mul(aboutFlat(Math.atan2(-p.a, p.b), lean), M);
    }
    let z = p.z + c.z + p.r * Math.sin(Math.abs(wobble));

    // A coin does not go through a note under it
    const sheets = notes.filter(q => loose(q) || !held);
    let need = 0;
    if (sheets.length) for (const [u, v] of RING) {
      const x = u * p.r, y = v * p.r, X = p.x + M[0] * x + M[1] * y, Y = p.y + M[3] * x + M[4] * y;
      for (const q of sheets) need = Math.max(need, (loose(q) ? this.sheet(q, X, Y) : this.top(q, X, Y)) + p.t / 2 - z - M[6] * x - M[7] * y);
    }
    if (!this.rise(p, need, k)) done = false;
    z += p.lift; p.zc = z;
    // The room it takes upwards: next to nothing when flat, up to a radius while it turns; it grows by degrees
    const tall = p.r * Math.hypot(M[6], M[7]) + p.t / 2;
    p.hi = Math.max(tall, p.hi + ((held ? tall : p.r) - p.hi) * k * .5);

    const r = p.r, t = p.t, face = COIN_DENOMS.indexOf(c.d as CoinDenom) * 2;
    this.place(p, [M[0] * r, M[1] * r, M[2] * t, M[3] * r, M[4] * r, M[5] * t, M[6] * r, M[7] * r, M[8] * t], z);
    p.data = [0, face, face + 1, 0];
    p.extra = [c.alpha, Math.round(COIN_MM[c.d as CoinDenom] * 4.2), 0, 0]; // opacity, notches on the edge
    return done;
  }

  private poseNote(p: Piece, k: number, rest: Piece[], coins: Piece[], notes: Piece[], heights: Float32Array) {
    const c = p.c, leaving = c.state === 'out' && !p.held;
    let done = true;
    if (!p.H) p.H = Float32Array.from({ length: N }, (_, i) => (p.held && p.tH ? p.tH[i] : this.curl(p, i)));
    p.easing = false;
    for (let i = 0; i < N; i++) {
      const u = (i % NX) / (NX - 1) * 2 - 1;
      const target = p.held && p.tH ? p.tH[i] : this.curl(p, i) + .05 * Math.sin(c.flip * 1.7 + u * 2.6), d = target - p.H[i];
      if (Math.abs(d) > 2e-4) done = false;
      if (Math.abs(d) > 1e-3) p.easing = true;
      p.H[i] += d * k;
    }
    // On its way out it sways and does not tumble: notes leave as a wad
    let M = mul(aboutZ(p.ang), aboutFlat(0, leaving ? .3 * Math.sin(c.flip) : c.flip));
    const back = c.side === 'back';
    if (back) M = mul(M, aboutFlat(0, Math.PI));
    // Face down, the sheet is mirrored: the heights stay the ones seen from above
    const base = notes.length * N, H = heights.subarray(base, base + N);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = back ? -p.H[(NY - 1 - j) * NX + i] : p.H[j * NX + i];

    // If any of its points would end up under something, the whole sheet rises
    const below = p.held || leaving ? rest.filter(q => q.c.layer < c.layer) : rest;
    const sheets = notes.filter(q => loose(q) && q.zn + .25 - .9 * Math.max(0, Math.hypot(q.x - p.x, q.y - p.y) - .82) > c.z - .25);
    const discs = coins.filter(q => !q.held || q.lift > .001 || q.c.z > 0 || wobbleTilt(q.c) > 0);
    const gap = p.held && !sheets.length && !discs.length ? .002 : .012;
    let need = 0;
    for (let i = 0; i < N; i++) {
      const x = ((i % NX) / (NX - 1) * 2 - 1) * p.hl, y = (Math.floor(i / NX) / (NY - 1) * 2 - 1) * p.hw, h = H[i];
      const X = p.x + M[0] * x + M[1] * y + M[2] * h, Y = p.y + M[3] * x + M[4] * y + M[5] * h;
      let s = plateTop(Math.hypot(X, Y));
      for (const q of below) s = Math.max(s, this.top(q, X, Y));
      for (const q of sheets) s = Math.max(s, this.sheet(q, X, Y));
      for (const q of discs) s = Math.max(s, q.zc + q.hi + .012 - .9 * Math.max(0, Math.hypot(X - q.x, Y - q.y) - q.r));
      need = Math.max(need, s + gap - c.z - (M[6] * x + M[7] * y + M[8] * h));
    }
    if (!this.rise(p, need, k)) done = false;

    p.M = M; p.Hl = H; p.zn = c.z + p.lift;
    this.place(p, M, p.zn);
    const face = NOTE_DENOMS.indexOf(c.d as (typeof NOTE_DENOMS)[number]) * 2;
    p.data = [1, face, face + 1, base];
    p.extra = [c.alpha, 0, p.hl, p.hw];
    return done;
  }
}
