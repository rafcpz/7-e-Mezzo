import { describe, expect, it } from 'vitest';
import { isNameTaken } from './names';

describe('isNameTaken', () => {
  it('finds a name already at the table, whatever the case and the outer spaces', () => {
    expect(isNameTaken(['Anna', 'Bruno'], ' anna ')).toBe(true);
    expect(isNameTaken(['Anna ', 'Bruno'], 'ANNA')).toBe(true);
    expect(isNameTaken(['Anna', 'Bruno'], 'Annalisa')).toBe(false);
  });

  it('does not count the player being renamed', () => {
    expect(isNameTaken(['Anna', 'Bruno'], 'ANNA', 0)).toBe(false);
    expect(isNameTaken(['Anna', 'Bruno'], 'anna', 1)).toBe(true);
  });
});
