import { useEffect, useRef, useState } from 'react';
import { BotPilot } from '../carte/pilot';
import type { GameStore } from '../gameStore';

/** Moves the app's players for as long as the cards are on screen. `held`: after «Annulla» their bank waits
    for a tap; `closing`: it is about to pass on. */
export function useBots(store: GameStore, challengerNow: () => string, challengerId: string, missing: string[] | null) {
  const pilot = useRef<BotPilot | null>(null);
  const latest = useRef({ challengerNow, missing });
  latest.current = { challengerNow, missing };
  const [said, setSaid] = useState({ held: false, closing: false });
  useEffect(() => {
    const created = new BotPilot({
      store,
      challengerId: () => latest.current.challengerNow(),
      missing: () => latest.current.missing,
      awake: () => !document.hidden,
      onChange: () => { if (pilot.current) setSaid({ held: pilot.current.held, closing: pilot.current.closing }); },
    });
    pilot.current = created;
    setSaid({ held: created.held, closing: created.closing });
    const wake = () => created.refresh();
    document.addEventListener('visibilitychange', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      created.dispose();
      pilot.current = null;
    };
  }, [store]);
  // What the pilot cannot hear from the store
  useEffect(() => pilot.current?.refresh(), [challengerId, missing?.join() ?? null]);
  return said;
}
