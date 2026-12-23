// Piacentine: two-headed figures inside a thin frame, coins with a face, trunks of many colours; the
// ace of swords with the cherub and the five with the sprig.
import React from 'react';
import type { Rank, Suit } from '../deck';
import type { CardArt, SkinColors } from '../skin';
import { backFrame, medal } from './back';
import { bust, mounted, twoHeads, type Bust, type Mounted } from './busts';
import { singleEagle } from './eagle';
import { belfry, humpedBridge, palazzo, poplar } from './emblems';
import { beret, closedCrown, crown, crownedHelm, crownedTurban, featheredCap, features, hand, plumedHat, turban, type Hat } from './figures';
import { fourAround, spread, sprig, type Pips } from './pips';
import { at, c, each, line, p, range } from './shapes';

const PIPS: Pips = {
  denari: (k) => (
    <>
      {c(0, 0, 17, k.yellow)}
      <g stroke="none">
        {each(range(14), (i) => {
          const a = (i * Math.PI) / 7;
          return c(+(13.2 * Math.cos(a)).toFixed(2), +(13.2 * Math.sin(a)).toFixed(2), 1.7, k.ink);
        })}
      </g>
      {c(0, 0, 9.4, k.red)}
      <g strokeWidth=".9">
        {line('M-5 -2.6 Q-3 -4.4 -1.4 -2.6 M1.4 -2.6 Q3 -4.4 5 -2.6 M0 -1.6 L-1 2 L1 2 M-3.4 4.4 Q0 6.8 3.4 4.4', 0.9)}
      </g>
    </>
  ),
  coppe: (k) => (
    <>
      {p('M-3 5 L3 5 L3.4 10 C9 11 11.4 14 11.4 17.6 L-11.4 17.6 C-11.4 14 -9 11 -3.4 10Z', k.yellow)}
      {p('M-10.6 -6 C-13 3 -8 8 0 8 C8 8 13 3 10.6 -6Z', k.green)}
      {line('M-6 -5 Q-7.4 2 -4 6 M-2 -5 L-1.4 7 M2 -5 L1.4 7 M6 -5 Q7.4 2 4 6', 0.9)}
      {p('M-12 -14 L12 -14 L10.4 -5.4 L-10.4 -5.4Z', k.yellow)}
      <ellipse cx="0" cy="-14" rx="12" ry="3.6" fill={k.red} />
      {c(0, 9, 2.6, k.red)}
    </>
  ),
  spade: (k) => (
    <>
      {p('M-3.4 12 L-3.8 -24 L0 -31 L3.8 -24 L3.4 12Z', k.blue)}
      {line('M0 9 L0 -24', 1)}
      {p('M-11 11 L11 11 L12.6 8.6 L14.4 13 L11 16.4 L-11 16.4 L-14.4 13 L-12.6 8.6Z', k.yellow)}
      {p('M-2.6 16.4 L2.6 16.4 L2.8 26 L-2.8 26Z', k.yellow)}
      {line('M-2.6 19.6 L2.6 19.6 M-2.6 22.8 L2.6 22.8', 0.8)}
      {c(0, 28.4, 3, k.yellow)}
    </>
  ),
  bastoni: (k) => (
    <>
      {/* A sawn trunk, red on one side and green on the other */}
      {p('M5 -4 L12 -9.4 L14.4 -5 L6.4 3Z', k.blue)}
      {p('M-6 8 L-12.4 3 L-14 7.6 L-5 14.6Z', k.red)}
      {p('M-5.4 31 L-6 6 L-7.6 -24 L7.6 -27 L6.4 4 L5.4 31Z', k.green)}
      {p('M0 31 L.4 -25 L7.6 -27 L6.4 4 L5.4 31Z', k.red)}
      {p('M-1.6 31 L-1.6 -25.4 L2.4 -26 L1.6 31Z', k.yellow)}
      <ellipse cx="0" cy="-25.6" rx="7.8" ry="3.6" transform="rotate(-9 0 -25.6)" fill={k.red} />
      {line('M-3.6 -25.2 Q0 -27.6 3.8 -26', 0.8)}
      <ellipse cx="13.4" cy="-7.2" rx="1.6" ry="2.7" transform="rotate(-30 13.4 -7.2)" fill={k.yellow} />
      <ellipse cx="-13.4" cy="5.2" rx="1.6" ry="2.6" transform="rotate(20 -13.4 5.2)" fill={k.yellow} />
    </>
  ),
};
// In the hands of the figures the trunk is a dark club
const HELD: Pips = {
  ...PIPS,
  bastoni: (k) => (
    <>
      {p('M-3 31 C-4 18 -8 0 -7.6 -18 C-7.6 -33 7.6 -33 7.6 -18 C8 0 4 18 3 31Z', k.brown)}
      {p('M-7.6 -18 C-7.6 -33 7.6 -33 7.6 -18 L4 -21 L0 -17 L-4 -21Z', k.red)}
      {line('M-3 -12 Q-3 4 -1 20 M3 -12 Q3 4 1.4 18', 0.8, k.yellow)}
    </>
  ),
};

