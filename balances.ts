import { GameLog, Movement } from './types';

// Round to cents to keep float arithmetic on euros stable.
export const toCurrency = (val: number): number => Math.round(val * 100) / 100;
export const isApproximatelyZero = (val: number): boolean => Math.abs(val) < 0.01;

export const anteMovements = (playerIds: string[], ante: number): Movement[] =>
  playerIds.map((playerId) => ({ playerId, amount: -ante }));

export const handMovements = (
  challengerId: string,
  amount: number,
  winner: 'player' | 'dealer',
): Movement[] => [{ playerId: challengerId, amount: winner === 'player' ? amount : -amount }];

export const collectMovements = (dealerId: string, pot: number): Movement[] => [
  { playerId: dealerId, amount: pot },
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

// Sorted by balance, highest first; Array.prototype.sort is stable, so ties keep rotation order.
export const rankPlayers = <T extends { id: string }>(
  players: T[],
  balances: Record<string, number>,
): T[] => [...players].sort((a, b) => (balances[b.id] ?? 0) - (balances[a.id] ?? 0));

export const formatBalance = (value: number): string => {
  if (isApproximatelyZero(value)) return '€0.00';
  return `${value > 0 ? '+' : '−'}€${Math.abs(value).toFixed(2)}`;
};
