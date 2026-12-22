import { describe, expect, it } from 'vitest';
import { graphicsMode, graphicsPlan } from './graphics';

const stored = (v: string | null) => ({ getItem: () => v });

describe('graphics', () => {
  it('the switch works on the dev server only', () => {
    expect(graphicsMode(true, stored('2d'))).toBe('2d');
    expect(graphicsMode(true, stored('prova'))).toBe('prova');
    expect(graphicsMode(false, stored('2d'))).toBe('auto');
  });

  it('anything else, or a blocked storage, tries WebGPU', () => {
    expect(graphicsMode(true, stored(null))).toBe('auto');
    expect(graphicsMode(true, stored('x'))).toBe('auto');
    expect(graphicsMode(true, { getItem: () => { throw new Error('blocked'); } })).toBe('auto');
  });

  it('a lost device is tried once more, then the 2D drawing stays', () => {
    expect(graphicsPlan(1)).toBe('retry');
    expect(graphicsPlan(2)).toBe('stop');
  });
});