const axe: Hat = (k) => (
  <>
    {line('M84 30 L74 92', 4)}
    {line('M84 30 L74 92', 2.4, k.brown)}
    {p('M84 34 C92 28 96 34 95.6 44 C92 41 87 41 82.4 44Z', k.blue)}
    {p('M83.6 33 L78 31 L80 40 L82.6 40Z', k.blue)}
  </>
);
const sceptre: Hat = (k) => (
  <>
    {line('M81 28 L66 92', 3.8)}
    {line('M81 28 L66 92', 2.2, k.red)}
    {p('M82 14 C86 18 86 22 83.6 25 L88 26 L87 30 L76 27.4 L77 23.6 L80 24.4 C78 21 79 17 82 14Z', k.yellow)}
  </>
);
const cross: Hat = (k) => (
  <>
    {p('M42 56 L58 56 L58 66 C58 71 54 74 50 76 C46 74 42 71 42 66Z', k.red)}
    {p('M48.4 57.6 L51.6 57.6 L51.6 62 L56 62 L56 65.4 L51.6 65.4 L51.6 71.6 L48.4 71.6 L48.4 65.4 L44 65.4 L44 62 L48.4 62Z', k.white)}
  </>
);

const KINGS: Record<Suit, Bust> = {
  denari: { main: 'green', under: 'blue', trim: 'yellow', cloak: 'red', sleeve: 'green', hair: 'white', hat: crown, extra: axe, beard: 'full' },
  coppe: { main: 'red', under: 'blue', trim: 'green', cloak: 'white', sleeve: 'red', hair: 'brown', hat: closedCrown, extra: sceptre, beard: 'moustache', flip: true },
  spade: { main: 'green', under: 'yellow', trim: 'red', cloak: 'green', sleeve: 'red', hair: 'ink', hat: crownedHelm, extra: cross, beard: 'full' },
  bastoni: { main: 'green', under: 'red', trim: 'yellow', cloak: 'red', sleeve: 'blue', hair: 'brown', hat: crownedTurban, beard: 'full', flip: true },
};
const PAGES: Record<Suit, Bust> = {
  denari: { main: 'red', under: 'blue', trim: 'yellow', cloak: 'yellow', sleeve: 'red', hair: 'ink', hat: turban },
  coppe: { main: 'green', under: 'red', trim: 'yellow', cloak: 'red', sleeve: 'red', hair: 'brown', hat: featheredCap, flip: true },
  spade: { main: 'yellow', under: 'green', trim: 'blue', cloak: 'red', sleeve: 'red', hair: 'ink', hat: beret, beard: 'full' },
  bastoni: { main: 'red', under: 'yellow', trim: 'green', cloak: 'green', sleeve: 'green', hair: 'ink', hat: plumedHat, beard: 'moustache', flip: true },
};
const RIDERS: Record<Suit, Mounted> = {
  denari: { main: 'green', under: 'red', trim: 'yellow', cloak: 'red', sleeve: 'red', hair: 'ink', hat: turban, coat: 'brown', mane: 'ink', beard: 'moustache', flip: true },
  coppe: { main: 'blue', under: 'yellow', trim: 'green', cloak: 'blue', sleeve: 'blue', hair: 'brown', hat: plumedHat, beard: 'full', coat: 'white', mane: 'ink' },
  spade: { main: 'blue', under: 'white', trim: 'red', cloak: 'red', sleeve: 'red', hair: 'ink', hat: featheredCap, coat: 'white', mane: 'brown', flip: true },
  bastoni: { main: 'red', under: 'yellow', trim: 'red', cloak: 'green', sleeve: 'green', hair: 'brown', hat: beret, coat: 'skin', mane: 'brown' },
};

