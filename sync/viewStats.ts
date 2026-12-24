// The numbers of the evening as they travel in the snapshot, so that every phone has them when the game
// ends, also when its room is deleted a moment later. Names and who has left are the snapshot's.
import { computeStats, matchEnd, rankSbancati, type GameStats, type PlayerStats, type WinKind } from '../stats';
import type { GameState } from '../types';
import type { ViewSnapshot } from './snapshot';

export interface ViewStats {
  players: Pick<PlayerStats, 'id' | 'sbancati' | 'giri' | 'wholeGiri' | 'banks'>[];
  biggestWin: { playerId: string; amount: number; kind: WinKind } | null;
  recoverGiri?: true; // the rule, which says how the giri read
}

/** What the snapshot adds: nothing before any money has moved. */
export function buildViewStats(state: GameState): { stats?: ViewStats; ended?: true } {
  const all = computeStats(state);
  if (!all.hasActivity) return {};
  const { biggestWin: win } = all;
  return {
    stats: {
      players: all.players.map(({ id, sbancati, giri, wholeGiri, banks }) => ({ id, sbancati, giri, wholeGiri, banks })),
      biggestWin: win && { playerId: win.playerId, amount: win.amount, kind: win.kind },
      ...(state.rules.recoverGiri ? { recoverGiri: true as const } : {}),
    },
    ...(matchEnd(state, all) ? { ended: true as const } : {}),
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isCount = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;

/** An extra of the snapshot: null when malformed. */
export function parseViewStats(raw: unknown): ViewStats | null {
  if (!isObj(raw) || !Array.isArray(raw.players)) return null;
  const players: ViewStats['players'] = [];
  for (const p of raw.players as unknown[]) {
    if (!isObj(p)) return null;
    const { id, sbancati, giri, wholeGiri, banks } = p;
    if (typeof id !== 'string' || !isCount(sbancati) || !isCount(giri) || !isCount(wholeGiri) || !isCount(banks)) return null;
    players.push({ id, sbancati, giri, wholeGiri, banks });
  }
  let biggestWin: ViewStats['biggestWin'] = null;
  if (raw.biggestWin !== null) {
    if (!isObj(raw.biggestWin)) return null;
    const { playerId, amount, kind } = raw.biggestWin;
    if (typeof playerId !== 'string' || typeof amount !== 'number' || !Number.isFinite(amount) || (kind !== 'hand' && kind !== 'collect')) return null;
    biggestWin = { playerId, amount, kind };
  }
  return { players, biggestWin, ...(raw.recoverGiri === true ? { recoverGiri: true } : {}) };
}

/** What the summary of the evening shows; null when the snapshot does not say. */
export function eveningOf(s: ViewSnapshot): GameStats | null {
  const { stats } = s;
  if (!stats) return null;
  const players = s.players.map((p): PlayerStats => {
    const { sbancati, giri, wholeGiri, banks } = stats.players.find((x) => x.id === p.id) ?? { sbancati: 0, giri: 0, wholeGiri: 0, banks: 0 };
    return { id: p.id, name: p.name, sbancati, giri, wholeGiri, banks, isCurrentDealer: p.isDealer, away: p.away };
  });
  const win = stats.biggestWin;
  const winner = win && s.players.find((p) => p.id === win.playerId);
  return {
    players,
    sbancatiRanking: rankSbancati(players),
    biggestWin: win && winner ? { ...win, name: winner.name } : null,
    hasActivity: true,
    lastBank: null,
  };
}
