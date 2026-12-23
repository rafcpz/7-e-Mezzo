// The signs of each land, in the middle of the fours and on the backs. Only old monuments, traditional
// masks and symbols, plants and things: nothing with an author to ask. Wide ones are about 44×32,
// tall ones 24×64, centred on 0,0.
import React from 'react';
import type { SkinColors } from '../skin';
import { c, each, line, p, range } from './shapes';

export type Emblem = (k: SkinColors) => React.ReactNode;

const flip = (drawing: React.ReactNode) => (
  <>
    {drawing}
    <g transform="scale(-1 1)">{drawing}</g>
  </>
);
const sea = (k: SkinColors, y: number, half: number) =>
  p(`M${-half} ${y} Q${-half * 0.75} ${y - 3} ${-half * 0.5} ${y} T0 ${y} T${half * 0.5} ${y} T${half} ${y} L${half - 3} ${y + 6} L${3 - half} ${y + 6}Z`, k.blue);
const grapes: Emblem = (k) => (
  <>
    {line('M0 -14 L1 -8', 2.2, k.brown)}
    {p('M0 -11 C-6 -19 -14 -16 -16 -9 C-12 -9 -12 -5 -8 -4 C-6 -8 -2 -8 0 -11Z', k.green)}
    {p('M2 -11 C7 -19 14 -16 16 -9 C12 -9 12 -5 8 -4 C7 -8 4 -8 2 -11Z', k.green)}
    {each([[-7, -4], [0, -5], [7, -4], [-3.6, 1], [3.6, 1], [-6, 5.6], [0, 6.4], [6, 5.6], [-3, 11], [3, 11], [0, 16]], ([x, y]) => c(x, y, 3.8, k.red))}
  </>
);

// ---- Naples ----

export const vesuvius: Emblem = (k) => (
  <>
    {p('M-3 -10 C-9 -13 -7 -19 -1 -18 C1 -23 10 -22 10 -17 C15 -16 13 -10 8 -11 C6 -8 0 -8 -3 -10Z', k.white)}
    {p('M-23 11 C-15 8 -12 -1 -7 -7 L-3 -5 L2 -8 L5 -5 C8 0 10 -2 13 2 C16 7 19 9 23 11Z', k.brown)}
    {p('M-7 -7 L-3 -5 L2 -8 L5 -5 L3 1 L0 -2 L-3 4 L-6 -1Z', k.red)}
    {sea(k, 11, 23)}
  </>
);
export const pulcinella: Emblem = (k) => (
  <>
    {p('M-17 18 C-16 9 -9 7 -5 7 L5 7 C9 7 16 9 17 18Z', k.white)}
    {p('M-9 -3 C-9 6 -5 10 0 10 C5 10 9 6 9 -3Z', k.skin)}
    {/* The sugarloaf hat, the black half mask with its hooked nose */}
    {p('M-11 -5 C-10 -15 -5 -22 3 -22 C9 -21 11 -13 11 -5 C4 -8 -4 -8 -11 -5Z', k.white)}
    {p('M-9.6 -5 C-4 -7.4 4 -7.4 9.6 -5 C10 0 7 3 4 2 C4 6 1 8 -2.6 6 C-1.6 5 -2 3 -3 2 C-7 3 -10 0 -9.6 -5Z', k.ink)}
    <g stroke="none">
      {c(-4.4, -2, 1.7, k.white)}
      {c(4.4, -2, 1.7, k.white)}
      {c(-4.4, -2, 0.7, k.ink)}
      {c(4.4, -2, 0.7, k.ink)}
    </g>
    {line('M-1 8.2 Q2 9 4.4 6.6', 1.2, k.red)}
    {line('M-4 12 L0 16 L4 12', 0.9)}
  </>
);
export const horn: Emblem = (k) => (
  <>
    {p('M-7 -17 C-8 0 -5 14 6 28 C7 14 9 2 7 -17Z', k.red)}
    {line('M3 -12 C4 0 3 8 3 16', 1.4, k.white)}
    {p('M-9 -17 L-9 -24 L-5 -21 L0 -27 L5 -21 L9 -24 L9 -17Z', k.yellow)}
    <circle cx="0" cy="-30" r="3.2" fill="none" stroke={k.yellow} strokeWidth="1.8" />
  </>
);
export const mandolin: Emblem = (k) => (
  <>
    {p('M-2.4 -22 L2.4 -22 L3 2 L-3 2Z', k.brown)}
    {p('M-4 -32 L4 -32 L3 -21 L-3 -21Z', k.red)}
    {each([-29, -25], (y) => (
      <>
        {c(-6, y, 1.6, k.yellow)}
        {c(6, y, 1.6, k.yellow)}
      </>
    ))}
    {p('M0 -3 C8 -1 13 8 13 17 C13 26 7 31 0 31 C-7 31 -13 26 -13 17 C-13 8 -8 -1 0 -3Z', k.yellow)}
    {c(0, 11, 4.4, k.ink)}
    {p('M-5 22 L5 22 L5 24.6 L-5 24.6Z', k.brown)}
    {line('M-1.4 -28 L-1.4 22 M1.4 -28 L1.4 22', 0.6, k.white)}
  </>
);

