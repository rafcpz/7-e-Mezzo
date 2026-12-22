import { describe, expect, it } from 'vitest';
import { CoinWorld, type Denom } from '../coinPhysics';
import { INST, MAX_NOTES, MAX_PIECES, NX, NY, Poses, plateTop, type Piece } from './poses';

type V3 = [number, number, number];
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Does the segment o–e go through the triangle abc?
const pierces = (o: V3, e: V3, a: V3, b: V3, c: V3) => {
  const d = sub(e, o), ab = sub(b, a), ac = sub(c, a), p = cross(d, ac), det = dot(ab, p);
  if (Math.abs(det) < 1e-12) return false;
  const t = sub(o, a), u = dot(t, p) / det;
  if (u < 0 || u > 1) return false;
  const q = cross(t, ab), v = dot(d, q) / det;
  if (v < 0 || u + v > 1) return false;
  const k = dot(ac, q) / det;
  return k > 0 && k < 1;
};

const STEP = 4, COLS = (NX - 1) / STEP + 1, ROWS = (NY - 1) / STEP + 1;
const toWorld = (p: Piece, x: number, y: number, z: number): V3 => {
  const m = p.m;
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
};
const sheetOf = (p: Piece, heights: Float32Array, step = 1): V3[] => {
  const pts: V3[] = [];
  for (let j = 0; j < NY; j += step) for (let i = 0; i < NX; i += step) {
    pts.push(toWorld(p, (i / (NX - 1) * 2 - 1) * p.hl, (j / (NY - 1) * 2 - 1) * p.hw, heights[p.data[3] + j * NX + i]));
  }
  return pts;
};
const throughSheet = (o: V3, e: V3, S: V3[]) => {
  for (let j = 0; j < ROWS - 1; j++) for (let i = 0; i < COLS - 1; i++) {
    const a = S[j * COLS + i], b = S[j * COLS + i + 1], c = S[(j + 1) * COLS + i], d = S[(j + 1) * COLS + i + 1];
    if (pierces(o, e, a, b, c) || pierces(o, e, d, b, c)) return true;
  }
  return false;
};
const edges = (S: V3[]) => {
  const out: [V3, V3][] = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    if (i + 1 < COLS) out.push([S[j * COLS + i], S[j * COLS + i + 1]]);
    if (j + 1 < ROWS) out.push([S[j * COLS + i], S[(j + 1) * COLS + i]]);
  }
  return out;
};

// Plays a scene frame by frame and measures what a person would see go wrong
function watch(seeds: number[], frames: number, scene: (w: CoinWorld, frame: number, rnd: () => number) => void) {
  const seen = { pairs: 0, crossings: 0, deepest: 0, farthest: 0 };
  for (const seed of seeds) {
    const rnd = seeded(seed), w = new CoinWorld(rnd), poses = new Poses();
    const out = new Float32Array(INST * (MAX_PIECES + 1)), heights = new Float32Array(NX * NY * MAX_NOTES);
    for (let f = 0; f < frames; f++) {
      scene(w, f, rnd);
      w.step(1 / 120); w.step(1 / 120);
      poses.update(w, 1 / 60, out, heights);
      const all = [...poses.pieces()], notes = all.filter(p => p.note);
      const sheets = new Map(notes.map(p => [p, sheetOf(p, heights, STEP)]));
      const count = (a: Piece, b: Piece, crosses: () => boolean) => {
        if ((a.held && b.held) || Math.hypot(a.x - b.x, a.y - b.y) > .8) return;
        seen.pairs++;
        if (crosses()) seen.crossings++;
      };
      notes.forEach((n, i) => {
        const S = sheets.get(n)!;
        for (const o of notes.slice(0, i)) {
          const T = sheets.get(o)!;
          count(n, o, () => edges(S).some(([a, b]) => throughSheet(a, b, T)) || edges(T).some(([a, b]) => throughSheet(a, b, S)));
        }
        for (const c of all) {
          if (c.note) continue;
          count(n, c, () => [0, 1, 2, 3, 4, 5].some(k => {
            const u = k * Math.PI / 6, x = Math.cos(u), y = Math.sin(u);
            return throughSheet(toWorld(c, x, y, 0), toWorld(c, -x, -y, 0), S);
          }));
        }
        if (n.c.state !== 'out') for (const [x, y, z] of sheetOf(n, heights)) {
          const under = all.filter(q => q !== n && q.held && (!n.held || q.c.layer < n.c.layer));
          seen.deepest = Math.max(seen.deepest, plateTop(Math.hypot(x, y)) - z, ...under.map(q => poses.top(q, x, y) - z));
        }
      });
      for (const p of all) if (p.c.state === 'rest') {
        const reach = p.note
          ? [[1, 1], [1, -1]].flatMap(([u, v]) => [1, -1].map(s => {
              const c = Math.cos(p.ang), i = Math.sin(p.ang), X = s * u * p.hl, Y = s * v * p.hw;
              return Math.hypot(p.x + X * c - Y * i, p.y + X * i + Y * c);
            }))
          : [Math.hypot(p.x, p.y) + p.r];
        seen.farthest = Math.max(seen.farthest, ...reach);
      }
    }
  }
  return seen;
}

const from = (rnd: () => number) => { const a = rnd() * 6.3; return { x: Math.cos(a) * 1.4, y: Math.sin(a) * 1.9 }; };
const away = () => ({ x: .6, y: -2 });

