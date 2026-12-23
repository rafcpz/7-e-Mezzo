// The Romagna figures have poses of their own: the fante is a farmhand with his caveja, his grapes or
// his cockerel, the cavallo stands with his cloak on his shoulders, the re rests a hand on a shield.
import React from 'react';
import type { Rank, Suit } from '../deck';
import type { SkinColors } from '../skin';
import { caveja, cockerel, sangiovese, type Emblem } from './emblems';
import { closedCrown, crownedHelm, crownedTurban, faceOf, features, hand, type Color, type Hat, type Look } from './figures';
import { isLong, type Pips } from './pips';
import { at, c, each, line, mirrored, p } from './shapes';

/** A soft wide-brimmed hat, and a shepherd's cap. */
const brim = (color: Color, band: Color): Hat => (k) => (
  <>
    {p('M-9 -9 C-11 -20 -5 -24 0 -22 C5 -25 11 -20 9 -9Z', k[color])}
    {p('M-10 -11 L10 -11 L10 -7.4 L-10 -7.4Z', k[band])}
    {p('M-19 -5 C-12 -11 12 -11 19 -6 C12 -3 -10 -3 -19 -5Z', k[color])}
  </>
);
const flatCrown: Hat = (k) => (
  <>
    {p('M-12 -6 L-15 -20 L-8 -15 L-5 -23 L0 -16 L5 -23 L8 -15 L15 -20 L12 -6 C5 -9.6 -5 -9.6 -12 -6Z', k.yellow)}
    {each([-5, 0, 5], (x) => c(x, -11.4, 1.5, x ? k.green : k.red))}
  </>
);

type Beard = 'none' | 'moustache' | 'short' | 'long';
type Person = Look & { face: Beard };

const KINGS: Record<Suit, Person> = {
  denari: { main: 'red', under: 'yellow', trim: 'green', cloak: 'yellow', hair: 'white', hat: flatCrown, face: 'long' },
  coppe: { main: 'yellow', under: 'red', trim: 'blue', cloak: 'red', hair: 'brown', hat: closedCrown, face: 'moustache' },
  spade: { main: 'white', under: 'blue', trim: 'red', cloak: 'blue', hair: 'ink', hat: crownedHelm, face: 'short' },
  bastoni: { main: 'yellow', under: 'green', trim: 'red', cloak: 'green', hair: 'brown', hat: crownedTurban, face: 'short' },
};
const PAGES: Record<Suit, Person> = {
  denari: { main: 'white', under: 'red', trim: 'red', cloak: 'green', hair: 'ink', hat: brim('yellow', 'red'), face: 'none' },
  coppe: { main: 'yellow', under: 'red', trim: 'green', cloak: 'brown', hair: 'brown', hat: brim('brown', 'yellow'), face: 'moustache' },
  spade: { main: 'blue', under: 'white', trim: 'red', cloak: 'brown', hair: 'ink', hat: brim('red', 'white'), face: 'none' },
  bastoni: { main: 'red', under: 'white', trim: 'yellow', cloak: 'blue', hair: 'brown', hat: brim('green', 'yellow'), face: 'short' },
};
const RIDERS: Record<Suit, Person & { coat: Color; mane: Color }> = {
  denari: { main: 'white', under: 'blue', trim: 'yellow', cloak: 'red', hair: 'ink', hat: brim('red', 'yellow'), face: 'moustache', coat: 'brown', mane: 'ink' },
  coppe: { main: 'yellow', under: 'green', trim: 'red', cloak: 'green', hair: 'brown', hat: brim('yellow', 'green'), face: 'none', coat: 'white', mane: 'brown' },
  spade: { main: 'red', under: 'white', trim: 'red', cloak: 'blue', hair: 'white', hat: brim('blue', 'white'), face: 'short', coat: 'skin', mane: 'brown' },
  bastoni: { main: 'green', under: 'red', trim: 'green', cloak: 'yellow', hair: 'brown', hat: brim('brown', 'red'), face: 'short', coat: 'white', mane: 'ink' },
};

const held = (suit: Suit, x: number, y: number, k: SkinColors, pips: Pips) => at(x, isLong(suit) ? y - 8 : y - 15, isLong(suit) ? 0.96 : 0.92, pips[suit](k));

function head(face: number, look: Person, x: number, y: number, size: number, k: SkinColors) {
  const hair = k[look.hair];
  return at(x, y, size, (
    <>
      {p('M-10.6 -7 C-14 0 -13.6 7 -10 11 L10 11 C13.6 7 14 0 10.6 -7Z', hair)}
      <ellipse cx="0" cy="0" rx="9.6" ry="11.4" fill={k.skin} />
      {look.face === 'short' && p('M-9.6 1 C-10 9 -5 14 0 14 C5 14 10 9 9.6 1 C7 6 4 3.8 0 3.6 C-4 3.8 -7 6 -9.6 1Z', hair)}
      {look.face === 'long' && p('M-9.6 1 C-11 12 -5 19 -3 24 L0 20 L3 24 C5 19 11 12 9.6 1 C7 6 4 3.8 0 3.6 C-4 3.8 -7 6 -9.6 1Z', hair)}
      {features(k, face)}
      {look.face === 'moustache' && p('M0 2.6 C-4 1.6 -8 3 -10 7 C-6 7.4 -2 6.6 0 4.6 C2 6.6 6 7.4 10 7 C8 3 4 1.6 0 2.6Z', hair)}
      {look.hat(k)}
    </>
  ));
}

