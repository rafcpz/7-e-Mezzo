import { describe, it, expect } from 'vitest';
import { GameLog, Movement } from './types';
import {
  anteMovements,
  handMovements,
  collectMovements,
  computeBalances,
  potAfterLogs,
  shownAmount,
  rankPlayers,
  formatBalance,
  formatEuro,
  parseAmount,
  validateAmount,
  formatAmountInput,
} from './balances';

let n = 0;
const log = (movements?: Movement[]): GameLog => ({
  id: `log-${n++}`,
  timestamp: 0,
  message: '',
  type: 'info',
  movements,
});

describe('balances', () => {
  it('ante charges everyone, dealer included', () => {
    expect(anteMovements(['A', 'B', 'C'], 0.2)).toEqual([
      { playerId: 'A', amount: -0.2 },
      { playerId: 'B', amount: -0.2 },
      { playerId: 'C', amount: -0.2 },
    ]);
  });

  it('hand movements', () => {
    expect(handMovements('B', 0.5, 'player')).toEqual([{ playerId: 'B', amount: 0.5 }]);
    expect(handMovements('B', 0.5, 'dealer')).toEqual([{ playerId: 'B', amount: -0.5 }]);
  });

  it('full bank: balances + pot = 0', () => {
    // ante 0.20 x3 -> pot 0.60; B wins 0.20 -> pot 0.40; C loses 0.30 -> pot 0.70; A (dealer) collects 0.70
    const logs = [
      log(anteMovements(['A', 'B', 'C'], 0.2)),
      log(handMovements('B', 0.2, 'player')),
      log(handMovements('C', 0.3, 'dealer')),
      log(collectMovements('A', 0.7)),
    ];
    expect(computeBalances(['A', 'B', 'C'], logs)).toEqual({ A: 0.5, B: 0, C: -0.5 });
  });

  it('sbancato counts once', () => {
    // ante -> pot 0.60; B takes the whole pot; the SBANCATO entry carries no movements
    const logs = [
      log(anteMovements(['A', 'B', 'C'], 0.2)),
      log(handMovements('B', 0.6, 'player')),
      log(),
    ];
    expect(computeBalances(['A', 'B', 'C'], logs)).toEqual({ A: -0.2, B: 0.4, C: -0.2 });
  });

  it("shownAmount: the players' side of the move, not the pot's", () => {
    // `amount` is the pot's side: a lost bet is +0.50 for the pot and -0.50 for who played
    expect(shownAmount({ ...log(handMovements('B', 0.5, 'dealer')), type: 'win', amount: 0.5 })).toBe(-0.5);
    expect(shownAmount({ ...log(handMovements('B', 0.6, 'player')), type: 'loss', amount: -0.6 })).toBe(0.6);
    expect(shownAmount({ ...log(anteMovements(['A', 'B', 'C'], 0.1)), type: 'ante', amount: 0.3 })).toBe(-0.3);
    expect(shownAmount({ ...log(collectMovements('A', 0.7)), type: 'collect', amount: 0.7 })).toBe(0.7);
    expect(shownAmount({ ...log(collectMovements('A', 0)), type: 'collect', amount: 0 })).toBe(0);
  });

  it('shownAmount: entries that move no money show nothing', () => {
    expect(shownAmount({ ...log(), type: 'loss', amount: -0.6 })).toBeUndefined(); // the SBANCATO banner
    expect(shownAmount({ ...log(), type: 'info' })).toBeUndefined();
  });

  it('shownAmount: a damaged movement never shows NaN', () => {
    expect(shownAmount(log([{ playerId: 'A', amount: NaN }, { playerId: 'B', amount: -0.2 }]))).toBe(-0.2);
  });

  it('ignores logs without movements', () => {
    expect(computeBalances(['A'], [log()])).toEqual({ A: 0 });
  });

  it('potAfterLogs replays the pot after each entry (logs are newest first)', () => {
    const ante = { ...log(anteMovements(['A', 'B', 'C'], 0.2)), type: 'ante' as const, id: 'ante' };
    const bWins = { ...log(handMovements('B', 0.2, 'player')), type: 'loss' as const, id: 'bWins' };
    const cLoses = { ...log(handMovements('C', 0.3, 'dealer')), type: 'win' as const, id: 'cLoses' };
    const collect = { ...log(collectMovements('A', 0.7)), type: 'collect' as const, id: 'collect' };
    const info = { ...log(), type: 'info' as const, id: 'info' };
    const banner = { ...log(), type: 'loss' as const, id: 'banner' };
    const pots = potAfterLogs([info, banner, collect, cLoses, bWins, ante]);
    expect(Object.fromEntries(pots)).toEqual({ ante: 0.6, bWins: 0.4, cLoses: 0.7, collect: 0, banner: 0, info: 0 });
  });

  it('rounds to cents', () => {
    const logs = [log([{ playerId: 'A', amount: 0.1 }]), log([{ playerId: 'A', amount: 0.2 }])];
    expect(computeBalances(['A'], logs).A).toBe(0.3);
  });

  it('sub-cent amounts are rounded to cents before they move', () => {
    // the pot side rounds the same values, so balances + pot stay at 0
    expect(anteMovements(['A', 'B'], 0.125)).toEqual([
      { playerId: 'A', amount: -0.13 },
      { playerId: 'B', amount: -0.13 },
    ]);
    expect(handMovements('B', 0.075, 'player')).toEqual([{ playerId: 'B', amount: 0.08 }]);
    expect(handMovements('B', 0.075, 'dealer')).toEqual([{ playerId: 'B', amount: -0.08 }]);
  });

  it('ranking is stable on ties', () => {
    const ps = [{ id: 'A' }, { id: 'B' }, { id: 'C' }];
    expect(rankPlayers(ps, { A: 0, B: 1, C: 0 }).map((p) => p.id)).toEqual(['B', 'A', 'C']);
  });

  it('formatBalance', () => {
    expect(formatBalance(1.4)).toBe('+1,40 €');
    expect(formatBalance(-0.6)).toBe('−0,60 €');
    expect(formatBalance(-0.001)).toBe('0,00 €');
  });

  it('formatEuro', () => {
    expect(formatEuro(1.3)).toBe('1,30 €');
    expect(formatEuro(0)).toBe('0,00 €');
    expect(formatEuro(-0.6)).toBe('−0,60 €');
    expect(formatBalance(0.004)).toBe('0,00 €');
  });

  it('parseAmount accepts a decimal comma', () => {
    expect(parseAmount('0,30')).toBe(0.3);
    expect(parseAmount(' 1.5 ')).toBe(1.5);
    expect(parseAmount('')).toBeNaN();
  });

  describe('validateAmount', () => {
    it('accepts a decimal comma with the same rules', () => {
      expect(validateAmount('0,30')).toBeNull();
      expect(validateAmount('0,305')).toBe('Massimo due decimali (centesimi)');
      expect(validateAmount('1,2,3')).toBe('Importo non valido');
      expect(validateAmount(',')).toBe('Importo non valido');
    });
    it('accepts whole euros and cents', () => {
      for (const ok of ['0.20', '0.2', '1', '2.50', '10']) expect(validateAmount(ok)).toBeNull();
    });
    it('treats an empty field as not yet entered', () => {
      expect(validateAmount('')).toBeNull();
    });
    it('rejects negative amounts', () => {
      expect(validateAmount('-1')).toBe("L'importo non può essere negativo");
      expect(validateAmount('-0.20')).toBe("L'importo non può essere negativo");
    });
    it('rejects more than two decimals', () => {
      expect(validateAmount('0.075')).toBe('Massimo due decimali (centesimi)');
      expect(validateAmount('0.125')).toBe('Massimo due decimali (centesimi)');
    });
    it('rejects anything that is not a plain amount', () => {
      expect(validateAmount('1e-3')).toBe('Importo non valido');
      expect(validateAmount('abc')).toBe('Importo non valido');
    });
  });

  describe('formatAmountInput', () => {
    it('writes a bet field amount with the Italian comma, rounded to cents', () => {
      expect(formatAmountInput(0.7)).toBe('0,70');
      expect(formatAmountInput(1)).toBe('1,00');
      expect(formatAmountInput(0.1 + 0.2)).toBe('0,30');
      expect(formatAmountInput(1.1 + 0.2)).toBe('1,30');
    });
  });
});
