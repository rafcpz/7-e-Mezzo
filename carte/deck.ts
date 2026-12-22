// The Neapolitan deck of 40 and its shuffle. Pure: the source of chance is passed in.

export type Suit = 'denari' | 'coppe' | 'spade' | 'bastoni';
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10; // 8 fante, 9 cavallo, 10 re
export type Card = `${Suit}-${Rank}`;

export const SUITS: readonly Suit[] = ['denari', 'coppe', 'spade', 'bastoni'];
export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const FULL_DECK: readonly Card[] = SUITS.flatMap((s) => RANKS.map((r): Card => `${s}-${r}`));
/** The wild card: the settebello. */
export const MATTA: Card = 'denari-7';

/** A whole number drawn evenly from [0, below). */
export type RandomInt = (below: number) => number;

export const cryptoInt: RandomInt = (below) => {
  // The last, incomplete stretch of the range is thrown away, or the first values would come out more often
  const limit = 2 ** 32 - (2 ** 32 % below);
  const box = new Uint32Array(1);
  do crypto.getRandomValues(box);
  while (box[0] >= limit);
  return box[0] % below;
};

/** Fisher–Yates, on a copy. */
export function shuffle(cards: readonly Card[], random: RandomInt): Card[] {
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const KNOWN: ReadonlySet<unknown> = new Set(FULL_DECK);
export const isCard = (x: unknown): x is Card => KNOWN.has(x);

export const suitOf = (card: Card): Suit => card.slice(0, card.indexOf('-')) as Suit;
export const rankOf = (card: Card): Rank => Number(card.slice(card.indexOf('-') + 1)) as Rank;

const RANK_NAMES = ['Asso', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei', 'Sette', 'Fante', 'Cavallo', 'Re'];
export const cardName = (card: Card): string =>
  `${RANK_NAMES[rankOf(card) - 1]} di ${suitOf(card)}${card === MATTA ? ', matta' : ''}`;