describe('Poses: paper never goes through anything', () => {
  const ok = (seen: ReturnType<typeof watch>) => {
    expect(seen.pairs).toBeGreaterThan(200);             // the scene really had pieces close to one another
    expect(seen.crossings / seen.pairs).toBeLessThan(.005);
    expect(seen.deepest).toBeLessThan(.006);
    expect(seen.farthest).toBeLessThan(1);
  };

  it('notes thrown one after the other in a hurry', () => {
    ok(watch([3], 130, (w, f, rnd) => { if (f < 70 && f % 9 === 0) w.throwIn([f % 2 ? 500 : 1000], from(rnd)); }));
  });

  it('a note and a coin thrown together (5,50 €)', () => {
    ok(watch([1, 2, 3, 4, 5, 6], 110, (w, f, rnd) => {
      if (f === 0) w.place([200, 50, 20]);
      if (f === 1) w.throwIn([500, 50], from(rnd));
    }));
  });

  it('the bank is closed: everything leaves', () => {
    ok(watch([5, 6], 110, (w, f) => {
      if (f === 0) w.place([1000, 500, 200, 50, 1000, 500, 100, 20, 500]);
      if (f === 40) w.sendOut(w.pile(), away);
    }));
  });

  it('a partial win takes a note from under the others', () => {
    ok(watch([7, 8, 9], 110, (w, f) => {
      if (f === 0) w.place([1000, 500, 50, 500, 200]);
      if (f === 40) w.sendOut(w.takeFromPile(1000), away);
    }));
  });
});

// How deep a sheet cuts into a coin it touches, both as they are drawn: the coin's face is a plane, the
// sheet is made of triangles, so its points and the coin's rim are enough
function cut(coin: Piece, note: Piece, heights: Float32Array) {
  const S = sheetOf(note, heights), over = coin.c.layer > note.c.layer;
  const centre = toWorld(coin, 0, 0, 0), up = sub(toWorld(coin, 0, 0, 1), centre), side = Math.sign(up[2]) || 1;
  const n = up.map(v => v * side / Math.hypot(...up)) as V3, half = coin.t / 2;
  const depth = (p: V3) => { const h = dot(sub(p, centre), n); return over ? h + half : half - h; };
  const inside = (p: V3) => { const d = sub(p, centre), h = dot(d, n); return Math.hypot(d[0] - n[0] * h, d[1] - n[1] * h, d[2] - n[2] * h) < coin.r; };
  let worst = 0;
  for (const p of S) if (inside(p)) worst = Math.max(worst, depth(p));
  const m = note.m; // a note lying on its back has its grid mirrored
  for (let k = 0; k < 96; k++) {
    const [x, y] = toWorld(coin, Math.cos(k * Math.PI / 48), Math.sin(k * Math.PI / 48), 0), dx = x - note.x, dy = y - note.y;
    const fx = ((dx * m[0] + dy * m[1]) / note.hl + 1) / 2 * (NX - 1), fy = ((dx * m[4] + dy * m[5]) / note.hw + 1) / 2 * (NY - 1);
    if (fx < 0 || fy < 0 || fx >= NX - 1 || fy >= NY - 1) continue;
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, q = j * NX + i;
    const z = u + v < 1 ? S[q][2] + (S[q + 1][2] - S[q][2]) * u + (S[q + NX][2] - S[q][2]) * v
      : S[q + NX + 1][2] + (S[q + NX][2] - S[q + NX + 1][2]) * (1 - u) + (S[q + 1][2] - S[q + NX + 1][2]) * (1 - v);
    worst = Math.max(worst, depth([x, y, z]));
  }
  return worst;
}

describe('Poses: a coin and a note lying on each other', () => {
  it('do not cut into each other: never at rest, hardly ever while the coin still bounces', () => {
    let pairs = 0, still = 0, cuts = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const rnd = seeded(seed), w = new CoinWorld(rnd), poses = new Poses();
      const out = new Float32Array(INST * (MAX_PIECES + 1)), heights = new Float32Array(NX * NY * MAX_NOTES);
      const mix: Denom[] = [500, 200, 1000, 50, 20, 500, 100, 10];
      for (let f = 0; f < 190; f++) {
        if (f % 11 === 0 && mix.length) w.throwIn([mix.shift()!], from(rnd));
        w.step(1 / 120); w.step(1 / 120);
        poses.update(w, 1 / 60, out, heights);
        const held = [...poses.pieces()].filter(p => p.held);
        for (const n of held) if (n.note) for (const c of held) if (!c.note && Math.hypot(c.x - n.x, c.y - n.y) < n.r + c.r) {
          const d = cut(c, n, heights);
          pairs++;
          if (f === 189) still = Math.max(still, d);
          if (d > .002) cuts++;
        }
      }
    }
    expect(pairs).toBeGreaterThan(1000);
    expect(still).toBeLessThan(.002);
    expect(cuts / pairs).toBeLessThan(.005);
  });
});

describe('Poses: limits', () => {
  it('draws no more pieces than it has room for', () => {
    const w = new CoinWorld(seeded(1)), poses = new Poses();
    w.place([...Array(60).fill(500), ...Array(60).fill(20)] as Denom[]);
    const s = poses.update(w, 1 / 60, new Float32Array(INST * (MAX_PIECES + 1)), new Float32Array(NX * NY * MAX_NOTES));
    expect(s.notes).toBeLessThanOrEqual(MAX_NOTES);
    expect(s.coins + s.notes).toBeLessThanOrEqual(MAX_PIECES);
  });

  it('says when nothing moves any more', () => {
    const w = new CoinWorld(seeded(2)), poses = new Poses();
    const out = new Float32Array(INST * (MAX_PIECES + 1)), heights = new Float32Array(NX * NY * MAX_NOTES);
    w.throwIn([500, 50, 20], { x: 0, y: 2 });
    let moved = true;
    for (let f = 0; f < 400; f++) { w.step(1 / 120); w.step(1 / 120); moved = poses.update(w, 1 / 60, out, heights).moved; }
    expect(w.isIdle()).toBe(true);
    expect(moved).toBe(false);
  });
});
