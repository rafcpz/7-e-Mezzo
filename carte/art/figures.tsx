import React from 'react';
import type { Rank, Suit } from '../deck';
import type { SkinColors } from '../skin';
import { isLong, PIPS, type Pips } from './pips';
import { at, c, each, line, mirrored, p, range } from './shapes';

export type Color = keyof SkinColors;
export type Hat = (k: SkinColors) => React.ReactNode;

/** What tells the same figure of two suits apart. */
export interface Look {
  main: Color; // robe, tunic
  under: Color; // what shows beneath it
  trim: Color;
  cloak: Color;
  hair: Color;
  hat: Hat;
  flip?: boolean; // facing the other way
}

// ---- Headgear, around a face centred on 0,0 and about 20 wide; the brim runs at y = -8 ----

export const crown: Hat = (k) => (
  <>
    {p('M-13 -8 L-16.4 -27 L-7.6 -19 L0 -31.6 L7.6 -19 L16.4 -27 L13 -8 C5 -11.8 -5 -11.8 -13 -8Z', k.yellow)}
    {c(-16.4, -27.4, 2.4, k.red)}
    {c(0, -32, 2.7, k.red)}
    {c(16.4, -27.4, 2.4, k.red)}
    {c(0, -15.4, 2.5, k.blue)}
    {c(-7.6, -13.6, 1.7, k.red)}
    {c(7.6, -13.6, 1.7, k.red)}
  </>
);
export const closedCrown: Hat = (k) => (
  <>
    {p('M-13 -11 C-20 -26 -6 -30 0 -23 C6 -30 20 -26 13 -11Z', k.red)}
    {line('M-13.6 -13 C-15 -24 -4 -27 0 -25 C4 -27 15 -24 13.6 -13 M0 -25 L0 -13', 2.6, k.yellow)}
    {p('M-1.4 -36 L1.4 -36 L1.4 -33.4 L4 -33.4 L4 -30.6 L1.4 -30.6 L1.4 -26 L-1.4 -26 L-1.4 -30.6 L-4 -30.6 L-4 -33.4 L-1.4 -33.4Z', k.yellow)}
    {c(0, -25.4, 2.6, k.blue)}
    {p('M-13 -7 L-14.6 -15.6 L-9 -13 L-4.6 -17 L0 -13.6 L4.6 -17 L9 -13 L14.6 -15.6 L13 -7 C5 -10.8 -5 -10.8 -13 -7Z', k.yellow)}
  </>
);
export const crownedHelm: Hat = (k) => (
  <>
    {p('M2 -25 C8 -36 20 -36 23 -26 C24 -19 21 -14 18 -11 C19 -19 13 -23 4 -21Z', k.red)}
    {p('M-13.4 2 C-16 -20 -8 -27 0 -28 C8 -27 16 -20 13.4 2 L10 -1 C10 -7 6 -9 0 -9 C-6 -9 -10 -7 -10 -1Z', k.blue)}
    {line('M-6 -24 Q-9 -19 -9 -14', 1.4, k.white)}
    {p('M-13.8 -9 L-16 -20 L-8.6 -15.6 L0 -23 L8.6 -15.6 L16 -20 L13.8 -9 C5 -13 -5 -13 -13.8 -9Z', k.yellow)}
    {c(0, -14.6, 2.2, k.red)}
  </>
);
export const crownedTurban: Hat = (k) => (
  <>
    {p('M-9 -20 L-10 -32 L-4 -26 L0 -35 L4 -26 L10 -32 L9 -20Z', k.yellow)}
    {p('M-14.4 -6.6 C-22 -16 -13 -26 0 -24.6 C13 -26 22 -16 14.4 -6.6 C6 -11.6 -6 -11.6 -14.4 -6.6Z', k.white)}
    {line('M-15 -9 C-10 -19 0 -23 9 -23 M-6 -10.4 C0 -17 8 -20 16 -17 M5 -10.4 C9 -13 13 -14 17 -13', 1)}
    {c(0, -14, 3, k.red)}
  </>
);
export const featheredCap: Hat = (k) => (
  <>
    {p('M10 -15 C18 -19 27 -31 24 -37 C14 -37 6 -29 5 -17Z', k.white)}
    {line('M8 -17 C14 -23 19 -29 22 -35', 0.7)}
    {p('M-15 -8 C-14 -21 -4 -24 3 -23 C11 -22 15 -15 15 -8 C6 -12 -6 -12 -15 -8Z', k.red)}
    {p('M-17 -7 C-8 -12.6 8 -12.6 17 -7 L16 -3.6 C7 -8 -7 -8 -16 -3.6Z', k.yellow)}
  </>
);
export const beret: Hat = (k) => (
  <>
    {p('M-16 -8 C-19 -20 -2 -27 11 -22 C22 -18 26 -4 21 11 C19 13 16 12 15.6 9 C17 2 16 -4 13 -8 C5 -12 -7 -12 -16 -8Z', k.blue)}
    {line('M-9 -19 C0 -23 11 -20 16 -11', 0.8)}
    {c(18.4, 11.6, 2.8, k.yellow)}
    {p('M-16.4 -7.4 C-7 -12.4 7 -12.4 14.4 -7.4 L13.6 -4 C6 -8 -6 -8 -15.4 -4Z', k.red)}
    {c(-9, -8.6, 2, k.yellow)}
  </>
);
export const morion: Hat = (k) => (
  <>
    {p('M-9 -23 C-13 -33 -2 -38 5 -35 C14 -34 20 -26 20 -16 C16 -22 10 -25 3 -25Z', k.white)}
    {p('M-13 -8 C-13 -20 -7 -27 0 -27 C7 -27 13 -20 13 -8 C5 -12 -5 -12 -13 -8Z', k.blue)}
    {p('M-2.4 -28.6 L2.4 -28.6 L2 -11 L-2 -11Z', k.yellow)}
    {p('M-19 -11 C-12 -5 -7 -10.6 0 -10.6 C7 -10.6 12 -5 19 -11 C16 -2.4 8 -6 0 -6 C-8 -6 -16 -2.4 -19 -11Z', k.yellow)}
  </>
);
export const hood: Hat = (k) => (
  <>
    {p('M-13.6 12 C-18 -14 -9 -20 -2 -21 C3 -29 14 -31 20 -25 C14 -24 13 -17 13.4 -8 L13.6 12 L9.4 8 C11 -4 7 -8.6 0 -8.6 C-7 -8.6 -11 -4 -9.4 8Z', k.green)}
    {c(20.4, -25, 2.6, k.yellow)}
    {p('M-12 -9 C-5 -13 5 -13 12 -9 L12 -5.6 C5 -9.4 -5 -9.4 -12 -5.6Z', k.yellow)}
  </>
);
export const plumedHat: Hat = (k) => (
  <>
    {p('M4 -20 C13 -31 27 -29 28 -20 C24 -23 21 -21 21 -17 C17 -19 12 -17 8 -14Z', k.yellow)}
    {p('M-10 -8 C-12 -19 -6 -24 0 -24 C6 -24 12 -19 10 -8Z', k.red)}
    {p('M-20 -9 C-10 -14.4 10 -14.4 20 -9 C16 -3 8 -7.6 0 -7.6 C-8 -7.6 -16 -3 -20 -9Z', k.red)}
    {p('M-10.6 -14 C-4 -17 4 -17 10.6 -14 L10.4 -10.6 C4 -13 -4 -13 -10.4 -10.6Z', k.white)}
  </>
);
export const turban: Hat = (k) => (
  <>
    {p('M-3 -22 C-6 -32 3 -36 7 -32 C2 -32 1 -27 4 -22Z', k.white)}
    {p('M-14 -6 C-22 -15 -12 -25 0 -23.6 C12 -25 22 -15 14 -6 C6 -11.4 -6 -11.4 -14 -6Z', k.yellow)}
    {line('M-15 -8 C-10 -18 0 -22 9 -22 M-6 -10 C0 -16 8 -19 16 -16 M5 -10 C9 -12 13 -13 17 -12', 1)}
    {c(1, -19, 2.8, k.red)}
  </>
);

