// The plate on a player's phone. The snapshot does not carry who paid what (`movements`): it is read from how
// the balances change between two snapshots, and told to the plate as if it were the game's own log.
import type { GameLog, Movement } from '../types';
import type { ViewSnapshot } from './snapshot';

export interface PlateGame {
  logs: GameLog[];
  pot: number;
}

const entry = (s: ViewSnapshot, movements: Movement[] = []): GameLog => ({ id: `vista-${s.seq}`, type: 'info', message: '', timestamp: s.at, movements });

/** The plate as it is found: nothing flies. A log that did not just grow says the same later on (`flightsSince`). */
export const plateStart = (s: ViewSnapshot): PlateGame => ({ logs: [entry(s)], pot: s.pot });

export function plateNext(game: PlateGame, before: ViewSnapshot, now: ViewSnapshot): PlateGame {
  const last = before.recent[0]?.id;
  const newer = last === undefined ? now.recent.length : now.recent.findIndex((l) => l.id === last);
  if (newer === 0) return game.pot === now.pot ? game : plateStart(now);
  if (newer < 0) return plateStart(now); // «Annulla», or this phone was away for long
  const had = new Map(before.players.map((p) => [p.id, p.balance]));
  const movements = now.players
    .map((p) => ({ playerId: p.id, amount: p.balance - (had.get(p.id) ?? 0) }))
    .filter((m) => Math.abs(m.amount) >= 0.005);
  return { logs: [entry(now, movements), ...game.logs], pot: now.pot };
}
