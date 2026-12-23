// Romagnole: halfway between the Neapolitan and the Piacentine cards. Aces almost bare, flowered coins
// as in the north, cups and straight swords as in the south, knotty clubs as in Spain, full-length
// figures on the grass.
import type { Suit } from '../deck';
import type { CardArt, SkinColors } from '../skin';
import { backFrame, medal } from './back';
import { caveja, cockerel, sail, sangiovese, tiberius } from './emblems';
import { beret, crown, crownedHelm, crownedTurban, drawFigure, featheredCap, hood, morion, plumedHat, turban, type FigureStyle } from './figures';
import { fourAround, spread, sprig, type Pips } from './pips';
import { at, c, each, line, p, range } from './shapes';

const PIPS: Pips = {
  denari: (k) => (
    <>
      {c(0, 0, 17, k.red)}
      {c(0, 0, 14.4, k.yellow)}
      {each(range(6), (i) => (
        <g transform={`rotate(${i * 60})`}>{p('M0 -2 C5.6 -5 5 -11 0 -13.4 C-5 -11 -5.6 -5 0 -2Z', i % 2 ? k.green : k.white)}</g>
      ))}
      {c(0, 0, 3.8, k.red)}
    </>
  ),
  coppe: (k) => (
    <>
      {/* A plain goblet, without handles */}
      {p('M-2.6 4 L2.6 4 L2.6 11 C8 12 10.6 14 10.6 17.4 L-10.6 17.4 C-10.6 14 -8 12 -2.6 11Z', k.red)}
      {p('M-13 -13 C-13 0 -8 6 0 6 C8 6 13 0 13 -13Z', k.yellow)}
      {p('M-12.6 -8 L12.6 -8 L11.4 -2.4 L-11.4 -2.4Z', k.red)}
      <ellipse cx="0" cy="-13" rx="13" ry="3.8" fill={k.green} />
      {c(0, 8, 3, k.yellow)}
    </>
  ),
  spade: (k) => (
    <>
      {p('M-4.4 12 L-3.6 -25 L0 -31 L3.6 -25 L4.4 12Z', k.white)}
      {p('M0 12 L0 -31 L3.6 -25 L4.4 12Z', k.blue)}
      {p('M-12 10.6 L12 10.6 L12 15.4 L-12 15.4Z', k.red)}
      {c(-12, 13, 2.8, k.yellow)}
      {c(12, 13, 2.8, k.yellow)}
      {p('M-2.6 15.4 L2.6 15.4 L2.2 25 L-2.2 25Z', k.green)}
      {c(0, 28, 3.3, k.yellow)}
    </>
  ),
  bastoni: (k) => (
    <>
      {/* A green branch with its stumps cut on the slant */}
      {p('M-5 -14 L-12 -20 L-14 -14.6 L-6 -7Z', k.green)}
      {p('M5 -4 L12.4 -9 L14 -3.6 L5.4 3.4Z', k.green)}
      {p('M-4 9 L-10.6 5 L-11.6 10 L-3.6 15.4Z', k.green)}
      {p('M-3 31 C-5 18 -4 8 -6.4 -4 C-8 -14 -8 -22 -6 -29 L6.4 -30 C8.4 -20 7 -10 6 0 C4.4 10 4.6 20 3 31Z', k.green)}
      <ellipse cx=".2" cy="-29.4" rx="6.3" ry="2.7" fill={k.yellow} />
      <ellipse cx="-13" cy="-17.4" rx="1.7" ry="2.9" transform="rotate(24 -13 -17.4)" fill={k.yellow} />
      <ellipse cx="13.2" cy="-6.4" rx="1.7" ry="2.9" transform="rotate(-20 13.2 -6.4)" fill={k.yellow} />
      {line('M-3 -22 Q-4 -12 -2 -4 M3 -20 Q4 -10 2.6 0 M-1 4 Q.6 14 0 24', 0.9, k.yellow)}
      {p('M-3 31 L-3.6 25 L3.6 25 L3 31Z', k.red)}
    </>
  ),
};

