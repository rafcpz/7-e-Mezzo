// Thin React hook over HostSync: the dealer's phone shares the game read-only. It sits outside the
// game rules and never blocks a move. The HostSync is created in effects (never in a render), so a
// StrictMode double mount just stops it and resumes the same stored room.
import { useCallback, useEffect, useState } from 'react';
import { GameState } from '../types';
import { HostStatus, HostSync } from './hostSync';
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

  // Creates the HostSync when a room is set; stops it on unmount (the room stays, to resume it)
  useEffect(() => {
    if (roomId === null) return;
    let cancelled = false;
    let created: HostSync | null = null;
    loadChannel().then(
      channel => {
        if (cancelled) return; // unmounted while the channel loaded: nothing may stay live
        if (!channel) { setStatus('error'); return; }
        created = new HostSync({ channel, roomId, onStatus: s => { if (!cancelled) setStatus(s); } });
        setHost(created);
      },
      () => { if (!cancelled) setStatus('error'); },
    );
    return () => {
      cancelled = true;
      created?.stop();
    };
  }, [roomId]);

  // Publishes the current state; also runs once the HostSync exists, so a resume publishes promptly
  useEffect(() => {
    host?.update(state, challengerId);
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