// ---- Sicily ----

export const etna: Emblem = (k) => (
  <>
    {p('M-2 -9 C-8 -9 -8 -15 -3 -16 C-3 -21 5 -23 8 -18 C14 -20 17 -13 12 -11 C9 -7 3 -7 -2 -9Z', k.white)}
    {p('M-24 13 C-14 10 -8 0 -4 -7 L5 -7 C9 0 15 9 24 13Z', k.ink)}
    {/* Snow above, a river of lava */}
    {p('M-4 -7 L5 -7 L10 2 L6 0 L3 4 L-1 0 L-5 4 L-9.6 2Z', k.white)}
    {p('M-3 -7 L4 -7 C5 -2 0 0 2 4 C4 8 10 9 9 13 L1 13 C2 8 -4 6 -3 1 C-2 -2 -2 -4 -3 -7Z', k.red)}
    {p('M-26 13 L26 13 L23 18 L-23 18Z', k.green)}
  </>
);
export const cart: Emblem = (k) => (
  <>
    {line('M8 1 L27 -4', 3.4)}
    {line('M8 1 L27 -4', 2, k.red)}
    {/* The painted side of the cart, in panels */}
    {p('M-20 -14 L12 -14 L12 1 L-20 1Z', k.yellow)}
    {p('M-17.6 -11.6 L-5.4 -11.6 L-5.4 -1.4 L-17.6 -1.4Z', k.red)}
    {p('M-2.6 -11.6 L9.6 -11.6 L9.6 -1.4 L-2.6 -1.4Z', k.blue)}
    {each([-11.5, 3.5], (x) => p(`M${x} -10 L${x + 4} -6.5 L${x} -3 L${x - 4} -6.5Z`, k.white))}
    {c(-4, 7, 11, k.red)}
    {c(-4, 7, 7.8, k.paper)}
    {line(range(4).map((i) => `M${(-4 - 8 * Math.cos((i * Math.PI) / 4)).toFixed(1)} ${(7 - 8 * Math.sin((i * Math.PI) / 4)).toFixed(1)} L${(-4 + 8 * Math.cos((i * Math.PI) / 4)).toFixed(1)} ${(7 + 8 * Math.sin((i * Math.PI) / 4)).toFixed(1)}`).join(' '), 1.8, k.green)}
    {c(-4, 7, 2.6, k.yellow)}
  </>
);
export const swordfish: Emblem = (k) => (
  <>
    {p('M-9 -2 L-28 2.4 L-9 2.6Z', k.white)}
    {p('M-3 -6 C-1 -13 3 -15 6 -14 C4 -10 6 -8 9 -6Z', k.blue)}
    {p('M-11 0 C-6 -9 8 -8 16 -1 L24 -9 C22 -3 22 4 25 10 L16 3 C8 9 -6 9 -11 0Z', k.blue)}
    {p('M-11 1 C-4 4 8 4 16 2 C8 9 -6 9 -11 1Z', k.white)}
    {c(-6, -1.4, 1.4, k.white)}
  </>
);
export const pricklyPear: Emblem = (k) => {
  const pad = (x: number, y: number, turn: number, size = 1) => (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
      {p('M0 0 C-9 -4 -9 -20 0 -21 C9 -20 9 -4 0 0Z', k.green)}
      <g stroke="none">{each([[-3, -7], [3, -7], [0, -12], [-3.6, -15], [3.6, -15]], ([a, b]) => c(a, b, 0.8, k.yellow))}</g>
    </g>
  );
  return (
    <>
      {pad(-4, 6, -34, 0.92)}
      {pad(4, 6, 34, 0.92)}
      {pad(0, 28, 0, 1.2)}
      {pad(0, 5, 0, 1.05)}
      {each([[-15.6, -10], [15.6, -10], [-4, -18], [4, -18]], ([x, y], i) => <ellipse cx={x} cy={y} rx="2.8" ry="4" fill={i % 2 ? k.red : k.yellow} />)}
      {p('M-12 27 C-5 24 5 24 12 27 L12 31 L-12 31Z', k.brown)}
    </>
  );
};
/** The three-legged sign of the island, round the head with its wings and ears of wheat. */
export const trinacria: Emblem = (k) => (
  <>
    {each([0, 120, 240], (turn) => (
      <g transform={`rotate(${turn})`}>
        {p('M-3.6 -3 C-4.6 -9 -1 -15 4.6 -17.4 C9.4 -14 12 -10 12.8 -5 L17 -4.6 L16.4 -1.4 L9.2 -2 C8.6 -6.4 7.4 -9.4 5 -11 C3 -9 3 -5.4 3.6 -2Z', k.skin)}
        {line('M-3 -6 C-6 -9 -7 -13 -6 -17', 2.2, k.yellow)}
      </g>
    ))}
    {p('M-5 -2 C-10 -7 -12 -4 -11 0 C-8 0 -7 3 -4 3Z', k.white)}
    {p('M5 -2 C10 -7 12 -4 11 0 C8 0 7 3 4 3Z', k.white)}
    {c(0, 0, 6, k.brown)}
    {c(0, 0.8, 4.4, k.skin)}
    <g stroke="none">
      {c(-1.6, 0.2, 0.7, k.ink)}
      {c(1.6, 0.2, 0.7, k.ink)}
    </g>
    {line('M-1.4 2.8 Q0 3.6 1.4 2.8', 0.8, k.red)}
  </>
);

