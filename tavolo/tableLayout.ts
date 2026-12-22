// Where everything goes on the table seen from a seat: the tabletop, the plate and the players around
// it. Pure: the screen measures its box and draws what this says.

/** How much the depth of the table is squashed (1 would be seen from above). */
export const TABLE_TILT = 0.62;

export interface SeatSpot { x: number; y: number; scale: number; w: number } // centre, size by distance, width
export interface TableLayout {
  seatH: number;
  compact: boolean; // short table: smaller seats
  depth: number;    // thickness of the tabletop's side
  top: { left: number; top: number; width: number; height: number };
  plate: { cx: number; cy: number; d: number }; // d is the width: its height is d * TABLE_TILT
  seats: SeatSpot[];
}

const MIN_SEAT_W = 56, MAX_SEAT_W = 124;
const COMPACT_UNDER = 290;
const FAR = 0.92, NEAR = 1.05; // the size of the farthest and of the nearest seat
const POT_ROOM = 22;           // the pot total hangs under the plate
const CLEAR = 4;               // space kept around the plate

// Whether two seats touch
const touch = (p: SeatSpot, q: SeatSpot, seatH: number) =>
  Math.abs(p.x - q.x) < (p.w * p.scale + q.w * q.scale) / 2 + 2 && Math.abs(p.y - q.y) < (seatH * (p.scale + q.scale)) / 2 + 2;

// Clockwise from the top left, in table order
function spots(width: number, height: number, n: number, seatW: number, seatH: number): SeatSpot[] {
  const a = width / 2 - (seatW * NEAR) / 2;
  const b = height / 2 - (seatH * NEAR) / 2;
  return Array.from({ length: n }, (_, i) => {
    const angle = ((-90 - 180 / n + (i * 360) / n) * Math.PI) / 180;
    const sin = Math.sin(angle);
    return { x: width / 2 + a * Math.cos(angle), y: height / 2 + b * sin, scale: FAR + ((NEAR - FAR) * (sin + 1)) / 2, w: seatW };
  });
}

const crowded = (seats: SeatSpot[], seatH: number) => seats.some((p, i) => seats.slice(i + 1).some(q => touch(p, q, seatH)));

export function tableLayout(width: number, height: number, players: number): TableLayout {
  // A tall box would stretch the table, which would no longer look tilted: it stays wider than
  // tall and sits in the middle
  const h = Math.min(height, Math.max(260, width * 0.95));
  const offset = (height - h) / 2;

  let compact = h < COMPACT_UNDER;
  let seatW = 0, seatH = 0;
  let seats: SeatSpot[] = [];
  // Narrow the seats until none covers another; a tall table turns compact before giving up
  for (const size of compact ? [[72, 36], [72, 32]] : [[76, 48], [72, 36], [72, 32]]) {
    [seatW, seatH] = size;
    compact = seatH < 48;
    seats = spots(width, h, players, seatW, seatH);
    while (crowded(seats, seatH) && seatW > MIN_SEAT_W) {
      seatW -= 2;
      seats = spots(width, h, players, seatW, seatH);
    }
    if (!crowded(seats, seatH)) break;
  }

  // The widest plate, with its pot under it, that leaves every seat free
  const cx = width / 2, cy = h / 2 - POT_ROOM / 3;
  const free = (s: SeatSpot, d: number) => {
      const w = (s.w * s.scale) / 2 + CLEAR, hh = (seatH * s.scale) / 2 + CLEAR;
      const beside = Math.abs(s.x - cx) >= d / 2 + w;
      const above = s.y + hh <= cy - (d * TABLE_TILT) / 2;
      const below = s.y - hh >= cy + (d * TABLE_TILT) / 2 + POT_ROOM;
      return beside || above || below;
  };
  let d = Math.floor(Math.min(300, width * 0.8, (h - POT_ROOM) / TABLE_TILT));
  while (d > 100 && !seats.every(s => free(s, d))) d -= 2;

  // Then the seats with room to spare widen, a step each in turn so neighbours share it
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of seats) {
      const wider = { ...s, w: s.w + 2 };
      const half = (wider.w * s.scale) / 2;
      if (wider.w > MAX_SEAT_W || s.x - half < 0 || s.x + half > width) continue;
      if (!free(wider, d) || seats.some(o => o !== s && touch(wider, o, seatH))) continue;
      s.w = wider.w;
      grew = true;
    }
  }

  const depth = compact ? 12 : 20;
  return {
    seatH,
    compact,
    depth,
    top: { left: 14, top: seatH * 0.5 + offset, width: width - 28, height: h - seatH - depth },
    plate: { cx, cy: cy + offset, d },
    seats: seats.map(s => ({ ...s, y: s.y + offset })),
  };
}