/** «L'angiolino»: the cherub hugging the sabre, under a garland. */
function cherub(k: SkinColors) {
  const rose = (x: number, y: number) => (
    <>
      {c(x, y, 4.4, k.red)}
      {line(`M${x - 2} ${y} Q${x} ${y - 3} ${x + 2} ${y} Q${x} ${y + 2.4} ${x - 1} ${y + 0.6}`, 0.8)}
    </>
  );
  const limb = (d: string, width = 11) => (
    <>
      {line(d, width + 2)}
      {line(d, width, k.skin)}
    </>
  );
  const garland = 'M20 30 C40 2 92 12 90 62 C89 96 92 118 82 146';
  return (
    <>
      {line(garland, 9)}
      {line(garland, 7, k.green)}
      {p('M30 78 C18 92 4 88 0 74 C-2 64 0 54 4 48 C8 58 20 64 32 70Z', k.red)}
      {line('M4 66 Q12 78 24 78 M2 76 Q10 84 20 82', 1)}
      {p('M40 72 C50 70 58 62 59 52 C52 56 46 60 40 68Z', k.red)}
      {/* The sabre, point up */}
      {p('M60 104 C62 76 63 50 58 27 C71 46 74 76 70 104Z', k.blue)}
      {line('M64 46 C67 64 67 84 65 102', 0.9)}
      {/* One leg straight, the other bent */}
      {limb('M29 106 C24 118 28 128 27 142 L19 146', 11)}
      {limb('M41 106 C50 114 50 122 42 130 L44 144 L52 147', 11)}
      {limb('M26 78 C14 84 14 96 24 100', 8)}
      {p('M24 72 C18 84 20 100 24 110 C30 116 42 116 47 110 C51 98 50 84 45 72Z', k.skin)}
      {c(35.4, 97, 1, k.ink)}
      {p('M21 102 C30 108 42 107 50 100 L50 110 C42 118 29 118 22 112Z', k.red)}
      {p('M53 104 C58 101 70 101 76 104 L76 110 C70 107 59 107 53 110Z', k.yellow)}
      {p('M61 108 L68 108 L67 130 L62 130Z', k.yellow)}
      {c(64.6, 133, 4, k.yellow)}
      {limb('M44 80 C48 92 52 106 61 118', 8)}
      {at(65, 119, 1.5, hand(0, 0, k))}
      {p('M21 60 C15 44 25 34 35 35 C46 34 55 44 49 60Z', k.brown)}
      {at(35, 57, 1.24, (
        <>
          <ellipse cx="0" cy="0" rx="10" ry="10.4" fill={k.skin} />
          {features(k, 0)}
        </>
      ))}
      {p('M23 52 C24 40 46 40 47 52 C42 47 39 49 35 46 C31 49 28 47 23 52Z', k.brown)}
      {rose(24, 25)}
      {rose(56, 13)}
      {rose(86, 38)}
      {rose(90, 84)}
      {rose(86, 128)}
    </>
  );
}