const STYLE: FigureStyle = {
  pips: PIPS,
  ermine: false,
  kings: {
    denari: { main: 'yellow', under: 'red', trim: 'green', cloak: 'red', hair: 'white', hat: crown, flip: true },
    coppe: { main: 'red', under: 'yellow', trim: 'blue', cloak: 'green', hair: 'brown', hat: crownedTurban },
    spade: { main: 'blue', under: 'white', trim: 'red', cloak: 'yellow', hair: 'brown', hat: crownedHelm, flip: true },
    bastoni: { main: 'green', under: 'yellow', trim: 'red', cloak: 'yellow', hair: 'ink', hat: crown },
  },
  pages: {
    denari: { main: 'red', under: 'green', trim: 'yellow', cloak: 'green', hair: 'ink', hat: plumedHat },
    coppe: { main: 'yellow', under: 'red', trim: 'green', cloak: 'red', hair: 'brown', hat: hood, flip: true },
    spade: { main: 'blue', under: 'yellow', trim: 'red', cloak: 'yellow', hair: 'brown', hat: featheredCap },
    bastoni: { main: 'red', under: 'white', trim: 'blue', cloak: 'blue', hair: 'brown', hat: beret, flip: true },
  },
  riders: {
    denari: { main: 'green', under: 'red', trim: 'yellow', cloak: 'yellow', hair: 'ink', hat: beret, coat: 'white', mane: 'brown' },
    coppe: { main: 'red', under: 'green', trim: 'blue', cloak: 'yellow', hair: 'brown', hat: turban, coat: 'brown', mane: 'ink', flip: true },
    spade: { main: 'yellow', under: 'blue', trim: 'red', cloak: 'red', hair: 'brown', hat: morion, coat: 'brown', mane: 'ink', flip: true },
    bastoni: { main: 'blue', under: 'red', trim: 'green', cloak: 'green', hair: 'brown', hat: plumedHat, coat: 'skin', mane: 'brown' },
  },
};

const grass = (k: SkinColors) => (
  <>
    {p('M6 151 C24 147 76 147 94 151 L93 156.6 L7 156.6Z', k.green)}
    {line('M12 150 L10 145 M15 150 L16 144 M84 150 L83 144 M88 150 L91 145', 1.3, k.green)}
  </>
);

const LAND = { denari: tiberius, coppe: sangiovese, spade: sail, bastoni: caveja };

const ACE_SIZE: Record<Suit, number> = { denari: 2, coppe: 2.2, spade: 1.95, bastoni: 1.95 };

export const romagnole: CardArt = {
  face: (suit, rank, k) =>
    rank === 1 ? (
      at(50, 83, ACE_SIZE[suit], PIPS[suit](k), suit === 'spade' ? 180 : 0)
    ) : rank === 4 ? (
      fourAround(suit, k, PIPS, LAND[suit](k))
    ) : rank < 8 ? (
      <>
        {suit === 'spade' && rank === 5 && sprig(k, k.yellow)}
        {spread(suit, rank, k, PIPS)}
      </>
    ) : (
      <>
        {grass(k)}
        {drawFigure(suit, rank, k, STYLE)}
      </>
    ),
  // Rust-coloured, like the printed cloths of the region
  back: (k) =>
    backFrame(
      k.brown,
      each(range(9), (row) =>
        each(range(5), (col) => at(col * 18 + 14 + (row % 2) * 9, row * 17 + 15, 0.62, (
          <>
            {each([0, 90, 180, 270], (turn) => (
              <g transform={`rotate(${turn})`}>{p('M0 -2 C6 -5 5 -11 0 -13 C-5 -11 -6 -5 0 -2Z', k.paper)}</g>
            ))}
            {c(0, 0, 2.6, k.paper)}
          </>
        ))),
      ),
      // The cockerel in the same rust, as on the cloths
      medal(k, k.paper, at(50, 84, 1.12, cockerel(k.brown, k.brown, k.brown, k.paper))),
    ),
};
