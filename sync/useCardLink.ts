// A player's phone with the app's cards: its covered card, the moves it sends and whether the central
// phone is there. Thin glue: the answer to a move is the table that comes back with another `step`.
import { useCallback, useEffect, useState } from 'react';
import type { MoveKind, PrivateCard } from './cardMove';
import { loadChannel, withChannel } from './loadChannel';

export const NO_ANSWER_MS = 8000;

interface Sent {
  step: number;
  silent: boolean; // refused, or no answer for a while: the same move may go again
}

/** `step`: the one of the table on screen, which the next move is made on. */
export function useCardLink(roomId: string, playerId: string, step: number): {
  /** The last covered card received. It may be an older hand's: check `handId` and `playerId`. */
  card: PrivateCard | null;
  /** Whether the central phone is there; `null` while that is not known. */
  host: boolean | null;
  pending: boolean;
  noAnswer: boolean;
  play(kind: MoveKind, amountCents?: number): void;
} {
  const [card, setCard] = useState<PrivateCard | null>(null);
  const [host, setHost] = useState<boolean | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);

  useEffect(() => {
    let current = true;
    const stop = withChannel(channel => [
      // It is taken away when the hand ends, which may be known before the final table: the last one stays
      channel.watchOwnHand(roomId, received => { if (current && received) setCard(received); }),
      channel.watchHost(roomId, present => { if (current) setHost(present); }),
    ]);
    return () => {
      current = false;
      stop();
    };
  }, [roomId]);

  const waiting = sent !== null && sent.step === step ? sent : null;
  useEffect(() => {
    if (!waiting || waiting.silent) return;
    const timer = setTimeout(() => setSent(s => (s === waiting ? { ...s, silent: true } : s)), NO_ANSWER_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const play = useCallback((kind: MoveKind, amountCents?: number) => {
    const attempt: Sent = { step, silent: false };
    setSent(attempt);
    const refused = () => setSent(s => (s === attempt ? { ...s, silent: true } : s));
    loadChannel().then(async channel => {
      if (!channel) return refused();
      await channel.sendMove(roomId, { playerId, step, kind, ...(amountCents === undefined ? {} : { amountCents }) });
    }).catch(refused);
  }, [roomId, playerId, step]);

  return { card, host, pending: !!waiting && !waiting.silent, noAnswer: !!waiting?.silent, play };
}