function ace(suit: Suit, k: SkinColors) {
  if (suit === 'denari') return singleEagle(k, k.brown, k.white, true, at(50, 88, 1.35, PIPS.denari(k)));
  if (suit === 'spade') return cherub(k);
  if (suit === 'coppe')
    return (
      <>
        {p('M44 104 L56 104 L58 116 L76 138 L24 138 L42 116Z', k.green)}
        {p('M46 106 L54 106 L60 138 L40 138Z', k.red)}
        {p('M21 137 L79 137 L79 144 L21 144Z', k.yellow)}
        {each([26, 42, 58, 74], (x) => c(x, 147.6, 3, k.red))}
        {p('M14 58 C14 88 30 100 50 100 C70 100 86 88 86 58Z', k.green)}
        {line('M22 78 Q28 92 38 96 M34 78 Q38 92 44 98 M50 78 L50 98 M66 78 Q62 92 56 98 M78 78 Q72 92 62 96', 1)}
        {p('M13 56 L87 56 L84 74 C64 82 36 82 16 74Z', k.yellow)}
        {each([24, 37, 50, 63, 76], (x) => p(`M${x} 61 L${x + 4} 67.6 L${x} 74 L${x - 4} 67.6Z`, k.red))}
        {p('M16 57 C24 46 34 44 40 32 L60 32 C66 44 76 46 84 57Z', k.blue)}
        {p('M28 57 C34 48 40 44 44 32 L56 32 C60 44 66 48 72 57Z', k.yellow)}
        {p('M42 57 C46 48 47 42 47 32 L53 32 C53 42 54 48 58 57Z', k.red)}
        {p('M37 28 L63 28 L63 34 L37 34Z', k.red)}
        {p('M50 8 C58 14 58 22 55 28 L45 28 C42 22 42 14 50 8Z', k.yellow)}
        {c(50, 102, 5, k.red)}
      </>
    );
  return (
    <>
      {p('M6 142 C22 134 78 134 94 142 L94 154 L6 154Z', k.yellow)}
      {p('M56 116 L78 96 L86 106 L62 134Z', k.blue)}
      {p('M40 92 L20 82 L16 93 L40 108Z', k.red)}
      {p('M42 58 L28 42 L38 34 L52 52Z', k.green)}
      {p('M32 142 L40 76 L42 28 L74 24 L70 76 L68 142Z', k.green)}
      {p('M48 142 L54 78 L58 26 L74 24 L70 76 L68 142Z', k.red)}
      {p('M44 142 L50 78 L52 27 L62 26 L58 80 L54 142Z', k.yellow)}
      <ellipse cx="58" cy="26" rx="16.4" ry="7.4" transform="rotate(-7 58 26)" fill={k.red} />
      <ellipse cx="58" cy="26" rx="8.4" ry="3.6" transform="rotate(-7 58 26)" fill={k.yellow} />
      <ellipse cx="82" cy="101" rx="4" ry="6.6" transform="rotate(-40 82 101)" fill={k.yellow} />
      <ellipse cx="18" cy="87.4" rx="3.6" ry="6" transform="rotate(20 18 87.4)" fill={k.yellow} />
      <ellipse cx="33" cy="38" rx="6.4" ry="3.4" transform="rotate(-39 33 38)" fill={k.yellow} />
      {each([14, 28, 70, 84], (x) => p(`M${x} 150 C${x - 10} 144 ${x - 8} 136 ${x - 5} 133 C${x} 138 ${x + 1} 142 ${x} 150 C${x + 1} 140 ${x + 6} 136 ${x + 9} 136 C${x + 9} 144 ${x + 6} 148 ${x} 150Z`, k.green))}
    </>
  );
}

const LAND = { denari: palazzo, coppe: humpedBridge, spade: belfry, bastoni: poplar };
const DRESS = { pips: HELD, flowered: false };

function figure(suit: Suit, rank: Rank, k: SkinColors) {
  if (rank === 9) return twoHeads(mounted(suit, RIDERS[suit], k, DRESS), RIDERS[suit].flip);
  const look = (rank === 8 ? PAGES : KINGS)[suit];
  return twoHeads(bust(suit, rank, look, k, DRESS), look.flip);
}

export const piacentine: CardArt = {
  face: (suit, rank, k) => (
    <g transform="translate(0 -2.5)">
      {/* It stays clear of the values in the corners */}
      <rect x="3.4" y="11.2" width="93.2" height="143.6" rx="4" fill="none" />
      {rank === 1
        ? at(9.4, 15.6, 0.81, ace(suit, k))
        : rank < 8
          ? (
              <g transform="translate(5 8.3) scale(.9)">
                {suit === 'spade' && rank === 5 && sprig(k, k.red)}
                {rank === 4 ? fourAround(suit, k, PIPS, LAND[suit](k)) : spread(suit, rank, k, PIPS)}
              </g>
            )
          : figure(suit, rank, k)}
    </g>
  ),
  back: (k) =>
    backFrame(
      k.green,
      <>
        {each(range(15), (row) =>
          each(range(9), (col) => {
            const [x, y] = [col * 11 + 6, row * 11 + 6];
            return p(`M${x} ${y - 5} L${x + 5} ${y} L${x} ${y + 5} L${x - 5} ${y}Z`, (row + col) % 2 ? k.white : k.yellow);
          }),
        )}
      </>,
      medal(k, k.blue, at(50, 83, 0.86, palazzo(k))),
    ),
};