/** What one deck changes in the full-length figures. */
export interface FigureStyle {
  pips: Pips;
  kings: Record<Suit, Look>;
  pages: Record<Suit, Look>;
  riders: Record<Suit, Look & { coat: Color; mane: Color }>;
  ermine: boolean; // on the kings' shoulders and hem
}

const KINGS: Record<Suit, Look> = {
  denari: { main: 'red', under: 'blue', trim: 'yellow', cloak: 'red', hair: 'brown', hat: crown },
  coppe: { main: 'blue', under: 'red', trim: 'yellow', cloak: 'blue', hair: 'white', hat: closedCrown, flip: true },
  spade: { main: 'green', under: 'yellow', trim: 'red', cloak: 'green', hair: 'ink', hat: crownedHelm },
  bastoni: { main: 'yellow', under: 'green', trim: 'red', cloak: 'yellow', hair: 'brown', hat: crownedTurban, flip: true },
};
const PAGES: Record<Suit, Look> = {
  denari: { main: 'green', under: 'yellow', trim: 'red', cloak: 'red', hair: 'brown', hat: beret, flip: true },
  coppe: { main: 'blue', under: 'yellow', trim: 'red', cloak: 'green', hair: 'brown', hat: featheredCap },
  spade: { main: 'red', under: 'blue', trim: 'yellow', cloak: 'blue', hair: 'ink', hat: morion, flip: true },
  bastoni: { main: 'yellow', under: 'red', trim: 'blue', cloak: 'brown', hair: 'brown', hat: hood },
};
const RIDERS: Record<Suit, Look & { coat: Color; mane: Color }> = {
  denari: { main: 'red', under: 'yellow', trim: 'blue', cloak: 'blue', hair: 'brown', hat: turban, coat: 'skin', mane: 'brown', flip: true },
  coppe: { main: 'green', under: 'yellow', trim: 'red', cloak: 'red', hair: 'brown', hat: plumedHat, coat: 'white', mane: 'yellow' },
  spade: { main: 'blue', under: 'yellow', trim: 'red', cloak: 'green', hair: 'ink', hat: morion, coat: 'white', mane: 'ink' },
  bastoni: { main: 'yellow', under: 'green', trim: 'red', cloak: 'red', hair: 'brown', hat: featheredCap, coat: 'brown', mane: 'ink', flip: true },
};

