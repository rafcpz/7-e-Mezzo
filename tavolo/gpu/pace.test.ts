import { describe, expect, it } from 'vitest';
import { Pace } from './pace';

const run = (p: Pace, ms: number, frames = 90) => { let changed = false; for (let i = 0; i < frames; i++) changed = p.sample(ms) || changed; return changed; };

describe('Pace', () => {
  it('leaves a fluid table alone', () => {
    const p = new Pace();
    expect(run(p, 16.7, 600)).toBe(false);
    expect(p.scale).toBe(2);
  });

  it('lowers the resolution one step at a time while it helps', () => {
    const p = new Pace();
    expect(run(p, 40)).toBe(true);
    expect(p.scale).toBe(1.5);
    run(p, 30);
    expect(p.scale).toBe(1);
    expect(run(p, 24, 600)).toBe(false);
  });

  it('a phone capped at 30 fps keeps the sharp picture', () => {
    const p = new Pace();
    run(p, 33.4);
    run(p, 33.4);
    expect(p.scale).toBe(2);
    expect(run(p, 33.4, 600)).toBe(false);
  });

  it('does not count a pause as a slow frame', () => {
    const p = new Pace();
    expect(run(p, 5000, 600)).toBe(false);
  });
});
