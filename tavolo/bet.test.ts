import { describe, it, expect } from 'vitest';
import { addToBet } from './bet';

describe('addToBet', () => {
  it('starts from an empty bet', () => expect(addToBet('', 0.2)).toBe('0,20'));
  it('adds to a typed amount', () => expect(addToBet('0,20', 0.5)).toBe('0,70'));
  it('rounds to cents', () => expect(addToBet('1,1', 0.2)).toBe('1,30'));
  it('counts an invalid field as 0', () => expect(addToBet('abc', 0.2)).toBe('0,20'));
});
