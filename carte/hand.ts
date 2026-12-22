// A hand against the bank as a state machine: (state, move) → state. Pure. A move that is not allowed
// gives back the very same object. Money is never touched here: gameStore reads the outcome.
import { FULL_DECK, isCard, shuffle, type Card, type RandomInt } from './deck';
import { points, SEVEN_AND_A_HALF } from './score';

export type HandPhase = 'bet' | 'challenger' | 'dealer' | 'done';

export interface Hand {
  id: string;
  dealerId: string;
  challengerId: string;
  phase: HandPhase;
  betCents: number | null;
  challenger: Card[]; // [0] is the covered card, for both
  dealer: Card[];
  outcome: 'player' | 'dealer' | null; // the winner, with the names playHand uses
}

export interface CardsState {
  deck: Card[]; // the next card is the first
  discards: Card[];
  step: number; // grows by 1 with every change, so that a late or doubled move is told apart
  reshuffle: boolean; // the bank has passed: a whole new shuffle at the next deal
  voided: boolean; // the last hand was cancelled; until the next deal
  hand: Hand | null; // a 'done' hand stays on show until the next deal
}

export type HandAction = { kind: 'bet'; cents: number } | { kind: 'card' } | { kind: 'stand' };

// With this many cards left, or fewer, a hand starts from a whole new shuffle
const TOO_FEW = 2;

export const newCards = (random: RandomInt): CardsState => ({
  deck: shuffle(FULL_DECK, random),
  discards: [],
  step: 0,
  reshuffle: false,
  voided: false,
  hand: null,
});

export const isHandOpen = (c: CardsState): boolean => c.hand !== null && c.hand.phase !== 'done';

const withHandDiscarded = (c: CardsState): Card[] =>
  c.hand ? [...c.discards, ...c.hand.challenger, ...c.hand.dealer] : c.discards;

export function deal(
  c: CardsState,
  who: { handId: string; dealerId: string; challengerId: string },
  random: RandomInt,
): CardsState {
  if (isHandOpen(c) || who.dealerId === who.challengerId) return c;
  const fresh = c.reshuffle || c.deck.length <= TOO_FEW;
  const [first, second, ...deck] = fresh ? shuffle(FULL_DECK, random) : c.deck;
  return {
    deck,
    discards: fresh ? [] : withHandDiscarded(c),
    step: c.step + 1,
    reshuffle: false,
    voided: false,
    hand: {
      id: who.handId,
      dealerId: who.dealerId,
      challengerId: who.challengerId,
      phase: 'bet',
      betCents: null,
      challenger: [first],
      dealer: [second],
      outcome: null,
    },
  };
}

/** The top card and what is left; only the discards are shuffled back, never the cards on the table. */
function draw(c: CardsState, random: RandomInt): { card: Card; deck: Card[]; discards: Card[] } | null {
  const refill = c.deck.length === 0;
  const [card, ...deck] = refill ? shuffle(c.discards, random) : c.deck;
  return card === undefined ? null : { card, deck, discards: refill ? [] : c.discards };
}

export function act(c: CardsState, playerId: string, action: HandAction, random: RandomInt): CardsState {
  const { hand } = c;
  if (!hand || hand.phase === 'done') return c;
  const challenging = hand.phase !== 'dealer';
  if (playerId !== (challenging ? hand.challengerId : hand.dealerId)) return c;
  const next = (changes: Partial<Hand>, rest: Partial<CardsState> = {}): CardsState => ({
    ...c,
    ...rest,
    step: c.step + 1,
    hand: { ...hand, ...changes },
  });

  if (hand.phase === 'bet') {
    if (action.kind !== 'bet' || !Number.isInteger(action.cents) || action.cents <= 0) return c;
    return next({ phase: 'challenger', betCents: action.cents });
  }
  if (action.kind === 'card') {
    const drawn = draw(c, random);
    if (!drawn) return c;
    const { card, ...rest } = drawn;
    const side = challenging ? 'challenger' : 'dealer';
    const cards = [...hand[side], card];
    const total = points(cards);
    // Over 7 and a half the other side wins; at 7 and a half one stops without being asked
    if (total > SEVEN_AND_A_HALF) return next({ [side]: cards, phase: 'done', outcome: challenging ? 'dealer' : 'player' }, rest);
    if (total < SEVEN_AND_A_HALF) return next({ [side]: cards }, rest);
    return next({ [side]: cards, ...(challenging ? { phase: 'dealer' } : { phase: 'done', outcome: 'dealer' }) }, rest);
  }
  if (action.kind !== 'stand') return c;
  if (challenging) return next({ phase: 'dealer' });
  // On equal points the bank wins
  return next({ phase: 'done', outcome: points(hand.challenger) > points(hand.dealer) ? 'player' : 'dealer' });
}

/** The open hand is called off: nobody wins, its cards are not dealt again until a shuffle. */
export const voidHand = (c: CardsState): CardsState =>
  isHandOpen(c) ? { ...c, discards: withHandDiscarded(c), hand: null, voided: true, step: c.step + 1 } : c;

/** A finished hand leaves the table. */
export const clearShown = (c: CardsState): CardsState =>
  c.hand?.phase === 'done' ? { ...c, discards: withHandDiscarded(c), hand: null, step: c.step + 1 } : c;

export const bankPassed = (c: CardsState): CardsState => ({ ...c, reshuffle: true, step: c.step + 1 });

const isCards = (x: unknown): x is Card[] => Array.isArray(x) && x.every(isCard);

function parseHand(x: unknown): Hand | null {
  if (typeof x !== 'object' || x === null) return null;
  const { id, dealerId, challengerId, phase, betCents, challenger, dealer, outcome } = x as Record<string, unknown>;
  if (typeof id !== 'string' || typeof dealerId !== 'string' || typeof challengerId !== 'string') return null;
  if (dealerId === challengerId || !isCards(challenger) || !isCards(dealer) || !challenger.length || !dealer.length) return null;
  if (phase !== 'bet' && phase !== 'challenger' && phase !== 'dealer' && phase !== 'done') return null;
  if (phase === 'bet' ? betCents !== null : !(typeof betCents === 'number' && Number.isInteger(betCents) && betCents > 0)) return null;
  if (phase === 'done' ? outcome !== 'player' && outcome !== 'dealer' : outcome !== null) return null;
  return { id, dealerId, challengerId, phase, betCents: betCents as number | null, challenger, dealer, outcome: outcome as Hand['outcome'] };
}

/** Saved cards, or null when they are not a whole deck in a state this machine can be in. */
export function parseCards(x: unknown): CardsState | null {
  if (typeof x !== 'object' || x === null) return null;
  const { deck, discards, step, reshuffle, voided, hand: rawHand } = x as Record<string, unknown>;
  if (!isCards(deck) || !isCards(discards)) return null;
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 0) return null;
  if (typeof reshuffle !== 'boolean' || typeof voided !== 'boolean') return null;
  const hand = rawHand === null ? null : parseHand(rawHand);
  if (rawHand !== null && hand === null) return null;
  const all = [...deck, ...discards, ...(hand ? [...hand.challenger, ...hand.dealer] : [])];
  if (all.length !== FULL_DECK.length || new Set(all).size !== all.length) return null;
  return { deck, discards, step, reshuffle, voided, hand };
}
