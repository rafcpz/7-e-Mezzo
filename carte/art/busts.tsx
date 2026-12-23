// The figures with two heads (Piacentine and Trevisane): one half is drawn in the upper part of the
// card, down to y = 83, and turned round for the other.
import React from 'react';
import type { Suit } from '../deck';
import type { SkinColors } from '../skin';
import { features, hand, motif, type Color, type Hat, type Look } from './figures';
import { isLong, type Pips } from './pips';
import { at, c, each, line, p } from './shapes';

export interface Bust extends Look {
  sleeve: Color;
  beard?: boolean;
  /** Drawn over the figure: an axe, a spear, a shield. */
  extra?: Hat;
}
export interface Mounted extends Bust {
  coat: Color;
  mane: Color;
}

/** What makes the clothes of one deck: a scalloped ruff and flowered sleeves, or a plain collar. */
export interface Dress {
  pips: Pips;
  flowered: boolean;
  /** The land beside the head, in both halves. */
  beside?: (suit: Suit) => React.ReactNode;
}

/** The half and its double, each cut at the middle by an <svg> of its own, without ids. */
export const twoHeads = (half: React.ReactNode): React.ReactNode => {
  const cut = (
    <svg role="presentation" x="3.4" y="8.6" width="93.2" height="74.4" viewBox="3.4 8.6 93.2 74.4" overflow="hidden">
      <g transform="translate(50 83) scale(.91) translate(-50 -83)">{half}</g>
    </svg>
  );
  return (
    <>
      {cut}
      <g transform="rotate(180 50 83)">{cut}</g>
      {line('M3.4 83 L96.6 83', 1)}
    </>
  );
};

const flowers = (k: SkinColors, spots: Array<[number, number]>, color: string) => (
  <g stroke="none">
    {each(spots, ([x, y]) => (
      <>
        {each([[0, -1.7], [1.7, 0], [0, 1.7], [-1.7, 0]], ([dx, dy]) => c(x + dx, y + dy, 1.2, color))}
        {c(x, y, 0.9, k.yellow)}
      </>
    ))}
  </g>
);

const ruff = (k: SkinColors, x: number, y: number) => (
  <>
    {each([-13, -8, -2.8, 2.8, 8, 13], (dx) => c(x + dx, y + 5.4 - Math.abs(dx) / 3.4, 3.3, k.white))}
    <ellipse cx={x} cy={y} rx="14" ry="5.4" fill={k.white} />
  </>
);
const collar = (k: SkinColors, x: number, y: number) => p(`M${x - 14} ${y + 2} L${x - 9} ${y - 4} L${x + 9} ${y - 4} L${x + 14} ${y + 2} L${x + 6} ${y + 8} L${x} ${y + 3} L${x - 6} ${y + 8}Z`, k.white);

function head(look: Bust, x: number, y: number, size: number, k: SkinColors) {
  const hair = k[look.hair];
  return at(x, y, size, (
    <>
      {p('M-11 -8 C-18 2 -17 13 -11 17 L11 17 C17 13 18 2 11 -8Z', hair)}
      <ellipse cx="0" cy="0" rx="10" ry="11.8" fill={k.skin} />
      {look.beard && p('M-10 1 C-11 12 -6 18 0 20 C6 18 11 12 10 1 C8 7 4.4 4 0 3.8 C-4.4 4 -8 7 -10 1Z', hair)}
      {features(k)}
      {look.hat(k)}
    </>
  ));
}

/** The mark in the raised hand: long ones cross it, the others stand on it. */
const raised = (suit: Suit, x: number, y: number, k: SkinColors, pips: Pips) =>
  isLong(suit) ? at(x, y - 11, 0.98, pips[suit](k)) : at(x, y - 17, 0.74, pips[suit](k));

const arm = (x: number, y: number, k: SkinColors, cuff: string) => (
  <>
    {p(`M${x - 6.6} ${y + 10} L${x - 7.6} ${y + 3} L${x - 3.4} ${y + 5} L${x} ${y + 2} L${x + 3.4} ${y + 5} L${x + 7.6} ${y + 3} L${x + 6.6} ${y + 10}Z`, cuff)}
    {hand(x, y, k)}
  </>
);

