// Whose turn it is with the app's cards. Pure.
import { nextChallengerId, seatedPlayers } from '../gameState';
import type { GameState } from '../types';
import { isHandOpen, type CardsState } from './hand';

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
