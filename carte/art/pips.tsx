import React from 'react';
import type { Rank, Suit } from '../deck';
import type { SkinColors } from '../skin';
import { at, c, each, line, mirrored, p, range } from './shapes';

type Draw = (k: SkinColors) => React.ReactNode;
export type Pips = Record<Suit, Draw>;

/** The four suit marks, centred on 0,0. Coins and cups are about 34 across, swords and clubs 62 tall. */
export const PIPS: Pips = {
  denari: (k) => (
    <>
      {c(0, 0, 17, k.yellow)}
      <g stroke="none">
        {each(range(16), (i) => {
          const a = (i * Math.PI) / 8;
          return c(+(15 * Math.cos(a)).toFixed(2), +(15 * Math.sin(a)).toFixed(2), 1, k.brown);
        })}
      </g>
      {c(0, 0, 12.8, k.white)}
      {each(range(8), (i) => (
        <g transform={`rotate(${i * 45})`}>{p('M0 -3 C4.4 -6 3.6 -10.4 0 -12.4 C-3.6 -10.4 -4.4 -6 0 -3Z', i % 2 ? k.red : k.yellow)}</g>
      ))}
      {c(0, 0, 4.2, k.blue)}
      {c(0, 0, 1.5, k.yellow)}
    </>
  ),
  coppe: (k) => (
    <>
      {line('M-13 -7 C-20 -8 -20 3 -11 2', 2.2, k.yellow)}
      {line('M13 -7 C20 -8 20 3 11 2', 2.2, k.yellow)}
      {p('M-3.6 6 L3.6 6 L3 11 C8 12 11 14 11.6 17.4 L-11.6 17.4 C-11 14 -8 12 -3 11Z', k.yellow)}
      {p('M-14 -11 C-14 3 -8 8 0 8 C8 8 14 3 14 -11Z', k.red)}
      {p('M-14 -6 C-10 -2 10 -2 14 -6 L13 -1 C8 3 -8 3 -13 -1Z', k.yellow)}
      <g stroke="none">{each([-8, -2.7, 2.7, 8], (x) => c(x, Math.abs(x) > 5 ? -1.6 : -0.6, 1.3, k.blue))}</g>
      {line('M-6 3.6 L-3.6 7 M0 4 L0 7.6 M6 3.6 L3.6 7', 1.2, k.yellow)}
      <ellipse cx="0" cy="-11" rx="14" ry="4.4" fill={k.blue} />
      {line('M-8 -11.4 Q-4 -13 0 -11.4 T8 -11.4', 1.1, k.white)}
      {c(0, 9.4, 2.7, k.green)}
    </>
  ),
  spade: (k) => (
    <>
      {p('M-3.6 12 L-4.4 -22 L0 -31 L4.4 -22 L3.6 12Z', k.blue)}
      {p('M-.9 10 L-1.1 -20 L0 -25 L1.1 -20 L.9 10Z', k.white)}
      {p('M-10 9.6 C-6 12.6 6 12.6 10 9.6 C13 7.4 15 10 13 12.4 C12 14 10 14 9 13.6 C5 16 -5 16 -9 13.6 C-10 14 -12 14 -13 12.4 C-15 10 -13 7.4 -10 9.6Z', k.yellow)}
      {p('M-2.6 15.4 L2.6 15.4 L2.2 25.4 L-2.2 25.4Z', k.red)}
      {line('M-2.4 18.4 L2.4 17.4 M-2.3 21.4 L2.3 20.4 M-2.2 24.2 L2.2 23.2', 0.9, k.yellow)}
      {c(0, 28, 3.4, k.yellow)}
      {c(0, 28, 1.2, k.red)}
    </>
  ),
  bastoni: (k) => (
    <>
      {/* A cut cudgel, thick at the head, with sawn-off knots and a few leaves */}
      {p('M4 -10 C7 -16 11 -16 13 -21 C15 -14 11 -7 5 -5Z', k.green)}
      {p('M-3 10 C-7 5 -11 6 -12.4 1 C-14 8 -10 14 -3 14.4Z', k.green)}
      {p('M-6 -10 L-11.6 -13.4 L-9 -18.4 L-4 -16Z', k.brown)}
      {p('M3 3 L9 -1 L11.4 3.6 L4 8.4Z', k.brown)}
      {p('M-2.4 31 C-3.4 24 -2 18 -3.4 11 C-4.6 5 -4.6 1 -6.4 -5 C-9.4 -13 -9 -21 -6 -26 L-2 -31 L4 -29.6 L7 -24 C9 -18 8.4 -11 6.4 -4 C4.6 2 4.8 6 3.6 12 C2.4 18 3.4 24 2.4 31Z', k.brown)}
      <g strokeWidth=".7">
        <ellipse cx="-10.3" cy="-15.9" rx="1.7" ry="3" transform="rotate(27 -10.3 -15.9)" fill={k.yellow} />
        <ellipse cx="10.2" cy="1.3" rx="1.6" ry="2.8" transform="rotate(-27 10.2 1.3)" fill={k.yellow} />
        <ellipse cx="1" cy="-29.6" rx="4.2" ry="2.4" transform="rotate(12 1 -29.6)" fill={k.yellow} />
        <ellipse cx="1.4" cy="-15" rx="2.2" ry="2.8" fill={k.yellow} />
      </g>
      {line('M-4.4 -23 Q-5.6 -15 -3 -7 M4.6 -22 Q5.6 -14 3.6 -7 M-1.6 -3 Q.6 5 -.4 13', 0.8, k.yellow)}
      {p('M-3.2 25.6 L3.2 25.6 L2.8 31.4 L-2.8 31.4Z', k.red)}
    </>
  ),
};

