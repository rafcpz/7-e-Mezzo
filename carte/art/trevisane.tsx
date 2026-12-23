// Trevisane: a double frame, curved swords that cross, long turned staves, two-headed figures in
// flowered sleeves, and the aces with their old mottoes.
import React from 'react';
import type { Rank, Suit } from '../deck';
import type { CardArt, SkinColors } from '../skin';
import { backFrame, medal } from './back';
import { bust, mounted, twoHeads, type Bust, type Mounted } from './busts';
import { beside, gondola, mill, prosecco, radicchio, type Emblem } from './emblems';
import { beret, crown, featheredCap, plumedHat, turban, type Hat } from './figures';
import { fourAround, spread, type Pips } from './pips';
import { at, c, each, line, mirrored, p, range } from './shapes';

const PIPS: Pips = {
  denari: (k) => (
    <>
      {c(0, 0, 17, k.white)}
      {c(0, 0, 14.6, k.blue)}
      {each(range(12), (i) => (i % 2 ? null : <g transform={`rotate(${i * 30})`}>{p('M0 0 L-3.6 -12 Q0 -16.4 3.6 -12Z', k.yellow)}</g>))}
      {c(0, 0, 7, k.red)}
      <g stroke="none">
        {each(range(6), (i) => {
          const a = (i * Math.PI) / 3;
          return c(+(4 * Math.cos(a)).toFixed(2), +(4 * Math.sin(a)).toFixed(2), 1, k.yellow);
        })}
        {c(0, 0, 1.4, k.yellow)}
      </g>
    </>
  ),
  coppe: (k) => (
    <>
      {/* A covered cup with six sides on a column */}
      {p('M-12 18 L-12 12.6 L-7 9 L7 9 L12 12.6 L12 18Z', k.red)}
      {p('M-12 13 L12 13 L12 18 L-12 18Z', k.yellow)}
      {p('M-7 9.4 C-4 4 -4 0 -7 -4 L7 -4 C4 0 4 4 7 9.4Z', k.blue)}
      {p('M-5.6 1 L5.6 1 L5.6 4 L-5.6 4Z', k.red)}
      {p('M-12 -12 L12 -12 L9 -4 L-9 -4Z', k.yellow)}
      {p('M-12 -12 L-6.4 -18 L6.4 -18 L12 -12 L6.4 -8.6 L-6.4 -8.6Z', k.red)}
      {line('M0 -8.4 L0 -4.4', 0.9)}
    </>
  ),
  spade: (k) => (
    <>
      {p('M-3.4 12 L-3.8 -24 L0 -31 L3.8 -24 L3.4 12Z', k.blue)}
      {line('M0 10 L0 -24', 0.9)}
      {p('M-10 11 L10 11 L12 15.6 L-12 15.6Z', k.red)}
      {p('M-2.6 15.6 L2.6 15.6 L2.6 25 L-2.6 25Z', k.blue)}
      {c(0, 28, 3.4, k.red)}
    </>
  ),
  bastoni: (k) => stave(k, k.red, 62),
};

/** A turned stave with a knob at each end, centred on 0,0. */
function stave(k: SkinColors, color: string, length: number) {
  const h = length / 2;
  return (
    <>
      {p(`M-2.6 ${h - 6} L-2.6 ${8 - h} L2.6 ${8 - h} L2.6 ${h - 6}Z`, color)}
      {p(`M-5 ${15 - h} L-3.4 ${5 - h} L3.4 ${5 - h} L5 ${15 - h}Z`, k.yellow)}
      {c(0, 3.4 - h, 3.8, color === k.red ? k.blue : k.red)}
      {p(`M-3.4 ${h - 14} L-5 ${h - 4} L5 ${h - 4} L3.4 ${h - 14}Z`, k.yellow)}
      {c(0, h - 2.6, 3.2, color === k.red ? k.blue : k.red)}
    </>
  );
}

