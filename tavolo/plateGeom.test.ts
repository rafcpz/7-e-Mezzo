import { describe, expect, it } from 'vitest';
import { toPlate, toScreen } from './plateGeom';

describe('the plate on screen', () => {
  const flat = { cx: 100, cy: 200, R: 50, tilt: 1 };
  const tilted = { ...flat, tilt: 0.5 };

  it('seen from above, plate units only scale and move', () => {
    expect(toScreen(flat, 0.5, -1)).toEqual({ x: 125, y: 150 });
  });

  it('tilted, depth is squashed around the centre and width is not', () => {
    expect(toScreen(tilted, 0.5, -1)).toEqual({ x: 125, y: 175 });
    expect(toScreen(tilted, 0, 0)).toEqual({ x: 100, y: 200 });
  });

  it('a point on screen goes back to the same place in the plate', () => {
    const p = toPlate(tilted, 140, 260);
    expect(toScreen(tilted, p.x, p.y)).toEqual({ x: 140, y: 260 });
  });
});
