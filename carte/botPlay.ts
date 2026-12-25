// How the app's players choose. Pure. `decide` is given only what a person in that seat would see: the
// public table, the same that goes to every phone, and their own covered card. Never the hand or the deck.
import { giroLimitReached, isAllInAllowed } from '../gameState';
import { buildTable, type TableView } from '../sync/tableView';
import { maximumBet, minimumBet } from '../tavolo/bet';
import type { GameState } from '../types';
import type { BotStyle } from './bots';
import { FULL_DECK, rankOf, REDDA, type Card, type RandomInt } from './deck';
import { canBurn, type CardsState, type HandAction } from './hand';
import { halfPoints, points, SEVEN_AND_A_HALF, withRedda } from './score';
import { whoDecides } from './turn';

export interface BotView {
  table: TableView;
  card: Card; // the own covered one
  potCents: number;
  minCents: number;
  maxCents: number;
  allInAllowed: boolean;
  burnFours: boolean; // the table's rule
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
    burnFours: state.rules.burnFours === true,
  };
}

interface Habits {
  stopsFrom: number; // half points
  boldness: number; // how much better another card must be for the bank to ask for it
  burns: number; // times in a hundred they change a 4 alone for another card at once
  giri: number; // held as the bank when the game sets no limit
}
// With a 4 alone it is better to ask for a card and burn it only if one goes over (about 45 hands won in 100,
// against a bank that sees what is on the table) than to change it at once (about 38). They all know it: the bold one cannot always wait
const HABITS: Record<BotStyle, Habits> = {
  prudente: { stopsFrom: 9, boldness: 0.03, burns: 4, giri: 2 },
  equilibrato: { stopsFrom: 10, boldness: 0, burns: 8, giri: 3 },
  spericolato: { stopsFrom: 12, boldness: -0.03, burns: 25, giri: 4 },
};

export const closesBank = (state: GameState, style: BotStyle): boolean =>
  state.rules.giriPerDealer === null ? state.gameRound > HABITS[style].giri : giroLimitReached(state);

export function decide(view: BotView, style: BotStyle, random: RandomInt): HandAction {
  const { table, card } = view;
  if (table.phase === 'bet' && view.burnFours && canBurn([card]) && random(100) < HABITS[style].burns) return { kind: 'burn' };
  if (table.phase === 'bet') return { kind: 'bet', cents: betCents(view, style, random) };
  if (table.phase === 'dealer') return { kind: bankMove(view, style, random) };
  // Now and then half a point sooner or later, so that one hand does not give the character away
  const slip = random(100) < 14 ? (random(2) === 0 ? -1 : 1) : 0;
  const mine = [card, ...(table.challenger.slice(1) as Card[])];
  // A 4 to burn is a way back: 5 with one is worth another card (37 won in 100, and 20 stopping), 6 is not (33 and 41)
  const from = HABITS[style].stopsFrom + (view.burnFours && canBurn(mine) ? 2 : 0);
  return { kind: points(mine) >= Math.min(from + slip, 14) ? 'stand' : 'card' };
}

const FOUR = 8; // half points

// Only a 6, a 7 or the redda win more often than not as a first card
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

/** What the bank is likelier to win with, going by what is on the table alone: it stops, or takes another
    card, or changes a 4 alone for it. */
function bankMove({ table, card, burnFours }: BotView, style: BotStyle, random: RandomInt): 'stand' | 'card' | 'burn' {
  const mine = [card, ...(table.dealer.slice(1) as Card[])];
  const shown = table.challenger.filter((c): c is Card => c !== null);
  const seen = [...mine, ...shown, ...table.burned.challenger, ...table.burned.dealer];
  const unseen = FULL_DECK.filter((c) => !seen.includes(c));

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
  // near enough, and only the sum and the redda matter)
  const known = new Map<string, number>();
  // `four`: one that can be burned, not counted in `plain`. It goes by itself when it is too much
  const best = (plain: number, redda: boolean, four: boolean): number => {
    const others = plain + (four ? FOUR : 0);
    const total = redda ? withRedda(others) : others;
    if (total > SEVEN_AND_A_HALF) return four ? best(plain, redda, false) : 0;
    if (total === SEVEN_AND_A_HALF) return 1;
    const key = `${plain}${redda}${four}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const value = Math.max(winsAt(total), another(plain, redda, four));
    known.set(key, value);
    return value;
  };
  const another = (plain: number, redda: boolean, four: boolean): number => {
    // There is only one redda. A 4 burned as soon as it comes changes nothing: one draws again
    const useless = burnFours && (four || (redda ? withRedda(plain + FOUR) : plain + FOUR) > SEVEN_AND_A_HALF);
    const pool = unseen.filter((c) => !(redda && c === REDDA) && !(useless && rankOf(c) === 4));
    const after = (c: Card) =>
      c === REDDA ? best(plain, true, four) : burnFours && rankOf(c) === 4 ? best(plain, redda, true) : best(plain + halfPoints(c), redda, four);
    return pool.reduce((sum, c) => sum + after(c), 0) / pool.length;
  };

  const stopping = winsAt(points(mine));
  if (stopping >= 1) return 'stand';
  const four = burnFours && canBurn(mine);
  if (four && mine.length === 1 && random(100) < HABITS[style].burns) return 'burn';
  const plain = mine.filter((c) => c !== REDDA).reduce((sum, c) => sum + halfPoints(c), 0) - (four ? FOUR : 0);
  const going = another(plain, mine.includes(REDDA), four);
  // When stopping loses for sure there is nothing to weigh
  return stopping <= 0 || going > stopping + HABITS[style].boldness ? 'card' : 'stand';
}
