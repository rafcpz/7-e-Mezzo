import { useEffect, useState } from 'react';
import { loadChannel } from './loadChannel';
import { applyJson, applyStatus, initialWatch, type WatchState } from './watchState';

const RETRY_LOAD_MS = 3000;

/**
 * Thin hook over `watchState`: subscribes to the room and keeps `now` ticking (every second)
 * only while offline, for "Non aggiornato da N s". No rules here.
 * No channel available → the room cannot be there: `ended`. A failed chunk load is retried every
 * few seconds (the page keeps saying "Mi collego…") instead of crashing.
 */
export function useWatch(roomId: string): WatchState & { now: number } {
  const [state, setState] = useState<WatchState>(initialWatch);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let disposed = false;
    let stop: (() => void) | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    setState(initialWatch);

    const start = () => {
      loadChannel().then(
        channel => {
          if (disposed) return;
          if (!channel) {
            setState(s => applyJson(s, null, Date.now()));
            return;
          }
          try {
            stop = channel.watch(roomId, {
              onJson: json => setState(s => applyJson(s, json, Date.now())),
              onStatus: status => setState(s => applyStatus(s, status)),
            });
          } catch {
            retry = setTimeout(start, RETRY_LOAD_MS);
          }
        },
        () => {
          if (!disposed) retry = setTimeout(start, RETRY_LOAD_MS);
        },
      );
    };
    start();

    return () => {
      disposed = true;
      if (retry) clearTimeout(retry);
      stop?.();
    };
  }, [roomId]);

  const offline = state.phase === 'offline';
  useEffect(() => {
    if (!offline) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [offline]);

  return { ...state, now };
}