const NAPOLETANE: FigureStyle = { pips: PIPS, kings: KINGS, pages: PAGES, riders: RIDERS, ermine: true };

// ---- Parts shared by the figures ----

/** Eyes, brows, nose, cheeks and mouth on a face centred on 0,0. The same face never comes twice in a
 *  rank: open, stern, with a sidelong look, laughing. */
export const features = (k: SkinColors, face = 0) => {
  const look = [0, 0, 1.1, 0][face];
  const brows = ['M-5.6 -3.4 Q-3.4 -5 -1.6 -3.4 M1.6 -3.4 Q3.4 -5 5.6 -3.4', 'M-6.4 -5 L-1.4 -2.8 M6.4 -5 L1.4 -2.8', 'M-6 -3 Q-3.6 -4 -1.6 -3 M1.6 -4.6 Q4 -6.8 6.2 -4.4', 'M-6 -4.6 Q-3.6 -7 -1.4 -5 M1.4 -5 Q3.6 -7 6 -4.6'][face];
  const nose = ['M0 -1 L-1 2.6 L.7 2.8', 'M0 -2 L-1.8 3 L1.2 3.2', 'M0 -1 Q3 1.4 1.6 3 L-.6 2.8', 'M-1.4 2.4 Q0 4 1.4 2.4'][face];
  return (
    <>
      <g stroke="none">
        {face !== 1 && c(-6.2, 2.6, 1.7, k.red)}
        {face !== 1 && c(6.2, 2.6, 1.7, k.red)}
        {face !== 3 && c(-3.4 + look, -0.6, 1.15, k.ink)}
        {face !== 3 && c(3.4 + look, -0.6, 1.15, k.ink)}
      </g>
      {line(brows, face === 1 ? 1.5 : 0.85)}
      {line(nose, 0.85)}
      {face === 3 && line('M-5 0 Q-3.4 -2.2 -1.8 0 M1.8 0 Q3.4 -2.2 5 0', 1.1)}
      {face === 3 ? p('M-3.4 4.8 L3.4 4.8 C2.6 8 -2.6 8 -3.4 4.8Z', k.red) : line(['M-2 5 Q0 6.2 2 5', 'M-2.4 5.8 L2.4 5.8', 'M-1.4 5.8 Q1.4 6 2.8 4.4'][face], 1.4, k.red)}
    </>
  );
};
export const faceOf = (suit: Suit, rank: Rank): number => (['denari', 'spade', 'bastoni', 'coppe'].indexOf(suit) + rank - 8) % 4;
export const hand = (x: number, y: number, k: SkinColors) => (
  <>
    <ellipse cx={x} cy={y} rx="4.4" ry="4" fill={k.skin} />
    {line(`M${x - 1.2} ${y - 1.6} L${x + 2.6} ${y - 1.4} M${x - 1.2} ${y + 0.6} L${x + 2.8} ${y + 0.8}`, 0.6)}
  </>
);
/** The suit mark in the raised hand. */
const held = (suit: Suit, x: number, y: number, size: number, k: SkinColors, pips: Pips) =>
  isLong(suit) ? at(x, y, 1.12 * size, pips[suit](k)) : at(x, y - 6, 0.88 * size, pips[suit](k));