// ---- Romagna ----

/** The Roman bridge of Rimini, with its five arches and the niches between them. */
export const tiberius: Emblem = (k) => (
  <>
    {p('M-24 -6 L-14 -10 L14 -10 L24 -6 L24 9 L-24 9Z', k.white)}
    {each([-19, -9.6, 0, 9.6, 19], (x) => p(`M${x - 3.5} 9 L${x - 3.5} 3 C${x - 3.5} -2.4 ${x + 3.5} -2.4 ${x + 3.5} 3 L${x + 3.5} 9Z`, k.blue))}
    {each([-14.3, -4.8, 4.8, 14.3], (x) => p(`M${x - 1.3} 0 L${x - 1.3} -4.6 L${x} -6 L${x + 1.3} -4.6 L${x + 1.3} 0Z`, k.yellow))}
    {line('M-24 -7.6 L-14 -11.6 L14 -11.6 L24 -7.6', 2, k.red)}
    {sea(k, 9, 24)}
  </>
);
/** The coloured sail of the fishing boats of the coast. */
export const sail: Emblem = (k) => (
  <>
    {line('M0 -32 L0 22', 2.4, k.brown)}
    {p('M-12 -18 L12 -31 L14 14 L-10 14Z', k.yellow)}
    {p('M-11.4 -6 L13 -10 L13.6 4 L-10.6 5Z', k.red)}
    {c(1.4, -2, 4, k.white)}
    {p('M-16 18 L17 18 C15 25 11 27 8 27 L-8 27 C-12 27 -15 24 -16 18Z', k.green)}
    {line('M-14 21.4 L15 21.4', 1.2, k.yellow)}
    {sea(k, 27, 18)}
  </>
);
/** The «caveja», the ringing iron of the ox yokes. */
export const caveja: Emblem = (k) => (
  <>
    {p('M-1.8 2 L1.8 2 L1.4 33 L-1.4 33Z', k.brown)}
    {p('M-4 31 L4 31 L4 35 L-4 35Z', k.brown)}
    {p('M0 4 C-10 2 -14 -6 -13 -14 C-12 -22 -6 -26 0 -28 C6 -26 12 -22 13 -14 C14 -6 10 2 0 4Z', k.yellow)}
    {each([-6.4, 6.4], (x) => (
      <>
        {c(x, -15, 2.4, k.ink)}
        <circle cx={x * 1.7} cy="-4" r="5" fill="none" strokeWidth="3.4" />
        <circle cx={x * 1.7} cy="-4" r="5" fill="none" stroke={k.white} strokeWidth="1.8" />
      </>
    ))}
    {p('M0 -11 L3 -6 L0 -1 L-3 -6Z', k.red)}
    {p('M-6 -27 C-7 -33 -3 -34 -1 -31 C2 -31 3 -34 3 -36 C5 -37 7 -36 6 -34 L8 -33 L6 -32 C6 -28 3 -26 0 -26Z', k.red)}
  </>
);
/** The cockerel printed on the rust-coloured cloths; one colour on the back. */
export const cockerel = (body: string, tail: string, comb: string, ink: string): React.ReactNode => (
  <>
    {p('M-5 2 C-16 0 -20 -8 -16 -17 C-13 -12 -11 -12 -10 -15 C-7 -11 -4 -7 -1 -3Z', tail)}
    {p('M-4 -1 C1 0 5 -5 5 -11 C5 -17 12 -18 14 -13 C15 -8 14 -4 13 0 C12 10 4 13 -2 11 C-8 9 -9 4 -4 -1Z', body)}
    {p('M5 -14 C3 -19 7 -21 9 -18 C10 -22 14 -21 13 -17 C15 -18 16 -15 14 -13 C11 -17 8 -17 5 -14Z', comb)}
    {p('M14 -12 L19 -10.4 L14 -8.6Z', tail)}
    {p('M12 -8 C15 -7 15 -3 13 -3Z', comb)}
    {c(10.4, -12, 1.1, ink)}
    {line('M-3 2 C1 7 6 5 8 1', 1.2)}
    {line('M1 11 L0 18 L-3 18 M0 18 L3 18 M6 9.6 L7 18 L4 18 M7 18 L10 18', 1.8, tail)}
  </>
);
export const sangiovese = grapes;