function fante(suit: Suit, k: SkinColors, pips: Pips) {
  const look = PAGES[suit];
  const iron = suit === 'denari' || suit === 'spade'; // these two lean on the caveja
  const [main, under, trim, breeches] = [k[look.main], k[look.under], k[look.trim], k[look.cloak]];
  return (
    <>
      {iron && line('M22 88 L22 151', 5.6)}
      {iron && line('M22 88 L22 151', 4, k.brown)}
      {iron && at(22, 82, 1.12, caveja(k))}
      {suit === 'bastoni' && at(19, 134, 1.05, cockerel(k.red, k.brown, k.red, k.ink))}
      {/* Breeches, white stockings, one leg crossed before the other */}
      {p('M42 104 L64 104 L67 130 L55 131 L52 116 L49 131 L38 130Z', breeches)}
      {p('M56 129 L66 129 L64 146 L57 146Z', k.white)}
      {p('M39 129 L49 130 L57 146 L50 149Z', k.white)}
      {p('M56 144 L65 144 L76 150 L76 154 L56 154Z', k.ink)}
      {p('M49 147 L58 143 L64 150 L56 155 L50 154Z', k.ink)}
      {/* The loose smock */}
      {p('M40 60 L64 60 L70 110 C60 115 46 115 35 110Z', main)}
      {line('M44 92 L41 110 M50 94 L49 113 M57 94 L58 113 M63 92 L66 110', 0.9)}
      {p('M36.6 88 L67 88 L67.6 94 L36 94Z', trim)}
      {p('M38 92 L32 108 L38 106 L41 111 L44 93Z', trim)}
      {/* The hand on the caveja, the other with the mark */}
      {p('M43 60 C32 62 28 74 24 80 L18 86 L24 95 C34 92 42 84 46 74Z', main)}
      {p('M25 78 L32 88 L25 95 L17 87Z', k.white)}
      {hand(iron ? 21.6 : 18.6, 92, k)}
      {suit === 'coppe' && at(19, 111, 1, sangiovese(k))}
      {held(suit, 85, 60, k, pips)}
      {p('M62 60 C68 62 72 68 75 72 L78 62 L90 64 C90 80 82 90 72 86 C66 83 62 76 60 72Z', main)}
      {p('M77 64 L78.6 57 L91 59 L90 66Z', k.white)}
      {hand(84.6, 56.6, k)}
      {/* The kerchief */}
      {p('M40 61 C44 55 60 55 64 61 C60 67 56 68 52 74 C48 68 44 67 40 61Z', under)}
      {c(52, 66, 2.4, trim)}
      {head(faceOf(suit, 8), look, 52, 45, 1, k)}
    </>
  );
}

function cavallo(suit: Suit, k: SkinColors, pips: Pips) {
  const look = RIDERS[suit];
  const [main, under, trim, cloak, coat, mane] = [k[look.main], k[look.under], k[look.trim], k[look.cloak], k[look.coat], k[look.mane]];
  const hoof = (x: number) => p(`M${x} 148 L${x + 8} 148 L${x + 9.6} 154 L${x - 0.6} 154Z`, k.ink);
  return (
    <>
      {/* The horse at a stand, seen from the side */}
      {p('M12 96 C2 100 2 124 6 140 C12 134 12 118 16 108Z', mane)}
      {p('M24 112 L36 112 L33 132 L34 150 L26 150 L25 132Z', coat)}
      {p('M62 112 L72 110 L70 132 L71 150 L63 150Z', coat)}
      {p('M12 98 C10 112 16 122 14 132 L17 150 L25 150 L23 132 L32 116Z', coat)}
      {p('M54 114 L64 114 L62 132 L61 150 L53 150 L54 132Z', coat)}
      {each([17, 26, 53, 63], hoof)}
      {p('M10 100 C12 88 28 88 44 91 C54 92 60 88 64 78 C67 70 72 64 78 62 L79 55 L84 61 C88 65 92 74 96 82 C97 87 93 90 89 88 C85 87 82 83 79 82 C77 90 78 104 72 114 C62 122 30 122 18 116 C12 112 9 106 10 100Z', coat)}
      {p('M56 92 C60 78 64 66 78 60 L81 64 L75 66 L76 70 L70 71 L71 76 L66 77 L67 83 L62 84 L62 92Z', mane)}
      {c(85.4, 71, 1.6, k.ink)}
      {c(93, 84, 0.9, k.ink)}
      {line('M80 62 L87 78 L80 82 M87 78 L95 78 M87 78 Q70 98 56 90', 1.8, trim)}
      {p('M26 90 L54 91 L54 110 L48 106 L42 111 L36 106 L30 111 L26 107Z', trim)}
      {/* The rider, wrapped in his cloak */}
      {p('M42 90 L54 92 C56 104 54 114 52 124 L43 124 C44 112 42 102 38 94Z', under)}
      {p('M42 122 L53 122 L54 131 L64 134 L63 138 L43 137Z', k.ink)}
      {p('M34 58 L52 58 L55 92 L32 92Z', main)}
      {line('M47 60 L48 90', 0.9)}
      {p('M42 56 C24 58 18 80 16 108 C24 104 30 110 38 106 C40 90 44 74 50 62Z', cloak)}
      {line('M30 72 Q24 88 23 102 M38 74 Q33 90 32 104', 0.9)}
      {held(suit, 80, 46, k, pips)}
      {p('M48 58 C58 58 64 62 70 58 L74 48 L85 50 C84 66 74 76 62 74 C56 73 52 72 50 70Z', main)}
      {p('M73 51 L74.6 44 L86 46.4 L85 53Z', k.white)}
      {hand(80, 43, k)}
      {p('M34 59 C38 53 50 53 54 59 C50 64 38 64 34 59Z', trim)}
      {head(faceOf(suit, 9), look, 44, 42, 0.94, k)}
    </>
  );
}

