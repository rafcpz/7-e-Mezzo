import { GameLog, Movement } from './types';

// Round to cents to keep float arithmetic on euros stable.
export const toCurrency = (val: number): number => Math.round(val * 100) / 100;
export const isApproximatelyZero = (val: number): boolean => Math.abs(val) < 0.01;

// Amounts are rounded to cents here, with the same toCurrency the pot uses,
// so balances + pot stay at 0 even for sub-cent input.
export const anteMovements = (playerIds: string[], ante: number): Movement[] =>
  playerIds.map((playerId) => ({ playerId, amount: -toCurrency(ante) }));

export const handMovements = (
  challengerId: string,
  amount: number,
  winner: 'player' | 'dealer',
): Movement[] => {
  const rounded = toCurrency(amount);
  return [{ playerId: challengerId, amount: winner === 'player' ? rounded : -rounded }];
};

export const collectMovements = (dealerId: string, pot: number): Movement[] => [
  { playerId: dealerId, amount: toCurrency(pot) },
];

export const computeBalances = (playerIds: string[], logs: GameLog[]): Record<string, number> => {
  const balances: Record<string, number> = {};
  for (const id of playerIds) balances[id] = 0;
  for (const log of logs) {
    for (const m of log.movements ?? []) {
      balances[m.playerId] = toCurrency((balances[m.playerId] ?? 0) + m.amount);
    }
  }
  return balances;
};

// The amount to show next to a log entry, from the players' side: a lost bet and the antes are
// negative, a win and a collect positive, like the balances (`log.amount` is the pot's side).
// Entries that move no money show none: the SBANCATO banner repeats the winning hand below it.
export const shownAmount = (log: GameLog): number | undefined =>
  log.movements === undefined
    ? undefined
    : toCurrency(log.movements.reduce((sum, m) => (Number.isFinite(m.amount) ? sum + m.amount : sum), 0));

/**
 * The pot after each log entry (keyed by log id), replayed oldest→newest from the movements:
 * antes and lost bets pay in, a player's win pays out, a collect empties it. Entries without
 * movements (info, the SBANCATO banner) keep the pot of the entry before them.
 */
export const potAfterLogs = (logs: GameLog[]): Map<string, number> => {
  const pots = new Map<string, number>();
  let pot = 0;
  for (const log of [...logs].reverse()) {
    if (log.type === 'collect') {
      pot = 0;
    } else {
      for (const m of log.movements ?? []) {
        if (!Number.isFinite(m.amount)) continue;
        if (log.type === 'loss') {
          if (m.amount > 0) pot = toCurrency(pot - m.amount);
        } else if (m.amount < 0) {
          pot = toCurrency(pot - m.amount);
        }
      }
    }
    pots.set(log.id, pot);
  }
  return pots;
};

// Sorted by balance, highest first; Array.prototype.sort is stable, so ties keep rotation order.
export const rankPlayers = <T extends { id: string }>(
  players: T[],
  balances: Record<string, number>,
): T[] => [...players].sort((a, b) => (balances[b.id] ?? 0) - (balances[a.id] ?? 0));

// Italian format: "1,30 €"; the minus is U+2212. Zero (to the cent) has no sign.
export const formatEuro = (value: number): string => {
  if (isApproximatelyZero(value)) return '0,00 €';
  const rounded = toCurrency(value);
  return `${rounded < 0 ? '−' : ''}${Math.abs(rounded).toFixed(2).replace('.', ',')} €`;
};

export const formatBalance = (value: number): string => {
  const text = formatEuro(value);
  return !isApproximatelyZero(value) && value > 0 ? `+${text}` : text;
};

// Accepts the decimal comma of the Italian keypad. NaN when empty or invalid.
export const parseAmount = (raw: string): number => parseFloat(raw.trim().replace(',', '.'));

// Real coins: amounts are non-negative with at most two decimals (cents).
// Returns an Italian error message, or null when the input is acceptable
// (an empty field counts as "not entered yet").
export const validateAmount = (raw: string): string | null => {
  const value = raw.trim().replace(',', '.');
  if (value === '') return null;
  if (value.startsWith('-')) return "L'importo non può essere negativo";
  if (!/^\d*\.?\d*$/.test(value) || value === '.') return 'Importo non valido';
  const decimals = value.split('.')[1] ?? '';
  if (decimals.length > 2) return 'Massimo due decimali (centesimi)';
  return null;
};

// Amount for the bet field: rounded to cents, Italian comma, no symbol ("0,70")
export const formatAmountInput = (value: number): string =>
  toCurrency(value).toFixed(2).replace('.', ',');
