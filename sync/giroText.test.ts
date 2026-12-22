import { describe, expect, it } from 'vitest';
import { giroText } from './giroText';

describe('giro on the page of the other phones', () => {
  it('counts against the giri the dealer has', () => {
    expect(giroText(1, 2)).toBe('Giro 1 di 2');
    expect(giroText(2, 2)).toBe('Giro 2 di 2');
  });

  // The limit blocks nothing: the dealer may go on past it
  it('never says "3 di 2"', () => {
    expect(giroText(3, 2)).toBe('Giro 3 (previsti 2)');
    expect(giroText(2, 1)).toBe('Giro 2 (previsto 1)');
  });

  it('has only the number when there is no limit', () => {
    expect(giroText(4, null)).toBe('Giro 4');
  });
});