/** The pattern down the front of the robes, one per suit. */
export const motif = (suit: Suit, x: number, y: number, color: string) => {
  if (suit === 'denari') return p(`M${x} ${y - 4.5} L${x + 4} ${y} L${x} ${y + 4.5} L${x - 4} ${y}Z`, color);
  if (suit === 'coppe') return c(x, y, 3, color);
  if (suit === 'spade') return p(`M${x - 4.6} ${y - 3} L${x} ${y + 1} L${x + 4.6} ${y - 3} L${x + 4.6} ${y + 0.6} L${x} ${y + 4.6} L${x - 4.6} ${y + 0.6}Z`, color);
  return p(`M${x} ${y - 5} C${x + 4.6} ${y - 1} ${x + 3} ${y + 3} ${x} ${y + 5} C${x - 3} ${y + 3} ${x - 4.6} ${y - 1} ${x} ${y - 5}Z`, color);
};

function king(suit: Suit, k: SkinColors, { pips, kings, ermine }: FigureStyle) {
  const look = kings[suit];
  const [main, under, trim] = [k[look.main], k[look.under], k[look.trim]];
  const hair = k[look.hair];
  return (
    <>
      {/* The bell of the robe, open over the stole */}
      {p('M36 61 C18 72 15 114 10 154 L90 154 C85 114 82 72 64 61Z', main)}
      {line('M24 96 Q21 124 18 150 M31 104 Q28 128 26 146 M76 96 Q79 124 82 150 M69 104 Q72 128 74 146', 0.8)}
      {p('M39 60 L61 60 L73 154 L27 154Z', under)}
      {p('M44 60 L56 60 L60.4 154 L39.6 154Z', trim)}
      {each([112, 126, 140], (y) => motif(suit, 50, y, k[look.main]))}
      {p('M9.6 146 C24 149 76 149 90.4 146 L91 154.6 L9 154.6Z', ermine ? k.white : trim)}
      {ermine && <g stroke="none">{each(range(9), (i) => p(`M${14 + i * 9} 148.4 L${15.5 + i * 9} 152.8 L${12.5 + i * 9} 152.8Z`, k.ink))}</g>}
      {p('M35 96 L65 96 L66 103 L34 103Z', k[look.under === 'green' ? 'red' : 'green'])}
      {c(50, 99.6, 3.8, k.yellow)}
      {/* The hand on the belt, out of a wide sleeve */}
      {p('M62 62 C79 65 86 84 78 98 C72 106 63 102 58 97 L58 88 C64 89 67 86 66 80 C65 74 62 72 60 70Z', main)}
      {p('M58.6 87 L64 88.4 L63 98.6 L58 97.4Z', k.white)}
      {hand(54.8, 92.4, k)}
      {held(suit, 20, 50, 1, k, pips)}
      {/* The raised arm */}
      {p('M38 62 C31 66 29 71 27 74 L20 67 L13 75 C16 90 29 93 36 85 C40 80 41 75 42 71Z', main)}
      {p('M24 65 L16.8 74.6 L13 71 L20 61.6Z', k.white)}
      {hand(17.4, 64.6, k)}
      {/* Ermine */}
      {p('M31 64 C38 54 62 54 69 64 C64 76 36 76 31 64Z', ermine ? k.white : k[look.cloak])}
      {ermine && <g stroke="none">
        {each([[38, 65], [44.5, 69], [55.5, 69], [62, 65]], ([x, y]) => p(`M${x} ${y - 2.4} L${x + 1.4} ${y + 2.2} L${x - 1.4} ${y + 2.2}Z`, k.ink))}
      </g>}
      {/* Head, hair, beard */}
      {p('M38 38 C32 47 33 58 38.6 62 L61.4 62 C67 58 68 47 62 38Z', hair)}
      <ellipse cx="50" cy="44" rx="10.6" ry="12" fill={k.skin} />
      {suit === 'spade'
        ? p('M39.6 46 C40 57 45 63 50 64 C55 63 60 57 60.4 46 C58 51 54.4 48.6 50 48.2 C45.6 48.6 42 51 39.6 46Z', hair)
        : p('M39.4 45 C37.6 60 43 70 46 72 L47.4 68.6 L50 74 L52.6 68.6 L54 72 C57 70 62.4 60 60.6 45 C58 51 54.4 48.6 50 48.4 C45.6 48.6 42 51 39.4 45Z', hair)}
      {line('M45.6 56 Q46 62 47.4 65 M54.4 56 Q54 62 52.6 65', 0.7, look.hair === 'ink' ? k.white : undefined)}
      {at(50, 43, 1, features(k, faceOf(suit, 10)))}
      {at(50, 44, 1, look.hat(k))}
    </>
  );
}

