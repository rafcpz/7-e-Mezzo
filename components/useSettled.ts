import { useEffect, useState } from 'react';

/** How long the keys rest after the table changes: the second half of a double tap falls in here. */
const SETTLE_MS = 350;

/** False for a moment each time `step` changes, so that a tap meant for the last table never plays this one. */
export function useSettled(step: number): boolean {
  const [settled, setSettled] = useState(step);
  useEffect(() => {
    if (settled === step) return;
    const timer = setTimeout(() => setSettled(step), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [step, settled]);
  return settled === step;
}
