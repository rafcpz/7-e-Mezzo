// The watch page's side of the channel beyond watching: this phone counts as connected, sends its bet
// proposal and reads back its own, with the dealer's answer. Thin glue; nothing here waits for the
// network or reaches the screen as an error.
import { useCallback, useEffect, useState } from 'react';
import { loadChannel } from './loadChannel';
import type { Proposal, ProposalDraft } from './proposal';

const RETRY_LOAD_MS = 3000;

/** `roomExists`: the page has a room to take part in (it stays true while merely offline). */
export function useViewerLink(roomId: string, roomExists: boolean): {
  own: Proposal | null;
  /** `false` when the write is refused. Offline it may stay pending until the line is back. */
  send(draft: ProposalDraft): Promise<boolean>;
} {
  const [own, setOwn] = useState<Proposal | null>(null);

  useEffect(() => {
    if (!roomExists) return;
    let disposed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const stops: Array<() => void> = [];
    const start = () => {
      loadChannel().then(
        channel => {
          if (disposed || !channel) return;
          stops.push(channel.announceViewer(roomId));
          stops.push(channel.watchOwnProposal(roomId, proposal => { if (!disposed) setOwn(proposal); }));
        },
        () => {
          if (!disposed) retry = setTimeout(start, RETRY_LOAD_MS);
        },
      );
    };
    start();
    return () => {
      disposed = true;
      clearTimeout(retry);
      for (const stop of stops) stop();
      setOwn(null);
    };
  }, [roomId, roomExists]);

  const send = useCallback(async (draft: ProposalDraft) => {
    try {
      const channel = await loadChannel();
      if (!channel) return false;
      await channel.sendProposal(roomId, draft);
      return true;
    } catch {
      return false; // no room, or the database rules refuse
    }
  }, [roomId]);

  return { own, send };
}
