import { GameLog, GameState } from '../types';
import { computeBalances, shownAmount } from '../balances';
import { isAllInAllowed } from '../gameState';
import { isCents, minimumBet } from '../tavolo/bet';
import { areWorth, DENOMS, type Denom } from '../tavolo/coinPhysics';
import { parseTable, type TableView } from './tableView';
import { buildViewStats, parseViewStats, type ViewStats } from './viewStats';

// What a viewer sees of a game. Built by a pure function from the game state;
// nothing here feeds back into the rules, and nothing internal (undo history,
// movements, the full rules) is ever copied into it.

// A game with a real deck is still version 1, so a page not reloaded yet goes on showing it. With the app's
// cards 2 was the same table with another wild card (the 7 di denari): the two would not agree on the points
export const SNAPSHOT_VERSION = 1;
export const TABLE_VERSION = 3;
export const RECENT_LOGS = 10;
export const SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
export const SNAPSHOT_MAX_CHARS = 20000;

export interface ViewPlayer {
  id: string;
  name: string;
  balance: number;
  isDealer: boolean;
  away: boolean;
  played: boolean; // already played against the current dealer in this giro
  bot?: true; // moved by the app; their character is never told
}

export interface ViewLog {
  id: string;
  type: GameLog['type'];
  message: string;
  amount?: number;
  timestamp: number;
  free?: true; // «Banco senza pagare»: a lost one leaves the turn as it was
}

/** The dealer changed the bet a phone had proposed («Modifica»): that phone is told. */
export interface ViewBetChange {
  playerId: string;
  proposedCents: number;
  amountCents: number; // what stands on the dealer's screen instead
}

export interface ViewSnapshot {
  v: 1 | 3; // 3 with `table`, and only then
  seq: number; // grows with every publication, so a viewer can discard stale ones
  at: number; // when it was built (ms since epoch)
  ante: number;
  pot: number;
  giro: number;
  giriPerDealer: number | null;
  roundActive: boolean;
  dealerId: string | null;
  challengerId: string | null;
  allInAllowed: boolean;
  minBet: number;
  players: ViewPlayer[]; // table order, everyone, also those who left
  recent: ViewLog[]; // newest first
  betCents?: number; // with a real deck: what the challenger is betting, once it is a bet that can be played
  betChange?: ViewBetChange; // only while it is about the challenger of an open round
  coins?: Denom[]; // the coins and notes in the plate, in cents: which ones, not where they lie
  stats?: ViewStats; // the numbers of the evening so far
  ended?: true; // everybody has had their giri at the bank, and nobody has gone on yet
  burnFours?: true; // with `table`: the 4s can be burned. The rule only: who could do it now would tell their card
  table?: TableView; // «Con le carte dell'app»: the hand, without the covered cards
}

// Pieces that are not worth the pot (a phone between two moves) are left out: a viewer then works them out
const isPlate = (x: unknown, pot: number): x is Denom[] =>
  Array.isArray(x) && x.length > 0 && x.every((d) => DENOMS.includes(d)) && areWorth(x, Math.round(pot * 100));

export function buildSnapshot(
  state: GameState,
  challengerId: string,
  seq: number,
  at: number,
  betChange: ViewBetChange | null = null,
  table: TableView | null = null,
  betCents: number | null = null,
  coins: Denom[] | null = null,
): ViewSnapshot {
  const balances = computeBalances(state.players.map((p) => p.id), state.logs);
  return {
    v: table ? TABLE_VERSION : SNAPSHOT_VERSION,
    seq,
    at,
    ante: state.ante,
    pot: state.pot,
    giro: state.gameRound,
    giriPerDealer: state.rules.giriPerDealer,
    roundActive: state.roundActive,
    dealerId: state.currentDealerId,
    challengerId: challengerId === '' ? null : challengerId,
    allInAllowed: isAllInAllowed(state),
    minBet: minimumBet(state.ante, state.pot),
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      balance: balances[p.id] ?? 0,
      isDealer: p.id === state.currentDealerId,
      away: p.away === true,
      played: state.playersPlayedThisRound.includes(p.id),
      ...(p.bot ? { bot: true as const } : {}),
    })),
    recent: state.logs.slice(0, RECENT_LOGS).map((l) => {
      const log: ViewLog = { id: l.id, type: l.type, message: l.message, timestamp: l.timestamp };
      const amount = shownAmount(l);
      if (amount !== undefined) log.amount = amount;
      if (l.free) log.free = true;
      return log;
    }),
    ...(betCents && state.roundActive && challengerId !== '' && !table ? { betCents } : {}),
    ...(betChange && state.roundActive && betChange.playerId === challengerId ? { betChange } : {}),
    ...(coins && isPlate(coins, state.pot) ? { coins } : {}),
    ...buildViewStats(state),
    ...(table && state.rules.burnFours ? { burnFours: true as const } : {}),
    ...(table ? { table } : {}),
  };
}

