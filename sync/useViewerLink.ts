// The watch page's side of the channel beyond watching: this phone counts as connected, claims its
// player, sends its bet proposal and reads back its own, with the dealer's answer. Thin glue; nothing
// here waits for the network or reaches the screen as an error.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SyncChannel } from './channel';
import { loadChannel } from './loadChannel';
import type { Proposal, ProposalDraft } from './proposal';

const RETRY_LOAD_MS = 3000;

/** Runs `start` once the channel is loaded (a failed load is tried again); returns the clean-up. */
function withChannel(start: (channel: SyncChannel) => Array<() => void>): () => void {
  let disposed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let stops: Array<() => void> = [];
  const load = () => {
    loadChannel().then(
      channel => {
        if (!disposed && channel) stops = start(channel);
      },
      () => {
        if (!disposed) retry = setTimeout(load, RETRY_LOAD_MS);
      },
    );
  };
  load();
  return () => {
    disposed = true;
    clearTimeout(retry);
    for (const stop of stops) stop();
  };
}

/**
 * `roomExists`: the page has a room to take part in (it stays true while merely offline). `playerId`:
 * who this phone says it is, claimed in the background; `onTurnedAway` is called if another phone
 * turns out to have that player.
 */
export function useViewerLink(
  roomId: string,
  roomExists: boolean,
  playerId: string | null,
  onTurnedAway: (playerId: string) => void,
): {
  own: Proposal | null;
  /** The players other phones hold. */
  taken: string[];
  /** `false` when the write is refused. Offline it may stay pending until the line is back. */
  send(draft: ProposalDraft): Promise<boolean>;
} {
  const [own, setOwn] = useState<Proposal | null>(null);
  const [taken, setTaken] = useState<string[]>([]);

  useEffect(() => {
    if (!roomExists) return;
    let current = true;
    const stop = withChannel(channel => [
      channel.announceViewer(roomId),
      channel.watchOwnProposal(roomId, proposal => { if (current) setOwn(proposal); }),
      channel.watchClaims(roomId, players => { if (current) setTaken(players); }),
    ]);
    return () => {
      current = false;
      stop();
      setOwn(null);
      setTaken([]);
    };
  }, [roomId, roomExists]);

  const turnedAway = useRef(onTurnedAway);
  turnedAway.current = onTurnedAway;
  // Held until another player is picked, also while "Chi sei?" is up again
  useEffect(() => {
    if (!roomExists || playerId === null) return;
    let current = true;
    const stop = withChannel(channel => [
      channel.claimPlayer(roomId, playerId, state => {
        if (current && state === 'taken') turnedAway.current(playerId);
      }),
    ]);
    return () => {
      current = false;
      stop();
    };
  }, [roomId, roomExists, playerId]);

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

  return { own, taken, send };
}