function page(suit: Suit, k: SkinColors, { pips, pages }: FigureStyle) {
  const look = pages[suit];
  const [main, under, trim] = [k[look.main], k[look.under], k[look.trim]];
  return (
    <>
      {/* The short cloak behind */}
      {p('M62 60 C80 74 85 104 80 130 L70 123 L62 128 L58 100Z', k[look.cloak])}
      {line('M70 80 Q75 102 72 120', 0.8)}
      {/* Hose of two colours, long pointed shoes */}
      {p('M39 104 L49.4 104 L48 142 L39 142Z', trim)}
      {p('M50.6 104 L61 104 L61 142 L52 142Z', under)}
      {p('M38 136 L49 136 L48.8 154 L24 154 C25 150 34 149 38 146Z', k.brown)}
      {p('M51 136 L62 136 L62 146 C66 149 75 150 76 154 L51.2 154Z', k.brown)}
      {line('M38.4 139.6 L48.8 139.6 M51.2 139.6 L61.8 139.6', 1.6, k.yellow)}
      {/* The tunic, with a hem cut in tongues */}
      {p('M38 60 L62 60 L62 86 L71 113 L65 119 L60 113 L55 120 L50 113 L45 120 L40 113 L35 119 L29 113 L38 86Z', main)}
      {line('M42 94 L38 110 M46 94 L45 112 M54 94 L55 112 M58 94 L62 110', 0.8)}
      {p('M45.4 60 L54.6 60 L54.6 85 L45.4 85Z', under)}
      <g strokeWidth=".6">{each([67, 73.6, 80], (y) => c(50, y, 1.8, trim))}</g>
      {p('M37 85 L63 85 L63.6 92 L36.4 92Z', trim)}
      {c(50, 88.4, 3.2, k.yellow)}
      {/* The puffed sleeve, the hand on the belt */}
      {p('M60 60 C72 60 78 70 75 80 C74 86 69 92 62 97 L57 90 L62 84 C64 78 62 73 59 70Z', main)}
      {line('M66 64 Q71 70 69 80', 1.6, under)}
      {p('M56.4 89 L61 96.6 L63.6 95 L58.6 87.6Z', k.white)}
      {hand(56.6, 94, k)}
      {held(suit, 20, 54, 1, k, pips)}
      {p('M40 60 C30 62 28 71 27 76 L20.4 69.6 L14.4 77 C17 90 29 93 36 86 C41 81 41 76 42 71Z', main)}
      {line('M35 66 Q30 72 31 82', 1.6, under)}
      {p('M24.6 67 L17.6 76.4 L14 73 L21 63.6Z', k.white)}
      {hand(18.4, 66.8, k)}
      {/* The ruff */}
      {p('M37 61 L40 56 L60 56 L63 61 L59 65 L55 62 L50 66 L45 62 L41 65Z', k.white)}
      {p('M39 36 C33 45 34 55 38 58 L44 56 L56 56 L62 58 C66 55 67 45 61 36Z', k[look.hair])}
      <ellipse cx="50" cy="45" rx="9.8" ry="11.4" fill={k.skin} />
      {at(50, 45, 1, features(k, faceOf(suit, 8)))}
      {at(50, 45, 1, look.hat(k))}
    </>
  );
}

