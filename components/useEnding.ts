// The end of the game waits a little: the last hand is seen first, on the table and on every phone.
import { useEffect, useState } from 'react';

const PAUSE_MS = 2500;

/** True once `ending` has been so for a while, and until it changes. */
export function useEnding(ending: string | null): boolean {
  const [due, setDue] = useState<string | null>(null);
  useEffect(() => {
    if (ending === null) {
      setDue(null);
      return;
    }
    const t = setTimeout(() => setDue(ending), PAUSE_MS);
    return () => clearTimeout(t);
  }, [ending]);
  return ending !== null && due === ending;
}
