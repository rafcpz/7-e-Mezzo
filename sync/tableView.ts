// The hand as everybody may see it: it travels in the snapshot, which anyone with the link can read.
// A covered card is `null` here, and the deck is only a count.
import { isCard, type Card } from '../carte/deck';
import type { Burned, CardsState, HandPhase } from '../carte/hand';
import { points, SEVEN_AND_A_HALF } from '../carte/score';

export interface TableView {
  step: number;
  phase: 'deal' | HandPhase; // 'deal': no hand on the table
  handId: string | null;
  // Of the hand on the table; without one, who deals and who is next. After a sbancato the hand on show
  // is still the old dealer's, while the snapshot already names the new one.
  dealerId: string | null;
  challengerId: string | null;
  betCents: number | null;
  challenger: (Card | null)[]; // null = covered
  dealer: (Card | null)[];
  burned: Burned; // the 4s thrown away in this hand
  challengerPoints: number | null; // only when every card is face up
  dealerPoints: number | null;
  left: number;
  outcome: 'player' | 'dealer' | null;
  voided: boolean;
  missing: string[]; // seated players with no phone
}

export function buildTable(cards: CardsState, dealerId: string | null, challengerId: string, missing: string[]): TableView {
  const { step, hand, voided } = cards;
  const common = { step, left: cards.deck.length, voided, missing };
  if (!hand) {
    return {
      ...common, phase: 'deal', handId: null, dealerId, challengerId: challengerId || null, betCents: null,
      challenger: [], dealer: [], burned: { challenger: [], dealer: [] }, challengerPoints: null, dealerPoints: null, outcome: null,
    };
  }
  const { phase } = hand;
  const total = points(hand.challenger);
  const challengerOpen = hand.bare === true || phase === 'done' || (phase === 'dealer' && total === SEVEN_AND_A_HALF);
  const dealerOpen = phase === 'done' || phase === 'dealer';
  const side = (list: Card[], open: boolean) => list.map((card, i) => (i > 0 || open ? card : null));
  return {
    ...common,
    phase,
    handId: hand.id,
    dealerId: hand.dealerId,
    challengerId: hand.challengerId,
    betCents: hand.betCents,
    challenger: side(hand.challenger, challengerOpen),
    dealer: side(hand.dealer, dealerOpen),
    burned: hand.burned,
    challengerPoints: challengerOpen ? total : null,
    dealerPoints: dealerOpen ? points(hand.dealer) : null,
    outcome: hand.outcome,
  };
}

const PHASES: Record<TableView['phase'], true> = { deal: true, bet: true, challenger: true, dealer: true, done: true };
const isPhase = (x: unknown): x is TableView['phase'] => typeof x === 'string' && Object.prototype.hasOwnProperty.call(PHASES, x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isNumOrNull = (x: unknown): x is number | null => x === null || isNum(x);
const isIdOrNull = (x: unknown): x is string | null => x === null || typeof x === 'string';
const isSide = (x: unknown): x is (Card | null)[] => Array.isArray(x) && x.every((card) => card === null || isCard(card));

const isFaceUp = (x: unknown): x is Card[] => Array.isArray(x) && x.every(isCard);
/** An extra: missing from an older page, or malformed, there are none. */
function parseBurned(x: unknown): Burned {
  const { challenger, dealer } = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
  return { challenger: isFaceUp(challenger) ? challenger : [], dealer: isFaceUp(dealer) ? dealer : [] };
}

export function parseTable(raw: unknown): TableView | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const t = raw as Record<string, unknown>;
  const { step, phase, handId, dealerId, challengerId, betCents, challenger, dealer, challengerPoints, dealerPoints, left, outcome, voided, missing } = t;
  if (!isNum(step) || !isPhase(phase) || !isNum(left) || typeof voided !== 'boolean') return null;
  if (!isIdOrNull(handId) || !isIdOrNull(dealerId) || !isIdOrNull(challengerId)) return null;
  if (!isNumOrNull(betCents) || !isNumOrNull(challengerPoints) || !isNumOrNull(dealerPoints)) return null;
  if (!isSide(challenger) || !isSide(dealer)) return null;
  if (outcome !== null && outcome !== 'player' && outcome !== 'dealer') return null;
  if (!Array.isArray(missing) || !missing.every((id): id is string => typeof id === 'string')) return null;
  return { step, phase, handId, dealerId, challengerId, betCents, challenger, dealer, burned: parseBurned(t.burned), challengerPoints, dealerPoints, left, outcome, voided, missing };
}
