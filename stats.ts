import { GameLog, GameRules, GameState, Movement, Player } from './types';
import { isApproximatelyZero, toCurrency } from './balances';
import { seatedPlayers } from './gameState';

// End-of-night statistics, derived only from `GameState` (players and logs), never stored:
// undo slices the logs and puts dealer/round back, so the numbers stay in step for free.

export interface PlayerStats {
  id: string;
  name: string;
  sbancati: number; // times this player emptied the pot with a winning hand
  giri: number; // giri held as dealer, summed over all their stints; one counts from its first hand
  wholeGiri: number; // of those, the ones in which everybody played
  banks: number; // times they held the bank to its end (a sbancato, or closed)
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
  lastBank: { logId: string; dealerId: string; wholeGiri: number } | null; // the last one to end
}

// Positive amounts in a log entry sum to the payout taken out of the pot.
const positiveSum = (movements: Movement[]): number =>
  toCurrency(movements.reduce((sum, m) => sum + (m.amount > 0 ? m.amount : 0), 0));
const positivePlayer = (movements: Movement[]): string | undefined =>
  movements.find((m) => m.amount > 0)?.playerId;

// Saves written before seat changes have no `dealerId` on their logs and no `firstDealerId`.
// Their `players` are still in the original order, where the bank simply passed to the next
// player, so we replay the logs once at load time and write the dealer each entry produced.
// Later seat changes reorder `players`, which is why this must happen before they do.
// Returns new log objects (logs are immutable once written); newest-first like `state.logs`.
export const backfillDealerIds = (players: Pick<Player, 'id'>[], logs: GameLog[], firstDealerId?: string): GameLog[] => {
  if (players.length === 0) return logs;
  let idx = Math.max(0, players.findIndex((p) => p.id === firstDealerId));
  let pot = 0;
  const filled = new Map<string, string>();
  const rotate = (log: GameLog) => {
    idx = (idx + 1) % players.length;
    if (log.dealerId === undefined) filled.set(log.id, players[idx].id);
  };
  for (const log of [...logs].reverse()) {
    const movements = (log.movements ?? []).filter((m) => Number.isFinite(m.amount));
    if (log.type === 'ante' || log.type === 'win') {
      for (const m of movements) if (m.amount < 0) pot = toCurrency(pot - m.amount);
    } else if (log.type === 'loss') {
      if (positivePlayer(movements) === undefined) continue;
      pot = toCurrency(pot - positiveSum(movements));
      if (isApproximatelyZero(pot)) {
        pot = 0;
        rotate(log);
      }
    } else if (log.type === 'collect') {
      pot = 0;
      rotate(log);
    }
  }
  return logs.map((l) => (filled.has(l.id) ? { ...l, dealerId: filled.get(l.id) } : l));
};

// Most sbancati first; Array.prototype.sort is stable, so ties keep table order.
export const rankSbancati = (players: PlayerStats[]): PlayerStats[] =>
  players.filter((p) => p.sbancati > 0).sort((a, b) => b.sbancati - a.sbancati);

/** How a player stands as dealer: «1 di 3» where the giri are made up for, else how many, or that the bank is still to come. */
export const giriText = (p: PlayerStats, { giriPerDealer, recoverGiri }: Pick<GameRules, 'giriPerDealer' | 'recoverGiri'>): string => {
  if (giriPerDealer !== null && recoverGiri && p.wholeGiri <= giriPerDealer) return `${p.wholeGiri} di ${giriPerDealer}`;
  if (giriPerDealer !== null && p.banks === 0 && p.giri === 0 && !p.away) return 'da fare';
  return `${p.giri} ${p.giri === 1 ? 'giro' : 'giri'}`;
};

