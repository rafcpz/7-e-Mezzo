// How many cards are left, with a small deck that is shuffled when the count goes back up.
import React, { useRef } from 'react';

export const DeckCount: React.FC<{ left: number; children: React.ReactNode }> = ({ left, children }) => {
  const last = useRef(left);
  const shuffles = useRef(0);
  if (left > last.current) shuffles.current++;
  last.current = left;
  return (
    <span className="inline-flex items-center gap-1.5">
      {/* A new key plays the shuffle again */}
      <span key={shuffles.current} aria-hidden="true" className={shuffles.current ? 'deck-pile deck-shuffled' : 'deck-pile'}><i /><i /></span>
      {children}
    </span>
  );
};