/** Staves crossed in two bundles, with one upright in the middle when they are odd. */
function staves(rank: Rank, k: SkinColors) {
  const each_ = Math.floor(rank / 2);
  const slant = (side: number) =>
    each(range(each_), (i) => at(50 + (i - (each_ - 1) / 2) * 14.6, 83, 1, stave(k, (i + (side > 0 ? 1 : 0)) % 2 ? k.blue : k.red, 146), side * (each_ > 2 ? 16 : 22)));
  return (
    <>
      {rank % 2 === 1 && at(50, 83, 1, stave(k, k.yellow, 150))}
      {slant(-1)}
      {slant(1)}
      {rank > 3 && p('M50 62 L61 83 L50 104 L39 83Z', k.white)}
      {rank > 3 && p('M50 69 L57 83 L50 97 L43 83Z', k.green)}
      {rank > 3 && c(50, 83, 3.4, k.red)}
    </>
  );
}

/** Curved swords bent towards each other, crossing at both ends; the odd one stands in the middle. */
function sabres(rank: Rank, k: SkinColors) {
  const pairs = Math.floor(rank / 2);
  const blade = (i: number, color: string) => {
    const bow = 86 + 11 * i; // where the curve is pulled
    const [x1, x2] = [28 + i * 9, 28 + i * 9];
    const d = `M${x1} 10 Q${bow + 14} 83 ${x2} 156`;
    return (
      <>
        {line(d, 7.4)}
        {line(d, 5.6, color)}
        <path d={d} fill="none" stroke={k.yellow} strokeWidth="5.6" pathLength="100" strokeDasharray="7 86 7 100" />
        <path d={d} fill="none" stroke={k.red} strokeWidth="8.6" pathLength="100" strokeDasharray="0 7 2.4 81.2 2.4 100" />
      </>
    );
  };
  const side = (flip: boolean) => each(range(pairs), (i) => blade(pairs - 1 - i, (i + (flip ? 1 : 0)) % 2 ? k.green : k.blue));
  return (
    <>
      {side(false)}
      {mirrored(side(true))}
      {rank % 2 === 1 ? at(50, 83, 1.7, PIPS.spade(k)) : rank === 2 ? at(50, 83, 1.05, radicchio(k)) : at(50, 83, rank === 4 ? 1.1 : 0.8, rank === 4 ? prosecco(k) : flower(k))}
    </>
  );
}

const flower = (k: SkinColors) => (
  <>
    {each(range(6), (i) => (
      <g transform={`rotate(${i * 60})`}>{p('M0 -3 C5 -7 4 -14 0 -16 C-4 -14 -5 -7 0 -3Z', i % 2 ? k.red : k.blue)}</g>
    ))}
    {c(0, 0, 4, k.yellow)}
  </>
);

const words = (k: SkinColors, x: number, y: number, size: number, text: string, turn = 0) => (
  <text x={x} y={y} textAnchor="middle" fontFamily="var(--font-sans), sans-serif" fontWeight="800" fontSize={size} fill={k.ink} stroke="none" transform={turn ? `rotate(${turn} ${x} ${y})` : undefined}>
    {text}
  </text>
);
const plaque = (k: SkinColors, y: number, lines: string[], half = 41) => (
  <>
    {p(`M${50 - half} ${y} L${50 + half} ${y} L${46 + half} ${y + lines.length * 4.6 + 3} L${50 + half} ${y + lines.length * 9.2 + 6} L${50 - half} ${y + lines.length * 9.2 + 6} L${54 - half} ${y + lines.length * 4.6 + 3}Z`, k.yellow)}
    {each(lines, (text, i) => words(k, 50, y + 10 + i * 9.2, 6.6, text))}
  </>
);
const profile = (k: SkinColors) => (
  <>
    {p('M40 62 C28 62 22 70 24 80 C24 82 20 86 20 88 L23.6 89.4 L23 96 C24 100 28 100 32 99 L33 106 L42 106Z', k.skin)}
    {p('M42 60 C30 58 24 64 25 72 C30 70 33 74 33 80 L38 92 L42 92Z', k.brown)}
    {c(27.6, 79.6, 1.3, k.ink)}
  </>
);
const cockerel = (k: SkinColors) => (
  <>
    {p('M4 128 C4 118 12 116 14 124 C18 128 22 124 23 118 C30 116 33 122 31 128 C34 138 26 146 18 145 C10 145 6 138 4 128Z', k.yellow)}
    {p('M4 128 C2 116 8 112 12 114 C14 120 14 126 12 134Z', k.red)}
    {p('M22 119 C20 112 25 112 26 114 C28 111 32 114 30 119Z', k.red)}
    {c(27, 121.6, 1.2, k.ink)}
    {p('M31 122 L36 124.4 L31 126Z', k.red)}
    {line('M16 145 L15 152 M22 144 L23 152', 2, k.yellow)}
  </>
);

