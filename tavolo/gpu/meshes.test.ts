import { describe, expect, it } from 'vitest';
import { VERTEX_FLOATS, buildPieces, buildTable } from './meshes';

describe('meshes', () => {
  it.each([['table', buildTable({ x: 0, y: .1, a: 1.7, b: 2.1 })], ['pieces', buildPieces()]] as const)('%s: indices in range, unit normals', (_, m) => {
    const n = m.vertices.length / VERTEX_FLOATS;
    expect(m.indices.every(i => i < n)).toBe(true);
    for (let i = 0; i < n; i++) {
      const v = m.vertices.subarray(i * VERTEX_FLOATS);
      expect(Math.hypot(v[3], v[4], v[5])).toBeCloseTo(1, 4);
    }
  });

  it('the floor, the plate and a coin face up', () => {
    const table = buildTable({ x: 0, y: 0, a: 2, b: 2 }), pieces = buildPieces();
    expect(table.vertices[5]).toBeGreaterThan(.99);
    for (const k of ['plate', 'coin'] as const) expect(pieces.vertices[(pieces.ranges[k].vertex + 60) * VERTEX_FLOATS + 5]).toBeGreaterThan(.9);
  });
});