export const isLong = (s: Suit): boolean => s === 'spade' || s === 'bastoni';

type Spots = Record<number, Array<[number, number]>>;
const ROUND: Spots = {
  2: [[50, 46], [50, 120]],
  3: [[50, 33], [50, 83], [50, 133]],
  4: [[28, 44], [72, 44], [28, 122], [72, 122]],
  5: [[29, 38], [71, 38], [50, 83], [29, 128], [71, 128]],
  6: [[29, 34], [71, 34], [29, 83], [71, 83], [29, 132], [71, 132]],
  7: [[27, 29], [73, 29], [50, 58], [27, 87], [73, 87], [27, 136], [73, 136]],
};
const TALL: Spots = {
  2: [[50, 45], [50, 121]],
  3: [[28, 45], [72, 45], [50, 121]],
  4: [[28, 46], [72, 46], [28, 120], [72, 120]],
  5: [[24, 42], [76, 42], [50, 83], [24, 124], [76, 124]],
  6: [[22, 46], [50, 46], [78, 46], [22, 120], [50, 120], [78, 120]],
  7: [[13.4, 47], [37.8, 47], [62.2, 47], [86.6, 47], [22, 119], [50, 119], [78, 119]],
};
const COIN_SIZE = [0, 0, 1.4, 1.25, 1.16, 0.98, 1, 0.84];
const CUP_SIZE = [0, 0, 1.4, 1.2, 1.04, 0.92, 0.96, 0.78];
const LONG_SIZE = [0, 0, 1.12, 1.12, 1.02, 0.98, 0.86, 0.71];

const ribbon = (k: SkinColors, y: number, color: string) => (
  <>
    {p(`M50 ${y} C40 ${y - 7} 28 ${y - 4} 22 ${y + 4} L17 ${y + 1} L18 ${y + 13} L27 ${y + 10} C32 ${y + 5} 40 ${y + 4} 50 ${y + 9}Z`, color)}
    {p(`M50 ${y} C60 ${y - 7} 72 ${y - 4} 78 ${y + 4} L83 ${y + 1} L82 ${y + 13} L73 ${y + 10} C68 ${y + 5} 60 ${y + 4} 50 ${y + 9}Z`, color)}
    {c(50, y + 4, 5, k.yellow)}
  </>
);

/** The ace of coins: the crowned two-headed eagle with the coin on its chest. */
function eagle(k: SkinColors) {
  const half = (
    <>
      {p('M46 62 C38 52 34 40 20 34 C22 40 20 42 14 42 C17 48 15 51 10 52 C14 57 13 61 8 63 C14 67 14 71 10 75 C17 77 18 81 15 86 C22 86 25 89 24 95 C32 92 40 90 46 84Z', k.ink)}
      {line('M42 70 C36 62 30 54 22 49 M41 78 C33 72 26 67 17 65 M42 85 C35 82 30 80 22 80 M44 64 C40 55 34 47 27 42', 1.5, k.yellow)}
      {p('M50 64 C42 58 46 46 41 42 C38 40 35 42 30 45 C31 38 35 33 41 33 C49 33 51 44 50 52Z', k.ink)}
      {p('M32 41.6 L24 46.4 L33 46Z', k.yellow)}
      {c(39.6, 37.8, 1.4, k.yellow)}
      {line('M46 110 L36 126 L26 128 M36 126 L31 136 M36 126 L42 135', 5)}
      {line('M46 110 L36 126 L26 128 M36 126 L31 136 M36 126 L42 135', 3, k.yellow)}
    </>
  );
  return (
    <>
      {half}
      {mirrored(half)}
      {p('M40 104 L60 104 L68 138 L59 131 L50 143 L41 131 L32 138Z', k.ink)}
      {line('M46 112 L41 128 M50 112 L50 136 M54 112 L59 128', 1.3, k.yellow)}
      {p('M39 28 L36 15 L44 21 L50 11 L56 21 L64 15 L61 28Z', k.yellow)}
      {c(50, 10.6, 2.2, k.red)}
      {c(50, 23, 1.9, k.blue)}
      {at(50, 88, 1.5, PIPS.denari(k))}
    </>
  );
}

