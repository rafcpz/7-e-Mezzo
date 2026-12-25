// What travels between a player's phone and the one that deals: a move, and the player's covered card.
import { isCard, type Card } from '../carte/deck';
import { isCents } from '../tavolo/bet';

export type MoveKind = 'deal' | 'bet' | 'card' | 'stand' | 'burn';

export interface CardMove {
  playerId: string;
  step: number; // the one on the phone's screen: a move made on an older table is not applied
  kind: MoveKind;
  amountCents?: number; // with 'bet', and only with it
}

/** A move as the dealing phone receives it: `uid` is the sender's, `at` the service's time. */
export interface ReceivedMove extends CardMove {
  uid: string;
  at: number;
}

export interface PrivateCard {
  handId: string;
  playerId: string;
  card: Card;
}

const KINDS: Record<MoveKind, true> = { deal: true, bet: true, card: true, stand: true, burn: true };
const isKind = (x: unknown): x is MoveKind => typeof x === 'string' && Object.prototype.hasOwnProperty.call(KINDS, x);

export function parseMove(uid: string, raw: unknown): ReceivedMove | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { playerId, step, kind, amountCents, at } = raw as Record<string, unknown>;
  if (typeof playerId !== 'string' || playerId === '' || !isKind(kind)) return null;
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 0) return null;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;
  if (kind !== 'bet') return amountCents === undefined ? { uid, playerId, step, kind, at } : null;
  return isCents(amountCents) ? { uid, playerId, step, kind, amountCents, at } : null;
}

export function parsePrivateCard(raw: unknown): PrivateCard | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { handId, playerId, card } = raw as Record<string, unknown>;
  if (typeof handId !== 'string' || typeof playerId !== 'string' || !isCard(card)) return null;
  return { handId, playerId, card };
}
