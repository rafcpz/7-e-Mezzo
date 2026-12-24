// Whose turn it is with the app's cards. Pure.
import { nextChallengerId, seatedPlayers } from '../gameState';
import type { GameState } from '../types';
import { isHandOpen, type CardsState } from './hand';
import { SEVEN_AND_A_HALF } from './score';

/** A seat tapped on the table: it holds for the next hand only, so it carries the step it was tapped at. */
export interface PickedSeat {
  step: number;
  id: string;
}

/** Who plays the open hand, or who the next one is dealt to; '' when there is nobody. */
export function cardChallengerId(state: GameState, cards: CardsState, picked: PickedSeat | null): string {
  if (cards.hand && isHandOpen(cards)) return cards.hand.challengerId;
  if (!state.roundActive) return '';
  const seated = seatedPlayers(state.players);
  const played = state.playersPlayedThisRound;
  const canPlay = (id: string) => id !== state.currentDealerId && !played.includes(id) && seated.some((p) => p.id === id);
  if (picked && picked.step === cards.step && canPlay(picked.id)) return picked.id;
  return nextChallengerId(seated, state.currentDealerId, played, played[played.length - 1] ?? null);
}

/** The player the open hand is waiting for; also reads the public view of a hand. */
export function whoDecides(hand: { phase: string; dealerId: string | null; challengerId: string | null }): string | null {
  if (hand.phase === 'dealer') return hand.dealerId;
  return hand.phase === 'bet' || hand.phase === 'challenger' ? hand.challengerId : null;
}

/**
 * What rings on the phone of the dealer who has to deal, or null: the first hand of a bank, once the antes
 * are in, and the one after a challenger gone over, which ended without a tap of the dealer's. After any
 * other hand the phone is in their hand already.
 */
export function dealTurn(
  game: { roundActive: boolean; dealerId: string | null; giro: number; anyPlayed: boolean },
  hand: { id: string | null; phase: string; dealerId: string | null; challengerPoints: number | null } | null,
  meId: string | null,
): string | null {
  if (!game.roundActive || meId === null || game.dealerId !== meId) return null;
  if (hand && hand.phase !== 'deal' && hand.phase !== 'done') return null;
  if (game.giro === 1 && !game.anyPlayed) return 'deal:first';
  if (hand?.phase !== 'done' || hand.dealerId !== meId) return null;
  return (hand.challengerPoints ?? 0) > SEVEN_AND_A_HALF ? `deal:${hand.id}` : null;
}