export const computeStats = (state: GameState): GameStats => {
  const { players } = state;
  const known = new Set(players.map((p) => p.id));
  const nameOf = new Map(players.map((p) => [p.id, p.name] as const));
  const sbancati = new Map<string, number>(players.map((p) => [p.id, 0]));
  const giri = new Map<string, number>(players.map((p) => [p.id, 0]));
  const wholeGiri = new Map<string, number>(players.map((p) => [p.id, 0]));
  const banks = new Map<string, number>(players.map((p) => [p.id, 0]));

  // The bank starts with the first player of the list and passes to the next one each time
  // it is closed (a collect or a sbancato), exactly like switchDealer in gameStore.ts.
  // Inside a bank a giro begins with its first hand, and is whole when everybody has played: the store
  // then writes an 'info' entry, unless that same hand empties the pot.
  let dealerId: string | null = state.firstDealerId ?? players[0]?.id ?? null;
  const add = (to: Map<string, number>) => {
    if (dealerId !== null) to.set(dealerId, (to.get(dealerId) ?? 0) + 1);
  };
  let challengers = 0; // of this bank: nobody comes or goes until it ends
  let handsInGiro = 0;
  let wholeInBank = 0;
  let lastBank: GameStats['lastBank'] = null;
  const handPlayed = () => {
    if (handsInGiro === 0) add(giri);
    handsInGiro++;
  };
  const giroDone = () => {
    add(wholeGiri);
    wholeInBank++;
    handsInGiro = 0;
  };
  // The log entry names the new dealer (every entry does: saves from before seat changes get
  // their dealerId filled in when loaded, see backfillDealerIds). The next player in `players`
  // order is only a safety net for a log that still lacks it or names an unknown player.
  const bankEnds = ({ id: logId, dealerId: newDealerId }: GameLog) => {
    add(banks);
    if (dealerId !== null) lastBank = { logId, dealerId, wholeGiri: wholeInBank };
    handsInGiro = 0;
    wholeInBank = 0;
    if (newDealerId !== undefined && known.has(newDealerId)) {
      dealerId = newDealerId;
    } else {
      const idx = players.findIndex((p) => p.id === dealerId);
      dealerId = idx === -1 ? null : players[(idx + 1) % players.length].id;
    }
  };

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
      // The designated dealer left before holding the bank: someone else has it instead
      if (log.dealerId !== undefined && known.has(log.dealerId)) dealerId = log.dealerId;
      continue;
    }
    if (log.type === 'info') {
      giroDone(); // everyone has played: same dealer, next giro
      continue;
    }
    if (log.type === 'skip') {
      handPlayed();
      continue;
    }
    if (movements.length > 0) hasActivity = true;

    // «Banco senza pagare», lost: nothing has happened
    if (log.free && log.type === 'win') continue;

    if (log.type === 'ante' || log.type === 'win') {
      // Money paid into the pot: the ante from every player (dealer included), or a
      // challenger's lost bet ('win' is the bank winning; the player's movement is negative).
      for (const m of movements) {
        if (m.amount < 0) pot = toCurrency(pot - m.amount);
      }
      if (log.type === 'ante') challengers = movements.length - 1;
      else handPlayed();
      continue;
    }

    if (log.type === 'loss') {
      // Player wins. A sbancato writes two 'loss' entries: the informational SBANCATO banner
      // (no movements) and the "vince la mano" entry carrying the payout as a positive
      // movement. Only the latter moves money, so entries without a positive movement are
      // skipped (this also ignores the banner).
      const winnerId = positivePlayer(movements);
      if (winnerId === undefined) continue;
      if (!log.free) handPlayed();
      const payout = positiveSum(movements);
      pot = toCurrency(pot - payout);
      considerWin(winnerId, payout, 'hand');
      if (isApproximatelyZero(pot)) {
        // The payout left the pot empty: sbancato, credited to the winner, bank rotates.
        pot = 0;
        if (sbancati.has(winnerId)) sbancati.set(winnerId, (sbancati.get(winnerId) ?? 0) + 1);
        if (handsInGiro === challengers) giroDone();
        bankEnds(log);
      }
      continue;
    }

    if (log.type === 'collect') {
      // The dealer closes the bank and takes the remaining pot; the bank rotates.
      considerWin(positivePlayer(movements), positiveSum(movements), 'collect');
      pot = 0;
      bankEnds(log);
    }
  }

  const playerStats: PlayerStats[] = players.map((p) => ({
    id: p.id,
    name: p.name,
    sbancati: sbancati.get(p.id) ?? 0,
    giri: giri.get(p.id) ?? 0,
    wholeGiri: wholeGiri.get(p.id) ?? 0,
    banks: banks.get(p.id) ?? 0,
    isCurrentDealer: p.id === state.currentDealerId,
    away: p.away === true,
  }));

  return { players: playerStats, sbancatiRanking: rankSbancati(playerStats), biggestWin, hasActivity, lastBank };
};

/** When the game ends, as the rules say it. */
export const endText = ({ giriPerDealer: giri, recoverGiri }: GameRules): string =>
  giri === null ? 'La partita finisce quando volete voi.'
  : recoverGiri ? `La partita finisce quando tutti hanno fatto almeno ${giri === 1 ? '1 giro' : `${giri} giri`} da matta.`
  : 'La partita finisce quando tutti hanno fatto la matta.';

/**
 * The game ends when everybody at the table has had the bank or, with `recoverGiri`, has held it for all
 * their giri. Returns the log entry of the bank that ended it, or null: only that very bank does, so who
 * goes on playing is not told again at each of the next ones.
 */
export const matchEnd = (state: GameState, { players, lastBank }: GameStats = computeStats(state)): string | null => {
  const { giriPerDealer, recoverGiri } = state.rules;
  if (giriPerDealer === null || state.roundActive || lastBank === null) return null;
  const done = (banks: number, whole: number) => (recoverGiri ? whole >= giriPerDealer : banks > 0);
  const statsOf = (id: string) => players.find((p) => p.id === id)!;
  if (!seatedPlayers(state.players).every(({ id }) => done(statsOf(id).banks, statsOf(id).wholeGiri))) return null;
  const last = statsOf(lastBank.dealerId);
  return done(last.banks - 1, last.wholeGiri - lastBank.wholeGiri) ? null : lastBank.logId;
};
