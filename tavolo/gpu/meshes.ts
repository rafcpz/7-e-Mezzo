// The shapes: the table (which depends on the layout), and the plate, a coin and a note (which do not).
// Vertex: position, normal, uv, material (the `switch` in shaders.js). Units: plate radii.
import { RIM_SHARE as RIM } from '../tableLayout';
import { CLOTH, NX, NY } from './poses';

export const VERTEX_FLOATS = 9;
/** The tabletop: half-axes and centre, relative to the plate. */
export interface TableShape { x: number; y: number; a: number; b: number }
export interface Range { first: number; count: number; vertex: number }
export interface Mesh<K extends string> { vertices: Float32Array<ArrayBuffer>; indices: Uint32Array<ArrayBuffer>; ranges: Record<K, Range> }

type P2 = [number, number];
type P3 = [number, number, number];
const TAU = Math.PI * 2;
const MAT = { floor: 0, cloth: 1, wood: 2, brass: 3, plate: 4, face: 5, edge: 6, note: 7 };

class Builder<K extends string> {
  private v: number[] = [];
  private i: number[] = [];
  private ranges = {} as Record<K, Range>;

  mesh(name: K, build: () => void) {
    const first = this.i.length, vertex = this.v.length / VERTEX_FLOATS;
    build();
    this.ranges[name] = { first, count: this.i.length - first, vertex };
  }

  /** A grid of points; the normals come from the neighbours (`f` is read past the seam of a closed shape). */
  grid(rows: number, cols: number, f: (i: number, j: number) => [P3, P2], mat: number) {
    const base = this.v.length / VERTEX_FLOATS, at = (i: number, j: number) => f(Math.min(rows - 1, Math.max(0, i)), j)[0];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const [p, uv] = f(i, j), d = at(i + 1, j), u = at(i - 1, j), r = at(i, j + 1), l = at(i, j - 1);
      const a = [d[0] - u[0], d[1] - u[1], d[2] - u[2]], b = [r[0] - l[0], r[1] - l[1], r[2] - l[2]];
      const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = Math.hypot(n[0], n[1], n[2]);
      this.v.push(...p, ...(len > 1e-9 ? n.map(x => x / len) : [0, 0, 1]), ...uv, mat);
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
      const q = base + i * cols + j;
      this.i.push(q, q + cols, q + 1, q + 1, q + cols, q + cols + 1);
    }
  }

  /** A profile [radius, z] turned about the axis; sharp edges come from separate turns. */
  lathe(profile: P2[], segments: number, mat: number, uv = (r: number, a: number): P2 => [r * Math.cos(a), r * Math.sin(a)]) {
    this.grid(profile.length, segments + 1, (i, j) => {
      const a = j / segments * TAU, [r, z] = profile[i];
      return [[r * Math.cos(a), r * Math.sin(a), z], uv(r, a)];
    }, mat);
  }

  done(): Mesh<K> { return { vertices: new Float32Array(this.v), indices: new Uint32Array(this.i), ranges: this.ranges }; }
}

export function buildTable(t: TableShape): Mesh<'table'> {
  const B = new Builder<'table'>(), SEG = 160, around = Math.PI * (t.a + t.b);
  // A point of the table's edge, moved out by s
  const edge = (a: number, s: number): P2 => {
    const nx = Math.cos(a) / t.a, ny = Math.sin(a) / t.b, l = Math.hypot(nx, ny);
    return [t.x + t.a * Math.cos(a) + nx / l * s, t.y + t.b * Math.sin(a) + ny / l * s];
  };
  const sweep = (profile: P2[], mat: number) => B.grid(profile.length, SEG + 1, (i, j) => {
    const a = j / SEG * TAU, [s, z] = profile[i];
    // The grain runs along the rim and mirrors half-way, so its two ends meet without a seam
    return [[...edge(a, s), z], [Math.min(a, TAU - a) / TAU * around, s]];
  }, mat);
  const arc = (cx: number, cz: number, rx: number, rz: number, from: number, to: number, n: number) =>
    Array.from({ length: n + 1 }, (_, i): P2 => { const a = from + (to - from) * i / n; return [cx + rx * Math.cos(a), cz + rz * Math.sin(a)]; });
  B.mesh('table', () => {
    // The felt around the table, wide enough for any screen
    B.grid(2, 2, (i, j) => [[i * 80 - 40, j * 80 - 40, CLOTH - .32], [i, j]], MAT.floor);
    B.grid(12, SEG + 1, (i, j) => {
      const [x, y] = edge(j / SEG * TAU, -RIM + .004), k = i / 11;
      return [[t.x + (x - t.x) * k, t.y + (y - t.y) * k, CLOTH], [x, y]];
    }, MAT.cloth);
    sweep(arc(-RIM + .010, CLOTH, .010, .012, Math.PI, 0, 8), MAT.brass);
    sweep([[-RIM + .02, CLOTH - .01], ...arc(-RIM / 2 + .01, CLOTH + .01, RIM / 2 - .01, .062, Math.PI, 0, 22), ...arc(-.03, CLOTH - .02, .03, .05, 0, -.9, 5), [-.03, CLOTH - .30]], MAT.wood);
  });
  return B.done();
}

export function buildPieces(): Mesh<'plate' | 'coin' | 'note'> {
  const B = new Builder<'plate' | 'coin' | 'note'>();
  B.mesh('plate', () => {                                     // the same shape as plateTop() in poses.ts
    const P: P2[] = [[.0001, 0], [.4, 0], [.74, 0]];
    for (let i = 1; i <= 12; i++) { const k = i / 12; P.push([.77 + .105 * k, .062 * k * k * (3 - 2 * k)]); }
    for (let i = 1; i <= 6; i++) P.push([.875 + .11 * i / 6, .062 + .016 * i / 6]);
    for (let i = 1; i <= 6; i++) { const a = Math.PI / 2 - i / 6 * Math.PI; P.push([.987 + .011 * Math.cos(a), .067 + .011 * Math.sin(a)]); }
    P.push([.93, .044], [.86, .025], [.74, -.022], [.64, -.028], [.62, CLOTH], [.58, CLOTH]);
    B.lathe(P, 144, MAT.plate);
  });
  B.mesh('coin', () => {                                      // radius 1, thickness 1: scaled by its model matrix
    const face: P2[] = [[.0001, .5], [.5, .5], [.965, .5]], bevel: P2[] = [[.965, .5], [.985, .475], [.996, .43], [1, .37]];
    const under = (p: P2[]) => p.map(([r, z]): P2 => [r, -z]).reverse(), round = (_: number, a: number): P2 => [a / TAU, 0];
    B.lathe(face, 48, MAT.face);
    B.lathe(bevel, 64, MAT.edge, round);
    B.lathe([[1, .37], [1, -.37]], 64, MAT.edge, round);
    B.lathe(under(bevel), 64, MAT.edge, round);
    B.lathe(under(face), 48, MAT.face);
  });
  B.mesh('note', () => B.grid(NY, NX, (i, j) => [[j / (NX - 1) * 2 - 1, i / (NY - 1) * 2 - 1, 0], [j / (NX - 1), i / (NY - 1)]], MAT.note));
  return B.done();
}
