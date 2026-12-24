// How the app's players choose. Pure. `decide` is given only what a person in that seat would see: the
// public table, the same that goes to every phone, and their own covered card. Never the hand or the deck.
import { giroLimitReached, isAllInAllowed } from '../gameState';
import { buildTable, type TableView } from '../sync/tableView';
import { maximumBet, minimumBet } from '../tavolo/bet';
import type { GameState } from '../types';
import type { BotStyle } from './bots';
import { FULL_DECK, MATTA, type Card, type RandomInt } from './deck';
import type { CardsState, HandAction } from './hand';
import { halfPoints, points, SEVEN_AND_A_HALF, withMatta } from './score';
import { whoDecides } from './turn';

export interface BotView {
  table: TableView;
  card: Card; // the own covered one
  potCents: number;
  minCents: number;
  maxCents: number;
  allInAllowed: boolean;
}

/** What `botId` sees when it is up to them; null when it is not. */
export function botView(state: GameState, cards: CardsState, botId: string): BotView | null {
  if (!cards.hand || whoDecides(cards.hand) !== botId) return null;
  return {
    table: buildTable(cards, state.currentDealerId, cards.hand.challengerId, []),
    card: cards.hand[cards.hand.phase === 'dealer' ? 'dealer' : 'challenger'][0],
    potCents: Math.round(state.pot * 100),
    minCents: Math.round(minimumBet(state.ante, state.pot) * 100),
    maxCents: Math.round(maximumBet(state.ante, state.pot, isAllInAllowed(state)) * 100),
    allInAllowed: isAllInAllowed(state),
  };
}

interface Habits {
  stopsFrom: number; // half points
  boldness: number; // how much better another card must be for the bank to ask for it
  giri: number; // held as the bank when the game sets no limit
}
const HABITS: Record<BotStyle, Habits> = {
  prudente: { stopsFrom: 9, boldness: 0.03, giri: 2 },
  equilibrato: { stopsFrom: 10, boldness: 0, giri: 3 },
  spericolato: { stopsFrom: 12, boldness: -0.03, giri: 4 },
};

export const closesBank = (state: GameState, style: BotStyle): boolean =>
  state.rules.giriPerDealer === null ? state.gameRound > HABITS[style].giri : giroLimitReached(state);

export function decide(view: BotView, style: BotStyle, random: RandomInt): HandAction {
  const { table, card } = view;
  if (table.phase === 'bet') return { kind: 'bet', cents: betCents(view, style, random) };
  if (table.phase === 'dealer') return { kind: bankAsks(view, style) ? 'card' : 'stand' };
  // Now and then half a point sooner or later, so that one hand does not give the character away
  const slip = random(100) < 14 ? (random(2) === 0 ? -1 : 1) : 0;
  const total = points([card, ...(table.challenger.slice(1) as Card[])]);
  return { kind: total >= HABITS[style].stopsFrom + slip ? 'stand' : 'card' };
}

// Only a 6, a 7 or the matta win more often than not as a first card
const GOOD = 12;
const BEST = 14;

function betCents({ card, potCents, minCents, maxCents, allInAllowed }: BotView, style: BotStyle, random: RandomInt): number {
  const chance = (percent: number) => random(100) < percent;
  const value = points([card]);
  // A part of the pot, in coins of 5 cents; the whole of it only through «Banco!»
  const most = Math.min(maxCents, potCents - 1);
  const part = (from: number, to: number) => {
    const wanted = Math.round((potCents * (from + random(to - from + 1))) / 500) * 5;
    return Math.max(minCents, wanted <= most ? wanted : minCents);
  };
  const double = () => (minCents * 2 <= most && minCents % 5 === 0 ? minCents * 2 : minCents);
  if (style === 'prudente') return chance(value >= GOOD ? 35 : 5) ? double() : minCents;
  if (style === 'equilibrato') return chance(value >= GOOD ? 88 : 10) ? part(20, 30) : minCents;
  if (value >= BEST && allInAllowed && chance(45)) return potCents;
  if (value >= GOOD) return part(35, 50);
  return chance(20) ? part(25, 50) : chance(30) ? double() : minCents;
}

/** Whether the bank is more likely to win with another card, going by what is on the table alone. */
function bankAsks({ table, card }: BotView, style: BotStyle): boolean {
  const mine = [card, ...(table.dealer.slice(1) as Card[])];
  const shown = table.challenger.filter((c): c is Card => c !== null);
  const unseen = FULL_DECK.filter((c) => !mine.includes(c) && !shown.includes(c));

  // What the challenger may have. One who stopped with less than 4 is unlikely; 7 and a half would be on show
  const theirs = new Map<number, number>();
  if (table.challengerPoints !== null) theirs.set(table.challengerPoints, 1);
  else {
    for (const c of unseen) {
      const total = points([c, ...shown]);
      if (total < SEVEN_AND_A_HALF) theirs.set(total, (theirs.get(total) ?? 0) + (total >= 8 ? 1 : 0.1));
    }
  }
  const all = [...theirs.values()].reduce((a, b) => a + b, 0);
  const winsAt = (total: number) => [...theirs].reduce((sum, [t, w]) => sum + (t <= total ? w : 0), 0) / all;

  // The best chance of winning from these cards on, over the cards nobody has seen (put back each time:
  // near enough, and only the sum and the matta matter)
  const known = new Map<string, number>();
  const best = (plain: number, matta: boolean): number => {
    const total = matta ? withMatta(plain) : plain;
    if (total > SEVEN_AND_A_HALF) return 0;
    if (total === SEVEN_AND_A_HALF) return 1;
    const key = `${plain}${matta}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const value = Math.max(winsAt(total), another(plain, matta));
    known.set(key, value);
    return value;
  };
  const another = (plain: number, matta: boolean): number => {
    const pool = matta ? unseen.filter((c) => c !== MATTA) : unseen; // there is only one
    return pool.reduce((sum, c) => sum + (c === MATTA ? best(plain, true) : best(plain + halfPoints(c), matta)), 0) / pool.length;
  };

  const stopping = winsAt(points(mine));
  if (stopping <= 0) return true; // stopping loses for sure
  if (stopping >= 1) return false;
  const plain = mine.filter((c) => c !== MATTA).reduce((sum, c) => sum + halfPoints(c), 0);
  return another(plain, mine.includes(MATTA)) > stopping + HABITS[style].boldness;
}