function ace(suit: Suit, k: SkinColors) {
  if (suit === 'denari')
    return (
      <>
        {words(k, 50, 27, 8, 'NON VAL SAPER A CHI HA')}
        {c(50, 78, 41, k.yellow)}
        {each(range(16), (i) => {
          const a = (i * Math.PI) / 8;
          return c(+(50 + 36.4 * Math.cos(a)).toFixed(2), +(78 + 36.4 * Math.sin(a)).toFixed(2), 3, [k.red, k.green, k.white, k.blue][i % 4]);
        })}
        {at(50, 78, 1.8, PIPS.denari(k))}
        {words(k, 50, 131, 9, 'FORTUNA CONTRA')}
        {each([1, -1], (s) => (
          <g transform={s < 0 ? 'matrix(-1 0 0 1 100 0)' : undefined}>
            {p('M50 146 C38 134 22 136 12 142 C22 144 24 152 34 154 C42 155 48 152 50 146Z', k.red)}
            {p('M50 146 C40 142 30 144 24 148 C34 152 44 152 50 146Z', k.green)}
          </g>
        ))}
        {c(50, 146, 4, k.blue)}
      </>
    );
  if (suit === 'spade')
    return (
      <>
        {p('M44 100 L44 16 Q50 6 56 16 L56 100Z', k.blue)}
        {line('M50 18 L50 60', 1.4, k.white)}
        {p('M26 50 L22 30 L34 39 L42 26 L50 37 L58 26 L66 39 L78 30 L74 50 C60 43 40 43 26 50Z', k.yellow)}
        {each([34, 50, 66], (x) => c(x, x === 50 ? 41 : 43, 2.4, k.red))}
        {plaque(k, 58, ['NON TI FIDAR DI ME', 'SE IL CUOR', 'TI MANCA'])}
        {p('M22 98 C34 106 66 106 78 98 L80 106 C66 114 34 114 20 106Z', k.red)}
        {p('M44 110 L56 110 L54 138 L46 138Z', k.blue)}
        {each([116, 123, 130], (y) => p(`M45.4 ${y} L54.6 ${y} L54.4 ${y + 3.4} L45.6 ${y + 3.4}Z`, k.yellow))}
        {c(50, 144, 6.4, k.red)}
        {cockerel(k)}
        {mirrored(cockerel(k))}
      </>
    );
  if (suit === 'coppe')
    return (
      <>
        {p('M20 48 L32 14 L68 14 L80 48Z', k.blue)}
        {p('M30 44 L38 20 L62 20 L70 44Z', k.white)}
        {at(50, 27, 0.4, flower(k))}
        {plaque(k, 34, ['PER UN PUNTO MARTIN', 'PERSE LA CAPPA'], 47)}
        {profile(k)}
        {mirrored(profile(k))}
        {p('M40 66 L60 66 L60 106 L40 106Z', k.red)}
        {p('M50 74 L56 86 L50 98 L44 86Z', k.green)}
        {p('M38 106 L62 106 C62 124 68 132 78 138 L22 138 C32 132 38 124 38 106Z', k.blue)}
        {p('M16 138 L84 138 L88 153 L12 153Z', k.yellow)}
        {each([26, 42, 58, 74], (x) => p(`M${x} 141 L${x + 5} 145.6 L${x} 150 L${x - 5} 145.6Z`, k.red))}
      </>
    );
  return (
    <>
      {each([1, -1], (s) => (
        <g transform={s < 0 ? 'matrix(-1 0 0 1 100 0)' : undefined}>
          {line('M44 26 C30 34 14 30 14 18', 3.6)}
          {line('M44 26 C30 34 14 30 14 18', 2, k.yellow)}
          {each([32, 44, 56], (y, i) => p(`M14 ${y - 6} C19 ${y - 2} 19 ${y + 3} 19 ${y + 5} L9 ${y + 5} C9 ${y + 3} 9 ${y - 2} 14 ${y - 6}Z`, i % 2 ? k.yellow : k.red))}
        </g>
      ))}
      {p('M43 40 L57 40 L57 140 L43 140Z', k.blue)}
      {each([52, 112, 122], (y) => p(`M50 ${y - 5} L55 ${y} L50 ${y + 5} L45 ${y}Z`, k.green))}
      {p('M34 18 L66 18 L60 36 L40 36Z', k.yellow)}
      {p('M40 36 L60 36 L62 43 L38 43Z', k.red)}
      {c(50, 13, 6, k.blue)}
      {plaque(k, 66, ['SE TI PERDI', 'TUO DANNO'], 38)}
      {p('M40 132 L60 132 L58 142 L42 142Z', k.yellow)}
      {c(50, 148, 5.4, k.red)}
      {p('M98 122 L74 118 L72 136 L98 142Z', k.red)}
      {p('M76 116 L71 116 L69 138 L75 139Z', k.white)}
      {p('M71 118 C62 114 44 115 42 119 C41 122 44 123 46 123 C42 125 42 128 46 128.4 C43 130.4 45 133 48 133 C54 137 64 137 70 136Z', k.skin)}
      {line('M46 123 L56 122.4 M46 128.4 L56 127.6 M48 133 L57 132', 0.8)}
      {cockerel(k)}
    </>
  );
}

