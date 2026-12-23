// Siciliane: small full-length figures on a strip of ground (red under the fante, yellow under the
// cavallo, green under the re), and little scenes among the pips.
import React from 'react';
import type { Rank, Suit } from '../deck';
import type { CardArt, SkinColors } from '../skin';
import { backFrame } from './back';
import { singleEagle } from './eagle';
import { beret, closedCrown, crown, drawFigure, features, featheredCap, hand, plumedHat, type FigureStyle, type Hat, type Look } from './figures';
import { isLong, spread, type Pips } from './pips';
import { at, c, each, line, mirrored, p, range } from './shapes';

const PIPS: Pips = {
  denari: (k) => (
    <>
      {c(0, 0, 17, k.yellow)}
      <circle cx="0" cy="0" r="13.4" fill="none" strokeWidth="1.1" />
      <circle cx="0" cy="0" r="10" fill={k.white} strokeWidth="1.1" />
      {c(0, 0, 7.4, k.yellow)}
      <g stroke="none">
        {c(0, 0, 1.7, k.ink)}
        {each(range(6), (i) => {
          const a = (i * Math.PI) / 3;
          return c(+(4.4 * Math.cos(a)).toFixed(2), +(4.4 * Math.sin(a)).toFixed(2), 1.3, k.ink);
        })}
      </g>
    </>
  ),
  coppe: (k) => (
    <>
      {/* A jar with two tall handles */}
      {line('M-7 -14 C-16 -19 -18 -7 -10 -2 M7 -14 C16 -19 18 -7 10 -2', 3.6)}
      {line('M-7 -14 C-16 -19 -18 -7 -10 -2 M7 -14 C16 -19 18 -7 10 -2', 2, k.yellow)}
      {p('M-2.6 8 L2.6 8 L4 13 L9 14.6 L9 18 L-9 18 L-9 14.6 L-4 13Z', k.red)}
      {p('M-6 -14 C-12 -7 -12 5 0 9.4 C12 5 12 -7 6 -14Z', k.red)}
      {p('M-10 -2 C-9 5 -5 8 0 9.4 C5 8 9 5 10 -2 C5 .6 -5 .6 -10 -2Z', k.green)}
      {line('M-4.6 1 L-2.6 7 M0 1 L0 8.4 M4.6 1 L2.6 7', 0.9)}
      {p('M-7 -18 L7 -18 L6 -13.6 L-6 -13.6Z', k.yellow)}
    </>
  ),
  spade: (k) => (
    <>
      {p('M-4 12 L-4 -25 L4 -31 L4 12Z', k.green)}
      {line('M0 10 L0 -24', 0.9)}
      {p('M-10.6 11 L-5 12.4 L5 12.4 L10.6 11 L10.6 17.4 L5 16 L-5 16 L-10.6 17.4Z', k.yellow)}
      {p('M-3 16 L3 16 L3 27 L-3 27Z', k.red)}
      {line('M-3 20 L3 17.6 M-3 23.6 L3 21.2 M-3 27 L3 24.8', 0.9)}
      {c(0, 28.6, 3.2, k.red)}
    </>
  ),
  bastoni: (k) => (
    <>
      {p('M-3 30 C-3 16 -9.4 0 -9 -16 C-9 -34 9 -34 9 -16 C9.4 0 3 16 3 30Z', k.green)}
      {line('M-3.6 -24 Q-6 -16 -3 -10 M3 -25 Q6 -19 2.6 -15 M4.4 -10 Q3 -4 4 0', 0.9)}
      {p('M0 24 C-6 12 -5 2 0 -7 C5 2 6 12 0 24Z', k.yellow)}
      {line('M0 22 L0 0 M0 14 L-2.6 10 M0 14 L2.6 10 M0 7 L-2.6 3 M0 7 L2.6 3', 0.8)}
      {p('M-3.2 23 L3.2 23 L3.6 31 L-3.6 31Z', k.red)}
      {p('M-8.4 -8 L8.4 -8 L7.8 -4.4 L-7.8 -4.4Z', k.red)}
    </>
  ),
};

