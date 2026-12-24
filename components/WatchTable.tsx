// The table on a player's phone while the others play: the same plate and coins as in the middle of the real
// one, only to be looked at and without a sound. Its own chunk: a phone that hides the plate never downloads
// it, and hiding it takes it down with everything that draws it.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadSettings } from '../settings';
import type { ViewSnapshot } from '../sync/snapshot';
import { plateNext, plateStart } from '../sync/viewFlights';
import { isMotionReduced, type CoinPlateHandle } from '../tavolo/CoinPlate';
import { PlateDirector } from '../tavolo/plateDirector';
import { PlayTable } from './PlayTable';
import { celebrateCard } from './PlayerStrip';

const WatchTable: React.FC<{ snapshot: ViewSnapshot; meId: string }> = ({ snapshot, meId }) => {
  const [{ light, motion }] = useState(() => loadSettings());
  const [lit, setLit] = useState(false);
  const plate = useRef<CoinPlateHandle>(null);
  const seats = useRef(new Map<string, HTMLElement>()).current;
  const latest = useRef(snapshot);
  latest.current = snapshot;
  const director = useRef<PlateDirector | null>(null);
  const seen = useRef({ snapshot, game: plateStart(snapshot) });

  useEffect(() => {
    if (!plate.current) return;
    const made = new PlateDirector(plate.current, {
      cardFor: id => seats.get(id) ?? null,
      celebrate: (id, cents) => celebrateCard(seats.get(id), cents, isMotionReduced(motion)),
    });
    seen.current = { snapshot: latest.current, game: plateStart(latest.current) };
    made.start(seen.current.game);
    director.current = made;
    return () => { director.current = null; made.dispose(); };
  }, [seats, motion]);

  useEffect(() => {
    const { snapshot: before, game } = seen.current;
    if (before === snapshot) return;
    seen.current = { snapshot, game: plateNext(game, before, snapshot) };
    if (seen.current.game !== game) director.current?.update(seen.current.game);
  }, [snapshot]);

  // The coins are drawn over the page: they must hear of what moves the plate, which is what is written above it
  const root = useRef<HTMLDivElement>(null);
  const [above, setAbove] = useState(0);
  useEffect(() => {
    const before = root.current?.previousElementSibling;
    if (!before) return;
    const observer = new ResizeObserver(([entry]) => setAbove(entry.contentRect.height));
    observer.observe(before);
    return () => observer.disconnect();
  }, []);

  const seated = useMemo(() => snapshot.players.filter(p => !p.away).map(p => ({ ...p, roundsPlayed: 0 })), [snapshot]);
  return (
    <div ref={root} data-testid="watch-table" data-light={lit ? light : undefined} className="watch-table flex flex-col">
      <PlayTable
        players={seated}
        dealerId={snapshot.dealerId}
        challengerId={snapshot.challengerId ?? ''}
        meId={meId}
        asYou
        balances={Object.fromEntries(seated.map(p => [p.id, p.balance]))}
        played={seated.filter(p => p.played).map(p => p.id)}
        picking={snapshot.roundActive}
        cardRef={(id, el) => { if (el) seats.set(id, el); else seats.delete(id); }}
        plate={plate}
        sound={false}
        motion={motion}
        light={light}
        onGraphics={setLit}
        pot={snapshot.pot}
        shift={above}
      />
    </div>
  );
};

export default WatchTable;