/** The three of clubs: the big moustached mask over the crossed clubs. */
function mask(k: SkinColors) {
  return (
    <>
      {at(50, 80, 2.1, PIPS.bastoni(k), 40)}
      {at(50, 80, 2.1, PIPS.bastoni(k), -40)}
      {at(50, 83, 2.1, PIPS.bastoni(k))}
      {p('M31 72 L28 55 L39 64 C46 60 54 60 61 64 L72 55 L69 72 C73 88 63 106 50 108 C37 106 27 88 31 72Z', k.yellow)}
      {line('M40 69 Q50 63 60 69', 1)}
      {each([[41.6, 42.2], [58.4, 57.8]], ([x, eye]) => (
        <>
          {c(x, 77, 4.8, k.white)}
          {c(eye, 77.6, 2.2, k.ink)}
        </>
      ))}
      {p('M34 71 C39 66 44 67 47.4 72 L46 74.6 C43 71 39 71 35 74.4Z', k.ink)}
      {p('M66 71 C61 66 56 67 52.6 72 L54 74.6 C57 71 61 71 65 74.4Z', k.ink)}
      {c(37, 86, 3, k.red)}
      {c(63, 86, 3, k.red)}
      {p('M50 75 L55 87 L45 87Z', k.red)}
      {p('M50 88 C44 85.6 34 87 24 98 C35 99 45 97 50 92.6 C55 97 65 99 76 98 C66 87 56 85.6 50 88Z', k.ink)}
      {p('M42 98 C47 100.4 53 100.4 58 98 C56.6 104.4 43.4 104.4 42 98Z', k.red)}
    </>
  );
}

function ace(suit: Suit, k: SkinColors) {
  if (suit === 'denari') return eagle(k);
  if (suit === 'coppe') {
    const spray = (
      <>
        {line('M44 52 C38 42 32 36 24 34 M46 50 C42 36 42 28 40 20', 2.2, k.green)}
        {p('M34 40 C28 44 24 42 22 46 C30 50 35 46 36 42Z', k.green)}
        {at(23, 32, 0.42, PIPS.denari(k))}
        {at(39, 17, 0.42, PIPS.denari(k))}
      </>
    );
    return (
      <>
        {spray}
        {mirrored(spray)}
        {line('M50 52 L50 26', 2.2, k.green)}
        {at(50, 23, 0.56, PIPS.denari(k))}
        {at(50, 90, 2.35, PIPS.coppe(k))}
      </>
    );
  }
  return (
    <>
      {at(50, 80, 2.25, PIPS[suit](k), suit === 'bastoni' ? 0 : 180)}
      {ribbon(k, suit === 'bastoni' ? 108 : 82, suit === 'bastoni' ? k.green : k.red)}
    </>
  );
}

/** The suit mark as many times as the card says, from two to seven. */
export function spread(suit: Suit, rank: Rank, k: SkinColors, pips: Pips): React.ReactNode {
  const size = (isLong(suit) ? LONG_SIZE : suit === 'coppe' ? CUP_SIZE : COIN_SIZE)[rank];
  return each((isLong(suit) ? TALL : ROUND)[rank], ([x, y]) => at(x, y, size, pips[suit](k)));
}

/** The four round what its land is known for: the long marks make room for it. */
export const fourAround = (suit: Suit, k: SkinColors, pips: Pips, middle: React.ReactNode): React.ReactNode => (
  <>
    {at(50, 83, isLong(suit) ? 1.16 : 1.3, middle)}
    {isLong(suit)
      ? each([18, 82], (x) => each([46, 120], (y) => at(x, y, 0.98, pips[suit](k))))
      : each([27, 73], (x) => each([33, 133], (y) => at(x, y, suit === 'coppe' ? CUP_SIZE[4] : 1.1, pips[suit](k))))}
  </>
);

/** The sprig round the middle sword of the northern fives. */
export const sprig = (k: SkinColors, flower: string) => {
  const half = (
    <>
      {line('M50 100 C44 90 38 86 36 74', 1.8, k.green)}
      {p('M37 76 C30 74 28 66 32 62 C38 64 40 70 37 76Z', flower)}
      {p('M44 91 C36 94 30 90 28 85 C35 82 41 85 44 91Z', k.green)}
    </>
  );
  return (
    <>
      {half}
      {mirrored(half)}
    </>
  );
};
/** Ace to seven. */
export function drawPips(suit: Suit, rank: Rank, k: SkinColors, middle: React.ReactNode): React.ReactNode {
  if (rank === 1) return ace(suit, k);
  if (rank === 4) return fourAround(suit, k, PIPS, middle);
  if (rank === 3 && suit === 'bastoni') return mask(k);
  return spread(suit, rank, k, PIPS);
}