// ---- Figures ----

const RIDERS: FigureStyle['riders'] = {
  denari: { main: 'blue', under: 'green', trim: 'red', cloak: 'blue', hair: 'brown', hat: beret, coat: 'white', mane: 'ink' },
  coppe: { main: 'blue', under: 'yellow', trim: 'red', cloak: 'green', hair: 'white', hat: plumedHat, coat: 'white', mane: 'brown', flip: true },
  spade: { main: 'green', under: 'yellow', trim: 'red', cloak: 'yellow', hair: 'brown', hat: featheredCap, coat: 'white', mane: 'ink', flip: true },
  bastoni: { main: 'yellow', under: 'green', trim: 'red', cloak: 'red', hair: 'white', hat: beret, coat: 'white', mane: 'brown' },
};
const PAGES: Record<Suit, Look> = {
  denari: { main: 'blue', under: 'yellow', trim: 'red', cloak: 'yellow', hair: 'brown', hat: beret },
  coppe: { main: 'red', under: 'green', trim: 'yellow', cloak: 'blue', hair: 'white', hat: featheredCap, flip: true },
  spade: { main: 'green', under: 'red', trim: 'yellow', cloak: 'yellow', hair: 'red', hat: () => null },
  bastoni: { main: 'yellow', under: 'red', trim: 'blue', cloak: 'green', hair: 'red', hat: () => null, flip: true },
};
const KINGS: Record<Suit, Look> = {
  denari: { main: 'green', under: 'yellow', trim: 'red', cloak: 'red', hair: 'brown', hat: closedCrown, flip: true },
  coppe: { main: 'green', under: 'yellow', trim: 'red', cloak: 'blue', hair: 'white', hat: closedCrown },
  spade: { main: 'yellow', under: 'green', trim: 'red', cloak: 'red', hair: 'white', hat: crown, flip: true },
  bastoni: { main: 'red', under: 'yellow', trim: 'green', cloak: 'blue', hair: 'white', hat: crown },
};

const ground = (color: string) => p('M8 151 C22 146 34 150 46 148 C60 145 78 150 92 148 L94 156.6 L6 156.6Z', color);

