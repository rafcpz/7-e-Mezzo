import { describe, expect, it } from 'vitest';
import { TABLE_TILT, tableLayout, type TableLayout } from './tableLayout';

type Box = { left: number; right: number; top: number; bottom: number };
const boxes = (t: TableLayout): Box[] =>
  t.seats.map(s => {
    const w = t.seatW * s.scale, h = t.seatH * s.scale;
    return { left: s.x - w / 2, right: s.x + w / 2, top: s.y - h / 2, bottom: s.y + h / 2 };
  });
const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const plateBox = (t: TableLayout): Box => ({
  left: t.plate.cx - t.plate.d / 2,
  right: t.plate.cx + t.plate.d / 2,
  top: t.plate.cy - (t.plate.d * TABLE_TILT) / 2,
  bottom: t.plate.cy + (t.plate.d * TABLE_TILT) / 2,
});

// Phones with the keypad hidden and shown, a small phone, a tablet column
const SIZES = [[361, 430], [361, 250], [328, 220], [440, 320]] as const;

describe.each(SIZES)('a table of %i x %i', (width, height) => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('%i players: every seat inside, none over another or over the plate', n => {
    const t = tableLayout(width, height, n);
    const seats = boxes(t);
    expect(seats).toHaveLength(n);
    for (const b of seats) {
      expect(b.left).toBeGreaterThanOrEqual(-0.5);
      expect(b.right).toBeLessThanOrEqual(width + 0.5);
      expect(b.top).toBeGreaterThanOrEqual(-0.5);
      expect(b.bottom).toBeLessThanOrEqual(height + 0.5);
    }
    seats.forEach((a, i) => seats.slice(i + 1).forEach(b => expect(overlap(a, b)).toBe(false)));
    for (const b of seats) expect(overlap(b, plateBox(t))).toBe(false);
    expect(t.plate.d).toBeGreaterThanOrEqual(100);
    // Still a target for a finger, and a name that can be read
    expect(t.seatW).toBeGreaterThanOrEqual(56);
  });
});

describe('where the players sit', () => {
  it('clockwise from the top left, in table order', () => {
    const t = tableLayout(361, 430, 6);
    const side = (i: number) => [Math.sign(Math.round(t.seats[i].x - 180.5)), Math.sign(Math.round(t.seats[i].y - 215))];
    expect([0, 1, 2, 3, 4, 5].map(side)).toEqual([[-1, -1], [1, -1], [1, 0], [1, 1], [-1, 1], [-1, 0]]);
  });

  it('the near seats are drawn bigger than the far ones', () => {
    const t = tableLayout(361, 430, 6);
    expect(t.seats[3].scale).toBeGreaterThan(t.seats[0].scale);
  });

  it('a short table has compact seats, a tall one has not', () => {
    expect(tableLayout(361, 250, 6).compact).toBe(true);
    expect(tableLayout(361, 430, 6).compact).toBe(false);
  });

  it('a very tall box does not stretch the table into a tube', () => {
    const t = tableLayout(361, 900, 4);
    expect(t.top.height).toBeLessThanOrEqual(361 * 1.2);
    // ...and it sits in the middle of the box
    expect(t.plate.cy).toBeGreaterThan(400);
    expect(t.plate.cy).toBeLessThan(500);
  });
});
