import { expect, it } from 'vitest';
import { DEFAULT_RULES } from '../gameState';
import type { GameState } from '../types';
import { buildSnapshot } from './snapshot';
import { waitingText } from './waitingText';

const player = (id: string) => ({ id, name: id[0].toUpperCase() + id.slice(1), isDealer: id === 'marco', roundsPlayed: 0 });
const said = (over: Partial<GameState>, challenger: string, me: string, betCents: number | null = null, names = ['marco', 'anna', 'bruno', 'carla']) => {
  const state: GameState = {
    players: names.map(player), pot: 0.8, ante: 0.2, rules: { ...DEFAULT_RULES, giriPerDealer: 3 }, firstDealerId: 'marco',
    currentDealerId: 'marco', roundActive: true, logs: [], gameRound: 1, playersPlayedThisRound: [], ...over,
  };
  return waitingText(buildSnapshot(state, challenger, 1, 0, null, null, betCents), me);
};

it('says who is playing, the bet once there is one, and who is really next', () => {
  expect(said({}, 'bruno', 'carla', 50)).toEqual({ title: 'Sta giocando Bruno', note: 'sta puntando 0,50 € · poi tocca a te' });
  expect(said({}, 'bruno', 'marco')).toEqual({ title: 'Sta giocando Bruno', note: 'sta puntando… · poi tocca a Carla' });
  // Carla is the last of the giro: the next one starts after the dealer
  expect(said({ playersPlayedThisRound: ['anna', 'bruno'] }, 'carla', 'bruno').note).toBe('sta puntando… · poi tocca ad Anna');
  // Bruno was chosen first: Anna is still to play
  expect(said({ playersPlayedThisRound: ['bruno'] }, 'carla', 'bruno').note).toBe('sta puntando… · poi tocca ad Anna');
});

it('does not promise a turn that the end of the bank, or a table of two, takes away', () => {
  expect(said({ gameRound: 3, playersPlayedThisRound: ['anna', 'bruno'] }, 'carla', 'anna').note).toBe('sta puntando…');
  expect(said({}, 'anna', 'marco', null, ['marco', 'anna']).note).toBe('sta puntando…');
});

it('between two banks says who has it', () => {
  expect(said({ roundActive: false }, '', 'anna')).toEqual({ title: 'Marco tiene il banco', note: 'si raccolgono le imposte' });
  expect(said({ roundActive: false }, '', 'marco').title).toBe('Tieni tu il banco');
});
