import { formatAmountInput, parseAmount } from '../balances';

/** The bet field's text plus a coin, written with the Italian comma. An empty or invalid field counts as 0. */
export function addToBet(bet: string, euros: number): string {
  const current = parseAmount(bet);
  return formatAmountInput((Number.isNaN(current) ? 0 : current) + euros);
}
