import { describe, expect, it } from 'vitest';
import { createGameState, DEFAULT_RULES } from '../gameState';
import type { GameState } from '../types';
import { act, deal, newCards, voidHand } from './hand';
import { cardChallengerId, dealTurn, whoDecides } from './turn';
import { listOf, outcomeText, spokenPoints, stakeText, to, waitingFor } from './words';

const game = (extra: Partial<GameState> = {}): GameState => {
  let n = 0;
  return { ...createGameState(['Anna', 'Bruno', 'Carla', 'Dario'], 0.2, DEFAULT_RULES, () => `p${++n}`), roundActive: true, ...extra };
};

describe('cardChallengerId', () => {
  const cards = newCards(() => 0);

  it('proposes who comes next in the order of the seats, after the last who played', () => {
    expect(cardChallengerId(game(), cards, null)).toBe('p2');
    expect(cardChallengerId(game({ playersPlayedThisRound: ['p3'] }), cards, null)).toBe('p4');
    expect(cardChallengerId(game({ playersPlayedThisRound: ['p3', 'p4'] }), cards, null)).toBe('p2');
    expect(cardChallengerId(game({ roundActive: false }), cards, null)).toBe('');
  });

  it('a tapped seat stands only for the hand it was tapped for, and only if it can play', () => {
    expect(cardChallengerId(game(), cards, { step: 0, id: 'p4' })).toBe('p4');
    expect(cardChallengerId(game(), { ...cards, step: 1 }, { step: 0, id: 'p4' })).toBe('p2');
    expect(cardChallengerId(game({ playersPlayedThisRound: ['p4'] }), cards, { step: 0, id: 'p4' })).toBe('p2');
    expect(cardChallengerId(game(), cards, { step: 0, id: 'p1' })).toBe('p2');
  });

  it('while a hand is open it is the one playing it', () => {
    const open = deal(cards, { handId: 'h', dealerId: 'p1', challengerId: 'p3' }, () => 0);
    expect(cardChallengerId(game(), open, { step: open.step, id: 'p4' })).toBe('p3');
    expect(cardChallengerId(game(), voidHand(open), null)).toBe('p2');
  });
});

it('whoDecides follows the phase', () => {
  let c = deal(newCards(() => 0), { handId: 'h', dealerId: 'p1', challengerId: 'p3' }, () => 0);
  expect(whoDecides(c.hand!)).toBe('p3');
  c = act(c, 'p3', { kind: 'bet', cents: 20 }, () => 0);
  expect(whoDecides(c.hand!)).toBe('p3');
  c = act(c, 'p3', { kind: 'stand' }, () => 0);
  expect(whoDecides(c.hand!)).toBe('p1');
  c = act(c, 'p1', { kind: 'stand' }, () => 0);
  expect(whoDecides(c.hand!)).toBeNull();
});

it('words', () => {
  expect([to('Anna'), to('Àlex'), to('Bruno'), to('Elena')]).toEqual(['ad Anna', 'ad Àlex', 'a Bruno', 'a Elena']);
  expect([listOf(['Anna']), listOf(['Anna', 'Bruno']), listOf(['Anna', 'Bruno', 'Carla'])]).toEqual(['Anna', 'Anna e Bruno', 'Anna, Bruno e Carla']);
  expect(waitingFor(['Anna', 'Bruno'])).toBe('Aspettiamo Anna e Bruno');
  expect([1, 2, 10, 13, 16].map(spokenPoints)).toEqual(['mezzo punto', '1 punto', '5 punti', '6 punti e mezzo', '8 punti, sballato']);
});

it('outcomeText speaks to who reads it', () => {
  const nameOf = (id: string | null) => (id === 'p2' ? 'Anna' : 'Marco');
  const won = { outcome: 'player' as const, challengerId: 'p2', betCents: 40 };
  expect(outcomeText(won, nameOf, 'p2')).toBe('Vinci tu: +0,40 €');
  expect(outcomeText(won, nameOf, null)).toBe('Vince Anna: +0,40 €');
  expect(outcomeText({ ...won, outcome: 'dealer' }, nameOf, 'p2')).toBe('Vince il banco: −0,40 €');
  expect(outcomeText({ ...won, outcome: 'dealer' }, nameOf, 'p1')).toBe('Vince il banco: Anna −0,40 €');
});

it('stakeText: the bet, once there is one', () => {
  const nameOf = () => 'Anna';
  expect(stakeText({ challengerId: 'p2', betCents: null }, 1, nameOf, 'p2')).toBe('');
  expect(stakeText({ challengerId: 'p2', betCents: 20 }, 1, nameOf, 'p2')).toBe('Hai puntato 0,20 €');
  expect(stakeText({ challengerId: 'p2', betCents: 100 }, 1, nameOf, null)).toBe('Anna ha puntato 1,00 €: tutto il banco');
});

describe('dealTurn', () => {
  const bank = { roundActive: true, dealerId: 'p1', giro: 1, anyPlayed: false };
  const done = { id: 'h', phase: 'done', dealerId: 'p1', challengerPoints: 16 };

  it('rings for the first hand of a bank, also with the last one of the old bank on show', () => {
    expect(dealTurn(bank, null, 'p1')).toBe('deal:first');
    expect(dealTurn(bank, { ...done, dealerId: 'p4', challengerPoints: 10 }, 'p1')).toBe('deal:first');
    expect(dealTurn(bank, null, 'p2')).toBeNull();
    expect(dealTurn(bank, null, null)).toBeNull();
    expect(dealTurn({ ...bank, roundActive: false }, null, 'p1')).toBeNull();
    expect(dealTurn(bank, { ...done, phase: 'bet' }, 'p1')).toBeNull();
  });

  it('then only after a challenger gone over', () => {
    const later = { ...bank, anyPlayed: true };
    expect(dealTurn(later, done, 'p1')).toBe('deal:h');
    expect(dealTurn({ ...bank, giro: 2 }, done, 'p1')).toBe('deal:h');
    expect(dealTurn(later, { ...done, challengerPoints: 15 }, 'p1')).toBeNull();
    expect(dealTurn(later, null, 'p1')).toBeNull(); // called off, or taken back
  });
});