// ---- Piacenza ----

/** The town hall of 1281: pointed arches in stone, round windows in brick, swallow-tail merlons. */
export const palazzo: Emblem = (k) => (
  <>
    {p('M-22 -11 L-22 -17 L-19.6 -15 L-17.2 -17 L-17.2 -13 L-13.4 -13 L-13.4 -17 L-11 -15 L-8.6 -17 L-8.6 -13 L-4.6 -13 L-4.6 -17 L-2.3 -15 L0 -17 L2.3 -15 L4.6 -17 L4.6 -13 L8.6 -13 L8.6 -17 L11 -15 L13.4 -17 L13.4 -13 L17.2 -13 L17.2 -17 L19.6 -15 L22 -17 L22 2 L-22 2Z', k.red)}
    {p('M-22 2 L22 2 L22 17 L-22 17Z', k.white)}
    {each([-15, -5, 5, 15], (x) => p(`M${x - 3} -1 L${x - 3} -6 C${x - 3} -10.4 ${x + 3} -10.4 ${x + 3} -6 L${x + 3} -1Z`, k.yellow))}
    {each([-15, -5, 5, 15], (x) => p(`M${x - 3.8} 17 L${x - 3.8} 10 Q${x - 3} 6 ${x} 4.4 Q${x + 3} 6 ${x + 3.8} 10 L${x + 3.8} 17Z`, k.ink))}
  </>
);
/** The old humpbacked bridge of Bobbio, over the Trebbia: no two arches alike. */
export const humpedBridge: Emblem = (k) => (
  <>
    {p('M-26 8 C-21 -2 -17 -2 -13 0 C-7 -14 0 -14 5 -1 C9 -7 14 -7 17 1 C20 -1 23 1 26 8 L26 12 L-26 12Z', k.yellow)}
    {p('M-22 12 C-22 3 -15 3 -15 12Z', k.white)}
    {p('M-12 12 C-12 -8 3 -8 3 12Z', k.white)}
    {p('M6 12 C6 -1 15 -1 15 12Z', k.white)}
    {p('M17.6 12 C17.6 5 23 5 23 12Z', k.white)}
    {line('M-24 4 C-20 -4 -17 -3 -13 -1.6 C-7 -15.4 0 -15.4 5.4 -2.8 C9 -8.6 14 -8.6 17.4 -.6 C20 -2 22 0 24.6 5', 1.6, k.brown)}
    {sea(k, 12, 26)}
  </>
);
/** The cathedral's bell tower, with the gilded angel that turns with the wind. */
export const belfry: Emblem = (k) => (
  <>
    {p('M-8 34 L-8 -8 L8 -8 L8 34Z', k.red)}
    {p('M-9.6 -10 L9.6 -10 L9.6 -6 L-9.6 -6Z', k.white)}
    {each([-3.6, 3.6], (x) => p(`M${x - 2.4} 6 L${x - 2.4} -1 C${x - 2.4} -4.4 ${x + 2.4} -4.4 ${x + 2.4} -1 L${x + 2.4} 6Z`, k.ink))}
    {line('M-8 10 L8 10 M-8 21 L8 21', 1.4, k.white)}
    {p('M-2 28 L-2 24 L2 24 L2 28Z', k.ink)}
    {p('M-8 -10 L0 -25 L8 -10Z', k.green)}
    {p('M-1 -28 C-7 -35 -9 -32 -8 -28 C-6 -28 -4 -26 -1 -26Z', k.yellow)}
    {p('M1 -28 C7 -35 9 -32 8 -28 C6 -28 4 -26 1 -26Z', k.yellow)}
    {p('M0 -32 L3 -22 L-3 -22Z', k.yellow)}
    {c(0, -33, 2.4, k.yellow)}
  </>
);
/** A poplar of the banks of the Po. */
export const poplar: Emblem = (k) => (
  <>
    {line('M0 10 L0 27', 3.4, k.brown)}
    {p('M0 -34 C10 -22 10 6 5 16 C2 19 -2 19 -5 16 C-10 6 -10 -22 0 -34Z', k.green)}
    {line('M0 14 L0 -20 M0 6 L4 0 M0 2 L-4 -4 M0 -6 L4 -12 M0 -10 L-3 -15', 0.9)}
    {sea(k, 27, 16)}
  </>
);

