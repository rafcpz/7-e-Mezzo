// Thin React hook over HostSync: the dealer's phone shares the game read-only. It sits outside the
// game rules and never blocks a move. The HostSync is created in effects (never in a render), so a
// StrictMode double mount just stops it and resumes the same stored room.
import { useCallback, useEffect, useState } from 'react';
import { GameState } from '../types';
import type { HostStatus, HostSync } from './hostSync';
import { clearHostedRoom, loadHostedRoom, newRoomId, saveHostedRoom } from './room';
import { loadChannel } from './loadChannel';
import { syncAvailable } from './syncConfig';

export interface Sharing {
  available: boolean;
  roomId: string | null;
  status: 'off' | HostStatus;
  start(): Promise<void>;
  stop(): Promise<void>;
}

export function useSharing(state: GameState, challengerId: string): Sharing {
  const [available] = useState(() => syncAvailable());
  // A room stored on this device is resumed without a new warning: consent was given for this game
  const [roomId, setRoomId] = useState<string | null>(() => (syncAvailable() ? loadHostedRoom() : null));
  const [status, setStatus] = useState<'off' | HostStatus>(() => (roomId ? 'starting' : 'off'));
  const [host, setHost] = useState<HostSync | null>(null);
  // Bumped on a state change after a failed load, so the load is tried again (never in a loop)
  const [attempt, setAttempt] = useState(0);

  // Creates the HostSync when a room is set; stops it on unmount (the room stays, to resume it)
  useEffect(() => {
    if (roomId === null) return;
    let cancelled = false;
    let created: HostSync | null = null;
    // The sync code loads together with the channel, so it stays out of the main chunk
    Promise.all([loadChannel(), import('./hostSync')]).then(
      ([channel, { HostSync }]) => {
        if (cancelled) return; // unmounted while the channel loaded: nothing may stay live
        if (!channel) { setStatus('error'); return; }
        try {
          created = new HostSync({ channel, roomId, onStatus: s => { if (!cancelled) setStatus(s); } });
        } catch {
          setStatus('error');
          return;
        }
        setHost(created);
      },
      () => { if (!cancelled) setStatus('error'); },
    );
    return () => {
      cancelled = true;
      created?.stop();
    };
  }, [roomId, attempt]);

  // Publishes the current state; also runs once the HostSync exists, so a resume publishes promptly
  useEffect(() => {
    host?.update(state, challengerId);
    // A failed load is tried again on the next change of the game
    if (host === null && roomId !== null && status === 'error') {
      setStatus('starting');
      setAttempt(a => a + 1);
    }
  }, [host, state, challengerId]);

  const start = useCallback(async () => {
    if (!syncAvailable() || roomId !== null) return;
    const id = newRoomId();
    saveHostedRoom(id);
    setStatus('starting');
    setRoomId(id);
  }, [roomId]);

  const stop = useCallback(async () => {
    const id = roomId;
    const current = host;
    setHost(null);
    setRoomId(null);
    setStatus('off');
    clearHostedRoom();
    if (id === null) return;
    if (current) {
      await current.close();
    } else {
      try {
        const channel = await loadChannel();
        await channel?.closeRoom(id);
      } catch {
        // the room may stay on the server until it expires
      }
    }
  }, [roomId, host]);

  return { available, roomId, status, start, stop };
}
