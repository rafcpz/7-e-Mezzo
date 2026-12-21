import { describe, expect, it } from 'vitest';
import { viewersText } from './viewersText';

describe('viewersText', () => {
  it('says how many phones are connected', () => {
    expect(viewersText(0)).toBe('Nessun telefono collegato');
    expect(viewersText(1)).toBe('1 telefono collegato');
    expect(viewersText(2)).toBe('2 telefoni collegati');
    expect(viewersText(11)).toBe('11 telefoni collegati');
  });
});
