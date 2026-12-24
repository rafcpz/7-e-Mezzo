import { describe, expect, it } from 'vitest';
import { POT_HANG, RIM_SHARE, balanceSize, potSize, tableLayout, type TableLayout } from './tableLayout';

type Box = { left: number; right: number; top: number; bottom: number };
const boxes = (t: TableLayout): Box[] =>
  t.seats.map(s => ({ left: s.x - s.w / 2, right: s.x + s.w / 2, top: s.y - t.seatH / 2 - t.tagH, bottom: s.y + t.seatH / 2 }));
const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
// The plate is round
const onPlate = ({ plate }: TableLayout, b: Box) =>
  Math.hypot(Math.max(b.left, Math.min(plate.cx, b.right)) - plate.cx, Math.max(b.top, Math.min(plate.cy, b.bottom)) - plate.cy) < plate.d / 2;
const potBox = ({ plate }: TableLayout): Box => {
  const bottom = plate.cy + plate.d / 2 + POT_HANG, { w, h } = potSize(plate.d);
  return { left: plate.cx - w / 2, right: plate.cx + w / 2, top: bottom - h, bottom };
};

// Phones with the keypad hidden and shown, a small phone, a tablet column
const SIZES = [[344, 230], [344, 430], [374, 430], [374, 355], [359, 250], [328, 220], [440, 320]] as const;

describe.each(SIZES)('a table of %i x %i', (width, height) => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('%i players: every seat inside, none over another, the plate or the pot', n => {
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
    for (const b of seats) {
      expect(onPlate(t, b)).toBe(false);
      expect(overlap(b, potBox(t))).toBe(false);
    }
    expect(t.plate.d).toBeGreaterThanOrEqual(98);
    // The plate stands on the cloth, inside the wooden rim: a circle no wider than the oval's short side
    const { plate, top } = t, off = Math.hypot(plate.cx - top.left - top.width / 2, plate.cy - top.top - top.height / 2);
    expect(plate.d / 2 + off).toBeLessThanOrEqual(Math.min(top.width, top.height) / 2 - RIM_SHARE * plate.d / 2);
    // Still a target for a finger, and a name that can be read
    for (const s of t.seats) expect(s.w).toBeGreaterThanOrEqual(56);
  });
});

describe('where the players sit', () => {
  it('clockwise from the top left, in table order', () => {
    const t = tableLayout(361, 430, 6);
    const side = (i: number) => [Math.sign(Math.round(t.seats[i].x - 180.5)), Math.sign(Math.round(t.seats[i].y - 215 - t.tagH / 2))];
    expect([0, 1, 2, 3, 4, 5].map(side)).toEqual([[-1, -1], [1, -1], [1, 0], [1, 1], [-1, 1], [-1, 0]]);
  });

  it('a short table has compact seats, a tall one has not', () => {
    expect(tableLayout(361, 250, 6).compact).toBe(true);
    expect(tableLayout(361, 430, 6).compact).toBe(false);
  });

  it('the seats at the two ends take the room the side ones cannot', () => {
    const t = tableLayout(374, 355, 6);
    expect(t.seats[0].w).toBeGreaterThanOrEqual(110); // "Giocatore 1" on one line
    expect(t.seats[2].w).toBeLessThan(t.seats[0].w);
    expect(t.plate.d).toBeGreaterThanOrEqual(130);
  });

  it('keeps room for a word over the seats only where every seat can carry one', () => {
    for (const players of [2, 3, 4, 5, 6]) {
      const t = tableLayout(374, 346, players);
      expect(t.tagH).toBeGreaterThan(0);
      for (const s of t.seats) expect(s.w).toBeGreaterThanOrEqual(86); // «ha giocato»
    }
    expect(tableLayout(374, 346, 12).tagH).toBe(0);
    expect(tableLayout(304, 220, 4).tagH).toBe(0);
  });

  it('a very tall box does not stretch the table into a tube, and it sits in the middle', () => {
    const t = tableLayout(361, 900, 4);
    expect(t.top.height).toBeLessThanOrEqual(361 * 1.25);
    expect(t.plate.cy).toBeGreaterThan(400);
    expect(t.plate.cy).toBeLessThan(500);
  });
});

describe('the size of a balance on a seat', () => {
  it('is large where there is room', () => {
    expect(balanceSize('−0,20 €', 110, false)).toBe(15);
    expect(balanceSize('−0,20 €', 90, true)).toBe(13);
  });
  it('gets smaller rather than being cut, but never under 11', () => {
    expect(balanceSize('−12,50 €', 56, true)).toBeLessThan(13);
    expect(balanceSize('−1234,50 €', 56, true)).toBe(11);
  });
});
