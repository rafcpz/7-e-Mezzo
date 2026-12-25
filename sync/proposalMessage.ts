// What the phone that proposed a bet shows about it. Pure: it reads the snapshot and the proposal as
// the channel reports it; the dealer's side of the story is in proposalDesk.ts.
import { formatEuro } from '../balances';
import { isAside, type Proposal } from './proposal';
import type { ViewBetChange, ViewSnapshot } from './snapshot';

/** The last proposal this page sent. */
export interface SentProposal {
  seq: number;
  playerId: string;
  amountCents: number;
  turn: string; // viewerTurn when it was sent; emptied for good once that turn has passed
  sentAt: number; // this phone's clock
  accepted?: boolean; // the dealer has answered 'accepted'
}

export const SILENT_AFTER_MS = 8000;
export const REJECTED_SHOWN_MS = 10000;

export interface ProposalMessage {
  kind: 'waiting' | 'silent' | 'accepted' | 'changed' | 'rejected' | 'failed';
  text: string;
}

/**
 * The turn as a viewer sees it: a hand, an undo or another challenger changes it. It is not unique
 * over time (undoing a move brings the earlier one back), so compare one snapshot with the next.
 */
export const viewerTurn = (s: ViewSnapshot): string =>
  JSON.stringify([s.roundActive, s.dealerId, s.challengerId, s.recent.find((l) => !isAside(l))?.id ?? null, s.pot]);

/** Whether this player is the one up against the dealer right now. */
export function isMyTurn(s: ViewSnapshot, playerId: string): boolean {
  const me = s.players.find((p) => p.id === playerId);
  return !!me && s.roundActive && s.challengerId === me.id && !me.played && !me.away && !me.isDealer;
}

/**
 * What to remember of the last proposal sent, as its answer and the turn change. `null`: forget it. An
 * accepted bet whose turn has passed is done with: a dealer's page that was reloaded takes its
 * acceptance back, and that must not be shown as a refusal of a hand already played.
 */
export function rememberSent(sent: SentProposal, own: Proposal | null, turn: string): SentProposal | null {
  const accepted = sent.accepted || (own?.seq === sent.seq && own.result === 'accepted');
  if (!accepted) return sent;
  if (turn !== sent.turn) return null;
  return sent.accepted ? sent : { ...sent, accepted };
}

export function proposalMessage(a: {
  sent: SentProposal | null;
  own: Proposal | null; // the channel's copy; it may still be an earlier one
  resultAt: number | null; // when its result arrived, on this phone's clock
  failed: boolean; // the write was refused
  myTurn: boolean;
  turn: string;
  now: number;
  change?: ViewBetChange | null; // the dealer's change of a proposed bet, as the snapshot has it
}): ProposalMessage | null {
  const { sent, own, resultAt, failed, myTurn, turn, now, change } = a;
  if (!sent) return null;
  if (failed) return { kind: 'failed', text: 'Puntata non inviata: dilla a voce alla matta.' };
  const amount = formatEuro(sent.amountCents / 100);
  const result = own?.seq === sent.seq ? own.result : undefined;
  if (result === 'rejected') {
    if (resultAt !== null && now - resultAt >= REJECTED_SHOWN_MS) return null;
    const why = myTurn ? 'riprova' : 'non è il tuo turno';
    return { kind: 'rejected', text: `Puntata di ${amount} rifiutata: ${why}.` };
  }
  // Waiting or accepted only mean something while the turn they were sent in lasts
  if (turn !== sent.turn) return null;
  // Said even before the answer to the proposal arrives: the two come by different ways
  if (change && change.playerId === sent.playerId && change.proposedCents === sent.amountCents) {
    return { kind: 'changed', text: `La matta ha cambiato la tua puntata: ${formatEuro(change.amountCents / 100)}.` };
  }
  if (result === 'accepted') return { kind: 'accepted', text: `La matta ha ricevuto la tua puntata di ${amount}.` };
  return now - sent.sentAt >= SILENT_AFTER_MS
    ? { kind: 'silent', text: 'La matta non risponde: dilla a voce.' }
    : { kind: 'waiting', text: `Inviata ${amount}: aspetto la matta…` };
}