function re(suit: Suit, k: SkinColors, pips: Pips, land: Emblem) {
  const look = KINGS[suit];
  const [main, under, trim, cloak] = [k[look.main], k[look.under], k[look.trim], k[look.cloak]];
  return (
    <>
      {/* The mantle, open wide on one side */}
      {p('M38 58 C22 66 16 104 12 150 L82 152 C86 112 80 70 62 58Z', cloak)}
      {line('M70 84 Q78 116 75 146 M26 92 Q22 120 21 146', 0.9)}
      {p('M43 134 L49 134 L49 154 L36 154 C37 149 42 149 43 146Z', k.ink)}
      {p('M55 134 L61 134 L61 146 C62 149 68 149 69 154 L55 154Z', k.ink)}
      {/* The tunic to the shins, with a border of squares */}
      {p('M39 58 L62 58 L68 140 C58 144 44 144 34 140Z', main)}
      {p('M35.4 126 L66.6 126 L67.8 140 C58 144 44 144 34.2 140Z', trim)}
      {each([40, 47, 54, 61], (x) => p(`M${x} 129.6 L${x + 3} 133.6 L${x} 137.6 L${x - 3} 133.6Z`, k.yellow))}
      {p('M46 58 L55 58 L56 126 L45 126Z', under)}
      {p('M37 88 L65 88 L65.6 95 L36.4 95Z', trim)}
      {c(50.6, 91.6, 3.4, k.yellow)}
      {/* The hand on the shield */}
      {p('M42 60 C30 62 24 76 22 84 L18 92 L28 99 C36 94 42 86 45 76Z', cloak)}
      {p('M4 98 L42 98 L42 126 C42 140 32 147 23 152 C14 147 4 140 4 126Z', k.paper)}
      {p('M4 98 L42 98 L42 104 L4 104Z', trim)}
      {suit === 'denari' ? at(23.4, 123, 0.92, cockerel(k.red, k.brown, k.red, k.ink)) : at(23, suit === 'coppe' ? 124 : 125, suit === 'coppe' ? 0.9 : 0.62, land(k))}
      {hand(23, 95.6, k)}
      {/* The other arm, with the mark */}
      {held(suit, 83, 58, k, pips)}
      {p('M58 60 C66 62 70 66 73 70 L76 60 L89 62 C89 80 80 88 70 84 C63 81 60 76 57 72Z', cloak)}
      {p('M75 63 L77 55 L90 57.4 L89 65Z', trim)}
      {hand(83, 54.6, k)}
      {p('M34 62 C40 54 62 54 68 62 C62 72 40 72 34 62Z', k.yellow)}
      {each([41, 51, 61], (x) => c(x, x === 51 ? 65.6 : 63.6, 2, k.red))}
      {head(faceOf(suit, 10), look, 51, 43, 1, k)}
    </>
  );
}

/** The land is on the shield of the re; two suits of each rank face the other way. */
export function drawRomagnola(suit: Suit, rank: Rank, k: SkinColors, pips: Pips, land: Emblem): React.ReactNode {
  const drawing = rank === 8 ? fante(suit, k, pips) : rank === 9 ? cavallo(suit, k, pips) : re(suit, k, pips, land);
  const turned = rank === 9 ? suit === 'denari' || suit === 'bastoni' : suit === 'coppe' || suit === 'spade';
  return turned ? mirrored(drawing) : drawing;
}