// ---- Treviso and the Veneto ----

export const gondola: Emblem = (k) => (
  <>
    {p('M-27 -10 C-24 -11 -22 -8 -22 -4 C-14 5 12 6 20 0 C23 -4 24 -9 27 -12 C28 0 22 9 12 10 L-10 10 C-20 9 -27 2 -27 -10Z', k.ink)}
    {line('M-22 -4 C-14 5 12 6 20 0', 1.4, k.yellow)}
    {/* The iron with six teeth on the prow */}
    {line('M-27 -9 L-31 -9 M-26.6 -6 L-30.4 -6 M-26 -3 L-29.8 -3 M-25 0 L-28.8 0', 1.5, k.blue)}
    {p('M-7 3 L-7 -4 L5 -4 L5 4Z', k.red)}
    {/* The gondolier, in stripes and a straw hat */}
    {line('M18 -14 L6 13', 1.6, k.brown)}
    {p('M9 2 L9 -4 L16 -4 L16 1Z', k.blue)}
    {p('M9 -4 L9 -12 L16 -12 L16 -4Z', k.white)}
    {line('M9 -10 L16 -10 M9 -7 L16 -7', 1.2, k.red)}
    {c(12.5, -15, 3, k.skin)}
    {p('M7.4 -16.4 L17.6 -16.4 L15 -18.4 L15 -20 L10 -20 L10 -18.4Z', k.yellow)}
    {sea(k, 10, 27)}
  </>
);
/** The mill wheel of the canals of Treviso. */
export const mill: Emblem = (k) => (
  <>
    {p('M-24 12 L-24 -6 L-14 -15 L-4 -6 L-4 12Z', k.yellow)}
    {p('M-27 -5 L-14 -17 L-1 -5Z', k.red)}
    {p('M-20 2 L-15 2 L-15 7 L-20 7Z', k.blue)}
    {each(range(8), (i) => <g transform={`translate(9 1) rotate(${i * 45})`}>{p('M-1.4 -5 L1.4 -5 L3.4 -15 L-3.4 -15Z', k.brown)}</g>)}
    <circle cx="9" cy="1" r="10.4" fill="none" strokeWidth="3.6" />
    <circle cx="9" cy="1" r="10.4" fill="none" stroke={k.yellow} strokeWidth="2" />
    {c(9, 1, 3, k.red)}
    {sea(k, 12, 26)}
  </>
);
/** The red radicchio with its long curled leaves and a piece of root. */
export const radicchio: Emblem = (k) => {
  const leaf = (turn: number) => (
    <g transform={`translate(0 14) rotate(${turn})`}>
      {p('M-2 0 C-8 -12 -8 -26 2 -36 C9 -34 6 -28 3 -29 C8 -18 6 -8 2 0Z', k.red)}
      {line('M0 -1 C-3 -12 -2 -20 0 -27', 2.2, k.white)}
    </g>
  );
  return (
    <>
      {p('M-4 13 L4 13 L1.6 30 L0 34 L-1.6 30Z', k.yellow)}
      {flip(leaf(24))}
      {leaf(0)}
    </>
  );
};
export const prosecco: Emblem = (k) => grapes({ ...k, red: k.yellow });
