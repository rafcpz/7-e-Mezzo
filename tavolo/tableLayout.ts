// Where everything goes on the table seen from above: the tabletop, the plate and the players around
// it. Pure: the screen measures its box and draws what this says.

export interface SeatSpot { x: number; y: number; w: number } // centre and width
export interface TableLayout {
  seatH: number;
  compact: boolean; // short table: smaller seats
  depth: number;    // thickness of the tabletop's side
  top: { left: number; top: number; width: number; height: number };
  plate: { cx: number; cy: number; d: number };
  seats: SeatSpot[];
}

const MIN_SEAT_W = 56, MAX_SEAT_W = 124;
const COMPACT_UNDER = 290;
export const POT_HANG = 16; // how far the pot total hangs under the plate
const CLEAR = 4;            // space kept around the plate
/** Width of the wooden rim, as a share of the plate's radius (the WebGPU table is built with it). */
export const RIM_SHARE = .15;

/** The room the pot total takes under a plate of this width (it grows with the plate). */
export const potSize = (d: number) => ({ w: Math.min(136, 40 + d * 0.4), h: Math.min(36, 20 + d * 0.1) });

/** Space between a seat's edge and its text, on each side. */
export const SEAT_PAD = 2;
/** The size of a balance (px): as large as the seat takes without cutting it. */
export function balanceSize(text: string, seatW: number, compact: boolean): number {
  // Widths in Figtree bold, in em: digits, signs and € are wide, commas, dots and spaces narrow
  const em = [...text].reduce((sum, c) => sum + (/[,.\s]/.test(c) ? .27 : .65), 0);
  return Math.max(11, Math.min(compact ? 13 : 15, Math.floor((seatW - SEAT_PAD * 2) / em)));
}

// Whether two seats touch
const touch = (p: SeatSpot, q: SeatSpot, seatH: number) =>
  Math.abs(p.x - q.x) < (p.w + q.w) / 2 + 2 && Math.abs(p.y - q.y) < seatH + 2;

// Clockwise from the top left, in table order
function spots(width: number, height: number, n: number, seatW: number, seatH: number): SeatSpot[] {
  const a = width / 2 - seatW / 2;
  const b = height / 2 - seatH / 2;
  return Array.from({ length: n }, (_, i) => {
    const angle = ((-90 - 180 / n + (i * 360) / n) * Math.PI) / 180;
    return { x: width / 2 + a * Math.cos(angle), y: height / 2 + b * Math.sin(angle), w: seatW };
  });
}

const crowded = (seats: SeatSpot[], seatH: number) => seats.some((p, i) => seats.slice(i + 1).some(q => touch(p, q, seatH)));

export function tableLayout(width: number, height: number, players: number): TableLayout {
  // A very tall box would stretch the table into a tube: it keeps its shape and sits in the middle
  const h = Math.min(height, Math.max(260, width * 1.25));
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

  const depth = compact ? 9 : 13;
  const rim = Math.round(width * 0.08); // the side seats sit across the wooden rim
  // Seats at the top and at the bottom sit across the rim too; two players are both at the sides
  const above = players > 2 ? seatH / 2 : 4;
  const top = { left: rim, top: above, width: width - rim * 2, height: h - above * 2 - depth };

  // The widest plate, with its pot under it, that stays on the cloth and leaves every seat free
  const cx = width / 2, cy = h / 2 - POT_HANG / 3;
  const free = (s: SeatSpot, d: number) => {
    const left = s.x - s.w / 2 - CLEAR, right = s.x + s.w / 2 + CLEAR;
    const top = s.y - seatH / 2 - CLEAR, bottom = s.y + seatH / 2 + CLEAR;
    // The plate is round: what counts is the seat's point nearest to its centre
    const nearX = Math.max(left, Math.min(cx, right)), nearY = Math.max(top, Math.min(cy, bottom));
    if (Math.hypot(nearX - cx, nearY - cy) < d / 2) return false;
    const pot = potSize(d), potBottom = cy + d / 2 + POT_HANG;
    return right <= cx - pot.w / 2 || left >= cx + pot.w / 2 || top >= potBottom || bottom <= potBottom - pot.h;
  };
  const off = Math.abs(cy - top.top - top.height / 2);
  const cloth = Math.floor((Math.min(top.width, top.height) - 2 * off - 2) / (1 + RIM_SHARE));
  let d = Math.floor(Math.min(250, width * 0.62, h - 2 * POT_HANG, cloth));
  while (d > 100 && !seats.every(s => free(s, d))) d -= 2;

  // Then the seats with room to spare widen, a step each in turn so neighbours share it. At a full
  // table only a little: a few wide seats among narrow ones would look uneven
  const maxW = Math.min(MAX_SEAT_W, seatW + (players > 8 ? 20 : 52));
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of seats) {
      const wider = { ...s, w: s.w + 2 };
      if (wider.w > maxW || s.x - wider.w / 2 < 0 || s.x + wider.w / 2 > width) continue;
      if (!free(wider, d) || seats.some(o => o !== s && touch(wider, o, seatH))) continue;
      s.w = wider.w;
      grew = true;
    }
  }

  return {
    seatH,
    compact,
    depth,
    top: { ...top, top: top.top + offset },
    plate: { cx, cy: cy + offset, d },
    seats: seats.map(s => ({ ...s, y: s.y + offset })),
  };
}
