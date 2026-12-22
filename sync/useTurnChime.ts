// The turn chime as both screens use it: the challenger's own phone, and the table when it is a player's too.
import { useEffect, useRef } from 'react';
import { playTurnChime, unlockChime } from './turnChime';

/** Browsers only start audio from a tap: while `on`, any tap on the page readies the chime. */
export function useChimeUnlock(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    const events = ['pointerup', 'click'] as const;
    events.forEach(e => document.addEventListener(e, unlockChime, true));
    return () => events.forEach(e => document.removeEventListener(e, unlockChime, true));
  }, [on]);
}

/** Rings once when `turn` (the player's own turn, or `null`) starts. */
export function useTurnChime(turn: string | null, on: boolean): void {
  const rung = useRef<string | null>(null);
  useEffect(() => {
    if (turn === null) {
      rung.current = null;
      return;
    }
    if (rung.current === turn) return;
    rung.current = turn;
    if (on) playTurnChime();
  }, [turn, on]);
}
