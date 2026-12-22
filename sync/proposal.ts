// The bet a viewer's phone proposes to the dealer's phone. Pure: the shape of a proposal and the
// checks the dealer's phone runs on it. Accepting one only fills the bet field: the hand is still
// played by the dealer, through gameStore.
import { GameState } from '../types';
import { formatAmountInput, validateAmount } from '../balances';
import { isAtLeastMinimum } from '../tavolo/bet';

export type ProposalResult = 'accepted' | 'rejected';

export interface ProposalDraft {
  playerId: string;
  amountCents: number;
  seq: number; // see nextSeq
}

export interface Proposal extends ProposalDraft {
  uid: string; // the device that wrote it
  at: number; // when it was written (ms since epoch)
  result?: ProposalResult; // written by the dealer's phone only
}

// A proposal's seq also says which snapshot the viewer was looking at: each one owns SEQ_SPAN values.
export const SEQ_SPAN = 1000;
// The limits of firebase/database.rules.json
export const MAX_AMOUNT_CENTS = 10_000_000;
export const MAX_PLAYER_ID = 64;

/** The snapshot seen × SEQ_SPAN, and always above the same phone's previous seq. */
export const nextSeq = (snapshotSeq: number, previousSeq: number): number =>
  Math.max(snapshotSeq * SEQ_SPAN, previousSeq + 1);

export const snapshotSeqOf = (seq: number): number => Math.floor(seq / SEQ_SPAN);

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isCents = (x: unknown): x is number => isNum(x) && Number.isInteger(x) && x > 0;

/** A proposal as read from the channel, or null when it doesn't match the schema. */
export function parseProposal(uid: string, raw: unknown): Proposal | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { playerId, amountCents, seq, at, result } = raw as Record<string, unknown>;
  if (typeof playerId !== 'string' || playerId === '' || playerId.length > MAX_PLAYER_ID) return null;
  if (!isCents(amountCents) || amountCents > MAX_AMOUNT_CENTS) return null;
  if (!isNum(seq) || !isNum(at)) return null;
  if (result !== undefined && result !== 'accepted' && result !== 'rejected') return null;
  const proposal: Proposal = { uid, playerId, amountCents, seq, at };
  if (result !== undefined) proposal.result = result;
  return proposal;
}

/**
 * A fingerprint of the current turn: any move, undo or change of challenger changes it. It is not
 * unique over time (undoing a move brings the earlier key back), so compare consecutive states.
 */
export const turnKey = (state: GameState, challengerId: string): string =>
  JSON.stringify([
    state.roundActive,
    state.currentDealerId,
    challengerId,
    state.logs[0]?.id ?? null,
    state.logs.length,
    state.pot,
  ]);

/** Whether this bet may go in the dealer's field: the selected challenger's own, within the table's limits. */
export function isValidBet(playerId: string, amountCents: number, state: GameState, challengerId: string): boolean {
  if (!state.roundActive || playerId !== challengerId || playerId === state.currentDealerId) return false;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.away || state.playersPlayedThisRound.includes(playerId)) return false;
  if (!isCents(amountCents) || validateAmount(formatAmountInput(amountCents / 100)) !== null) return false;
  return isAtLeastMinimum(amountCents / 100, state.ante, state.pot) && amountCents <= Math.round(state.pot * 100);
}
