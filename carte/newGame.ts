// The deck a new game starts from.
import { cryptoInt, isCard } from './deck';
import { newCards, type CardsState } from './hand';

/** On the dev server only: a JSON list of cards to find on top of the deck of the next game. */
export const STACKED_KEY = '7-e-mezzo:mazzo';

export function newGameCards(): CardsState {
  const cards = newCards(cryptoInt);
  if (!import.meta.env.DEV) return cards;
  try {
    const listed: unknown = JSON.parse(localStorage.getItem(STACKED_KEY) ?? '[]');
    if (!Array.isArray(listed)) return cards;
    const top = [...new Set(listed.filter(isCard))];
    return { ...cards, deck: [...top, ...cards.deck.filter((c) => !top.includes(c))] };
  } catch {
    return cards;
  }
}