/** The fante, a girl in a wide skirt, and the re in a short tunic before his cloak. */
function standing(suit: Suit, look: Look, king: boolean, k: SkinColors) {
  const [main, under, trim, cloak] = [k[look.main], k[look.under], k[look.trim], k[look.cloak]];
  const leg = (
    <>
      {p('M37 108 L48.6 108 L47 140 L39 140Z', k.yellow)}
      {p('M38 132 L48 132 L48 153 L28 153 C29 148 36 148 38.6 144Z', k.ink)}
    </>
  );
  return (
    <>
      {king && p('M34 58 C16 70 14 112 16 144 C38 150 62 150 84 144 C86 112 84 70 66 58Z', cloak)}
      {king && line('M22 90 Q19 118 22 142 M78 90 Q81 118 78 142', 0.9)}
      {leg}
      {mirrored(leg)}
      {king
        ? p('M38 60 L62 60 L62 88 L70 120 C58 124 42 124 30 120 L38 88Z', main)
        : p('M39 60 L61 60 L61 86 C70 98 74 112 74 126 C58 131 42 131 26 126 C26 112 30 98 39 86Z', main)}
      {p(king ? 'M45 60 L55 60 L57 122 L43 122Z' : 'M45 60 L55 60 L55 86 L45 86Z', under)}
      {!king && line('M40 94 Q34 110 33 127 M47 94 L45 129 M53 94 L55 129 M60 94 Q66 110 67 127', 0.9)}
      {p('M37 85 L63 85 L63.6 92 L36.4 92Z', trim)}
      {c(50, 88.4, 3, k.yellow)}
      {/* One hand on the hip */}
      {p('M60 60 C74 60 82 72 78 82 C75 89 68 92 62 94 L59 87 L66 80 C66 74 63 70 60 69Z', king ? main : cloak)}
      {hand(60, 90, k)}
      {/* The other holds the mark */}
      {isLong(suit) ? at(19, 48, 1.04, PIPS[suit](k)) : at(18, 48, 0.86, PIPS[suit](k))}
      {p('M40 60 C30 61 28 70 27 75 L23 68 L14.6 74 C16 90 29 93 36 86 C41 81 41 76 42 70Z', king ? main : cloak)}
      {hand(19, 67.4, k)}
      {king ? (
        <>
          {p('M31 64 C38 54 62 54 69 64 C64 77 36 77 31 64Z', k.white)}
          <g stroke="none">{each([[39, 66], [46, 70], [54, 70], [61, 66]], ([x, y]) => p(`M${x} ${y - 2.4} L${x + 1.4} ${y + 2.2} L${x - 1.4} ${y + 2.2}Z`, k.ink))}</g>
        </>
      ) : (
        p('M37 61 L42 56 L58 56 L63 61 L56 66 L50 62 L44 66Z', k.white)
      )}
      {p('M39 35 C32 45 33 55 38 59 L62 59 C67 55 68 45 61 35 C56 29 44 29 39 35Z', k[look.hair])}
      <ellipse cx="50" cy="45" rx="9.6" ry="11.2" fill={k.skin} />
      {king && p('M40 47 C40 59 44 65 50 67 C56 65 60 59 60 47 C58 52 54.4 49.6 50 49.2 C45.6 49.6 42 52 40 47Z', k[look.hair])}
      {!king && p('M40 42 C40 33 60 33 60 42 C55 38 45 38 40 42Z', k[look.hair])}
      {at(50, 45, 1, features(k))}
      {at(50, 45, 1, look.hat(k))}
    </>
  );
}

function figure(suit: Suit, rank: Rank, k: SkinColors) {
  if (rank === 9)
    return (
      <>
        {ground(k.yellow)}
        {drawFigure(suit, rank, k, { pips: PIPS, riders: RIDERS, pages: PAGES, kings: KINGS, ermine: true })}
      </>
    );
  const look = (rank === 8 ? PAGES : KINGS)[suit];
  const drawing = standing(suit, look, rank === 10, k);
  return (
    <>
      {ground(rank === 8 ? k.red : k.green)}
      {look.flip ? mirrored(drawing) : drawing}
    </>
  );
}

// ---- The little scenes ----

