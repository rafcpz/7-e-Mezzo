// What an accepted proposal does to the dealer's bet field. Pure: the screen keeps the field and
// what was last written in it, this only says what to do.
import { parseAmount } from '../balances';

/**
 * 'keep': the field already holds the amount. 'offer': leave the field alone, the notice offers it.
 * 'fill': write it (the amount changes by itself, so the screen locks the outcome buttons a moment).
 */
export type FillAction = 'keep' | 'offer' | 'fill';

/** What a proposal wrote in the bet field. */
export interface Fill {
  turn: string; // turnKey of the turn it was written in
  amountCents: number;
  at: number; // ms
}

/** A proposal's amount stays at least this long before another one may replace it by itself. */
export const FILL_AGAIN_MS = 3000;

export const holdsAmount = (field: string, cents: number): boolean => Math.round(parseAmount(field) * 100) === cents;

export function proposalFill(
  field: string,
  bet: { amountCents: number; turn: string },
  last: Fill | null,
  now: number,
  editing = false, // the dealer is changing the bet: the keys are theirs until they are done
): FillAction {
  if (holdsAmount(field, bet.amountCents)) return 'keep';
  if (editing) return 'offer';
  const written = last?.turn === bet.turn ? last : null;
  // Anything a proposal did not write is the dealer's own amount
  if (field.trim() !== '' && !(written && holdsAmount(field, written.amountCents))) return 'offer';
  // A phone that keeps sending must not keep the outcome buttons locked
  if (written && now - written.at < FILL_AGAIN_MS) return 'offer';
  return 'fill';
}