export const serializeSnapshot = (s: ViewSnapshot): string => JSON.stringify(s);

export type ParsedSnapshot = { ok: true; snapshot: ViewSnapshot } | { ok: false; reason: 'invalid' | 'older' | 'newer' };

const INVALID: ParsedSnapshot = { ok: false, reason: 'invalid' };
// Exhaustive on purpose: tsc fails here when a new log type is added
const LOG_TYPES: Record<GameLog['type'], true> = { ante: true, win: true, loss: true, collect: true, info: true, seat: true, skip: true };
const isLogType = (x: string): x is GameLog['type'] => Object.prototype.hasOwnProperty.call(LOG_TYPES, x);

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isBool = (x: unknown): x is boolean => typeof x === 'boolean';
const isStrOrNull = (x: unknown): x is string | null => x === null || isStr(x);

function parsePlayer(x: unknown): ViewPlayer | null {
  if (!isObj(x)) return null;
  const { id, name, balance, isDealer, away, played, bot } = x;
  if (!isStr(id) || !isStr(name) || !isNum(balance) || !isBool(isDealer) || !isBool(away) || !isBool(played)) return null;
  return { id, name, balance, isDealer, away, played, ...(bot === true ? { bot } : {}) };
}

function parseLog(x: unknown): ViewLog | null {
  if (!isObj(x)) return null;
  const { id, type, message, amount, timestamp, free } = x;
  if (!isStr(id) || !isStr(type) || !isLogType(type) || !isStr(message) || !isNum(timestamp)) return null;
  if (amount !== undefined && !isNum(amount)) return null;
  const log: ViewLog = { id, type, message, timestamp };
  if (amount !== undefined) log.amount = amount;
  if (free === true) log.free = true;
  return log;
}

// An extra: a malformed one is left out, the rest of the snapshot still shows
function parseBetChange(x: unknown): ViewBetChange | null {
  if (!isObj(x)) return null;
  const { playerId, proposedCents, amountCents } = x;
  if (!isStr(playerId) || !isCents(proposedCents) || !isCents(amountCents)) return null;
  return { playerId, proposedCents, amountCents };
}

function parseAll<T>(xs: unknown, parseOne: (x: unknown) => T | null): T[] | null {
  if (!Array.isArray(xs)) return null;
  const out: T[] = [];
  for (const x of xs) {
    const item = parseOne(x);
    if (item === null) return null;
    out.push(item);
  }
  return out;
}

export function parseSnapshot(json: string): ParsedSnapshot {
  try {
    const raw: unknown = JSON.parse(json);
    if (!isObj(raw)) return INVALID;
    // The version comes first: a newer format must be told apart from garbage.
    if (isNum(raw.v) && raw.v > TABLE_VERSION) return { ok: false, reason: 'newer' };
    if (raw.v === 2) return { ok: false, reason: 'older' };
    if (raw.v !== SNAPSHOT_VERSION && raw.v !== TABLE_VERSION) return INVALID;
    const table = raw.v === TABLE_VERSION ? parseTable(raw.table) : null;
    if (raw.v === TABLE_VERSION && !table) return INVALID;
    const { seq, at, ante, pot, giro, giriPerDealer, roundActive, dealerId, challengerId, allInAllowed, minBet } = raw;
    if (!isNum(seq) || !isNum(at) || !isNum(ante) || !isNum(pot) || !isNum(giro) || !isNum(minBet)) return INVALID;
    if (giriPerDealer !== null && !isNum(giriPerDealer)) return INVALID;
    if (!isBool(roundActive) || !isBool(allInAllowed)) return INVALID;
    if (!isStrOrNull(dealerId) || !isStrOrNull(challengerId)) return INVALID;
    const players = parseAll(raw.players, parsePlayer);
    const recent = parseAll(raw.recent, parseLog);
    if (players === null || recent === null) return INVALID;
    const betChange = parseBetChange(raw.betChange);
    const stats = parseViewStats(raw.stats);
    return {
      ok: true,
      snapshot: {
        v: raw.v, seq, at, ante, pot, giro, giriPerDealer, roundActive,
        dealerId, challengerId, allInAllowed, minBet, players, recent,
        ...(isCents(raw.betCents) ? { betCents: raw.betCents } : {}), // an extra too
        ...(betChange ? { betChange } : {}),
        ...(isPlate(raw.coins, pot) ? { coins: raw.coins } : {}),
        ...(stats ? { stats, ...(raw.ended === true ? { ended: true as const } : {}) } : {}),
        ...(table && raw.burnFours === true ? { burnFours: true as const } : {}),
        ...(table ? { table } : {}),
      },
    };
  } catch {
    return INVALID;
  }
}

export const isExpired = (s: ViewSnapshot, now: number): boolean => now - s.at > SNAPSHOT_MAX_AGE_MS;