const house: Hat = (k) => (
  <>
    {c(-13, -4, 6, k.green)}
    {line('M-13 2 L-13 9', 1.6)}
    {p('M-9 -1 L11 -1 L11 10 L-9 10Z', k.yellow)}
    {p('M-12 0 L-6 -9 L8 -9 L14 0Z', k.red)}
    {p('M-2 10 L-2 3 L3 3 L3 10Z', k.red)}
    {p('M6 2.4 L9 2.4 L9 5.4 L6 5.4Z', k.white)}
    {line('M-18 10 L16 10', 1.6, k.green)}
  </>
);
const dog: Hat = (k) => (
  <>
    {p('M-12 -2 C-16 -4 -18 -8 -17 -11 C-14 -8 -12 -7 -8 -6 L5 -6 L8 -12 L15 -11 L17 -7 L11 -5 L9 2 L9 10 L6 10 L5 3 L-6 3 L-8 10 L-11 10 L-11 3Z', k.yellow)}
    {p('M8 -12 C5 -10 5 -6 7 -4 L10 -9Z', k.brown)}
    {c(12.6, -9, 0.9, k.ink)}
  </>
);
const fish: Hat = (k) => (
  <>
    {p('M-14 0 C-8 -9 6 -9 10 -1 L17 -7 L16 7 L10 1 C6 9 -8 9 -14 0Z', k.blue)}
    {line('M-6 -5 Q-3 0 -6 5 M0 -5 Q2 0 0 5', 0.9, k.white)}
    {c(-9.4, -1.4, 1.1, k.white)}
  </>
);
const ship: Hat = (k) => (
  <>
    {line('M-14 6 L-14 -17 M2 6 L2 -20 M17 6 L17 -16', 1.4)}
    {p('M-21 -15 L-8 -15 L-7 -5 L-22 -5Z', k.green)}
    {p('M-5 -18 L9 -18 L10 -7 L-6 -7Z', k.white)}
    {p('M12 -14 L23 -14 L24 -5 L11 -5Z', k.red)}
    {p('M-29 0 L30 -1 L23 9 L-23 9Z', k.brown)}
    {line('M-25 4 L25 4', 1, k.yellow)}
    {p('M-34 9 Q-28 5 -22 9 T-10 9 T2 9 T14 9 T26 9 T36 9 L34 15 L-32 15Z', k.blue)}
  </>
);
/** The three-legged sign of the island, on the coin of the three of coins. */
const trinacria: Hat = (k) => (
  <>
    {c(0, 0, 21, k.yellow)}
    <circle cx="0" cy="0" r="18" fill="none" strokeWidth="1" />
    {each([0, 120, 240], (turn) => (
      <g transform={`rotate(${turn})`}>{p('M-3 -3 C-3 -9 0 -14 5 -15.6 C9 -13 11 -9 11.6 -4.6 L15 -4.4 L14.6 -1.6 L8.6 -2 C8 -6 7 -8.6 4.8 -10 C3 -8 2.6 -5 3 -2Z', k.skin)}</g>
    ))}
    {c(0, 0, 5, k.red)}
    {c(0, 0.4, 3.4, k.skin)}
  </>
);
const wreath: Hat = (k) => (
  <>
    {c(0, 0, 24, k.yellow)}
    {each(range(14), (i) => (
      <g transform={`rotate(${i * 25.7 + 13})`}>{p('M0 -21.6 C4 -19 4 -15 0 -13.6 C-3 -16 -3 -19 0 -21.6Z', k.green)}</g>
    ))}
    {p('M-7 9 C-7 4 -8 2 -8 -2 C-8 -10 6 -12 7 -3 L9.4 1 L7 2 L6.6 6 L2 6 L3 9Z', k.white)}
    {line('M-8 -4 Q0 -9 7 -5', 2, k.red)}
    {c(3.4, -1.6, 0.9, k.ink)}
  </>
);

function numbers(suit: Suit, rank: Rank, k: SkinColors) {
  const coin = PIPS.denari(k);
  if (suit === 'denari' && rank === 3) return (<>{at(50, 29, 1.2, coin)}{at(50, 83, 1.35, trinacria(k))}{at(50, 137, 1.2, coin)}</>);
  if (suit === 'denari' && rank === 5)
    return (<>{each([[26, 28], [74, 28], [26, 138], [74, 138]], ([x, y]) => at(x, y, 1.1, coin))}{at(50, 83, 1.35, wreath(k))}</>);
  if (suit === 'spade' && rank === 5)
    return (
      <>
        {each([[20, 38], [80, 38]], ([x, y]) => at(x, y, 0.95, PIPS.spade(k), 180))}
        {at(50, 84, 1.05, PIPS.spade(k), -90)}
        {each([[20, 130], [80, 130]], ([x, y]) => at(x, y, 0.95, PIPS.spade(k)))}
        {at(50, 44, 1.15, dog(k))}
      </>
    );
  if (suit === 'coppe' && rank === 6)
    return (<>{each([20, 50, 80], (x) => each([30, 136], (y) => at(x, y, 0.94, PIPS.coppe(k))))}{at(50, 85, 1.3, ship(k))}</>);
  if (suit === 'bastoni' && rank === 2)
    return (
      <>
        {at(37, 74, 1.7, PIPS.bastoni({ ...k, green: k.red, red: k.green }), -22)}
        {at(63, 74, 1.7, PIPS.bastoni(k), 22)}
        {p('M50 104 C38 94 26 98 30 106 C34 112 44 110 50 106 C56 110 66 112 70 106 C74 98 62 94 50 104Z', k.yellow)}
        {line('M46 108 C38 116 40 124 30 130 M54 108 C62 116 58 126 70 130', 2.4, k.green)}
        {c(50, 105, 4, k.red)}
        {at(50, 146, 0.9, house(k))}
      </>
    );
  return (
    <>
      {suit === 'spade' && rank === 4 && at(50, 83, 1.2, fish(k))}
      {suit === 'coppe' && rank === 4 && at(50, 83, 1.1, house(k))}
      {suit === 'bastoni' && rank === 4 && at(50, 83, 1.1, dog(k))}
      {spread(suit, rank, k, PIPS)}
    </>
  );
}