function rider(suit: Suit, k: SkinColors, { pips, riders }: FigureStyle) {
  const look = riders[suit];
  const [main, under, trim] = [k[look.main], k[look.under], k[look.trim]];
  const coat = k[look.coat];
  const mane = k[look.mane];
  const hoof = look.coat === 'brown' ? k.ink : k.brown;
  return (
    <>
      {/* The horse, a foreleg lifted */}
      {p('M80 100 C96 100 97 126 91 144 C85 136 87 118 77 110Z', mane)}
      {p('M62 114 L60 134 L55 149 L51 154 L63 154 L68 135 L71 114Z', coat)}
      {p('M42 114 L43 149 L38 154 L50 154 L51 114Z', coat)}
      {p('M70 110 L75 132 L71 149 L67 154 L79 154 L83 131 L82 108Z', coat)}
      {p('M30 108 L17 124 L21 139 L17 143 L26 143 L28 139 L25 126 L42 116Z', coat)}
      <g>
        {p('M42.6 149 L50 149 L50 154.4 L37.6 154.4Z', hoof)}
        {p('M55 149 L64 149 L63 154.4 L50.6 154.4Z', hoof)}
        {p('M71 149 L79.6 149 L79 154.4 L66.6 154.4Z', hoof)}
        {p('M21 139 L28 139 L26 143.4 L16.6 143.4Z', hoof)}
      </g>
      {p('M29 112 C25 101 28 94 27 87 L18 92 C12 93 9 89 11.4 84.6 L23.6 68 L25 60 L30 65 C41 70 45 82 49 92 C58 95 70 92 78 96 C87 101 86 113 80 118 C70 123 56 120 46 121 C37 121 31 118 29 112Z', coat)}
      {p('M29.6 64 C41 65 48 77 51 91 L46 90 L45 95 L41 89 L39 91 L38 83 L35 83 L35 76 L31 75Z', mane)}
      {p('M25.6 62 L22 70 L26 73 L29 66Z', mane)}
      {c(22.8, 76.4, 1.5, k.ink)}
      {c(14.4, 87.4, 0.9, k.ink)}
      {line('M12 85 L22 82 L30 89 M22 82 L23.4 71 L30 69 M30 89 Q38 92 46 86', 1.7, trim)}
      {/* Saddle cloth and breast strap */}
      {line('M30 100 Q40 107 48 103', 2.4, trim)}
      {c(36, 104, 2, k.yellow)}
      {p('M46 92 C56 97 68 95 78 95 L78 108 L73 113 L68 108.6 L62 114 L56 108.6 L51 113 L46 107Z', trim)}
      {line('M47 104 Q61 108 77.4 104.6', 2, k.yellow)}
      {/* The cloak flying behind */}
      {p('M66 52 C82 58 94 76 93 97 L84 92 L77 98 L70 92Z', k[look.cloak])}
      {line('M75 66 Q84 78 84 90', 0.8)}
      {p('M50 52 L69 52 L71 94 L49 94Z', main)}
      {p('M56.4 52 L62.4 52 L63 86 L56 86Z', under)}
      <g strokeWidth=".6">{each([60, 67, 74, 81], (y) => c(59.4, y, 1.5, trim))}</g>
      {p('M48.6 85 L71 85 L71.6 92.6 L48.2 92.6Z', trim)}
      {c(59.6, 88.8, 2.8, k.yellow)}
      {/* The leg in the stirrup */}
      {p('M52 92 L68 92 C67 104 60 110 58 121 L49 121 C50 108 51 100 52 92Z', under)}
      {p('M48.4 118 L59 118 L57.6 131 L36 132 C37 127 46 126 48.4 124Z', look.coat === 'brown' ? k.red : k.brown)}
      {line('M46 131.8 L56 131.8', 2, k.yellow)}
      {held(suit, 22, isLong(suit) ? 34 : 37, isLong(suit) ? 0.86 : 0.9, k, pips)}
      {p('M52 53 C43 54 40 58 36 60 L28 48 L20.4 54 C24 69 34 74 43 70 L54 66Z', main)}
      {p('M30 47 L22.4 53.6 L19.4 50 L27 43Z', k.white)}
      {hand(22.4, 46, k)}
      {p('M48.6 53 L51 48 L68 48 L70.4 53 L66 56 L62 53.4 L59.6 57 L56 53.4 L53 56Z', k.white)}
      {p('M49 30 C44 38 45 47 49 50 L70 50 C74 47 75 38 70 30Z', k[look.hair])}
      <ellipse cx="59.4" cy="38" rx="8.9" ry="10.2" fill={k.skin} />
      {at(59, 38, 0.92, features(k, faceOf(suit, 9)))}
      {at(59.4, 38, 0.92, look.hat(k))}
    </>
  );
}

/** Fante (8), cavallo (9) and re (10), full length. */
export function drawFigure(suit: Suit, rank: Rank, k: SkinColors, style: FigureStyle = NAPOLETANE): React.ReactNode {
  const [drawing, look] =
    rank === 8
      ? [page(suit, k, style), style.pages[suit]]
      : rank === 9
        ? [rider(suit, k, style), style.riders[suit]]
        : [king(suit, k, style), style.kings[suit]];
  return look.flip ? mirrored(drawing) : drawing;
}