const spear: Hat = (k) => (
  <>
    {line('M84 24 L58 92', 4)}
    {line('M84 24 L58 92', 2.4, k.red)}
    {p('M88 10 L89.6 25 L80 22Z', k.blue)}
  </>
);
const shield: Hat = (k) => (
  <>
    {spear(k)}
    {c(50, 84, 24, k.yellow)}
    {c(50, 84, 19.4, k.white)}
    {each([40, 50, 60], (x) => p(`M${x - 3.4} 82 L${x - 3.4} ${x === 50 ? 69 : 72} L${x + 3.4} ${x === 50 ? 69 : 72} L${x + 3.4} 82Z`, k.blue))}
    {p('M34 79 L66 79 L66 90 L34 90Z', k.red)}
  </>
);
/** A bare head: only the hair on the forehead. */
const fringe: Hat = (k) => p('M-11 -2 C-14 -16 14 -16 11 -2 C7 -8 2 -7 0 -9 C-2 -7 -7 -8 -11 -2Z', k.red);
/** What the executioner holds: the head he cut off. */
const trophy: Hat = (k) => at(83, 66, 0.8, (
  <>
    {p('M-11 -8 C-16 -18 16 -18 11 -8 L12 12 L-12 12Z', k.brown)}
    <ellipse cx="0" cy="0" rx="10" ry="11.8" fill={k.skin} />
    {line('M-6 -1 L-2 -1 M2 -1 L6 -1 M0 0 L-1 3 L1 3 M-2.6 6.6 L2.6 6.6', 1.1)}
  </>
));
const mask: Hat = (k) => at(84, 66, 0.86, (
  <>
    {p('M0 -15 C16 -12 16 12 0 15 C-7 6 -7 -6 0 -15Z', k.red)}
    {line('M2 -4 L6 -4.6 M6 -1 L9 3 L6 3.6 M3 8 Q6 9 8 7.4', 1.2)}
  </>
));