/** Fante and re. */
export function bust(suit: Suit, look: Bust, k: SkinColors, { pips, flowered, beside }: Dress): React.ReactNode {
  const [main, under, trim, sleeve] = [k[look.main], k[look.under], k[look.trim], k[look.sleeve]];
  return (
    <>
      {beside?.(suit)}
      {p('M12 92 C12 66 26 55 40 50 L60 50 C74 55 88 66 88 92Z', k[look.cloak])}
      {line('M80 66 Q84 76 84 84 M22 78 Q20 82 20 86', 0.8)}
      {p('M30 92 C29 68 33 55 41 49 L59 49 C67 55 71 68 70 92Z', main)}
      {p('M42 50 L58 50 L60 78 L40 78Z', under)}
      {each([60, 68.6], (y) => at(50, y, 0.8, motif(suit, 0, 0, trim)))}
      {p('M31 75 L69 75 L69 92 L31 92Z', trim)}
      {line('M31 78 L69 78', 1.6, k.yellow)}
      {c(50, 83, 4, k.yellow)}
      {/* The arm across the chest */}
      {p('M62 52 C78 52 88 64 84 74 C80 82 70 80 62 76 L63 66 C67 68 69 66 68 63Z', sleeve)}
      {flowered && flowers(k, [[74, 60], [79, 69], [71, 73]], k[look.trim === look.sleeve ? 'red' : look.trim])}
      {p('M64.4 65 L63 76.6 L58.4 75 L59.6 66Z', flowered ? k.red : k.white)}
      {hand(56.6, 70.6, k)}
      {look.extra?.(k)}
      {/* The raised arm, and what it holds */}
      {raised(suit, 17, 47, k, pips)}
      {p('M39 52 C28 53 26 60 24.6 63 L23 55 L11 55 C8 70 14 81 26 79 C36 77 40 68 42 62Z', sleeve)}
      {flowered && flowers(k, [[17, 63], [22, 72], [32, 67]], k[look.trim === look.sleeve ? 'red' : look.trim])}
      {arm(17, 47, k, flowered ? k.red : k.white)}
      {(flowered ? ruff : collar)(k, 50, 50)}
      {head(look, 50, 34, 1, k)}
    </>
  );
}

/** Cavallo: the horse's head beside the rider's. */
export function mounted(suit: Suit, look: Mounted, k: SkinColors, { pips, flowered, beside }: Dress): React.ReactNode {
  const [main, under, trim, sleeve, coat, mane] = [k[look.main], k[look.under], k[look.trim], k[look.sleeve], k[look.coat], k[look.mane]];
  return (
    <>
      {beside?.(suit)}
      {p('M8 92 C8 64 20 53 32 50 L46 50 C58 55 62 70 62 92Z', k[look.cloak])}
      {p('M22 92 C21 68 25 55 32 50 L45 50 C54 56 58 72 58 92Z', main)}
      {p('M34 50 L43 50 L45 92 L33 92Z', under)}
      <g strokeWidth=".6">{each([61, 68, 75], (y) => c(38.8, y, 1.6, trim))}</g>
      {/* The horse */}
      {p('M52 92 C52 72 57 53 67 46 L68 37 L74 43 C82 47 88 57 93.4 65 C96 70 92 75 87 73.6 C83 72.6 80 70 77 70 C75 77 77 84 80 92Z', coat)}
      {p('M48 92 C47 70 53 50 66 42 L70 47 L64 50 L66 54 L60 57 L62 62 L57 66 L59 71 L54 76 L57 82 L54 92Z', mane)}
      {c(77.4, 54, 1.7, k.ink)}
      {c(90.6, 68.4, 1, k.ink)}
      {line('M70 46 L78 63 L72 72 M78 63 L88 60 M78 63 L83 72', 2, trim)}
      {c(78, 63, 1.8, k.yellow)}
      {line('M56 80 Q68 86 79 82', 3, trim)}
      {/* The hand on the reins */}
      {line('M82 71 Q70 82 55 75', 1.6, trim)}
      {p('M45 52 C56 54 62 64 60 72 C57 77 53 77 48 76Z', sleeve)}
      {flowered && flowers(k, [[51, 60], [55, 67]], k[look.trim === look.sleeve ? 'red' : look.trim])}
      {hand(54, 77, k)}
      {look.extra?.(k)}
      {raised(suit, 14, 47, k, pips)}
      {p('M31 53 C24 54 23 60 22 63 L20.4 55 L8 55 C5 70 10 81 21 79 C29 77 33 69 34 62Z', sleeve)}
      {flowered && flowers(k, [[14, 63], [18, 72], [27, 67]], k[look.trim === look.sleeve ? 'red' : look.trim])}
      {arm(14, 47, k, flowered ? k.red : k.white)}
      {at(38.5, 50.4, 0.86, (flowered ? ruff : collar)(k, 0, 0))}
      {head(look, 38.5, 35, 0.92, k)}
    </>
  );
}
