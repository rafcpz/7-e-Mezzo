import React from 'react';
import type { SkinColors } from '../skin';
import { PIPS } from './pips';
import { at, c, range } from './shapes';

/** The frame every back has: a plain colour with a pattern, which the inner <svg> cuts without ids. */
export const backFrame = (color: string, pattern: React.ReactNode, middle?: React.ReactNode): React.ReactNode => (
  <>
    <svg role="presentation" x="8" y="8" width="84" height="150" viewBox="8 8 84 150" overflow="hidden">
      <rect x="8" y="8" width="84" height="150" fill={color} />
      {pattern}
    </svg>
    <rect x="8" y="8" width="84" height="150" rx="4" fill="none" stroke={color} strokeWidth="2.6" />
    {middle}
  </>
);

/** The Neapolitan back: a red lattice with a coin in the middle. */
export const drawBack = (k: SkinColors): React.ReactNode =>
  backFrame(
    k.red,
    <path d={range(26).map((i) => `M${i * 11 - 170} 0l166 166M${i * 11 - 4} 0l-166 166`).join('')} stroke={k.white} strokeWidth="1.3" />,
    <>
      {c(50, 83, 19.4, k.white)}
      {at(50, 83, 0.95, PIPS.denari(k))}
    </>,
  );
