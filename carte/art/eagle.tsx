import React from 'react';
import type { SkinColors } from '../skin';
import { c, line, mirrored, p } from './shapes';

/** The eagle with one head of the northern and the Sicilian ace of coins, with something on its chest. */
export function singleEagle(k: SkinColors, body: string, lining: string, crowned: boolean, chest: React.ReactNode) {
  const wing = (
    <>
      {p('M37 60 C32 44 26 30 15 27 C7 32 4 48 5 70 C5 90 9 106 14 120 L20 110 L24 124 L30 112 L36 120 L42 96Z', body)}
      {p('M35 58 C31 44 25 33 16 31 C12 34 10 42 10 50 C20 46 28 52 35 66Z', lining)}
      {line('M11 62 Q10 84 15 106 M18 60 Q17 86 23 108 M26 66 Q25 90 31 108', 0.9)}
      {line('M42 124 L40 140 M40 140 L31 146 M40 140 L39 149 M40 140 L46 146', 5)}
      {line('M42 124 L40 140 M40 140 L31 146 M40 140 L39 149 M40 140 L46 146', 3, k.yellow)}
    </>
  );
  return (
    <>
      {wing}
      {mirrored(wing)}
      {p('M36 118 L64 118 L70 142 L60 136 L50 146 L40 136 L30 142Z', body)}
      {p('M34 62 C36 50 40 44 40 36 C40 25 47 19 55 21 C61 22 64 27 64 32 C62 44 64 52 66 62 C74 84 70 112 50 124 C30 112 26 84 34 62Z', body)}
      {p('M60 25 C68 24 74 28 74 36 C70 33 66 33 61 34Z', k.yellow)}
      {c(56, 28.4, 2.1, k.white)}
      {c(56.4, 28.4, 0.9, k.ink)}
      {line('M42 44 L46 50 M48 42 L52 48 M54 44 L58 50 M40 52 L44 58 M58 54 L61 60', 0.9)}
      {crowned && p('M41 23 L36 9 L44 14 L49 5 L55 13 L63 8 L60 21 C54 17 47 18 41 23Z', k.yellow)}
      {crowned && c(49, 5.4, 1.8, k.red)}
      {chest}
    </>
  );
}
