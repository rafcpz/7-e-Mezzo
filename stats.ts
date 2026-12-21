import { GameState, Movement } from './types';
import { isApproximatelyZero, toCurrency } from './balances';

// End-of-night statistics, derived only from `GameState` (players and logs), never stored:
// undo slices the logs and puts dealer/round back, so the numbers stay in step for free.

export interface PlayerStats {
  id: string;
  name: string;
  sbancati: number; // times this player emptied the pot with a winning hand
  giri: number; // giri held as dealer, summed over all their stints
  isCurrentDealer: boolean;
  away: boolean; // left the table: still listed, with the sbancati and giri they earned
}

// 'hand': won a hand against the bank (a sbancato included); 'collect': the dealer took the bank.
export type WinKind = 'hand' | 'collect';

export interface BiggestWin {
  playerId: string;
  name: string;
  amount: number; // positive, in euros
  kind: WinKind;
}

export interface GameStats {
  players: PlayerStats[]; // one entry per player, in table (dealer rotation) order
  sbancatiRanking: PlayerStats[]; // players with at least one sbancato, most first (ties keep table order)
  biggestWin: BiggestWin | null; // null until someone has taken a positive amount from the pot
  hasActivity: boolean; // false while no log entry has moved money (a fresh game)
}

// Positive amounts in a log entry sum to the payout taken out of the pot.
const positiveSum = (movements: Movement[]): number =>
  toCurrency(movements.reduce((sum, m) => sum + (m.amount > 0 ? m.amount : 0), 0));
const positivePlayer = (movements: Movement[]): string | undefined =>
  movements.find((m) => m.amount > 0)?.playerId;

export const computeStats = (state: GameState): GameStats => {
  const { players } = state;
  const known = new Set(players.map((p) => p.id));
  const nameOf = new Map(players.map((p) => [p.id, p.name] as const));
  const sbancati = new Map<string, number>(players.map((p) => [p.id, 0]));
  const giri = new Map<string, number>(players.map((p) => [p.id, 0]));

  // The bank starts with the first player of the list and passes to the next one each time
  // it is closed (a collect or a sbancato), exactly like switchDealer in gameStore.ts.
  // A stint starts at giro 1 and gains one giro for every 'info' entry written inside it
  // (the store writes one when every challenger has played and gameRound increments), so
  // the current dealer's current stint holds as many giri as state.gameRound.
  let dealerId: string | null = state.firstDealerId ?? players[0]?.id ?? null;
  const addGiro = () => {
    if (dealerId !== null) giri.set(dealerId, (giri.get(dealerId) ?? 0) + 1);
  };
  // The log entry names the new dealer when it knows it (every save written since seat changes
  // exist does); the next player in `players` order is only the fallback for older saves,
  // which have no seat changes, so that order is the rotation.
  const rotateDealer = (newDealerId?: string) => {
    if (newDealerId !== undefined && known.has(newDealerId)) {
      dealerId = newDealerId;
    } else {
      const idx = players.findIndex((p) => p.id === dealerId);
      dealerId = idx === -1 ? null : players[(idx + 1) % players.length].id;
    }
    addGiro(); // the new dealer starts from the first giro
  };
  addGiro(); // the dealer in the chair already holds the first giro, even before any log

  let pot = 0; // replayed from the logs, oldest first
  let biggestWin: BiggestWin | null = null;
  let hasActivity = false;

  const considerWin = (playerId: string | undefined, amount: number, kind: WinKind) => {
    if (playerId === undefined || !known.has(playerId)) return;
    const rounded = toCurrency(amount);
    // A zero collect (an empty bank closed) is not a win.
    if (rounded <= 0 || isApproximatelyZero(rounded)) return;
    // Strictly greater: on equal amounts the payout earned first keeps the record.
    if (biggestWin === null || rounded > biggestWin.amount) {
      biggestWin = { playerId, name: nameOf.get(playerId) ?? playerId, amount: rounded, kind };
    }
  };

  // Logs are newest-first: replay oldest -> newest.
  for (const log of [...state.logs].reverse()) {
    // Ignore non-finite amounts so a damaged log can never turn the statistics into NaN.
    const movements = (log.movements ?? []).filter((m) => Number.isFinite(m.amount));
    if (log.type === 'seat') {
      // Never a giro. The designated dealer left: the stint's giro, already credited to them
      // when the bank passed, belongs to the player who got the bank instead.
      if (log.dealerId !== undefined && known.has(log.dealerId) && log.dealerId !== dealerId) {
        if (dealerId !== null) giri.set(dealerId, Math.max(0, (giri.get(dealerId) ?? 0) - 1));
        dealerId = log.dealerId;
        addGiro();
      }
      continue;
    }
    if (log.type === 'info') {
      addGiro(); // everyone has played: same dealer, next giro
      continue;
    }
    if (movements.length > 0) hasActivity = true;

    if (log.type === 'ante' || log.type === 'win') {
      // Money paid into the pot: the ante from every player (dealer included), or a
      // challenger's lost bet ('win' is the bank winning; the player's movement is negative).
      for (const m of movements) {
        if (m.amount < 0) pot = toCurrency(pot - m.amount);
      }
      continue;
    }

    if (log.type === 'loss') {
      // Player wins. A sbancato writes two 'loss' entries: the informational SBANCATO banner
      // (no movements) and the "vince la mano" entry carrying the payout as a positive
      // movement. Only the latter moves money, so entries without a positive movement are
      // skipped (this also ignores the banner).
      const winnerId = positivePlayer(movements);
      if (winnerId === undefined) continue;
      const payout = positiveSum(movements);
      pot = toCurrency(pot - payout);
      considerWin(winnerId, payout, 'hand');
      if (isApproximatelyZero(pot)) {
        // The payout left the pot empty: sbancato, credited to the winner, bank rotates.
        pot = 0;
        if (sbancati.has(winnerId)) sbancati.set(winnerId, (sbancati.get(winnerId) ?? 0) + 1);
        rotateDealer(log.dealerId);
      }
      continue;
    }

    if (log.type === 'collect') {
      // The dealer closes the bank and takes the remaining pot; the bank rotates.
      considerWin(positivePlayer(movements), positiveSum(movements), 'collect');
      pot = 0;
      rotateDealer(log.dealerId);
    }
  }

  const playerStats: PlayerStats[] = players.map((p) => ({
    id: p.id,
    name: p.name,
    sbancati: sbancati.get(p.id) ?? 0,
    giri: giri.get(p.id) ?? 0,
    isCurrentDealer: p.id === state.currentDealerId,
    away: p.away === true,
  }));

  // Most sbancati first; Array.prototype.sort is stable, so ties keep table order.
  const sbancatiRanking = playerStats.filter((p) => p.sbancati > 0).sort((a, b) => b.sbancati - a.sbancati);

  return { players: playerStats, sbancatiRanking, biggestWin, hasActivity };
};
