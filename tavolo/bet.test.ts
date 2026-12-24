import { describe, it, expect } from 'vitest';
import { addToBet, betError, betValue, isAtLeastMinimum, maximumBet, minimumBet, pieceLabel, piecesFor, minimumHint } from './bet';

describe('addToBet', () => {
  it('starts from an empty bet', () => expect(addToBet('', 0.2)).toBe('0,20'));
  it('adds to a typed amount', () => expect(addToBet('0,20', 0.5)).toBe('0,70'));
  it('rounds to cents', () => expect(addToBet('1,1', 0.2)).toBe('1,30'));
  it('counts an invalid field as 0', () => expect(addToBet('abc', 0.2)).toBe('0,20'));
  it('adds the new small coins', () => expect(addToBet('0,20', 0.05)).toBe('0,25'));
});

describe('minimumBet and isAtLeastMinimum', () => {
  it('is the ante while the pot can cover it', () => {
    expect(minimumBet(0.2, 0.6)).toBe(0.2);
    expect(minimumBet(0.2, 0.2)).toBe(0.2);
  });
  it('is the whole pot when the pot is lower than the ante', () => {
    expect(minimumBet(0.2, 0.1)).toBe(0.1);
  });
  it('unlocks the small coins from the minimum upwards', () => {
    expect(isAtLeastMinimum(0, 0.2, 0.6)).toBe(false);
    expect(isAtLeastMinimum(0.15, 0.2, 0.6)).toBe(false);
    expect(isAtLeastMinimum(0.2, 0.2, 0.6)).toBe(true);
    expect(isAtLeastMinimum(0.25, 0.2, 0.6)).toBe(true);
    expect(isAtLeastMinimum(0.1, 0.2, 0.1)).toBe(true);
  });
});

describe('bet breakdown', () => {
  it('lists the pieces of a bet', () => {
    expect(piecesFor(25)).toEqual([20, 5]);
    expect(piecesFor(35)).toEqual([20, 10, 5]);
    expect(piecesFor(1505)).toEqual([1000, 500, 5]);
    expect(piecesFor(0)).toEqual([]);
  });
  it('labels coins in cents and notes in euros', () => {
    expect([5, 20, 100, 200, 500, 1000].map((d) => pieceLabel(d as 5 | 20 | 100 | 200 | 500 | 1000)))
      .toEqual(['5c', '20c', '1 €', '2 €', '5 €', '10 €']);
  });
});

describe('betValue', () => {
  it('is what the bet field holds', () => {
    expect(betValue('0,40')).toBe(0.4);
    expect(betValue('1.5')).toBe(1.5);
  });
  it('is 0 while the field is empty or not a number', () => {
    expect(betValue('')).toBe(0);
    expect(betValue('abc')).toBe(0);
  });
});

describe('maximumBet', () => {
  it('is the whole pot, or the pot less the ante while «Banco!» is forbidden', () => {
    expect(maximumBet(0.2, 0.8, true)).toBe(0.8);
    expect(maximumBet(0.2, 0.8, false)).toBe(0.6);
  });
  it('never goes below the minimum bet: a low pot must not stop the game', () => {
    expect(maximumBet(0.2, 0.3, false)).toBe(0.2);
    expect(maximumBet(0.2, 0.2, false)).toBe(0.2);
    expect(maximumBet(0.2, 0.15, false)).toBe(0.15);
  });
});

describe('betError', () => {
  it('stops a typed bet at the most the first giro allows', () => {
    expect(betError('0,60', 0.8, 0.6)).toBeNull();
    expect(betError('0,61', 0.8, 0.6)).toBe('Al primo giro si punta al massimo 0,60 €');
    expect(betError('0,90', 0.8, 0.6)).toBe('La puntata non può superare il piatto!');
  });
  it('accepts an empty field and any amount up to the pot', () => {
    expect(betError('', 0.8)).toBeNull();
    expect(betError('0,40', 0.8)).toBeNull();
    expect(betError('0,80', 0.8)).toBeNull();
    expect(betError('0,30', 0.1 + 0.2)).toBeNull(); // float tolerance on a typed "all in"
  });
  it('refuses a bet above the pot', () => {
    expect(betError('0,81', 0.8)).toBe('La puntata non può superare il piatto!');
  });
  it('refuses what is not real money', () => {
    expect(betError('-1', 0.8)).toBe("L'importo non può essere negativo");
    expect(betError('abc', 0.8)).toBe('Importo non valido');
    expect(betError('0,005', 0.8)).toBe('Massimo due decimali (centesimi)');
  });
});

describe('minimumHint', () => {
  it('says what to reach, and that the small coins unlock there, while nothing is bet', () => {
    expect(minimumHint(0, 0.2, 0.8)).toBe('Punta almeno 0,20 €: poi si sbloccano anche 5c e 10c');
  });

  it('says only the minimum once something is bet', () => {
    expect(minimumHint(0.1, 0.2, 0.8)).toBe('Punta almeno 0,20 €');
  });

  it('is silent once the bet has reached the minimum', () => {
    expect(minimumHint(0.2, 0.2, 0.8)).toBeNull();
    expect(minimumHint(0.5, 0.2, 0.8)).toBeNull();
  });

  it('asks for the whole pot when it is below the ante', () => {
    expect(minimumHint(0.05, 0.2, 0.1)).toBe('Punta almeno 0,10 €');
    expect(minimumHint(0.1, 0.2, 0.1)).toBeNull();
  });
});