const KINGS: Record<Suit, Bust> = {
  denari: { main: 'yellow', under: 'blue', trim: 'red', cloak: 'blue', sleeve: 'yellow', hair: 'brown', hat: crown, extra: spear },
  coppe: { main: 'blue', under: 'yellow', trim: 'red', cloak: 'blue', sleeve: 'yellow', hair: 'brown', hat: crown, extra: spear },
  spade: { main: 'blue', under: 'red', trim: 'green', cloak: 'red', sleeve: 'yellow', hair: 'brown', hat: crown, extra: spear },
  bastoni: { main: 'red', under: 'yellow', trim: 'blue', cloak: 'yellow', sleeve: 'blue', hair: 'brown', hat: crown, extra: shield },
};
const PAGES: Record<Suit, Bust> = {
  denari: { main: 'red', under: 'blue', trim: 'green', cloak: 'yellow', sleeve: 'yellow', hair: 'brown', hat: beret },
  coppe: { main: 'blue', under: 'red', trim: 'green', cloak: 'yellow', sleeve: 'yellow', hair: 'brown', hat: turban, extra: mask },
  spade: { main: 'red', under: 'blue', trim: 'yellow', cloak: 'blue', sleeve: 'yellow', hair: 'red', hat: fringe, extra: trophy },
  bastoni: { main: 'blue', under: 'yellow', trim: 'red', cloak: 'blue', sleeve: 'yellow', hair: 'brown', hat: featheredCap },
};
const RIDERS: Record<Suit, Mounted> = {
  denari: { main: 'blue', under: 'red', trim: 'red', cloak: 'blue', sleeve: 'yellow', hair: 'brown', hat: featheredCap, coat: 'brown', mane: 'ink' },
  coppe: { main: 'blue', under: 'red', trim: 'green', cloak: 'yellow', sleeve: 'yellow', hair: 'brown', hat: beret, coat: 'brown', mane: 'ink' },
  spade: { main: 'red', under: 'yellow', trim: 'green', cloak: 'red', sleeve: 'blue', hair: 'brown', hat: turban, coat: 'brown', mane: 'ink' },
  bastoni: { main: 'red', under: 'blue', trim: 'red', cloak: 'blue', sleeve: 'yellow', hair: 'brown', hat: plumedHat, coat: 'brown', mane: 'ink' },
};
// The kings have their spear there
const BESIDE: Record<number, Partial<Record<Suit, Emblem>>> = {
  8: { denari: gondola, coppe: prosecco, spade: mill, bastoni: radicchio },
  9: { denari: mill, coppe: gondola, spade: gondola, bastoni: prosecco },
  10: {},
};
const behind = (suit: Suit, rank: Rank, k: SkinColors) => {
  const emblem = BESIDE[rank][suit];
  return emblem && beside(emblem, k, rank === 9 ? 78 : 82, rank === 9 ? 25 : 34, 0.68);
};
const DRESS = { pips: PIPS, flowered: true };

export const trevisane: CardArt = {
  face: (suit, rank, k) => (
    <g transform="translate(0 -2.5)">
      <rect x="3.4" y="8.6" width="93.2" height="148.8" fill="none" strokeWidth="1.6" />
      {rank === 1
        ? at(8, 13.6, 0.84, ace(suit, k))
        : rank < 8
          ? at(7.4, 12.4, 0.85, suit === 'bastoni' ? staves(rank, k) : suit === 'spade' ? sabres(rank, k) : (
              <>
                {rank === 4 && fourAround(suit, k, PIPS, (suit === 'denari' ? gondola : mill)(k))}
                {suit === 'coppe' && rank === 2 && at(50, 83, 0.66, flower(k))}
                {rank !== 4 && spread(suit, rank, k, PIPS)}
              </>
            ))
          : twoHeads(rank === 9 ? mounted(suit, RIDERS[suit], k, { ...DRESS, beside: () => behind(suit, rank, k) }) : bust(suit, (rank === 8 ? PAGES : KINGS)[suit], k, { ...DRESS, beside: () => behind(suit, rank, k) }))}
      <rect x="1.2" y="6.6" width="97.6" height="152.8" fill="none" strokeWidth=".7" />
    </g>
  ),
  back: (k) =>
    backFrame(
      k.blue,
      <>
        {each(range(13), (row) =>
          each(range(7), (col) => (
            <>
              {c(col * 14 + 8 + (row % 2) * 7, row * 12.4 + 9, 4.6, k.yellow)}
              {c(col * 14 + 8 + (row % 2) * 7, row * 12.4 + 9, 2.2, k.red)}
            </>
          )),
        )}
      </>,
      medal(k, k.paper, at(51.6, 84, 0.84, gondola(k))),
    ),
};