function ace(suit: Suit, k: SkinColors) {
  if (suit === 'denari') return singleEagle(k, k.green, k.red, false, at(50, 90, 1.7, PIPS.denari(k)));
  if (suit === 'coppe')
    return (
      <>
        {at(50, 84, 3.1, PIPS.coppe(k))}
        {line('M34 72 C40 62 46 74 50 66 C54 74 60 62 66 72', 1.6, k.yellow)}
      </>
    );
  if (suit === 'spade')
    return (
      <>
        {line('M66 48 C44 40 36 52 40 74 C42 88 46 94 52 100', 6)}
        {line('M66 48 C44 40 36 52 40 74 C42 88 46 94 52 100', 4.2, k.green)}
        {/* The scimitar in its sheath */}
        {p('M64 44 L76 46 C80 90 62 128 18 148 L12 140 C48 122 66 90 64 44Z', k.yellow)}
        {line('M70 52 C70 90 54 122 22 142', 1)}
        {p('M62 62 L77 64 L76 71 L63 69Z', k.red)}
        {p('M46 104 L57 114 L52 119 L42 110Z', k.red)}
        {p('M56 36 L86 41 L85 48 L55 43Z', k.yellow)}
        {p('M65 37 C64 28 68 24 66 16 C70 8 82 8 84 16 L80 20 L84 23 C78 26 76 32 76 39Z', k.red)}
        {c(75, 15, 1.4, k.white)}
        {at(26, 104, 1.2, house(k))}
      </>
    );
  return (
    <>
      {at(42, 80, 2.2, PIPS.bastoni(k), 10)}
      {p('M66 92 L84 78 L80 66 L86 64 L91 78 L92 90 L72 104Z', k.yellow)}
      <ellipse cx="69" cy="98" rx="4" ry="6.6" transform="rotate(-30 69 98)" fill={k.red} />
      {p('M83 64 C74 62 72 54 74 50 C82 50 86 56 83 64Z', k.green)}
      {p('M85 62 C84 54 88 48 94 48 C95 56 92 61 85 62Z', k.green)}
    </>
  );
}



export const siciliane: CardArt = {
  face: (suit, rank, k) => (rank === 1 ? ace(suit, k) : rank < 8 ? numbers(suit, rank, k) : figure(suit, rank, k)),
  // Painted tiles
  back: (k) =>
    backFrame(
      k.blue,
      <>
        {each(range(7), (row) =>
          each(range(4), (col) => at(col * 21 + 18.5, row * 21.4 + 18.6, 1, (
            <>
              {p('M-10 -10 L10 -10 L10 10 L-10 10Z', k.white)}
              {each([0, 90, 180, 270], (turn) => (
                <g transform={`rotate(${turn})`}>
                  {p('M0 0 C-5 -4 -4 -8 0 -10 C4 -8 5 -4 0 0Z', k.blue)}
                  {p('M10 -10 L10 -4.6 C7 -4.6 4.6 -7 4.6 -10Z', k.yellow)}
                </g>
              ))}
              {c(0, 0, 2.6, k.red)}
            </>
          ))),
        )}
      </>,
    ),
};
